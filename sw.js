// Service worker do SOSChuva: funciona offline e entrega as notificações.
const VERSAO = 'soschuva-v5';
const ESSENCIAIS = [
  './',
  './css/style.css',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './img/icone-192.png',
  './img/icone-512.png',
  './img/icone-maskable-512.png',
  './img/icone.svg',
  './index.html',
  './js/alertas.js',
  './js/app.js',
  './js/busca-local.js',
  './js/camada-chuva.js',
  './js/chuva-area.js',
  './js/dados.js',
  './js/icones.js',
  './js/localizacao.js',
  './js/mapa-base.js',
  './js/previsao.js',
  './js/risco.js',
  './js/simulacao.js',
  './js/screens/acessibilidade.js',
  './js/screens/alertas.js',
  './js/screens/busca.js',
  './js/screens/inicio.js',
  './js/screens/o-que-fazer.js',
  './js/screens/permissao.js',
  './js/screens/previsao.js',
  './js/screens/privacidade.js',
  './js/store.js',
  './js/zonas.js',
  './manifest.webmanifest',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './vendor/maplibre/leaflet-maplibre-gl.js',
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

  // Arquivos do próprio SOSChuva: cache primeiro, atualiza em segundo plano
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((salvo) => {
    const daRede = fetch(req).then((resp) => {
      if (resp.ok) caches.open(VERSAO).then((c) => c.put(req, resp.clone()));
      return resp;
    }).catch(() => salvo || caches.match('./index.html'));
    return salvo || daRede;
  }));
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
