// Aviso animado dentro do SOSChuva (desce do topo como uma notificação do celular).
// Aparece junto com a notificação do sistema quando o app está aberto.
import { icones } from './icones.js?v=26';

let atual = null;

export function mostrarBanner({ titulo, texto, nivel = 'alto', destino = '#/inicio', duracao = 7000 }) {
  fecharBanner(true);
  const el = document.createElement('div');
  el.className = `banner-notificacao banner-notificacao--${nivel}`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <a class="banner-corpo" href="${destino}">
      <span class="banner-icone" aria-hidden="true">${icones.nuvem('#2563EB', 22)}</span>
      <span class="banner-textos">
        <span class="banner-app">SOSChuva · agora</span>
        <strong>${titulo}</strong>
        <span class="banner-texto">${texto}</span>
      </span>
    </a>
    <button type="button" class="banner-fechar" aria-label="Fechar aviso">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
    </button>
    <span class="banner-tempo" style="animation-duration:${duracao}ms"></span>`;
  document.body.appendChild(el);
  atual = el;
  el.querySelector('.banner-fechar').addEventListener('click', () => fecharBanner());
  el.querySelector('.banner-corpo').addEventListener('click', () => fecharBanner());
  // arrastar para cima fecha
  let y0 = null;
  el.addEventListener('pointerdown', (e) => { y0 = e.clientY; });
  el.addEventListener('pointermove', (e) => { if (y0 != null && e.clientY - y0 < 0) el.style.transform = `translate(-50%, ${e.clientY - y0}px)`; });
  el.addEventListener('pointerup', (e) => { if (y0 != null && y0 - e.clientY > 40) fecharBanner(); else el.style.transform = ''; y0 = null; });
  try { navigator.vibrate?.(nivel === 'alto' ? [220, 120, 220, 120, 400] : [200, 100, 200]); } catch { /* sem vibração */ }
  el._tempo = setTimeout(() => fecharBanner(), duracao);
  return el;
}

export function fecharBanner(imediato = false) {
  const el = atual;
  if (!el) return;
  atual = null;
  clearTimeout(el._tempo);
  if (imediato) { el.remove(); return; }
  el.classList.add('saindo');
  setTimeout(() => el.remove(), 320);
}
