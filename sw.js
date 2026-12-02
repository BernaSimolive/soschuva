// Service worker do SOSChuva: funciona offline e entrega as notificações.
const VERSAO = 'soschuva-v28';
const ESSENCIAIS = [
  './',
  './css/style.css?v=28',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './img/apple-touch-icon.png',
  './img/icone-192.png',
  './img/icone-512.png',
  './img/icone-maskable-192.png',
  './img/icone-maskable-512.png',
  './img/icone.svg',
  './js/banner.js?v=28',
  './index.html',
  './js/alertas.js?v=28',
  './js/app.js?v=28',
  './js/busca-local.js?v=28',
  './js/camada-chuva.js?v=28',
  './js/camada-vento.js?v=28',
  './js/chuva-area.js?v=28',
  './js/dados.js?v=28',
  './js/demo.js?v=28',
  './js/tutorial.js?v=28',
  './js/versao.js?v=28',
  './js/icones.js?v=28',
  './js/localizacao.js?v=28',
  './js/mapa-base.js?v=28',
  './js/mapa.js?v=28',
  './js/previsao.js?v=28',
  './js/risco.js?v=28',
  './js/screens/acessibilidade.js?v=28',
  './js/screens/alertas.js?v=28',
  './js/screens/busca.js?v=28',
  './js/screens/inicio.js?v=28',
  './js/screens/o-que-fazer.js?v=28',
  './js/screens/permissao.js?v=28',
  './js/screens/previsao.js?v=28',
  './js/screens/privacidade.js?v=28',
  './js/simulacao.js?v=28',
  './js/store.js?v=28',
  './js/zonas.js?v=28',
  './manifest.webmanifest',
  './vendor/maplibre/maplibre-gl.css',
  './vendor/maplibre/maplibre-gl.js',
];
const CACHE_MAPA = 'soschuva-mapa';
const LIMITE_BLOCOS_MAPA = 400;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((nomes) => Promise.all(
    nomes.filter((n) => n !== VERSAO && n !== CACHE_MAPA).map((n) => caches.delete(n)),
  )).then(() => self.clients.claim()));
});

async function limitarCache(nome, maximo) {
  const cache = await caches.open(nome);
  const chaves = await cache.keys();
  for (let i = 0; i < chaves.length - maximo; i++) await cache.delete(chaves[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Blocos do mapa: usa o que já foi visto (o mapa continua aparecendo sem internet)
  if (url.hostname === 'tiles.openfreemap.org' || url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open(CACHE_MAPA).then(async (cache) => {
      const salvo = await cache.match(req);
      if (salvo) return salvo;
      try {
        const resp = await fetch(req);
        if (resp.ok || resp.type === 'opaque') { cache.put(req, resp.clone()); limitarCache(CACHE_MAPA, LIMITE_BLOCOS_MAPA); }
        return resp;
      } catch { return new Response('', { status: 504 }); }
    }));
    return;
  }

  // APIs (previsão, zonas, busca): sempre da rede; o app guarda a última previsão por conta própria
  if (url.origin !== self.location.origin) return;

  // Arquivos do próprio SOSChuva: rede primeiro (sempre a versão nova); sem internet, usa o cache
  e.respondWith((async () => {
    try {
      const controle = new AbortController();
      const tempo = setTimeout(() => controle.abort(), 12000);
      const resp = await fetch(req, { signal: controle.signal, cache: 'no-cache' });
      clearTimeout(tempo);
      if (resp.ok) { const copia = resp.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
      return resp;
    } catch {
      return (await caches.match(req, { ignoreSearch: true })) || (await caches.match('./index.html')) || Response.error();
    }
  })());
});

// Toque na notificação abre o SOSChuva na tela certa
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = e.notification.data?.destino || '#/inicio';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
    for (const j of janelas) { j.navigate(new URL(destino, self.registration.scope).href); return j.focus(); }
    return self.clients.openWindow(new URL(destino, self.registration.scope).href);
  }));
});
