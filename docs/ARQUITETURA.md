# Arquitetura do ecossistema Cobre

## Responsabilidades

O endpoint `POST /v1/account/deletion` exige sessão válida e confirmação da senha atual. A remoção acontece em transação e as chaves estrangeiras apagam sessões, dispositivos, pareamentos e concessões associadas; tokens de acesso param de funcionar imediatamente após a confirmação.

- **Cobre Desktop:** mantém a biblioteca local e é a origem dos arquivos de áudio.
- **Cobre Server (este repositório):** cuida da identidade Cobre ID, sessões, dispositivos e aprovação de pareamento. É o ponto de coordenação entre os clientes.
- **Cobre Mobile e Cobre TV:** clientes que solicitam autorização para acessar um Desktop; ambos usam concessões por dispositivo para catálogo e áudio direto do host.

O áudio deve sair diretamente do Desktop para o aparelho pela rede local ou por uma VPN Tailscale quando os aparelhos estiverem fora da mesma rede. O Cobre Server não deve receber nem retransmitir a biblioteca. Isso evita transformar o servidor de identidade em um relay de mídia e reduz o tráfego central.

## O que o código atual faz

O serviço registra contas e dispositivos, autentica clientes, renova e revoga sessões, recebe presença e oferece endpoints para pareamento e autorização. Mobile e TV podem pedir acesso a um Desktop; o Desktop aprova ou recusa e o Server emite a concessão. A presença informa que um aparelho enviou um heartbeat recentemente; ela não confirma, sozinha, que o catálogo ou o áudio estão acessíveis.

O serviço local do Desktop responde em sua porta LAN própria e valida as concessões do Server nas rotas protegidas. A aprovação cria consentimento revogável de 30 dias; Mobile e TV recebem tokens curtos e os renovam com a sessão Cobre ID enquanto o consentimento estiver ativo. A biblioteca, as capas e o áudio seguem diretamente do Desktop ao Mobile ou à TV; o Server não recebe arquivos. A TV 0.5.0 acrescenta presença periódica e métricas agregadas de stream; código e CI passam, mas ainda não houve validação em televisão física.

### Quando o celular é a fonte

O Mobile publica a biblioteca temporária com `PUT /v1/mobile-library` depois que o usuário escolhe a pasta e autoriza um Desktop ou uma TV da mesma conta. O Server aceita um endereço IPv4 privado. A publicação expira em um minuto e é renovada enquanto o celular compartilha. Clientes antigos podem continuar usando `desktopId` ao autorizar um computador.

O aparelho escolhido lista as fontes em `GET /v1/mobile-library` e obtém o endereço e a credencial em `POST /v1/mobile-library/grant`. O catálogo paginado, as miniaturas e os intervalos de áudio seguem por HTTPS entre os aparelhos. O cliente confere o certificado informado pelo Cobre ID e envia a credencial em cabeçalho. Parar no celular fecha as conexões e remove o anúncio em `POST /v1/mobile-library/stop`. As rotas de acesso à biblioteca do Desktop continuam disponíveis aos clientes anteriores.

O Cobre Server é um aplicativo desktop Electron. A janela usa o painel local em `127.0.0.1:8788`, iniciado junto da API. Fechar a janela mantém os serviços ativos na área de notificação; o início com o Windows pode ser habilitado nas configurações. O painel consulta contas e presença sem expor a interface administrativa à rede. A métrica de resposta mede a chamada local à API; não é latência do streaming. Taxa e latência inicial são medidas pelo cliente que recebe o áudio e reportadas no heartbeat; o painel deve mostrar a idade e a origem (Mobile ou TV). A interface exporta e restaura a base e a chave em um arquivo autenticado e criptografado por senha.

A partir da 0.5.0-beta.5, Configurações pode importar um certificado e uma chave privada PEM; ambos são conferidos antes de salvar. Quando configurado, o serviço atende somente por HTTPS na porta da API, sem manter HTTP paralelo. A confiança continua sendo responsabilidade do certificado e do sistema operacional do cliente; certificados autoassinados não são aceitos automaticamente. Desativar HTTPS volta explicitamente para HTTP.

A API aceita loopback, redes privadas locais e a faixa de origem Tailscale 100.64.0.0/10; recusa origens públicas. Para acesso fora de casa, Tailscale fornece o túnel criptografado e dispensa portas públicas. Em HTTP, isso não cifra o tráfego: senhas e tokens ainda podem ser observados dentro da própria rede local. A configuração HTTPS elimina esse risco somente quando o cliente valida uma cadeia confiável e o nome do certificado corresponde ao endereço.

## Compatibilidade entre versões

O login, a presença, o pareamento, a aprovação e a renovação de acesso usam o contrato `/v1`. O número de versão do aplicativo é informativo. Os campos novos são opcionais, e uma versão desconhecida da transferência de fila preserva os comandos básicos do Connect.

Foram exercitados pedidos de acesso do celular e da TV, aprovação no Desktop, consulta ao catálogo e leitura parcial de áudio (HTTP 206) com Desktop 3.28.1 e Server 1.7.1. As sessões e concessões sobreviveram à troca da mesma base para Server 1.8.0. Também foram exercitados novos pareamentos com Desktop 3.25.0 e Server 1.8.0. Os clientes de teste enviaram os formatos de requisição das versões atual e anterior do Mobile e da TV.

A transferência da fila requer Server 1.8.0 e participantes que anunciem suporte à transferência. Para preferências de conexão e bibliotecas existentes, mantenha a base e a chave do Server durante uma atualização. As versões Desktop 3.26.0 a 3.28.0 foram afetadas pela falha de inicialização da Conta Cobre, corrigida na 3.28.1.

## Diagnóstico de conexão

Para mostrar estado real, latência e velocidade, cada medição precisa vir do trecho que realmente conhece a conexão:

1. O **Mobile/TV** mede se alcança o Desktop e estima latência e taxa recebida ao ler um trecho de áudio.
2. O **Desktop** registra o aparelho autorizado e os bytes enviados por sessão.
3. O **Cobre Server** coordena identidade, autorização e presença; recebe apenas métricas agregadas reportadas pelos clientes, nunca arquivos de áudio.
4. A interface do Cobre Server mostra aparelhos conectados, host associado, último heartbeat, latência de catálogo e medidas recentes de áudio informadas pelo Mobile ou pela TV.

Uma presença `online` sozinha não é evidência de que o Desktop aceita streaming. O produto deve separar `conta ativa`, `Desktop visível na LAN` e `stream de áudio testado`.

## Segurança

- Tokens curtos e renovação rotativa ficam limitados ao dispositivo autenticado.
- Cada concessão de acesso aponta para um Desktop específico, carrega escopos, expira e pode ser revogada no Server. O Desktop ainda precisa validar a permissão em cada rota protegida.
- Nenhum segredo do servidor deve ser enviado a clientes.
- Credenciais não devem aparecer em query strings ou logs.
- HTTPS é obrigatório se o serviço for exposto diretamente à internet. Para conexão remota recomendada, mantenha a API sem exposição pública e use o túnel Tailscale.
- Métricas devem excluir conteúdo pessoal, caminhos locais e nomes de arquivos.
