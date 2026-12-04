const root = document.querySelector('#book');
const chapters = [...document.querySelectorAll('template[data-chapter]')];
const storageKey = 'apc-welcome-demo-2026';
const finished = chapters.length + 1;
let progress = 0;
let observer;

try {
  const saved = Number(localStorage.getItem(storageKey));
  if (Number.isInteger(saved) && saved >= 0 && saved <= finished) progress = saved;
} catch {}

function saveProgress(next) {
  if (next <= progress) return;
  progress = next;
  try {
    localStorage.setItem(storageKey, String(progress));
  } catch {}
}

function show(content, focus = true) {
  observer?.disconnect();
  root.replaceChildren(content);
  if (!focus) return;
  window.scrollTo(0, 0);
  const heading = root.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({preventScroll: true});
}

function progressBar(index) {
  const nav = document.createElement('nav');
  nav.className = 'progress';
  nav.setAttribute('aria-label', 'Главы велкомбука');
  nav.innerHTML = '<div class="progress-label"><strong>Тема ' + (index + 1) + ' из ' + chapters.length +
    '</strong><span>Пройдено ' + Math.min(progress, chapters.length) + ' из ' + chapters.length + '</span></div><ol></ol>';
  const list = nav.querySelector('ol');
  chapters.forEach((chapter, position) => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = position > progress;
    button.setAttribute('aria-label', (position + 1) + '. ' + chapter.dataset.chapter);
    if (position === index) button.setAttribute('aria-current', 'step');
    if (button.disabled) button.innerHTML = '<i class="lock" aria-hidden="true"></i>';
    else button.textContent = position < progress ? '✓' : position + 1;
    button.addEventListener('click', () => showChapter(position));
    row.append(button);
    list.append(row);
  });
  return nav;
}

function showChapter(index) {
  const layout = document.createElement('div');
  layout.className = 'reader';
  const article = document.createElement('article');
  article.append(chapters[index].content.cloneNode(true));
  const end = document.createElement('footer');
  end.className = 'chapter-end';
  end.innerHTML = '<p>Дочитайте главу, чтобы открыть следующую.</p><button type="button" disabled>Продолжить</button>';
  layout.append(progressBar(index), article, end);
  show(layout);

  const button = end.querySelector('button');
  const message = end.querySelector('p');
  const advance = () => {
    saveProgress(index + 1);
    if (index + 1 < chapters.length) showChapter(index + 1);
    else showNamed('loyalty');
  };
  button.addEventListener('click', advance);
  const reveal = () => {
    button.disabled = false;
    message.textContent = index + 1 < chapters.length ? chapters[index + 1].dataset.chapter : 'Агрокоины и предложения для сотрудников';
  };
  if (index < progress || !('IntersectionObserver' in window)) {
    reveal();
    return;
  }
  const unread = new Set(article.querySelectorAll('section, .steps li'));
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) unread.delete(entry.target);
    }
    if (unread.size === 0) {
      reveal();
      observer.disconnect();
    }
  }, {threshold: 0.1});
  unread.forEach(section => observer.observe(section));
}

function showNamed(name) {
  const view = document.createElement('article');
  view.className = 'reader';
  view.append(document.getElementById(name).content.cloneNode(true));
  show(view);
  if (name === 'home') view.querySelector('[data-review]').addEventListener('click', () => showChapter(0));
  else view.querySelector('[data-finish]').addEventListener('click', () => {
    saveProgress(finished);
    showNamed('home');
  });
}

show(document.getElementById('welcome').content.cloneNode(true), false);
const start = root.querySelector('[data-start]');
if (progress > 0) start.textContent = progress === finished ? 'Открыть главную' : 'Продолжить обучение';
start.addEventListener('click', () => {
  if (progress < chapters.length) showChapter(progress);
  else showNamed(progress === finished ? 'home' : 'loyalty');
});
