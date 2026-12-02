// Tela 1 — Permissão de localização (consentimento LGPD)
import { icones, ilustracaoPermissao } from '../icones.js?v=27';
import { gravar } from '../store.js?v=27';
import { pedirPosicao } from '../localizacao.js?v=27';

export function render(app, { estado, irPara }) {
  app.innerHTML = `
  <div class="tela tela--ceu tela--permissao">
    <header class="cabecalho-topo">
      <span class="marca">${icones.nuvem()}SOSChuva</span>
      <span class="passo">Passo 1 de 2</span>
    </header>

    <div class="conteudo">
      <div style="align-self:center">${ilustracaoPermissao}</div>

      <div style="display:flex;flex-direction:column;gap:8px">
        <h1 class="titulo-grande">Saiba se a chuva coloca você em risco onde você está</h1>
        <p class="texto-corpo">Com a sua localização, o SOSChuva mostra a chuva prevista no seu ponto exato e avisa se você está numa zona de risco de alagamento.</p>
      </div>

      <section class="cartao--vidro" aria-labelledby="como-usamos">
        <h2 id="como-usamos" style="font-size:1rem">Como usamos a sua localização</h2>
        <ul class="lista-check">
          <li>${icones.check()}<span>Só no seu navegador, para calcular a previsão e o risco</span></li>
          <li>${icones.check()}<span>Não guardamos nem compartilhamos com ninguém</span></li>
          <li>${icones.check()}<span>Você pode desligar a qualquer momento nas configurações do navegador</span></li>
        </ul>
      </section>

      <label class="consentimento">
        <input type="checkbox" id="aceite" aria-describedby="dica-aceite">
        <span>Li e concordo com o uso da minha localização, conforme a <a href="#/privacidade">Política de Privacidade (LGPD)</a></span>
      </label>

      <div id="erro-gps" role="alert"></div>
    </div>

    <div class="acoes">
      <button type="button" class="botao" id="permitir" aria-disabled="true">
        ${icones.navegar('currentColor')}<span>Permitir localização</span>
      </button>
      <p class="dica" id="dica-aceite">Marque a caixa acima para continuar</p>
      <a class="botao botao--secundario" href="#/busca">${icones.busca()}<span>Prefiro buscar meu bairro</span></a>
    </div>
  </div>`;

  const aceite = app.querySelector('#aceite');
  const botao = app.querySelector('#permitir');
  const dica = app.querySelector('#dica-aceite');
  const caixaErro = app.querySelector('#erro-gps');

  function atualizarBotao() {
    const ok = aceite.checked;
    botao.setAttribute('aria-disabled', String(!ok));
    botao.classList.toggle('botao--primario', ok);
    dica.hidden = ok;
  }
  aceite.addEventListener('change', atualizarBotao);
  atualizarBotao();

  botao.addEventListener('click', async () => {
    if (!aceite.checked) {
      dica.hidden = false;
      aceite.focus();
      return;
    }
    caixaErro.innerHTML = '';
    botao.classList.add('botao--carregando');
    botao.querySelector('span').textContent = 'Buscando sua posição…';
    try {
      estado.posicao = await pedirPosicao();
      gravar('consentimento', true);
      irPara('inicio');
    } catch (erro) {
      botao.classList.remove('botao--carregando');
      botao.querySelector('span').textContent = 'Tentar de novo';
      caixaErro.innerHTML = `
        <div class="aviso aviso--medio">
          ${icones.alerta('#92400E')}
          <span><strong>Não foi possível usar o GPS</strong>${erro.mensagem}</span>
        </div>`;
    }
  });
}
