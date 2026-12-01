// Service worker do SOSChuva: funciona offline e entrega as notificações.
const VERSAO = 'soschuva-v10';
const ESSENCIAIS = [
  './',
  './css/style.css',
  './fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './img/apple-touch-icon.png',
  './img/icone-192.png',
  './img/icone-512.png',
  './img/icone-maskable-192.png',
  './img/icone-maskable-512.png',
  './img/icone.svg',
  './index.html',
  './js/alertas.js',
  './js/app.js',
  './js/busca-local.js',
  './js/camada-chuva.js',
  './js/chuva-area.js',
  './js/dados.js',
  './js/demo.js',
  './js/icones.js',
  './js/localizacao.js',
  './js/mapa-base.js',
  './js/mapa.js',
  './js/previsao.js',
  './js/risco.js',
  './js/screens/acessibilidade.js',
  './js/screens/alertas.js',
  './js/screens/busca.js',
  './js/screens/inicio.js',
  './js/screens/o-que-fazer.js',
  './js/screens/permissao.js',
  './js/screens/previsao.js',
  './js/screens/privacidade.js',
  './js/simulacao.js',
  './js/store.js',
  './js/zonas.js',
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
    nomes.filter((n) => n !== VERSAO && n !== CACHE_MAPA && n !== 'soschuva-config').map((n) => caches.delete(n)),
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
      const tempo = setTimeout(() => controle.abort(), 5000);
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

// ---------- Conferência do risco em segundo plano (app instalado) ----------
// O navegador acorda o service worker mais ou menos a cada 30 min (Periodic Background Sync).
// Usa a posição aproximada e a situação da zona que o app deixou guardadas no aparelho.
const CONFIG_SW = './__soschuva-config.json';
const FORTE = 10;

async function lerConfig() {
  const cache = await caches.open('soschuva-config');
  const r = await cache.match(CONFIG_SW);
  return r ? r.json() : null;
}
async function gravarConfig(cfg) {
  const cache = await caches.open('soschuva-config');
  await cache.put(CONFIG_SW, new Response(JSON.stringify(cfg), { headers: { 'Content-Type': 'application/json' } }));
}

async function conferirRisco() {
  const cfg = await lerConfig();
  if (!cfg || !cfg.pref) return;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${cfg.lat}&longitude=${cfg.lon}&hourly=precipitation&timezone=America%2FSao_Paulo&forecast_days=2`;
  const resp = await fetch(url);
  if (!resp.ok) return;
  const json = await resp.json();
  const agora = Date.now();
  const horas = json.hourly.time.map((t, i) => ({ t: new Date(t).getTime(), mm: json.hourly.precipitation[i] ?? 0 }))
    .filter((h) => h.t >= agora - 3600000 && h.t <= agora + 12 * 3600000);
  const fortes = horas.filter((h) => h.mm >= FORTE);
  if (!fortes.length) { cfg.ultimo = null; await gravarConfig(cfg); return; }
  const inicio = new Date(fortes[0].t);
  const hora = `${inicio.getHours()}h`;
  const naZona = cfg.zona === 'dentro' || cfg.zona === 'perto';
  const minutosAte = (fortes[0].t - agora) / 60000;
  let aviso = null;
  if (naZona && cfg.pref.alto) {
    aviso = { chave: `alto-${hora}`, titulo: 'Risco ALTO de alagamento', texto: `Chuva forte prevista a partir das ${hora} na sua zona de risco.`, destino: '#/o-que-fazer' };
  } else if (cfg.pref.forte && minutosAte <= (cfg.pref.antecedencia || 60)) {
    aviso = { chave: `forte-${hora}`, titulo: 'Chuva forte se aproximando', texto: `Chuva forte prevista a partir das ${hora} perto de você.`, destino: '#/previsao' };
  }
  if (!aviso || aviso.chave === cfg.ultimo) return;
  cfg.ultimo = aviso.chave;
  await gravarConfig(cfg);
  await self.registration.showNotification(aviso.titulo, {
    body: aviso.texto, icon: 'img/icone-192.png', badge: 'img/icone-192.png', tag: 'soschuva',
    vibrate: [220, 120, 220, 120, 400], data: { destino: aviso.destino },
  });
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'soschuva-risco') e.waitUntil(conferirRisco().catch(() => {}));
});
