<div align="center">

  <img src="docs/images/cobre-server-mark.svg" alt="Símbolo do Cobre Server" width="128">

  <h1>Cobre Server</h1>
  <p>Identidade, autorização e presença para o ecossistema Cobre</p>
  <p><strong>Versão atual: 1.18.0</strong></p>
</div>

Desenvolvimento principal: Bruno C S Moraes · Contribuição ao projeto: [@dilucas00](https://github.com/dilucas00).

## Downloads e documentação

- [Baixar a release mais recente](https://github.com/bruncosta077-boop/Cobre-Server/releases/latest).
- [Histórico de versões](CHANGELOG.md).
- [Estado dos quatro aplicativos](docs/ESTADO-ECOSSISTEMA.md).
- [Arquitetura](docs/ARQUITETURA.md) · [Compatibilidade](docs/COMPATIBILIDADE.md) · [Roadmap](docs/ROADMAP.md).

O Server centraliza Cobre ID, dispositivos vinculados, consentimento, presença, Connect e diagnóstico. O Desktop ou Mobile entrega o áudio diretamente ao aparelho reprodutor; o Server não armazena nem retransmite mídia.

## Acesso remoto

Para usar fora de casa, instale e conecte o Tailscale nos dispositivos envolvidos. Use o endereço VPN mostrado pelo Tailscale nas configurações de conexão dos aplicativos. Não é necessário abrir portas no roteador.

## Compilar

Requer Node.js 22.13 ou posterior:

```powershell
npm install
npm test
npm run dist:win
```

## Licença

O código é proprietário e publicado para inspeção. Consulte [LICENSE](LICENSE) e o [inventário de licenças de terceiros](THIRD-PARTY-LICENSES.md); componentes mantêm os termos de seus autores.
