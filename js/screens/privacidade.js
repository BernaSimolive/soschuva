// Política de Privacidade (LGPD) — linguagem simples
import { icones } from '../icones.js';

export function render(app) {
  app.innerHTML = `
  <div class="tela">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/permissao" data-voltar aria-label="Voltar">${icones.voltar()}</a>
      <div>
        <h1>Política de Privacidade</h1>
        <p class="subtitulo">Lei Geral de Proteção de Dados (LGPD)</p>
      </div>
    </header>
    <div class="conteudo conteudo--compacto">
      <article class="cartao texto-longo">
        <p>O SOSChuva é um projeto acadêmico da Universidade São Judas (Projeto A3). Esta página explica, de forma simples, o que fazemos com os seus dados.</p>
        <h2>Que dados usamos</h2>
        <ul>
          <li><strong>Sua localização</strong>, apenas enquanto o SOSChuva está aberto, para buscar a previsão do tempo e conferir se você está numa zona de risco.</li>
          <li><strong>Suas preferências</strong> (tamanho do texto, contraste, avisos), guardadas só neste aparelho.</li>
        </ul>
        <h2>O que não fazemos</h2>
        <ul>
          <li>Não pedimos nome, e-mail ou cadastro.</li>
          <li>Não guardamos sua localização em servidor e não a compartilhamos com ninguém.</li>
          <li>Neste aparelho ficam apenas a última previsão e a última posição aproximada (cerca de 100 m), para o SOSChuva funcionar sem sinal. Você pode apagar tudo na tela "Acessibilidade e dados".</li>
          <li>Não mostramos a localização de outras pessoas: o uso é individual.</li>
        </ul>
        <h2>Com quem o sistema conversa</h2>
        <p>Para buscar a previsão, o navegador envia as coordenadas aproximadas do ponto ao serviço Open-Meteo (ou, se ele estiver fora do ar, à MET Norway), que não identifica você. O mapa é carregado do OpenFreeMap/OpenStreetMap, os cursos d'água vêm da API Overpass (OpenStreetMap) e a busca usa Photon (OpenStreetMap) e ViaCEP, que recebem só o texto buscado. O texto que você digita na busca não fica salvo. Com o SOSChuva instalado e os avisos ativos, o aparelho guarda a posição aproximada (~100 m) para conferir o risco a cada ~30 minutos; ela é apagada em “Apagar meus dados”.</p>
        <h2>Seus direitos</h2>
        <p>Você pode negar ou desligar a localização a qualquer momento nas configurações do navegador e apagar tudo o que ficou salvo na tela "Acessibilidade e dados".</p>
        <p>Base legal: consentimento (art. 7º, I, da LGPD).</p>
      </article>
      <a class="botao botao--suave" href="#/permissao" data-voltar>Voltar</a>
    </div>
  </div>`;
}
