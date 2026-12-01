// Área de chuva forte no mapa: consulta a Open-Meteo numa grade de pontos ao redor
// da pessoa (uma única chamada com várias coordenadas) e marca onde a previsão
// para as próximas 3 horas passa de 10 mm/h (chuva forte na escala do INMET).

const API = 'https://api.open-meteo.com/v1/forecast';
export const LIMITE_FORTE = 10;
const PASSO_GRAUS = 0.012; // ~1,3 km
const LADO = 5;            // grade 5 x 5 (~5 km)

export function montarGrade(lat, lon) {
  const pontos = [];
  const meio = Math.floor(LADO / 2);
  for (let i = 0; i < LADO; i++) {
    for (let j = 0; j < LADO; j++) {
      pontos.push({ lat: lat + (i - meio) * PASSO_GRAUS, lon: lon + (j - meio) * PASSO_GRAUS });
    }
  }
  return pontos;
}

/** Retorna os pontos da grade com o pico de chuva (mm/h) nas próximas 3 horas. */
export async function buscarAreaDeChuva(lat, lon, agora = new Date()) {
  const grade = montarGrade(lat, lon);
  const p = new URLSearchParams({
    latitude: grade.map((g) => g.lat.toFixed(4)).join(','),
    longitude: grade.map((g) => g.lon.toFixed(4)).join(','),
    hourly: 'precipitation',
    timezone: 'America/Sao_Paulo',
    forecast_days: '2',
  });
  const resp = await fetch(`${API}?${p}`);
  if (!resp.ok) throw new Error(`Open-Meteo respondeu ${resp.status}`);
  let json = await resp.json();
  if (!Array.isArray(json)) json = [json];
  const inicio = new Date(agora); inicio.setMinutes(0, 0, 0);
  const fim = new Date(inicio.getTime() + 3 * 3600000);
  return json.map((r, i) => {
    let pico = 0;
    r.hourly.time.forEach((t, k) => {
      const d = new Date(t);
      if (d >= inicio && d < fim) pico = Math.max(pico, r.hourly.precipitation[k] ?? 0);
    });
    return { ...grade[i], pico };
  });
}
