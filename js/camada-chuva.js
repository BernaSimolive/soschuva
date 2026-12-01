// Desenha a chuva da grade como uma mancha suave (inspirado na visualização do Windy),
// em tons de azul (vermelho fica reservado para as zonas de alagamento).

const RESOLUCAO = 160; // pixels do desenho; o navegador ainda suaviza ao ampliar

// mm/h → cor. Escala em tons de azul, do mais claro (fraca) ao anil (muito forte).
const ESCALA = [
  [0.1, [190, 225, 255, 0]],
  [0.4, [170, 214, 255, 0.32]],
  [1.2, [125, 186, 250, 0.46]],
  [2.5, [80, 150, 242, 0.56]],
  [6, [45, 110, 235, 0.64]],
  [10, [30, 78, 216, 0.72]],
  [25, [60, 52, 196, 0.78]],
  [50, [98, 36, 200, 0.84]],
];

export function corDaChuva(mm) {
  if (mm <= ESCALA[0][0]) return [0, 0, 0, 0];
  for (let i = 1; i < ESCALA.length; i++) {
    const [v1, c1] = ESCALA[i];
    if (mm <= v1) {
      const [v0, c0] = ESCALA[i - 1];
      const t = (Math.log(mm) - Math.log(v0)) / (Math.log(v1) - Math.log(v0));
      return c0.map((c, k) => c + (c1[k] - c) * t);
    }
  }
  return ESCALA[ESCALA.length - 1][1];
}

/** Gradiente CSS da legenda (mesmas cores do mapa). */
export const GRADIENTE_LEGENDA = `linear-gradient(90deg, ${ESCALA.slice(1).map(([, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, c[3] + 0.25)})`).join(', ')})`;

export function criarCamadaChuva(L, mapa) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RESOLUCAO;
  const ctx = canvas.getContext('2d');
  const imagem = ctx.createImageData(RESOLUCAO, RESOLUCAO);
  let overlay = null;
  let area = null;
  if (!mapa.getPane('chuva')) mapa.createPane('chuva').style.zIndex = 350; // abaixo das zonas de alagamento

  function limites(a) {
    const meia = (a.passo * (a.lado - 1)) / 2;
    return L.latLngBounds([a.centro.lat - meia, a.centro.lon - meia], [a.centro.lat + meia, a.centro.lon + meia]);
  }

  function valor(a, k, gi, gj) { // interpolação bilinear na grade
    const i0 = Math.floor(gi), j0 = Math.floor(gj);
    const i1 = Math.min(i0 + 1, a.lado - 1), j1 = Math.min(j0 + 1, a.lado - 1);
    const ti = gi - i0, tj = gj - j0;
    const v = a.valores[k];
    const at = (i, j) => v[i * a.lado + j];
    return (at(i0, j0) * (1 - tj) + at(i0, j1) * tj) * (1 - ti) + (at(i1, j0) * (1 - tj) + at(i1, j1) * tj) * ti;
  }

  function desenhar(k) {
    if (!area) return;
    const d = imagem.data;
    const max = area.lado - 1;
    for (let y = 0; y < RESOLUCAO; y++) {
      const gi = max * (1 - y / (RESOLUCAO - 1)); // linha 0 do desenho = norte
      for (let x = 0; x < RESOLUCAO; x++) {
        const gj = max * (x / (RESOLUCAO - 1));
        const [r, g, b, a] = corDaChuva(valor(area, k, gi, gj));
        // esmaece perto da borda para não aparecer um "quadrado"
        const bx = Math.min(x, RESOLUCAO - 1 - x) / (RESOLUCAO * 0.18);
        const by = Math.min(y, RESOLUCAO - 1 - y) / (RESOLUCAO * 0.18);
        const borda = Math.min(1, bx, by);
        const o = (y * RESOLUCAO + x) * 4;
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.round(a * 0.8 * 255 * borda * borda);
      }
    }
    ctx.putImageData(imagem, 0, 0);
    const url = canvas.toDataURL();
    if (!overlay) {
      overlay = L.imageOverlay(url, limites(area), { className: 'camada-chuva', interactive: false, pane: 'chuva' }).addTo(mapa);
    } else {
      overlay.setUrl(url);
      overlay.setBounds(limites(area));
    }
  }

  return {
    definir(novaArea) { area = novaArea; },
    desenhar,
    remover() { if (overlay) { overlay.remove(); overlay = null; } },
    get area() { return area; },
  };
}
