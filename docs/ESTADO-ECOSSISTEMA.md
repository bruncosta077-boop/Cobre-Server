# Estado do ecossistema Cobre

Atualizado em 2026-11-29. As versões publicadas e as verificações locais ficam identificadas separadamente; build verde não substitui teste de uso real.

| Aplicativo | Versão desta publicação | Papel na integração | Estado |
| --- | --- | --- | --- |
| [Cobre Desktop](https://github.com/bruncosta077-boop/Cobre/releases) | 3.19.4 | Biblioteca e origem do áudio; mostra a faixa atual dos outros aparelhos conectados. | 28 testes; instalador, ZIP portátil e pacotes de atualização Windows compilados. |
| [Cobre Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile/releases) | 0.48.2-rc.1 | Reproduz o stream diretamente do Desktop e publica a faixa atual no Cobre ID. | 27 testes, lint e APK compilados; versão RC. |
| [Cobre Server](https://github.com/bruncosta077-boop/Cobre-Server/releases) | 1.5.2 | Cobre ID, autorização e presença; guarda metadados limitados da faixa e não retransmite mídia. | 39 testes; instalador e ZIP Windows compilados. |
| [Cobre TV](https://github.com/bruncosta077-boop/Cobre-TV/releases) | 0.15.0-rc.1 | Reproduz diretamente do Desktop e compartilha faixa/estado de reprodução. | 28 testes, lint e APK compilados; instalação física após publicação a pedido do usuário. |

## Limites conhecidos desta etapa

- A presença “tocando agora” é compartilhada entre dispositivos da mesma conta e some quando o dispositivo fica offline. Isso não implementa ainda os comandos remotos para controlar Mobile/TV pelo Desktop.
- O Server coordena autorização/presença e não transporta áudio. O stream segue direto entre Desktop e aparelho reprodutor.
- Mobile e TV seguem como pré-lançamentos. Os APKs publicados nesta etapa são artefatos debug/RC; verificar compatibilidade de assinatura antes de substituir versões assinadas de outro canal.
- Desktop e Server têm instaladores Windows; os logs de build informam que não há certificado de assinatura configurado neste ambiente.

## Preservação de dados

- Atualize Desktop e Server por cima usando os instaladores oficiais e mantenha as pastas de dados em `%APPDATA%`.
- Mobile e TV preservam dados ao instalar por cima apenas quando a assinatura do APK é compatível com a instalada. Uma troca de chave pode exigir remover o app e apagar os dados locais.
- O Server não armazena áudio nem caminho local de arquivos. O campo `nowPlaying` contém somente título, artista, álbum, estado, posição e duração dentro dos limites da API.
