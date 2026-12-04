const landing = document.querySelector('main');
const share = /^#key=([a-f0-9]{64})$/.exec(location.hash)?.[1];

async function openBook() {
  if (!share) return;
  landing.textContent = 'Открываем велкомбук…';
  const registration = await navigator.serviceWorker.register('./reader-worker.js');
  const worker = (await navigator.serviceWorker.ready).active || registration.active;
  const channel = new MessageChannel();
  const unlocked = new Promise((resolve, reject) => {
    channel.port1.onmessage = event => event.data === 'ready' ? resolve() : reject();
    window.setTimeout(reject, 15000);
  });
  worker.postMessage({key: share}, [channel.port2]);
  await unlocked;
  location.replace('./first-day/');
}

openBook().catch(() => {
  landing.textContent = 'Не удалось открыть велкомбук. Проверьте ссылку и откройте ее в браузере телефона.';
});
