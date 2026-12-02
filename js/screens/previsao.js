// Tela 3 — Previsão completa (Hoje / Amanhã / 7 dias)
import { icones } from '../icones.js?v=28';
import { obterContexto, ligarAbas } from '../dados.js?v=28';
import { classificarChuva, classificarPeriodo, formatarMm, formatarHora, formatarHorario, classificarVento, direcaoDoVento } from '../previsao.js?v=28';

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const coresRisco = { alto: ['aviso--alto', '#991B1B'], medio: ['aviso--medio', '#92400E'], baixo: ['aviso--baixo', '#166534'] };
const ESCALA_MAX = 20; // mm/h no topo do gráfico
const ALTURA_UTIL = 86; // % da altura (sobra espaço para o número em cima da barra)
const mm = (v) => formatarMm(v).replace(',0 ', ' ');

function horasDoDia(previsao, dia, agora) {
  const alvo = dia.toDateString();
  return previsao.horas.filter((h) => h.data.toDateString() === alvo && h.data >= new Date(agora.getTime() - 3600000));
}

function maxChance(horas) {
  const v = horas.map((h) => h.chance).filter((c) => c != null);
  return v.length ? Math.max(...v) : null;
}

export function render(app, { estado }) {
  app.innerHTML = `
  <div class="tela tela--previsao">
    <header class="cabecalho">
      <a class="botao-redondo" href="#/inicio" data-voltar aria-label="Voltar para o mapa">${icones.voltar()}</a>
      <div>
        <h1>Previsão completa</h1>
        <p class="subtitulo"><span class="bolinha" id="p-bolinha"></span> <span id="p-status">Carregando…</span></p>
      </div>
    </header>
    <div class="abas-externas">
      <div class="abas" role="tablist" aria-label="Período da previsão">
        <button type="button" role="tab" id="aba-hoje" data-aba="hoje" aria-controls="painel-prev" aria-selected="true">Hoje</button>
        <button type="button" role="tab" id="aba-amanha" data-aba="amanha" aria-controls="painel-prev" aria-selected="false" tabindex="-1">Amanhã</button>
        <button type="button" role="tab" id="aba-semana" data-aba="semana" aria-controls="painel-prev" aria-selected="false" tabindex="-1">7 dias</button>
      </div>
    </div>
    <div class="conteudo conteudo--compacto" id="painel-prev" role="tabpanel" aria-live="polite">
      <div class="aviso aviso--info">${icones.info()}<span><strong>Carregando a previsão…</strong>Isso leva só alguns segundos.</span></div>
    </div>
  </div>`;

  const painel = app.querySelector('#painel-prev');
  let ctx = null;
  let abaAtual = 'hoje';

  function bannerRisco() {
    const r = ctx.risco;
    if (!r || r.nivel === 'baixo') return '';
    const [classe, cor] = coresRisco[r.nivel];
    return `<a class="aviso ${classe} aviso--link" href="#/o-que-fazer">${icones.alerta(cor)}
      <span><strong>${r.titulo}</strong>${r.mensagem} Veja o que fazer.</span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 18 6-6-6-6" stroke="${cor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
  }

  function blocoResumo(rotulo, valor, nota, nivel = '') {
    return `<div class="bloco bloco--branco" ${nivel ? `data-nivel="${nivel}"` : ''}><span class="rotulo">${rotulo}</span><strong class="valor ${nivel ? 'valor--menor' : ''}">${valor}</strong><span class="nota">${nota}</span></div>`;
  }

  function secaoChances() {
    const agora = new Date();
    const p = ctx.previsao;
    const em = (h) => p.horas.filter((x) => x.data >= agora && x.data < new Date(agora.getTime() + h * 3600000));
    const semana = p.dias.map((d) => d.chance).filter((c) => c != null);
    const itens = [['24 h', maxChance(em(24))], ['48 h', maxChance(em(48))], ['7 dias', semana.length ? Math.max(...semana) : null]];
    if (itens.every(([, c]) => c == null)) return ''; // fonte reserva não informa chance
    return `<section class="cartao" aria-labelledby="t-chance"><h2 id="t-chance" class="titulo-secao">Chance de chuva</h2>
      <div class="chances">${itens.map(([l, c]) => `
        <div class="chance"><span class="chance-rotulo"><span>${l}</span><strong>${c ?? '–'}%</strong></span>
        <span class="trilho" aria-hidden="true"><span style="width:${c ?? 0}%"></span></span></div>`).join('')}</div></section>`;
  }

  function secaoGrafico(horas) {
    const pico = horas.reduce((a, h) => (h.mm > a.mm ? h : a), horas[0]);
    const descricao = pico && pico.mm > 0 ? `Pico de ${mm(pico.mm)} por hora às ${formatarHora(pico.data)}.` : 'Sem chuva prevista nesse período.';
    return `<section class="cartao" aria-labelledby="t-grafico">
      <span class="titulo-linha"><h2 id="t-grafico" class="titulo-secao">Chuva por hora</h2><span class="nota">mm/h</span></span>
      <figure class="grafico" role="img" aria-label="Gráfico de chuva por hora. ${descricao}">
        <div class="barras" style="grid-template-columns:repeat(${horas.length},minmax(0,1fr))">
          <span class="guia" style="bottom:${(10 / ESCALA_MAX) * ALTURA_UTIL}%"><span>forte · 10</span></span>
          <span class="guia guia--fraca" style="bottom:${(2.5 / ESCALA_MAX) * ALTURA_UTIL}%"><span>moderada · 2,5</span></span>
          ${horas.map((h) => {
            const c = classificarChuva(h.mm, h.chance);
            const alt = h.mm > 0 ? Math.max(4, (Math.min(h.mm, ESCALA_MAX) / ESCALA_MAX) * ALTURA_UTIL) : 1.5;
            return `<div class="barra-col"><span class="barra-valor">${h.mm > 0 ? String(Math.round(h.mm * 10) / 10).replace('.', ',') : ''}</span><span class="barra" data-nivel="${c.nivel}" style="height:${alt}%"></span></div>`;
          }).join('')}
        </div>
      </figure>
      <div class="eixo" aria-hidden="true" style="grid-template-columns:repeat(${horas.length},minmax(0,1fr))">${horas.map((h) => `<span>${formatarHora(h.data)}</span>`).join('')}</div>
    </section>`;
  }

  function secaoTabela(horas) {
    return `<section class="cartao cartao--tabela" aria-labelledby="t-tabela">
      <h2 id="t-tabela" class="visualmente-oculto">Hora a hora</h2>
      <table class="tabela">
        <thead><tr><th scope="col">Hora</th><th scope="col">Temp.</th><th scope="col">Chance</th><th scope="col">Volume</th><th scope="col">Intensidade</th></tr></thead>
        <tbody>${horas.map((h) => {
          const c = classificarChuva(h.mm, h.chance);
          return `<tr><th scope="row">${formatarHora(h.data)}</th><td>${Math.round(h.temp)}°</td><td class="azul">${h.chance != null ? `${h.chance}%` : '–'}</td><td><strong>${mm(h.mm)}</strong></td><td><span class="selo" data-nivel="${c.nivel}">${c.rotulo}</span></td></tr>`;
        }).join('')}</tbody>
      </table></section>`;
  }

  function secaoSemana() {
    const p = ctx.previsao;
    const hoje = new Date().toDateString();
    return `<section class="cartao cartao--tabela" aria-labelledby="t-semana">
      <h2 id="t-semana" class="visualmente-oculto">Próximos 7 dias</h2>
      <ul class="lista-dias">${p.dias.map((d) => {
        const doDia = p.horas.filter((h) => h.data.toDateString() === d.data.toDateString());
        const c = doDia.length ? classificarPeriodo(doDia) : classificarChuva(d.mm, d.chance);
        const nome = d.data.toDateString() === hoje ? 'Hoje' : DIAS[d.data.getDay()];
        const data = `${String(d.data.getDate()).padStart(2, '0')}/${String(d.data.getMonth() + 1).padStart(2, '0')}`;
        return `<li class="dia"><span class="dia-nome"><strong>${nome}</strong><span>${data}</span></span>
          <span class="dia-meio"><span class="selo" data-nivel="${c.nivel}">${c.rotulo}</span>${d.chance != null ? `<span class="nota">chance ${d.chance}%</span>` : ''}</span>
          <strong class="dia-mm">${mm(d.mm)}</strong>
          <span class="dia-temp"><strong>${Math.round(d.max)}°</strong> <span>${Math.round(d.min)}°</span></span></li>`;
      }).join('')}</ul></section>`;
  }

  const legenda = `<section class="cartao" aria-labelledby="t-escala"><h2 id="t-escala" class="titulo-secao">Como lemos a chuva (escala INMET)</h2>
    <ul class="legenda">
      <li><span class="cor" data-nivel="fraca"></span><span><strong>Fraca</strong> até 2,5 mm/h</span></li>
      <li><span class="cor" data-nivel="moderada"></span><span><strong>Moderada</strong> 2,5 a 10</span></li>
      <li><span class="cor" data-nivel="forte"></span><span><strong>Forte</strong> 10 a 50</span></li>
      <li><span class="cor" data-nivel="muito-forte"></span><span><strong>Muito forte</strong> acima de 50</span></li>
    </ul></section>
    <p class="rodape-fontes" id="p-fontes">Previsão: Open-Meteo · Intensidade: INMET · Zonas de risco: OpenStreetMap (GeoSampa na versão final)</p>`;

  function desenhar() {
    if (!ctx?.previsao) return;
    const p = ctx.previsao;
    const agora = new Date();
    let html = bannerRisco();
    if (abaAtual === 'semana') {
      const total = p.dias.reduce((s, d) => s + d.mm, 0);
      const cls = classificarPeriodo(p.horas.filter((h) => h.data >= agora));
      const picoSemana = cls.porChance ? 0 : (cls.hora?.mm ?? 0);
      html += `<div class="resumo">${blocoResumo('Temperatura', `${Math.round(Math.max(...p.dias.map((d) => d.max)))}°`, `mín ${Math.round(Math.min(...p.dias.map((d) => d.min)))}° na semana`)}
        ${blocoResumo('Volume', mm(total), 'em 7 dias')}${blocoResumo('Pico', cls.rotulo, picoSemana > 0 ? `até ${mm(picoSemana)}/h` : (cls.porChance && cls.hora ? `chance máx. ${cls.hora.chance}%` : 'sem chuva'), cls.nivel)}</div>`;
      html += secaoChances() + secaoSemana();
    } else {
      const dia = new Date(agora);
      if (abaAtual === 'amanha') dia.setDate(dia.getDate() + 1);
      let horas = horasDoDia(p, dia, abaAtual === 'hoje' ? agora : new Date(0));
      if (abaAtual === 'hoje' && horas.length < 6) horas = p.horas.filter((h) => h.data >= new Date(agora.getTime() - 3600000)).slice(0, 12);
      if (abaAtual === 'amanha') horas = horas.filter((_, i) => i % 2 === 0); // de 2 em 2 horas
      horas = horas.slice(0, 12);
      const total = horas.reduce((s, h) => s + h.mm, 0);
      const cls = classificarPeriodo(horas);
      const pico = cls.hora || horas[0];
      const diaPrev = p.dias.find((d) => d.data.toDateString() === dia.toDateString()) || p.dias[0];
      html += `<div class="resumo">${blocoResumo('Temperatura', `${Math.round(abaAtual === 'hoje' ? p.atual.temp : diaPrev.max)}°`, `máx ${Math.round(diaPrev.max)}° · mín ${Math.round(diaPrev.min)}°`)}
        ${blocoResumo('Volume', mm(total), abaAtual === 'hoje' ? 'até o fim do dia' : 'previsto amanhã')}
        ${blocoResumo('Pico', cls.rotulo, cls.porChance ? (cls.nivel === 'sem' ? 'chance baixa' : `${pico.chance}% às ${formatarHora(pico.data)}`) : (pico.mm > 0 ? `às ${formatarHora(pico.data)} · ${mm(pico.mm)}/h` : 'sem chuva'), cls.nivel)}</div>`;
      html += secaoVento(horas, abaAtual === 'hoje' ? p.atual : null) + secaoChances() + secaoGrafico(horas) + secaoTabela(horas);
    }
    painel.innerHTML = html + legenda;
    const fontes = painel.querySelector('#p-fontes');
    if (fontes) {
      fontes.textContent = p.consenso
        ? `Chuva${p.consensoTemp ? ' e temperatura' : ''}: média ponderada de ${p.consenso} modelos (ECMWF, ECMWF 9 km, ECMWF AIFS, ICON e JMA) via Open-Meteo · Chance de chuva: Open-Meteo · Intensidade: INMET · Zonas: OpenStreetMap`
        : `Previsão: ${p.fonte || 'Open-Meteo'} · Intensidade: INMET · Zonas de risco: OpenStreetMap (GeoSampa na versão final)`;
    }
    painel.setAttribute('aria-labelledby', `aba-${abaAtual}`);
  }

  // Vento do período: agora (na aba Hoje) e a rajada mais forte
  function secaoVento(horas, atual) {
    const comVento = horas.filter((h) => h.vento != null);
    if (!comVento.length && atual?.vento == null) return '';
    const base = atual?.vento != null ? atual : comVento[0];
    const maior = comVento.reduce((a, h) => ((h.rajada ?? h.vento) > (a.rajada ?? a.vento) ? h : a), comVento[0] || base);
    const cls = classificarVento(base.vento);
    const km = (v) => `${Math.round(v)} km/h`;
    return `<section class="cartao vento-cartao" aria-labelledby="t-vento">
      <h2 id="t-vento" class="titulo-secao">Vento</h2>
      <p><strong>${cls.rotulo} · ${km(base.vento)} ${direcaoDoVento(base.direcao)}</strong>${atual ? ' agora' : ' no início do dia'}</p>
      ${maior ? `<p class="nota">Rajadas de até <strong>${km(maior.rajada ?? maior.vento)}</strong> por volta das ${formatarHora(maior.data)}</p>` : ''}
    </section>`;
  }

  const selecionar = ligarAbas(app.querySelector('.abas'), (aba) => { abaAtual = aba; desenhar(); });

  obterContexto(estado).then((c) => {
    ctx = c;
    const st = app.querySelector('#p-status'), bo = app.querySelector('#p-bolinha');
    if (!c.previsao) {
      st.textContent = 'Sem previsão';
      bo.style.background = '#94A3B8';
      painel.innerHTML = `<div class="aviso aviso--medio">${icones.alerta('#92400E')}<span><strong>Não foi possível carregar a previsão</strong>${c.erro?.mensagem || ''}
        <a class="link-acao" href="#/busca">Buscar um bairro</a></span></div>`;
      return;
    }
    const hora = formatarHorario(new Date(c.previsao.recebidoEm));
    st.textContent = c.origem === 'salva' ? `Previsão salva às ${hora} · sem conexão` : c.previsao.simulada ? 'Simulação para demonstração' : `${estado.local?.nome || 'Sua localização'} · atualizado às ${hora}`;
    bo.style.background = c.origem === 'salva' ? '#D97706' : 'var(--verde-ok)';
    selecionar('hoje');
  });
}
