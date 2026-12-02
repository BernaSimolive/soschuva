// Vento no mapa: partículas animadas que correm na direção do vento (inspirado no Windy).
// Dados: grade de vento da Open-Meteo (a mesma da chuva ao redor). As partículas guardam
// a posição em lat/lon e são projetadas a cada quadro, então acompanham o mapa ao mover,
// dar zoom ou girar. Com "reduzir movimento", desenha setas paradas.

const VIDA_MAX = 70;           // quadros que uma partícula vive antes de renascer
const PX_POR_KMH = 0.055;      // velocidade na tela: 20 km/h ≈ 1,1 px por quadro

export function criarCamadaVento(mapa, container, { semMovimento = () => false } = {}) {
  const gl = mapa.nativo;
  const canvas = document.createElement('canvas');
  canvas.className = 'camada-vento';
  canvas.setAttribute('aria-hidden', 'true');
  gl.getCanvasContainer().after(canvas); // logo acima do mapa e abaixo dos marcadores
  const ctx = canvas.getContext('2d');
  let area = null, quadro = 0, ligado = false, rodando = null, particulas = [];
  let dpr = 1, largura = 0, altura = 0, movendo = false;

  function ajustarTamanho() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = container.clientWidth; altura = container.clientHeight;
    canvas.width = Math.round(largura * dpr); canvas.height = Math.round(altura * dpr);
    canvas.style.width = `${largura}px`; canvas.style.height = `${altura}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // vento (u, v em km/h) num ponto, por interpolação bilinear na grade; null fora da grade
  function ventoEm(lat, lon) {
    if (!area?.vento) return null;
    const meio = (area.lado - 1) / 2;
    let gi = (lat - area.centro.lat) / area.passo + meio;
    let gj = (lon - area.centro.lon) / area.passo + meio;
    // fora da grade usa o vento da borda mais próxima: o vento muda devagar no espaço, e assim
    // as partículas cobrem a tela toda, sem o "quadrado" com borda dura
    gi = Math.max(0, Math.min(area.lado - 1, gi)); gj = Math.max(0, Math.min(area.lado - 1, gj));
    const i0 = Math.floor(gi), j0 = Math.floor(gj);
    const i1 = Math.min(i0 + 1, area.lado - 1), j1 = Math.min(j0 + 1, area.lado - 1);
    const ti = gi - i0, tj = gj - j0;
    const g = area.vento[quadro];
    const at = (i, j) => g[i * area.lado + j];
    const mix = (k) => (at(i0, j0)[k] * (1 - tj) + at(i0, j1)[k] * tj) * (1 - ti) + (at(i1, j0)[k] * (1 - tj) + at(i1, j1)[k] * tj) * ti;
    return { u: mix('u'), v: mix('v') };
  }

  function nascer(p = {}) {
    const ponto = gl.unproject([Math.random() * largura, Math.random() * altura]);
    p.lat = ponto.lat; p.lon = ponto.lng; p.idade = Math.floor(Math.random() * VIDA_MAX);
    return p;
  }

  function quantas() { return Math.round(Math.min(1400, Math.max(250, (largura * altura) / 1100))); }

  // um passo: anda na direção do vento, medida na tela (já considera zoom e rotação)
  function passo(p, k = 1) {
    const w = ventoEm(p.lat, p.lon);
    if (!w || (p.idade += k) > VIDA_MAX) { nascer(p); p.idade = 0; return null; }
    const vel = Math.hypot(w.u, w.v);
    if (vel < 0.5) return null;
    const a = gl.project([p.lon, p.lat]);
    const d = 0.0005; // um passo pequeno em graus, na direção do vento
    const b = gl.project([p.lon + (w.u / vel) * d / Math.cos((p.lat * Math.PI) / 180), p.lat + (w.v / vel) * d]);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const px = vel * PX_POR_KMH * 2 * k; // k corrige telas de 90/120/144 Hz
    const x2 = a.x + (dx / len) * px, y2 = a.y + (dy / len) * px;
    const novo = gl.unproject([x2, y2]);
    p.lat = novo.lat; p.lon = novo.lng;
    return { x1: a.x, y1: a.y, x2, y2, vel };
  }

  function cor(vel, alfa) {
    // mais forte = mais escuro; tons de cinza-azulado para não competir com chuva (azul) e alagamento (vermelho)
    const t = Math.min(1, vel / 50);
    const r = Math.round(120 - 70 * t), g = Math.round(140 - 75 * t), b = Math.round(170 - 50 * t);
    return `rgba(${r},${g},${b},${alfa})`;
  }

  let ultimoTs = 0;
  function quadroAnimado(ts = 0) {
    if (!ligado) return;
    // mesma velocidade e mesmo rastro em qualquer taxa de atualização (60, 120, 144 Hz)
    const k = ultimoTs ? Math.min(2, Math.max(0.4, (ts - ultimoTs) / 16.7)) : 1;
    ultimoTs = ts;
    // apaga devagar o quadro anterior: forma o rastro
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = movendo ? 'rgba(0,0,0,0)' : `rgba(0,0,0,${Math.pow(0.86, k).toFixed(3)})`;
    ctx.fillRect(0, 0, largura, altura);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (const p of particulas) {
      const s = passo(p, k);
      if (!s) continue;
      ctx.strokeStyle = cor(s.vel, 0.55);
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
    rodando = requestAnimationFrame(quadroAnimado);
  }

  // movimento reduzido: setas paradas numa malha regular
  function desenharSetas() {
    ctx.clearRect(0, 0, largura, altura);
    const passoPx = 56;
    for (let y = passoPx / 2; y < altura; y += passoPx) {
      for (let x = passoPx / 2; x < largura; x += passoPx) {
        const c = gl.unproject([x, y]);
        const w = ventoEm(c.lat, c.lng);
        if (!w) continue;
        const vel = Math.hypot(w.u, w.v);
        if (vel < 1) continue;
        const b = gl.project([c.lng + (w.u / vel) * 0.0005 / Math.cos((c.lat * Math.PI) / 180), c.lat + (w.v / vel) * 0.0005]);
        const ang = Math.atan2(b.y - y, b.x - x);
        const L = 8 + Math.min(14, vel / 3);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = cor(vel, 0.8); ctx.fillStyle = cor(vel, 0.8); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(L / 2, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(L / 2 + 2, 0); ctx.lineTo(L / 2 - 4, -4); ctx.lineTo(L / 2 - 4, 4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  function iniciar() {
    parar();
    if (!ligado || !area?.vento) { ctx.clearRect(0, 0, largura, altura); return; }
    ajustarTamanho();
    if (semMovimento()) { desenharSetas(); return; }
    particulas = Array.from({ length: quantas() }, () => nascer());
    rodando = requestAnimationFrame(quadroAnimado);
  }
  function parar() { if (rodando) cancelAnimationFrame(rodando); rodando = null; ultimoTs = 0; }

  // enquanto o mapa se move, o rastro é limpo para não "borrar"
  const aoMoverInicio = () => { movendo = true; };
  const aoMoverFim = () => { movendo = false; if (ligado && semMovimento()) desenharSetas(); };
  gl.on('movestart', aoMoverInicio);
  gl.on('moveend', aoMoverFim);
  const aoRedimensionar = () => { if (ligado) iniciar(); };
  window.addEventListener('resize', aoRedimensionar);
  const aoVisibilidade = () => { if (document.hidden) parar(); else if (ligado) iniciar(); };
  document.addEventListener('visibilitychange', aoVisibilidade);

  return {
    definir(novaArea) { area = novaArea; if (ligado) iniciar(); },
    quadro(k) { quadro = k; if (ligado && semMovimento()) desenharSetas(); },
    ligar(v) { ligado = v; canvas.hidden = !v; iniciar(); },
    remover() {
      parar(); canvas.remove();
      gl.off('movestart', aoMoverInicio); gl.off('moveend', aoMoverFim);
      window.removeEventListener('resize', aoRedimensionar);
      document.removeEventListener('visibilitychange', aoVisibilidade);
    },
  };
}
