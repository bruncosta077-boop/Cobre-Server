<div align="center">

  <img src="docs/images/cobre-server-mark.svg" alt="Símbolo do Cobre Server" width="128">

  <h1>Cobre Server</h1>
  <p>Identidade, autorização e presença para o ecossistema Cobre</p>
  <p><strong>Versão do código: 1.18.1</strong></p>
</div>

Desenvolvimento principal: Bruno C S Moraes · Contribuição ao projeto: [@dilucas00](https://github.com/dilucas00).

## Downloads e documentação

- [Baixar a release mais recente](https://github.com/bruncosta077-boop/Cobre-Server/releases/latest).
- [Histórico de versões](CHANGELOG.md).
- [Estado dos quatro aplicativos](docs/ESTADO-ECOSSISTEMA.md).
- [Arquitetura](docs/ARQUITETURA.md) · [Compatibilidade](docs/COMPATIBILIDADE.md) · [Roadmap](docs/ROADMAP.md).

O Server centraliza Cobre ID, dispositivos vinculados, consentimento, presença, Connect e diagnóstico. O Desktop ou Mobile entrega o áudio diretamente ao aparelho reprodutor; o Server não armazena nem retransmite mídia.

## O que mudou na 1.18.1

- **Memória:** com a janela fechada, o painel é liberado depois de dois minutos e o servidor continua ligado.
- **Filas grandes:** a transferência aceita até 1.000 faixas; antes, cerca de 240 já derrubavam a conexão.
- **Replay:** a noite de 31 de dezembro conta no ano certo.

A lista completa está no [histórico de versões](CHANGELOG.md), e o que vem depois, no [roadmap](docs/ROADMAP.md).

## Ecossistema Cobre

| Aplicativo | Papel |
| --- | --- |
| [Cobre Desktop](https://github.com/bruncosta077-boop/Cobre) | Biblioteca e reprodução no Windows; compartilha o áudio com aparelhos autorizados. |
| **Cobre Server** (este repositório) | Conta Cobre ID, autorização, presença e Connect. Não armazena nem retransmite áudio. |
| [Cobre Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile) | Player Android para as músicas do celular e do Desktop. |
| [Cobre TV](https://github.com/bruncosta077-boop/Cobre-TV) | Player para Android TV e Google TV. |

## Portas e dados

| Item | Padrão |
| --- | --- |
| API para os aparelhos | porta `8080` (`PORT`) |
| Painel administrativo | `127.0.0.1:8788`, só neste computador (`DASHBOARD_PORT`) |
| Banco e chave de assinatura | `%APPDATA%\Cobre Server\data` (`DATA_DIR`) |

A API aceita apenas a rede local e o Tailscale. Ela usa HTTP até que um certificado seja importado nas configurações; veja [SECURITY.md](SECURITY.md). Não compartilhe `secret.key` e mantenha o backup criptografado do painel em dia.

## Acesso remoto

Para usar fora de casa, instale e conecte o Tailscale nos dispositivos envolvidos. Use o endereço VPN mostrado pelo Tailscale nas configurações de conexão dos aplicativos. Não é necessário abrir portas no roteador.

## Compilar

Requer Node.js 22.13 ou posterior:

```powershell
npm ci
npm run app        # abre o aplicativo em modo de desenvolvimento
npm test
npm run dist:win   # gera o instalador e o ZIP em release/
```

`npm start` executa só a API e o painel, sem a janela, e guarda os dados em `data/` nesta pasta.

## Licença

O código é proprietário e publicado para inspeção. Consulte [LICENSE](LICENSE) e o [inventário de licenças de terceiros](THIRD-PARTY-LICENSES.md); componentes mantêm os termos de seus autores.
