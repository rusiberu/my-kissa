// オフラインでも開けるようにするための仕組み（Service Worker）
const CACHE_NAME = "my-kissa-v10";
const CACHE_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./recipes.js",
  "./app.js",
  "./manifest.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CACHE_FILES)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("my-kissa-") && key !== CACHE_NAME) /* 同じ住所のほかのアプリのキャッシュは消さない */.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// ネット優先: まず最新を取りに行き、失敗した時だけキャッシュ(オフライン用)を使う
// 電波が弱くて3秒たっても返事がないときは、控え(キャッシュ)を先に出す(台所の弱いWi-Fiで真っ白のまま待たない)
self.addEventListener("fetch", (event) => {
  const network = fetch(event.request).then((response) => {
    // 成功した返事（200番台）だけ保存する。404やエラーで正しいキャッシュを上書きしないため
    if (response.ok && event.request.method === "GET") {
      const clone = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
    }
    return response;
  });
  network.catch(() => {}); // 控えを先に出したあとで通信が失敗しても、エラーを残さない
  if (event.request.method !== "GET") {
    event.respondWith(network);
    return;
  }
  // 3秒で控えを探す。控えが無ければ(初回・新しいファイル)そのまま通信を待つ
  const slow = new Promise((resolve) => setTimeout(resolve, 3000))
    .then(() => caches.match(event.request))
    .then((cached) => cached || network);
  event.respondWith(
    Promise.race([network, slow]).catch(() =>
      caches.match(event.request).then((cached) => cached || Promise.reject(new Error("offline")))
    )
  );
});
