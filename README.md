# SOSChuva

Sistema web **mobile first** de monitoramento do clima. Mostra a criticidade da chuva (escala do INMET), o volume previsto e a temperatura e, principalmente, avisa se você está numa **zona de risco de alagamento**.

**Acesse:** https://soschuva.vercel.app
**Protótipo (Figma):** https://www.figma.com/design/0OdzyjXSAHPMxJbs9DtoQb
**Vídeo de apresentação:** _(link do vídeo, até 10 min)_

Projeto A3 · Usabilidade, Desenvolvimento Web, Mobile e Jogos · Universidade São Judas Tadeu (Butantã)
Professor: Lucio Ferreira Santana

| Integrante | Papel |
|---|---|
| Bernardo Simonet Oliveira | Product Owner |
| André Marques Ferreira | Scrum Master |
| Maida Alejandra Chaparro Insaurralde | UX/UI, acessibilidade e testes |
| Pietro Augusto de Carvalho Martins | Front-end e mapa |
| Rafael Alves de Oliveira | APIs, dados e publicação |

## O problema

8,27 milhões de brasileiros vivem em áreas de risco de enchentes e deslizamentos (IBGE/Cemaden). Os apps de clima mostram milímetros de chuva, mas não dizem se **o seu local** está em risco. O SOSChuva cruza a previsão do tempo com a sua posição e com as áreas sujeitas a alagamento para responder: _"a chuva de hoje me coloca em risco onde eu estou?"_

## Como rodar

É um site estático (HTML, CSS e JavaScript puro com módulos ES, sem build e sem chave de API).

```bash
# na pasta do projeto
python3 -m http.server 8080
# abra http://localhost:8080
```

O GPS do navegador só funciona em `https` ou em `localhost`. A publicação é feita pela Vercel: cada `push` na branch `main` gera um deploy automático (sem comando de build).

## Telas

| # | Tela | Rota |
|---|---|---|
| 1 | Permissão de localização (consentimento LGPD) | `#/permissao` |
| 2 | Início: mapa com GPS ao vivo, zonas de alagamento, chuva ao redor e nível de risco | `#/inicio` |
| 3 | Previsão completa (Hoje, Amanhã, 7 dias) | `#/previsao` |
| 4 | O que fazer (199, 193, 192, SMS 40199; antes, durante e depois) | `#/o-que-fazer` |
| 5 | Buscar local (estado, cidade, bairro, endereço ou CEP) | `#/busca` |
| 6 | Alertas (avisos dentro do app, tipos, antecedência e histórico) | `#/alertas` |
| 7 | Acessibilidade e dados (texto, contraste, movimento, localização, LGPD, fontes) | `#/acessibilidade` |
| 8 | Sem sinal de GPS ou internet (mapa congelado e última previsão) | `#/inicio?simular=sem-sinal` |
| 9 | Tablet deitado e computador (mapa + painel lateral, a partir de 1024 px) | `#/inicio` |

Também fazem parte da tela 2: tela de carregamento, pop-up quando a localização está desligada, painel inferior arrastável (recolhido mostra temperatura, intensidade e "Chuva às 16h" / "Chove até 18h") e as **Próximas horas** como botões que mostram no mapa a chuva daquela hora. O mapa gira com dois dedos e a bússola volta ao norte. A camada **Vento** (botão de camadas) mostra partículas animadas correndo na direção do vento, no estilo do Windy; com "reduzir movimento" ligado, viram setas paradas. O painel e a tela de previsão mostram velocidade, direção e rajadas.

## Regra de risco

Janela das próximas 12 horas:

- **ALTO**: dentro ou perto (até 200 m) de uma zona de alagamento **e** chuva forte prevista (≥ 10 mm/h)
- **MÉDIO**: chuva forte fora de zona, **ou** zona de alagamento com chuva moderada (≥ 2,5 mm/h)
- **BAIXO**: demais casos (com mensagem própria quando a pessoa está numa zona)

Escala do INMET: fraca < 2,5 mm/h; moderada 2,5–10; forte 10–50; muito forte ≥ 50.

Quando a hora não chega a ter chuva, o rótulo vem da chance de chuva, para não mostrar "Sem chuva" ao lado de 50%: menos de 20% **Sem chuva**; 20–39% **Pouca chance**; 40–59% **Pode chover**; 60% ou mais **Chuva provável**. O painel recolhido mostra, nesse caso, "65% de chance às 21h".

A mancha azul de chuva no mapa segue a mesma regra: só aparece onde a previsão tem pelo menos 0,5 mm/h **e** 30% de chance; garoa ou chuva de baixa chance não pinta o mapa.

Uma hora só conta como "com chuva" (para "Chuva às 16h · 70%" e "Chove até 18h") quando a média ponderada dos modelos é de pelo menos 0,5 mm/h e a chance de chuva é de pelo menos 30%.

## Dados e APIs (todas públicas e gratuitas, sem chave)

| Fonte | Para quê |
|---|---|
| **Open-Meteo** (Forecast) | Previsão hora a hora e diária: chance de chuva, temperatura e vento (velocidade, direção e rajadas). A chuva e a temperatura de cada hora são a **média ponderada de 5 modelos**: melhor modelo da Open-Meteo para o ponto (ECMWF 9 km) 35%, ECMWF IFS 25%, ECMWF AIFS 20%, ICON 10% e JMA 10%. Os pesos vieram de uma comparação com a previsão do The Weather Channel (fonte do Google e da Samsung) em Cotia, em 02/12/2026: a combinação errou em média 0,5 °C, contra 1,1 °C da média simples dos 5 modelos anteriores (com GFS e GEM); a máxima e a mínima do dia saem dessas horas e a temperatura de agora é interpolada entre a hora atual e a próxima. Também a grade 9 × 9 (~18 km) da chuva e do vento ao redor no mapa |
| **MET Norway** (api.met.no) | Previsão reserva quando a Open-Meteo não responde |
| **OpenStreetMap via Overpass** | Rios e córregos (inclusive canalizados) num raio de 1,5 km; faixa de 80 m = zona de alagamento estimada |
| **OpenFreeMap** + **MapLibre GL** | Mapa base vetorial no estilo minimalista do protótipo (reserva: blocos do OpenStreetMap) |
| **Photon** (OpenStreetMap) | Busca de estados, cidades, bairros, ruas e endereços (do mais amplo para o mais detalhado) |
| **ViaCEP** | Busca por CEP |
| **Open-Meteo Geocoding** | Reserva da busca |
| **Geolocalização do navegador** | Posição do usuário, só com consentimento |

**Versão final prevista:** trocar a zona estimada pelas manchas oficiais de inundação e risco hidrológico do **GeoSampa** (Prefeitura de São Paulo).

## Alertas

Os avisos aparecem **dentro do próprio SOSChuva**: descem no topo da tela e o celular vibra. Com o app aberto, o risco é conferido de novo a cada 30 minutos. O usuário escolhe os tipos de aviso (risco alto, chuva forte chegando, risco médio) e a antecedência (30 min, 1 h ou 2 h). Com o app fechado os avisos não chegam; por isso o sistema indica o SMS da Defesa Civil (CEP para 40199).

## Usabilidade e acessibilidade

- **WCAG 2.1 AA** verificado com axe-core em todas as telas (0 violações); alvos de toque ≥ 44 px; fonte Atkinson Hyperlegible; foco visível; navegação por teclado
- Risco sempre escrito e com ícone, nunca só pela cor; opções de **tamanho do texto**, **alto contraste** e **reduzir movimento** (também respeita a preferência do sistema)
- Tema sempre claro para manter a leitura do mapa (chuva em azul, alagamento em vermelho)
- **Responsivo mobile first:** base para celular (uma coluna). Nas telas de conteúdo, a partir de 768 px a moldura acompanha a janela e os cartões se organizam em duas colunas (três na Previsão a partir de 1200 px); busca e política de privacidade ficam numa coluna centralizada, e os textos têm no máximo ~70 caracteres por linha para leitura confortável. A ordem do HTML não muda, então Tab e leitor de tela seguem a ordem visual. No mapa: tablet (600–1023 px) com mapa em tela cheia e conteúdo centralizado; computador (≥ 1024 px) com painel lateral de 420 px que começa logo abaixo da busca; o painel lateral pode ser recolhido pelo botão na borda (fica só a barra-resumo no canto, como no celular) e o app sempre abre com o painel aberto. Em qualquer tela, a tecla Esc volta para o mapa.
- **Ajuda (tutorial guiado):** no menu, "Ajuda · como usar o app" abre um passo a passo que escurece a tela e destaca cada parte (local, risco, mapa, camadas, resumo, próximas horas, recolher painel, centralizar, SOS e menu). São 10 passos no celular e 11 no computador; dá para voltar, pular, usar as setas do teclado e fechar com Esc

**Heurísticas de Nielsen atendidas:**

1. **Visibilidade do status do sistema:** bolinha e texto do GPS, horário da atualização, tela de carregamento, faixa "sem sinal"
2. **Correspondência com o mundo real:** "chuva forte", "Chuva às 16h", "Chove até 18h" em vez de só milímetros
3. **Controle e liberdade do usuário:** desligar a localização, apagar os dados, voltar ao GPS depois de buscar outro local
4. **Consistência e padrões:** mesma escala de cores e rótulos do INMET em todas as telas
5. **Prevenção de erros:** o botão só libera após o consentimento; busca de local quando o GPS falha
6. **Reconhecimento em vez de memorização:** legenda da chuva, rótulos no mapa, horas com intensidade escrita
7. **Estética e design minimalista:** mapa sem ícones comerciais, painel e aviso de risco recolhidos
8. **Ajudar a reconhecer e recuperar-se de erros:** mensagens de GPS negado, sem internet e previsão indisponível com a próxima ação
9. **Ajuda e documentação:** tela O que fazer e fontes dos dados

## Privacidade (LGPD)

A localização é usada no navegador para calcular o risco e não vai para servidores do SOSChuva. Ficam só no aparelho: preferências, a última previsão e a última posição aproximada (~100 m, para o modo sem sinal). Tudo pode ser apagado em **Acessibilidade e dados → Apagar meus dados**. Não há cadastro, nome ou e-mail.

## Demonstração (para a apresentação)

Em **Acessibilidade e dados**, toque 5 vezes no rodapé "SOSChuva · Projeto A3…" e ligue **Botão de demonstração**. No mapa aparece um botão que simula risco alto, médio e baixo, falta de sinal, o pop-up de localização e o aviso de risco. Os cenários simulados são marcados como "Simulação" e não entram no histórico.

## PWA

Manifesto + service worker: instala na tela inicial e abre sem internet (última previsão e O que fazer). Os arquivos do app vêm da rede quando há internet (sempre a versão mais nova) e do cache quando não há. Ao criar ou renomear arquivos, atualize a lista `ESSENCIAIS` e a `VERSAO` em `sw.js`.

## Estrutura

```
index.html  manifest.webmanifest  sw.js  vercel.json
css/style.css                      estilos (tokens iguais às variáveis do Figma)
js/app.js                          rotas (#/tela) e troca de telas animada
js/screens/*.js                    uma tela por arquivo
js/mapa.js  js/mapa-base.js        mapa MapLibre e estilo minimalista
js/camada-chuva.js  js/chuva-area.js   chuva ao redor (grade + desenho)
js/camada-vento.js                 partículas de vento no mapa
js/previsao.js  js/zonas.js  js/risco.js   previsão, zonas de alagamento e regra de risco
js/alertas.js  js/banner.js        avisos dentro do app
js/busca-local.js  js/localizacao.js  js/dados.js  js/store.js
js/simulacao.js  js/demo.js        cenários de demonstração
vendor/maplibre  fonts/  img/
```

## Limitações conhecidas

- As zonas de alagamento são **estimadas** a partir dos cursos d'água do OpenStreetMap; os dados oficiais do GeoSampa ficam para a versão final.
- A previsão do tempo pode errar. Em perigo, siga sempre a Defesa Civil (199).
- Os avisos só funcionam com o SOSChuva aberto; avisos com o app fechado exigiriam um servidor de notificações (Web Push).
- Alguns navegadores com "modo escuro forçado" podem escurecer o site mesmo com o tema claro declarado.

## Créditos e licenças

Mapas e dados © colaboradores do OpenStreetMap (ODbL) · OpenFreeMap · MapLibre GL JS (BSD-3) · Open-Meteo (CC BY 4.0) · MET Norway (CC BY 4.0) · Photon/komoot · ViaCEP · Fonte Atkinson Hyperlegible (SIL OFL 1.1)

### Publicar uma versão nova

Antes de cada publicação, rode `python3 ferramentas/versionar.py N` (N = número da versão seguinte). O script marca `?v=N` em todos os arquivos do app, atualiza `versao.txt`, `js/versao.js` e o cache do `sw.js`. Assim nenhum cache no caminho entrega arquivos antigos, e o app que estiver numa versão velha se atualiza sozinho ao abrir. A versão aparece no fim do menu.
