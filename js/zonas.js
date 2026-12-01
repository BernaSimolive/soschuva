// Zonas de risco de alagamento.
// Versão atual: faixas ao longo de córregos e rios (inclusive canalizados) mapeados no
// OpenStreetMap, carregados pela API Overpass. Áreas próximas a cursos d'água são as
// primeiras a alagar (mesma ideia do modelo HAND usado em estudos de inundação).
// Versão final prevista: manchas de inundação oficiais do GeoSampa (Prefeitura de SP).

const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const RAIO_ZONA_M = 80;   // dentro da zona de alagamento
export const RAIO_PERTO_M = 200; // perto da zona
const RAIO_BUSCA_M = 1500;

const cache = new Map();

// ---- geometria simples (projeção local em metros; precisa o bastante em 2 km) ----
const R = 6371000;
function paraMetros(lat0, p) {
  const rad = Math.PI / 180;
  return { x: (p.lon - 0) * rad * R * Math.cos(lat0 * rad), y: p.lat * rad * R };
}
function distanciaPontoSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const comp2 = dx * dx + dy * dy;
  let t = comp2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / comp2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * dx, cy = a.y + t * dy;
  return Math.hypot(p.x - cx, p.y - cy);
}

/** Menor distância (m) do ponto até qualquer curso d'água. Retorna {metros, nome}. */
export function distanciaAteZona(ponto, cursos) {
  let melhor = { metros: Infinity, nome: null };
  const p = paraMetros(ponto.lat, ponto);
  for (const curso of cursos) {
    const pts = curso.pontos.map((q) => paraMetros(ponto.lat, q));
    for (let i = 1; i < pts.length; i++) {
      const d = distanciaPontoSegmento(p, pts[i - 1], pts[i]);
      if (d < melhor.metros) melhor = { metros: d, nome: curso.nome };
    }
  }
  return melhor;
}

/** Situação do ponto em relação às zonas: 'dentro', 'perto' ou 'fora'. */
export function situacaoNaZona(ponto, cursos) {
  const { metros, nome } = distanciaAteZona(ponto, cursos);
  const situacao = metros <= RAIO_ZONA_M ? 'dentro' : metros <= RAIO_PERTO_M ? 'perto' : 'fora';
  return { situacao, metros, nome };
}

/** Carrega os cursos d'água num raio de 1,5 km. Cache por área (~1 km). */
export async function carregarZonas(lat, lon) {
  const chave = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (cache.has(chave)) return cache.get(chave);
  const consulta = `[out:json][timeout:20];
    (way["waterway"~"^(river|stream|canal|drain)$"](around:${RAIO_BUSCA_M},${lat},${lon}););
    out geom;`;
  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), 20000);
  try {
    const resp = await fetch(OVERPASS, {
      method: 'POST',
      body: 'data=' + encodeURIComponent(consulta),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: controle.signal,
    });
    if (!resp.ok) throw new Error(`Overpass respondeu ${resp.status}`);
    const json = await resp.json();
    const cursos = (json.elements || [])
      .filter((e) => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length > 1)
      .map((e) => ({
        nome: e.tags?.name || 'Córrego',
        canalizado: e.tags?.tunnel === 'culvert' || e.tags?.tunnel === 'yes' || e.tags?.layer < 0,
        pontos: e.geometry.map((g) => ({ lat: g.lat, lon: g.lon })),
      }));
    cache.set(chave, cursos);
    return cursos;
  } finally {
    clearTimeout(tempo);
  }
}
