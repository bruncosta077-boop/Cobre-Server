# Estado do ecossistema Cobre

Atualizado em 2026-12-25. As versões abaixo foram conferidas nas Releases do GitHub. Publicação não substitui validação em cada aparelho.

| Aplicativo | Versão publicada | Papel no ecossistema | Situação |
| --- | --- | --- | --- |
| [Cobre Desktop](https://github.com/bruncosta077-boop/Cobre/releases/tag/cobre-desktop-v3.45.0) | 3.45.0 estável | Biblioteca local, reprodução e origem direta do áudio; pode exibir e controlar aparelhos autorizados. | Importa e exporta playlists M3U8 e corrige a atualização de instalações descompactadas. A interface foi exercitada em Linux; no Windows, passaram a compilação e os testes do CI. |
| [Cobre Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile/releases/tag/mobile-v0.82.1) | 0.82.1 estável | Player Android para bibliotecas do celular/Desktop e controle de aparelhos da conta. | APK e AAB assinados disponíveis. Ordenação em pt-BR; CI passou em testes e verificações de assinatura. |
| [Cobre Server](https://github.com/bruncosta077-boop/Cobre-Server/releases/tag/v1.18.1) | 1.18.1 estável | Cobre ID, autorização, presença, Connect e diagnóstico. | Release Windows publicada. Aceita filas de até 1.000 faixas. Compatibilidade anuncia API e recursos em /v1/hello; mídia continua fora do Server. |
| [Cobre TV](https://github.com/bruncosta077-boop/Cobre-TV/releases/tag/v0.48.0-rc.1) | 0.48.0-rc.1 pré-lançamento | Player de TV com controle remoto, biblioteca do Desktop ou Mobile e telas visuais. | APK publicado após testes unitários, lint e compilação no CI. A Release é assinada com chave de depuração do CI e pode não atualizar por cima do app instalado na TV; não desinstale para preservar dados. Nenhuma instalação 0.48 foi feita no aparelho. |

## Como os aplicativos se conectam

- O Server autentica aparelhos, registra presença e coordena consentimento; não hospeda nem retransmite músicas.
- O Desktop ou Mobile fornece biblioteca e áudio diretamente ao player. Em acesso remoto, Tailscale é o caminho suportado documentado.
- As APIs anunciam versão e capacidades, e os clientes mantêm caminhos de compatibilidade para versões anteriores onde implementado. Confira COMPATIBILIDADE.md antes de atualizar versões em conjunto.
- QR e aprovação Cobre ID vinculam aparelhos. A conexão de mídia depende de o aparelho de origem estar acessível pela rede local ou VPN.

## Licenças e distribuição

Os quatro repositórios usam o mesmo aviso de código proprietário, conforme a decisão do projeto. Os componentes de terceiros mantêm suas próprias licenças; no caso da TV, a relação está em THIRD-PARTY-LICENSES.md. Os READMEs e changelogs apontam para os respectivos arquivos LICENSE.

As versões Mobile e TV são pré-lançamento apenas quando o sufixo rc, beta ou alpha aparece na release. Desktop 3.45.0, Mobile 0.82.1 e Server 1.18.1 não são marcados como pré-lançamento no GitHub. A TV 0.48.0-rc.1 segue como RC.

## Preservação de dados

- Atualize Desktop e Server por cima pelo instalador oficial, mantendo os dados do perfil do Windows.
- Mobile e TV só aceitam atualização por cima quando o APK tem o mesmo certificado da instalação atual.
- Antes de remover qualquer app Android, exporte/avalie os dados: desinstalar pode apagar configurações e conteúdo local.
- A chave antiga que assinava os APKs instalados na TV ainda não foi localizada. Até resolver a assinatura de distribuição, a instalação oficial 0.48.0-rc.1 pode não atualizar aquela instalação por cima.
