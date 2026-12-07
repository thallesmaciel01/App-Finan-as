// Service worker: guarda os arquivos do app para funcionar offline.
// Ao publicar mudanças, aumente a versão abaixo.
const CACHE = "financas-v2";
const ARQUIVOS = [
  "./",
  "./css/base.css",
  "./css/componentes.css",
  "./css/mobile.css",
  "./css/tema.css",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./index.html",
  "./js/api.js",
  "./js/app.js",
  "./js/backend.js",
  "./js/componentes/formulario.js",
  "./js/componentes/graficos.js",
  "./js/componentes/modal.js",
  "./js/componentes/tabela.js",
  "./js/componentes/toast.js",
  "./js/icones.js",
  "./js/paginas/categorias.js",
  "./js/paginas/configuracoes.js",
  "./js/paginas/dashboard.js",
  "./js/paginas/lancamentos.js",
  "./js/paginas/relatorios.js",
  "./js/registrar-sw.js",
  "./js/util.js",
  "./manifest.webmanifest",
  "./vendor/chart.umd.min.js",
  "./vendor/sql-wasm.js",
  "./vendor/sql-wasm.wasm",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Rede primeiro (pega atualizações); sem internet, usa o que está guardado.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
  );
});
