const scope = new URL(self.registration.scope);
const storeName = 'welcome-access-v2';
const proof = 'first-day/index.html';
const decoder = new TextEncoder();

function openStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(storeName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('access');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function remember(key) {
  const db = await openStorage();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('access', 'readwrite');
      transaction.objectStore('access').put(key, 'key');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

async function savedKey() {
  const db = await openStorage();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('access').objectStore('access').get('key');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

async function plaintext(path, key) {
  const additionalData = decoder.encode(path);
  const name = hex(await crypto.subtle.digest('SHA-256', additionalData));
  const response = await fetch(new URL('sealed/' + name + '.bin', scope), {cache: 'no-store'});
  if (!response.ok) return null;
  const encrypted = new Uint8Array(await response.arrayBuffer());
  return crypto.subtle.decrypt({name: 'AES-GCM', iv: encrypted.subarray(0, 12), additionalData}, key, encrypted.subarray(12));
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (!/^[a-f0-9]{64}$/.test(event.data?.key || '')) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const raw = Uint8Array.from(event.data.key.match(/../g), value => parseInt(value, 16));
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      if (!await plaintext(proof, key)) throw new Error('missing book');
      await remember(key);
      port.postMessage('ready');
    } catch {
      port.postMessage('failed');
    }
  })());
});

const contentTypes = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml',
  woff2: 'font/woff2', woff: 'font/woff', pdf: 'application/pdf', mp3: 'audio/mpeg', mp4: 'video/mp4',
  json: 'application/json', webm: 'video/webm', ogg: 'audio/ogg',
};

async function serve(request, path) {
  try {
    const key = await savedKey();
    if (!key) return request.mode === 'navigate' ? Response.redirect(scope, 302) : new Response(null, {status: 403});
    const bytes = await plaintext(path, key);
    if (!bytes) return new Response(null, {status: 404});
    const type = contentTypes[path.split('.').pop()] || 'application/octet-stream';
    const headers = new Headers({
      'Content-Type': type, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes',
    });
    if (type.startsWith('text/html')) {
      headers.set('Content-Security-Policy', "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'");
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('Range') || '');
    if (range) {
      const start = Number(range[1]);
      const end = Math.min(range[2] ? Number(range[2]) : bytes.byteLength - 1, bytes.byteLength - 1);
      if (start > end) return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + bytes.byteLength}});
      headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + bytes.byteLength);
      return new Response(bytes.slice(start, end + 1), {status: 206, headers});
    }
    return new Response(bytes, {headers});
  } catch {
    return new Response(null, {status: 503});
  }
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(scope.pathname.length));
  if (!/^(assets\/|first-day\/)/.test(path)) return;
  event.respondWith(serve(event.request, path === 'first-day/' ? proof : path));
});
