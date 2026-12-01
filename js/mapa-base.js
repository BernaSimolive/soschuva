// Mapa base no estilo minimalista do SOSChuva.
// Vetorial: OpenFreeMap (dados do OpenStreetMap, gratuito e sem chave) desenhado com MapLibre,
// recolorido para as cores do protótipo e sem ícones/pontos comerciais.
// Reserva: se o vetorial falhar, usa os blocos padrão do OpenStreetMap acinzentados.

const ESTILO = 'https://tiles.openfreemap.org/styles/positron';
const ATRIBUICAO = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://openfreemap.org">OpenFreeMap</a>';

export const CORES = {
  fundo: '#EEF2F7', quadras: '#E1E7EE', contorno: '#D6DEE7', ruas: '#FFFFFF',
  verde: '#DEEFE0', agua: '#CDE5F8', rotulos: '#52657A',
};

const ESCONDER = /poi|housenumber|aeroway|aerodrome|transit|railway|rail|boundary|mountain_peak|water_name|waterway_line_label|shield|highway-name-path|ferry/i;

/** Aplica as cores do SOSChuva a um estilo MapLibre (formato OpenMapTiles). */
export function estiloMinimalista(estilo) {
  estilo.layers = estilo.layers.filter((l) => l['source-layer'] !== 'poi' && !ESCONDER.test(l.id));
  for (const l of estilo.layers) {
    const camada = l['source-layer'] || '';
    l.paint = l.paint || {};
    if (l.type === 'background') l.paint['background-color'] = CORES.fundo;
    else if (l.type === 'fill') {
      if (camada === 'building') { l.paint['fill-color'] = CORES.quadras; l.paint['fill-outline-color'] = CORES.contorno; }
      else if (camada === 'water') l.paint['fill-color'] = CORES.agua;
      else if (camada === 'park' || camada === 'landcover') l.paint['fill-color'] = CORES.verde;
      else if (camada === 'landuse') l.paint['fill-color'] = CORES.fundo;
    } else if (l.type === 'line') {
      if (camada === 'transportation') l.paint['line-color'] = /casing|outline/i.test(l.id) ? CORES.contorno : CORES.ruas;
      else if (camada === 'waterway') l.paint['line-color'] = CORES.agua;
    } else if (l.type === 'symbol') {
      if (camada === 'transportation_name' || camada === 'place') {
        l.paint['text-color'] = CORES.rotulos;
        l.paint['text-halo-color'] = '#FFFFFF';
      } else {
        l.layout = { ...(l.layout || {}), visibility: 'none' };
      }
    }
  }
  return estilo;
}

function camadaReserva(L) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, className: 'camada-osm', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
}

/** Adiciona o mapa base ao mapa Leaflet. Retorna 'vetorial' ou 'reserva'. */
export async function adicionarMapaBase(L, mapa) {
  const temWebGL = (() => {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
  })();
  if (L.maplibreGL && window.maplibregl && temWebGL) {
    try {
      const resp = await fetch(ESTILO);
      if (!resp.ok) throw new Error(`estilo ${resp.status}`);
      const estilo = estiloMinimalista(await resp.json());
      L.maplibreGL({ style: estilo, attribution: ATRIBUICAO, pane: 'tilePane' }).addTo(mapa);
      return 'vetorial';
    } catch { /* segue para a reserva */ }
  }
  camadaReserva(L).addTo(mapa);
  return 'reserva';
}
