// Ícones SVG (traço), sempre decorativos: o texto ao lado diz o que é.
const svg = (tamanho, conteudo, extra = '') =>
  `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" ${extra}>${conteudo}</svg>`;

export const icones = {
  nuvem: (cor = '#2563EB', t = 28) =>
    svg(t, `<path d="M7 15a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 9 3.5 3.5 0 0 1 18 16H7z" fill="#FFFFFF" stroke="${cor}" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 19l-1 2M14 19l-1 2" stroke="${cor}" stroke-width="1.8" stroke-linecap="round"/>`),
  check: (cor = '#16A34A', t = 20) =>
    svg(t, `<path d="M20 6 9 17l-5-5" stroke="${cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`),
  navegar: (cor = '#FFFFFF', t = 20) =>
    svg(t, `<path d="M3 11 21 3l-8 18-2-8-8-2z" fill="${cor}" stroke="${cor}" stroke-width="1.5" stroke-linejoin="round"/>`),
  busca: (cor = '#1D4ED8', t = 18) =>
    svg(t, `<circle cx="11" cy="11" r="7" stroke="${cor}" stroke-width="2.2"/><path d="m20 20-4-4" stroke="${cor}" stroke-width="2.2" stroke-linecap="round"/>`),
  voltar: (cor = '#0B2545', t = 22) =>
    svg(t, `<path d="m15 18-6-6 6-6" stroke="${cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`),
  alerta: (cor = '#991B1B', t = 20) =>
    svg(t, `<path d="M12 3 2 20h20L12 3z" stroke="${cor}" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="${cor}" stroke-width="2.2" stroke-linecap="round"/>`),
  info: (cor = '#1D4ED8', t = 20) =>
    svg(t, `<circle cx="12" cy="12" r="9" stroke="${cor}" stroke-width="2.2"/><path d="M12 11v5M12 8h.01" stroke="${cor}" stroke-width="2.2" stroke-linecap="round"/>`),
};

export const ilustracaoPermissao = `
<svg width="168" height="132" viewBox="0 0 168 132" aria-hidden="true" focusable="false">
  <ellipse cx="84" cy="112" rx="70" ry="14" fill="#DBEAFE"/>
  <ellipse cx="84" cy="112" rx="40" ry="8" fill="#BFDBFE"/>
  <path d="M84 108s-30-26-30-48a30 30 0 0 1 60 0c0 22-30 48-30 48z" fill="#2563EB"/>
  <circle cx="84" cy="60" r="12" fill="#FFFFFF"/>
  <path d="M112 44a12 12 0 1 1 2.7-23.7A16.5 16.5 0 0 1 146 27a10.5 10.5 0 0 1-1.5 21H112z" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2"/>
  <path d="M120 54l-3 7M130 54l-3 7M140 54l-3 7" stroke="#5EA2EE" stroke-width="3" stroke-linecap="round"/>
</svg>`;
