# Compatibilidade Cobre ID

`GET /health` continua respondendo `{"ok":true}`. Clientes podem consultar `GET /v1/hello` no mesmo endereço. Um Server anterior pode responder `404` ao hello e ainda atender às rotas já conhecidas pelo cliente.

| Recurso | Versão | Contrato |
| --- | --- | --- |
| `tvPairing` | 1 | A TV gera um desafio em `/v1/device/authorization`. Outro aparelho da conta aprova o código. A TV obtém a sessão em `/v1/device/token`, respeitando intervalo e expiração. |
| `desktopGrants` | 1 | O Desktop aprova um pedido do Mobile ou da TV. O cliente envia o token concedido no cabeçalho Authorization ao Desktop. |
| `desktopQueue` | 1 | A fila tem IDs inteiros da biblioteca do Desktop. Destino e origem precisam de acesso à mesma biblioteca. |
| `phoneQueue` | 2 | A fila tem IDs de faixa da biblioteca compartilhada pelo Mobile. Ambos precisam anunciar suporte à versão 2 e ter acesso à biblioteca. |

O hello anuncia os recursos do Server. A possibilidade de transferir uma fila depende das bibliotecas e permissões anunciadas pelos aparelhos em `/v1/connect/receiver`. O destino confirma a reprodução antes de a origem receber a ordem de pausa. Uma fila da biblioteca do celular exige suporte dos dois aparelhos. A fila da biblioteca do Desktop mantém o formato anterior.
