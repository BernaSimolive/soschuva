// Botão de demonstração do protótipo (para gravar o vídeo da apresentação).
// Fica escondido; aparece só se a opção secreta for ligada em Acessibilidade e dados.
import { ler } from './store.js';

export const demoAtivo = () => ler('demo-visivel', false) === true;

export function painelDemoHtml(cenarios) {
  const item = (href, texto, nota = '') => `<a class="demo-item" href="${href}">${texto}${nota ? `<small>${nota}</small>` : ''}</a>`;
  return `
    <div id="painel-demo" class="painel-demo" role="group" aria-label="Demonstração do protótipo" hidden>
      <span class="painel-titulo">Demonstração do protótipo</span>
      ${Object.entries(cenarios).map(([k, c]) => item(`#/inicio?simular=${k}`, `Simular ${c.rotulo.toLowerCase()}`, c.descricao)).join('')}
      ${item('#/inicio?simular=sem-sinal', 'Simular sem sinal', 'GPS e internet')}
      ${item('#/inicio?simular=sem-localizacao', 'Mostrar pop-up de localização', 'como se ela estivesse desligada')}
      <button type="button" class="demo-item" id="demo-notificacao">Enviar notificação de risco<small>chega na barra de notificações do celular</small></button>
      <p class="demo-status" id="demo-status" role="status"></p>
      ${item('#/inicio', 'Voltar ao normal', 'dados reais')}
    </div>`;
}
