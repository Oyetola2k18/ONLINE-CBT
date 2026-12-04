'use strict';

// Bump VERSION whenever questions.json, an image, or any app file changes.
// Install downloads a complete new snapshot before the update can be activated.
const VERSION = '1.1.0';
const BASE = new URL(self.registration.scope);
const CACHE_PREFIX = `agile-practice:${encodeURIComponent(BASE.pathname)}:`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const localURL = path => new URL(path, BASE).href;
const INDEX_URL = localURL('index.html');
const BANK_URL = localURL('questions.json');
const WORKER_PATH = new URL('sw.js', BASE).pathname;
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];

async function download(url) {
  // Bypass the HTTP cache as well as the old service-worker cache during install.
  const response = await fetch(new Request(url, {
    cache: 'reload', credentials: 'same-origin'
  }));
  if (!response.ok || response.type === 'opaque') {
    throw new Error(`Offline installation could not download ${new URL(url).pathname}`);
  }
  const pathname = new URL(url).pathname;
  if (pathname !== BASE.pathname && !pathname.endsWith('.html') &&
      (response.headers.get('Content-Type') || '').includes('text/html')) {
    throw new Error(`An app asset unexpectedly returned HTML: ${pathname}`);
  }
  return response;
}

async function installSnapshot() {
  const bankResponse = await download(BANK_URL);
  const bank = await bankResponse.clone().json();
  if (!bank || !Array.isArray(bank.chapters)) throw new Error('Invalid question bank.');

  const urls = new Set(SHELL.map(localURL));
  for (const chapter of bank.chapters) {
    if (!Array.isArray(chapter.questions)) throw new Error('Invalid chapter questions.');
    for (const question of chapter.questions) {
      if (!question.image) continue;
      if (typeof question.image.src !== 'string') throw new Error('Invalid question image.');
      const url = new URL(question.image.src, BASE);
      if (url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname)) {
        throw new Error('Question images must be local to the app folder.');
      }
      urls.add(url.href);
    }
  }

  // Do not write any new files until every required download has succeeded.
  const entries = await Promise.all([...urls].map(async url => [url, await download(url)]));
  entries.push([BANK_URL, bankResponse]);
  const existed = await caches.has(CACHE_NAME);
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const [url, response] of entries) await cache.put(url, response);
  } catch (error) {
    if (!existed) await caches.delete(CACHE_NAME);
    throw error;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(installSnapshot());
  // An update waits for the app's explicit "Update now" action.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== BASE.origin ||
      !url.pathname.startsWith(BASE.pathname) || url.pathname === WORKER_PATH) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    // This is a single-page static app. Navigation aliases (including ?queries)
    // use the same installed HTML; JSON/image fetches never get an HTML fallback.
    if (request.mode === 'navigate') {
      const index = await cache.match(INDEX_URL);
      if (index) return index;
    }

    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      // Unlisted local assets may also be kept for later offline use.
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  })());
});
