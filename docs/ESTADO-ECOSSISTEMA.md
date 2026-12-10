# Estado do ecossistema Cobre

Atualizado em 2026-12-10. As versões abaixo foram conferidas nas Releases do GitHub. Publicação não substitui validação em cada aparelho.

| Aplicativo | Versão publicada | Papel no ecossistema | Situação |
| --- | --- | --- | --- |
| [Cobre Desktop](https://github.com/bruncosta077-boop/Cobre/releases/tag/cobre-desktop-v3.44.1) | 3.44.1 estável | Biblioteca local, reprodução e origem direta do áudio; pode exibir e controlar aparelhos autorizados. | Release Windows publicada. CI de build e publicação passou. A busca de letras ganhou correspondência classificada por título, artista, álbum e duração. |
| [Cobre Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile/releases/tag/mobile-v0.81.0) | 0.81.0 estável | Player Android para bibliotecas do celular/Desktop e controle de aparelhos da conta. | APK e AAB disponíveis na Release. O changelog e STATUS.md registram as mudanças e validações específicas. |
| [Cobre Server](https://github.com/bruncosta077-boop/Cobre-Server/releases/tag/v1.18.0) | 1.18.0 estável | Cobre ID, autorização, presença, Connect e diagnóstico. | Release Windows publicada. Compatibilidade anuncia API e recursos em /v1/hello; mídia continua fora do Server. |
| [Cobre TV](https://github.com/bruncosta077-boop/Cobre-TV/releases/tag/v0.47.0-rc.1) | 0.47.0-rc.1 pré-lançamento | Player de TV com controle remoto, biblioteca do Desktop ou Mobile e telas visuais. | Release APK publicada; permanece RC. O APK oficial dessa release tem certificado diferente do APK instalado anteriormente na TV. A instalação local de conferência usou um build de depuração assinado com a chave já instalada; não é o mesmo binário da Release. Não desinstale para tentar contornar a diferença, pois isso pode apagar dados. |

## Como os aplicativos se conectam

- O Server autentica aparelhos, registra presença e coordena consentimento; não hospeda nem retransmite músicas.
- O Desktop ou Mobile fornece biblioteca e áudio diretamente ao player. Em acesso remoto, Tailscale é o caminho suportado documentado.
- As APIs anunciam versão e capacidades, e os clientes mantêm caminhos de compatibilidade para versões anteriores onde implementado. Confira COMPATIBILIDADE.md antes de atualizar versões em conjunto.
- QR e aprovação Cobre ID vinculam aparelhos. A conexão de mídia depende de o aparelho de origem estar acessível pela rede local ou VPN.

## Licenças e distribuição

Os quatro repositórios usam o mesmo aviso de código proprietário, conforme a decisão do projeto. Os componentes de terceiros mantêm suas próprias licenças; no caso da TV, a relação está em THIRD-PARTY-LICENSES.md. Os READMEs e changelogs apontam para os respectivos arquivos LICENSE.

As versões Mobile e TV são pré-lançamento apenas quando o sufixo rc, beta ou alpha aparece na release. Desktop 3.44.1, Mobile 0.81.0 e Server 1.18.0 não são marcados como pré-lançamento no GitHub. A TV 0.47.0-rc.1 segue como RC.

## Preservação de dados

- Atualize Desktop e Server por cima pelo instalador oficial, mantendo os dados do perfil do Windows.
- Mobile e TV só aceitam atualização por cima quando o APK tem o mesmo certificado da instalação atual.
- Antes de remover qualquer app Android, exporte/avalie os dados: desinstalar pode apagar configurações e conteúdo local.
- A chave antiga que assinava os APKs instalados na TV ainda não foi localizada. Até resolver a assinatura de distribuição, a instalação oficial 0.47.0-rc.1 pode não atualizar aquela instalação por cima.
