// Mapa do SOSChuva com MapLibre GL: vetorial, suave e pode ser girado com dois dedos.
// Girar o mapa não muda nenhuma lógica: GPS, zonas e chuva usam coordenadas (lat/lon).
import { obterEstilo, CORES } from './mapa-base.js?v=27';

const PNG_VAZIO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function circulo(lat, lon, raioM, lados = 48) {
  const pts = [];
  const dLat = raioM / 111320;
  const dLon = raioM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= lados; i++) {
    const a = (i / lados) * 2 * Math.PI;
    pts.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
}
const colecao = (features = []) => ({ type: 'FeatureCollection', features });

/** Largura (px) de uma faixa de `metros` em cada zoom, na latitude dada. */
function larguraEmMetros(metros, lat) {
  const mpp = (z) => (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** z; // MapLibre: blocos de 512 px
  return ['interpolate', ['exponential', 2], ['zoom'], 10, Math.max(2, metros / mpp(10)), 20, metros / mpp(20)];
}

function estiloInicial() {
  return { version: 8, sources: {}, layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': CORES.fundo } }] };
}

function marcadorDom(html, classe) {
  const caixa = document.createElement('div');
  caixa.className = 'marcador';
  caixa.innerHTML = `<div class="${classe}">${html}</div>`;
  return caixa;
}

export function criarMapa(elemento, { lat, lon, zoom }) {
  const gl = window.maplibregl;
  const mapa = new gl.Map({
    container: elemento,
    style: estiloInicial(),
    center: [lon, lat],
    zoom: zoom - 1, // MapLibre usa blocos de 512 px: zoom 15 aqui ≈ 16 no Leaflet
    attributionControl: false,
    pitchWithRotate: false,
    dragRotate: true,
    touchPitch: false,
    maxPitch: 0,
    fadeDuration: 0,
  });
  mapa.touchZoomRotate.enableRotation();
  mapa.keyboard.enable();
  const atribuicao = new gl.AttributionControl({ compact: false });
  mapa.addControl(atribuicao, 'bottom-right');

  let carregado = false;
  const pendentes = [];
  const quandoPronto = (fn) => (carregado ? fn() : pendentes.push(fn));

  let latRef = lat;
  // último estado das nossas camadas, para redesenhar depois que o fundo do mapa é trocado
  const ultimo = { zonas: colecao(), precisao: colecao(), chuva: null, chuvaVisivel: true };
  function aplicarUltimo() {
    mapa.getSource('zonas')?.setData(ultimo.zonas);
    mapa.getSource('precisao')?.setData(ultimo.precisao);
    if (mapa.getLayer('zonas-larga')) mapa.setPaintProperty('zonas-larga', 'line-width', larguraEmMetros(160, latRef));
    if (ultimo.chuva) mapa.getSource('chuva')?.updateImage(ultimo.chuva);
    if (mapa.getLayer('chuva')) mapa.setLayoutProperty('chuva', 'visibility', ultimo.chuva && ultimo.chuvaVisivel ? 'visible' : 'none');
  }
  function adicionarNossasCamadas() {
    if (!mapa.getSource('chuva')) {
      mapa.addSource('chuva', { type: 'image', url: PNG_VAZIO, coordinates: [[lon - 0.001, lat + 0.001], [lon + 0.001, lat + 0.001], [lon + 0.001, lat - 0.001], [lon - 0.001, lat - 0.001]] });
      mapa.addSource('zonas', { type: 'geojson', data: colecao() });
      mapa.addSource('precisao', { type: 'geojson', data: colecao() });
    }
    if (!mapa.getLayer('chuva')) {
      mapa.addLayer({ id: 'chuva', type: 'raster', source: 'chuva', paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
      mapa.addLayer({ id: 'precisao-fundo', type: 'fill', source: 'precisao', paint: { 'fill-color': '#3B82F6', 'fill-opacity': 0.12 } });
      mapa.addLayer({ id: 'precisao-borda', type: 'line', source: 'precisao', paint: { 'line-color': '#60A5FA', 'line-width': 1 } });
      mapa.addLayer({ id: 'zonas-larga', type: 'line', source: 'zonas', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#F87171', 'line-opacity': 0.22, 'line-width': larguraEmMetros(160, latRef) } });
      mapa.addLayer({ id: 'zonas-linha', type: 'line', source: 'zonas', paint: { 'line-color': '#EF4444', 'line-opacity': 0.75, 'line-width': 1.6, 'line-dasharray': [4, 3] } });
    }
  }

  let primeiraVez = true;
  mapa.on('style.load', () => {
    adicionarNossasCamadas();
    aplicarUltimo();
    if (!primeiraVez) return;
    primeiraVez = false;
    carregado = true;
    pendentes.splice(0).forEach((fn) => fn());
    // troca o fundo provisório pelo mapa minimalista; nossas camadas voltam no próximo 'style.load'
    obterEstilo().then(({ estilo, tipo }) => {
      if (!mapa.getStyle()) return;
      elemento.dataset.base = tipo;
      mapa.setStyle(estilo, { diff: false });
    });
  });

  // ---- marcadores (DOM) ----
  let mPosicao = null, mLocal = null, mUltima = null, mZona = null, mChuva = null;
  const dadosZonas = colecao();

  const api = {
    nativo: mapa,
    get girado() { return Math.abs(mapa.getBearing()) > 0.5; },
    setView(la, lo, z, { animar = true } = {}) {
      const opcoes = { center: [lo, la], zoom: z != null ? z - 1 : mapa.getZoom() };
      if (animar) mapa.easeTo({ ...opcoes, duration: 700 }); else mapa.jumpTo(opcoes);
    },
    getZoom: () => mapa.getZoom() + 1,
    getCentro: () => { const c = mapa.getCenter(); return { lat: c.lat, lon: c.lng }; },
    aoArrastar(fn) { mapa.on('dragstart', fn); },
    aoGirar(fn) { mapa.on('rotate', fn); },
    paraNorte() { mapa.easeTo({ bearing: 0, duration: 500 }); },
    redimensionar() { mapa.resize(); },
    remover() { mapa.remove(); },

    posicao(pos, ativo = true) {
      if (!pos) return;
      const cone = ativo && typeof pos.direcao === 'number' && !Number.isNaN(pos.direcao)
        ? `<span class="cone" style="transform:rotate(${pos.direcao}deg)"></span>` : '';
      const html = `${cone}<span class="ponto"></span>`;
      if (!mPosicao) {
        const el = marcadorDom(html, 'ponto-gps' + (ativo ? '' : ' ponto-gps--parado'));
        el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Você está aqui');
        mPosicao = new gl.Marker({ element: el, rotationAlignment: 'map' }).setLngLat([pos.lon, pos.lat]).addTo(mapa);
      } else {
        mPosicao.setLngLat([pos.lon, pos.lat]);
        const interno = mPosicao.getElement().firstChild;
        interno.className = 'ponto-gps' + (ativo ? '' : ' ponto-gps--parado');
        interno.innerHTML = html;
      }
      ultimo.precisao = colecao([circulo(pos.lat, pos.lon, pos.precisao || 30)]);
      quandoPronto(() => mapa.getSource('precisao')?.setData(ultimo.precisao));
    },

    local(local) {
      if (mLocal) { mLocal.remove(); mLocal = null; }
      if (!local) return;
      const el = marcadorDom('<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43S2 29 2 17a15 15 0 0 1 30 0c0 12-15 26-15 26z" fill="#2563EB" stroke="#fff" stroke-width="2.5"/><circle cx="17" cy="17" r="6" fill="#fff"/></svg>', 'pino-local');
      el.title = local.nome;
      mLocal = new gl.Marker({ element: el, anchor: 'bottom' }).setLngLat([local.lon, local.lat]).addTo(mapa);
    },

    ultimaPosicao(pos, texto) {
      if (mUltima) { mUltima.remove(); mUltima = null; }
      if (!pos) return;
      const el = marcadorDom(`<span class="bolinha" style="background:#94A3B8"></span>${texto}`, 'etiqueta-mapa etiqueta-mapa--ultima');
      mUltima = new gl.Marker({ element: el, anchor: 'top', offset: [0, 18] }).setLngLat([pos.lon, pos.lat]).addTo(mapa);
    },

    zonas(cursos, etiqueta) {
      dadosZonas.features = (cursos || []).map((c) => ({
        type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.pontos.map((p) => [p.lon, p.lat]) },
      }));
      if (cursos?.length) latRef = cursos[0].pontos[0].lat;
      ultimo.zonas = { ...dadosZonas };
      quandoPronto(aplicarUltimo);
      if (mZona) { mZona.remove(); mZona = null; }
      if (etiqueta) {
        const el = marcadorDom(etiqueta.html, 'etiqueta-mapa etiqueta-mapa--zona');
        mZona = new gl.Marker({ element: el, anchor: 'top-left' }).setLngLat([etiqueta.lon, etiqueta.lat]).addTo(mapa);
      }
    },

    chuva(url, limites) {
      if (!url || !limites) ultimo.chuva = null;
      else {
        const [[s, w], [n, e]] = limites;
        ultimo.chuva = { url, coordinates: [[w, n], [e, n], [e, s], [w, s]] };
      }
      quandoPronto(aplicarUltimo);
    },
    mostrarChuva(v) { ultimo.chuvaVisivel = v; quandoPronto(aplicarUltimo); },

    etiquetaChuva(ponto, html) {
      if (mChuva) { mChuva.remove(); mChuva = null; }
      if (!ponto) return;
      const el = marcadorDom(html, 'etiqueta-mapa etiqueta-mapa--chuva');
      mChuva = new gl.Marker({ element: el }).setLngLat([ponto.lon, ponto.lat]).addTo(mapa);
    },
  };
  return api;
}
