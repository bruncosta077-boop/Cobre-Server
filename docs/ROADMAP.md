# Roadmap do Cobre Server

As versões publicadas hoje estão em [Estado do ecossistema](ESTADO-ECOSSISTEMA.md).

## Feito na 1.18.1

- Painel liberado da memória dois minutos depois de fechar a janela: de 213 MB para 158 MB, medido em Linux.
- Filas de até 1.000 faixas e Coleção Cobre ID grande no mesmo envio.
- Replay pelo ano do relógio do computador.
- Mensagem correta quando dois cadastros usam o mesmo email ao mesmo tempo.

O que mudou nos outros aplicativos: [Desktop](https://github.com/bruncosta077-boop/Cobre/blob/main/ROADMAP.md) · [Mobile](https://github.com/bruncosta077-boop/Cobre-Mobile/blob/main/ROADMAP.md) · [TV](https://github.com/bruncosta077-boop/Cobre-TV/blob/main/ROADMAP.md).

### A decidir

- Aceitar por alguns segundos a repetição do token de renovação quando o Wi-Fi cai no meio da resposta. Evita um novo login, mas afrouxa um pouco a proteção contra token copiado.

## Ponto de partida deste roadmap (histórico)

- **Server 1.2.0 estável:** identidade Cobre ID, sessões, presença, pareamento, pedidos e revogação por Desktop; diagnóstico filtra telemetria recente Mobile/TV.
- **Desktop 3.13.0:** anuncia presença local por mDNS quando o acesso remoto e o Cobre ID estão ativos. O anúncio não contém credenciais; os clientes ainda precisam de concessão e aprovação.
- **Mobile 0.17.0 pré-release assinada:** renova concessão do Desktop perto do vencimento e recupera uma leitura do catálogo após 401; também envia idade da amostra de stream.
- **TV 0.5.0 em desenvolvimento:** build/lint e CI passam; biblioteca, reprodução direta, descoberta local, autorização Cobre ID, presença e medição agregada. APK somente debug, sem validação física.
- O painel do Server mostra métricas de áudio recentes do Mobile/TV somente enquanto aparelho e amostra estão ativos.

## Prioridades

1. **Validar em aparelhos reais:** conferir descoberta mDNS, aprovação/revogação, heartbeat, catálogo, capas e reprodução/seek em celular e Google TV. Registrar dispositivo, versão, rede e resultado sem expor dados pessoais.
2. **Confirmar telemetria sem falsos estados:** verificar que Mobile/TV aparecem online somente com heartbeat recente e que velocidade/latência expiram sem reprodução recente.
3. **Validar recuperação e dados:** testar exportação/restauração criptografada do Server em instância descartável e confirmar update do Desktop, Mobile e Server por cima preservando preferências.
4. **Reduzir dependência de HTTP local:** documentar TLS com certificado confiável para os endereços usados pelos aparelhos; testar login e renovação com validação padrão dos certificados.
5. **Aprimorar o ecossistema por contrato:** manter versões de protocolo compatíveis e definir uma especificação compartilhada antes de acrescentar rotas ou formatos novos.

## Itens futuros registrados

- Perfil Cobre ID: mostrar qual conta está conectada e permitir editar somente os campos que a API vier a suportar.
- Acesso fora de casa: documentar VPN (por exemplo Tailscale/WireGuard) antes de considerar relay próprio. O Server não deve receber nem retransmitir música.
- Assinatura digital do executável Windows.

## Princípios e critérios de pronto

- O Cobre Desktop continua sendo a origem dos arquivos. O Cobre Server coordena conta, consentimento e presença.
- Nenhum áudio passa pelo Server; presença Cobre ID não significa que o Desktop está acessível ou que a música toca.
- A descoberta local não autoriza acesso. Consentimentos continuam vinculados a aparelho/host, com escopos, expiração e revogação.
- Diagnósticos identificam a origem, a idade e a unidade; dados antigos não aparecem como velocidade atual.
- Quando Server ou internet ficam indisponíveis, não declarar falha do stream local sem testar a rota Desktop → aparelho.
- Compilação automatizada comprova build, não substitui validação com aparelhos e rede reais.
