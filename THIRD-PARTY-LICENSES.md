# Licenças de terceiros — Cobre Server

O código do Cobre é proprietário; consulte [LICENSE](LICENSE). O serviço de identidade e presença usa APIs nativas do Node.js. Electron e electron-builder são usados para empacotar o aplicativo Windows.

## Componentes diretos

| Componente | Versão declarada | Uso | Licença indicada |
| --- | --- | --- | --- |
| Electron | faixa 45.x | Janela desktop e runtime do painel | MIT, com avisos próprios para Chromium e demais componentes incluídos |
| electron-builder | faixa 26.x | Ferramenta de empacotamento | MIT |

Não há dependências npm de runtime declaradas no package.json; o serviço usa módulos nativos do Node.js. O pacote-lock.json fixa o conjunto de ferramentas e dependências transitivas. Na revisão da versão 1.18.0, os metadados do lockfile indicavam MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BlueOak-1.0.0, Python-2.0, 0BSD e licenças alternativas WTFPL/MIT/ISC.

Os metadados de package-lock.json são uma trilha de auditoria e não substituem os avisos e textos upstream que acompanham componentes distribuídos pelo Electron ou pelas ferramentas de build. Ao atualizar dependências, confira o grafo novo e preserve os avisos exigidos por cada licença. Este documento não concede licença sobre o código do Cobre.
