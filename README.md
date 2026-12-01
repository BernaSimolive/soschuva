# SOSChuva

Sistema web **mobile first** que mostra a chuva prevista onde você está (criticidade pela escala do INMET, volume e temperatura) e, principalmente, avisa se você está numa **zona de risco de alagamento**.

Projeto A3 · Usabilidade, Desenvolvimento Web, Mobile e Jogos · Universidade São Judas Tadeu (Butantã)
Professor: Lucio Ferreira Santana

Equipe: André Marques Ferreira · Bernardo Simonet Oliveira · Maida Alejandra Chaparro Insaurralde · Pietro Augusto de Carvalho Martins · Rafael Alves de Oliveira

## Como rodar

É um site estático (HTML, CSS e JavaScript puro, sem build).

```bash
# na pasta do projeto
python3 -m http.server 8080
# abra http://localhost:8080
```

O GPS do navegador só funciona em `https` ou em `localhost`. Para publicar, basta enviar a pasta para a Vercel ou a Netlify (sem comando de build).

## Telas

| # | Tela | Rota |
|---|---|---|
| 1 | Permissão de localização (consentimento LGPD) | `#/permissao` |
| 2 | Início com mapa, GPS ao vivo, zonas de alagamento, área de chuva e risco | `#/inicio` |
| 3 | Previsão completa (Hoje, Amanhã, 7 dias) | `#/previsao` |
| 4 | O que fazer (199, 193, 192, SMS 40199, antes/durante/depois) | `#/o-que-fazer` |
| 5 | Buscar local (bairro, cidade ou CEP) | `#/busca` |
| 6 | Alertas e notificações | `#/alertas` |
| 7 | Acessibilidade e dados (texto, contraste, movimento, LGPD) | `#/acessibilidade` |
| 8 | Sem sinal de GPS ou internet (estado da tela 2) | `#/inicio?simular=sem-sinal` |
| 9 | Tablet e desktop (mapa + painel lateral, ≥ 1024 px) | `#/inicio` |

## Regra de risco

- **ALTO**: dentro ou perto (até 200 m) de uma zona de alagamento **e** chuva forte prevista (≥ 10 mm/h) nas próximas 12 h
- **MÉDIO**: chuva forte prevista fora de zona, **ou** zona de alagamento com chuva moderada (≥ 2,5 mm/h)
- **BAIXO**: demais casos

## Dados e APIs (todas gratuitas, sem chave)

- **Open-Meteo**: previsão hora a hora e diária; geocodificação da busca
- **MET Norway** (api.met.no): previsão reserva quando a Open-Meteo falha
- **Chuva ao redor (estilo Windy)**: grade 9 x 9 da Open-Meteo (~18 km), hora a hora nas próximas 12 h, desenhada como mancha suave em tons de azul; as horas do painel são botões que mostram a chuva daquela hora no mapa
- **Mapa**: MapLibre GL com OpenFreeMap (vetorial, gira com dois dedos; bússola volta ao norte)
- **Busca**: Photon (OpenStreetMap): estados e cidades primeiro, depois bairros, ruas e números; CEP pela ViaCEP
- **Alertas**: com o app aberto confere a cada 30 min; instalado, usa Periodic Background Sync (~30 min, o celular decide) no service worker
- **Demonstração**: toque 5 vezes no rodapé de Acessibilidade e dados para liberar o botão de demonstração no mapa
- **OpenStreetMap / Overpass**: córregos e rios (inclusive canalizados) num raio de 1,5 km; faixa de 80 m = zona de alagamento
- **OpenFreeMap + OpenStreetMap**: mapa base vetorial (MapLibre GL dentro do Leaflet), recolorido no estilo minimalista
- **ViaCEP**: busca por CEP
- **INMET**: escala de intensidade (fraca < 2,5; moderada 2,5–10; forte 10–50; muito forte > 50 mm/h)
- Versão final prevista: manchas de inundação oficiais do **GeoSampa**

## Usabilidade e acessibilidade

- WCAG 2.1 AA verificado com axe-core em todas as telas (0 violações); alvos de toque ≥ 44 px; fonte Atkinson Hyperlegible
- Risco sempre escrito, nunca só pela cor; tamanho do texto, alto contraste e reduzir movimento
- Heurísticas de Nielsen: visibilidade do status (bolinha do GPS, horário da atualização, faixa "sem sinal"), prevenção de erros (botão só libera após o consentimento), controle e liberdade (desligar localização, apagar dados, voltar ao GPS), reconhecimento em vez de memorização (cores e rótulos da escala INMET), ajuda e documentação (O que fazer, fontes dos dados), ajudar a recuperar-se de erros (mensagens de GPS negado e sem internet com a próxima ação)

## PWA

Manifesto + service worker: instala na tela inicial, abre sem internet (última previsão e O que fazer) e mostra as notificações. Ao mudar arquivos, atualize a lista `ESSENCIAIS` e a `VERSAO` em `sw.js`.

## Estrutura

```
index.html  manifest.webmanifest  sw.js
css/style.css
js/app.js (rotas)  js/screens/*.js (uma tela por arquivo)
js/previsao.js  js/zonas.js  js/risco.js  js/chuva-area.js  js/alertas.js  js/busca-local.js  js/localizacao.js  js/dados.js  js/store.js
vendor/leaflet  fonts/  img/
```
