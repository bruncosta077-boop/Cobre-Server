# Estado do ecossistema Cobre

Atualizado em 2026-12-25. A tabela separa a versão do código da última Release publicada no GitHub, conferida nessa data. Publicação não substitui validação em cada aparelho.

| Aplicativo | Código | Última Release | Papel no ecossistema | Situação |
| --- | --- | --- | --- | --- |
| [Cobre Desktop](https://github.com/bruncosta077-boop/Cobre/releases) | 3.47.0 | 3.47.0 | Biblioteca local, reprodução e origem direta do áudio; pode exibir e controlar aparelhos autorizados. | Temporizador, controles de mídia do Windows, volume igual entre as músicas, fila do Last.fm, pasta acompanhada, letras, metadados, playlists M3U8 e menor uso de memória. A interface foi exercitada em Linux; no Windows, a verificação é a do CI. |
| [Cobre Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile/releases) | 0.83.0 | 0.83.0 | Player Android para bibliotecas do celular/Desktop e controle de aparelhos da conta. | Android Auto, widget, temporizador, playlists M3U8, letras das tags e do Desktop, ordenação em pt-BR e memória devolvida em segundo plano. Conferida em Android 14 emulado, não em aparelho físico. |
| [Cobre Server](https://github.com/bruncosta077-boop/Cobre-Server/releases) | 1.18.1 | 1.18.1 | Cobre ID, autorização, presença, Connect e diagnóstico. | Filas de até 1.000 faixas e painel liberado da memória. A mídia continua fora do Server. |
| [Cobre TV](https://github.com/bruncosta077-boop/Cobre-TV/releases/tag/v0.48.0-rc.1) | 0.48.0-rc.1 | 0.48.0-rc.1 | Player de TV com controle remoto, biblioteca do Desktop ou Mobile e telas visuais. | APK publicado após testes unitários, lint e compilação no CI. A Release é assinada com chave de depuração do CI e pode não atualizar por cima do app instalado na TV; não desinstale para preservar dados. Nenhuma instalação 0.48 foi feita no aparelho. |

## Como os aplicativos se conectam

- O Server autentica aparelhos, registra presença e coordena consentimento; não hospeda nem retransmite músicas.
- O Desktop ou Mobile fornece biblioteca e áudio diretamente ao player. Em acesso remoto, Tailscale é o caminho suportado documentado.
- As APIs anunciam versão e capacidades, e os clientes mantêm caminhos de compatibilidade para versões anteriores onde implementado. Confira COMPATIBILIDADE.md antes de atualizar versões em conjunto.
- QR e aprovação Cobre ID vinculam aparelhos. A conexão de mídia depende de o aparelho de origem estar acessível pela rede local ou VPN.

## Licenças e distribuição

Os quatro repositórios usam o mesmo aviso de código proprietário, conforme a decisão do projeto. Os componentes de terceiros mantêm suas próprias licenças; no caso da TV, a relação está em THIRD-PARTY-LICENSES.md. Os READMEs e changelogs apontam para os respectivos arquivos LICENSE.

Uma versão é pré-lançamento apenas quando o sufixo rc, beta ou alpha aparece na release. As versões atuais de Desktop, Mobile e Server são estáveis; a TV 0.48.0-rc.1 segue como RC.

## Preservação de dados

- Atualize Desktop e Server por cima pelo instalador oficial, mantendo os dados do perfil do Windows.
- Mobile e TV só aceitam atualização por cima quando o APK tem o mesmo certificado da instalação atual.
- Antes de remover qualquer app Android, exporte/avalie os dados: desinstalar pode apagar configurações e conteúdo local.
- A chave antiga que assinava os APKs instalados na TV ainda não foi localizada. Até resolver a assinatura de distribuição, a instalação oficial 0.48.0-rc.1 pode não atualizar aquela instalação por cima.
