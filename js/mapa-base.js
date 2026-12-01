// Mapa base no estilo minimalista do SOSChuva.
// Vetorial: OpenFreeMap (dados do OpenStreetMap, gratuito e sem chave) desenhado com MapLibre,
// recolorido para as cores do protótipo e sem ícones/pontos comerciais.
// Reserva: se o vetorial falhar, usa os blocos padrão do OpenStreetMap acinzentados.
// O mapa em si é desenhado pelo MapLibre GL (permite girar com dois dedos).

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

/** Estilo reserva: blocos do OpenStreetMap acinzentados (quando o vetorial não carrega). */
export function estiloReserva() {
  return {
    version: 8,
    sources: {
      osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
    },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': CORES.fundo } },
      { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.85, 'raster-contrast': -0.15, 'raster-brightness-min': 0.12, 'raster-hue-rotate': 0 } },
    ],
  };
}

/** Estilo do mapa base: vetorial minimalista (OpenFreeMap) ou a reserva. */
export async function obterEstilo() {
  try {
    const controle = new AbortController();
    const t = setTimeout(() => controle.abort(), 8000);
    const resp = await fetch(ESTILO, { signal: controle.signal });
    clearTimeout(t);
    if (!resp.ok) throw new Error(`estilo ${resp.status}`);
    const estilo = estiloMinimalista(await resp.json());
    for (const fonte of Object.values(estilo.sources)) if (fonte.type === 'vector') fonte.attribution = ATRIBUICAO;
    return { estilo, tipo: 'vetorial' };
  } catch {
    return { estilo: estiloReserva(), tipo: 'reserva' };
  }
}
