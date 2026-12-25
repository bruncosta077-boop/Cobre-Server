# Histórico de versões — Cobre Server

## 1.18.1 — Filas grandes e virada do ano

- A transferência da fila do celular aceita até 1.000 faixas. Antes, filas com mais de cerca de 240 faixas derrubavam a conexão.
- Playlists e retomadas grandes da Coleção Cobre ID são aceitas no mesmo envio.
- O Replay usa o ano do relógio do computador. O que tocava na noite de 31 de dezembro contava para o ano seguinte.
- Com a janela fechada, o painel sai da memória depois de dois minutos e o servidor continua ligado. No teste, de 213 MB para 158 MB. O painel volta ao abrir pelo ícone da bandeja.
- Dois cadastros simultâneos com o mesmo email mostram que a conta já existe, em vez de um erro interno.

## 1.18.0 — Compatibilidade entre aparelhos

- A API informa a versão e os recursos disponíveis em /v1/hello. Pareamento e transferência da biblioteca do computador continuam aceitando as versões anteriores.
- O Connect explica quando o destino precisa de atualização para receber a biblioteca do celular.
- A Central distingue Desktop online de compartilhamento da biblioteca ligado.

## 1.17.0 — Last.fm pelo painel

- Cadastre as credenciais do aplicativo em **Configurações → Last.fm**. O Server usa a proteção do sistema e aplica as alterações sem reiniciar o serviço.
- Uma TV vinculada informa o que está tocando ao Last.fm e pode consultar a fila pendente e o horário do último envio confirmado.

## 1.16.0 — Connect, Jam e Replay entre aparelhos

- A TV autorizada pode abrir um Jam com a biblioteca do celular e transferir a fila de reprodução com ele. O Mobile pode controlar a TV atualizada pela mesma Conta Cobre.
- O Replay da conta reúne audições dos aparelhos conectados a partir da ativação nas configurações da TV.
- O vínculo opcional com o Last.fm registra audições da TV. As credenciais de aplicativo são configuradas no Server e a conta é autorizada por QR.

## 1.15.0 — Biblioteca do celular na TV

- O Mobile pode autorizar uma TV vinculada à mesma conta Cobre ID. O Server libera o catálogo somente para o aparelho escolhido.
- O pareamento e o compartilhamento do Desktop continuam compatíveis com as versões anteriores.

## 1.14.1 — Publicação do compartilhamento

- Os pacotes Windows desta versão incluem a biblioteca compartilhada pelo celular. O processo de publicação separa a auditoria das dependências distribuídas da auditoria das ferramentas de empacotamento.

## 1.14.0 — Biblioteca compartilhada pelo celular

- O Cobre ID localiza bibliotecas compartilhadas pelo celular e libera o acesso ao Desktop escolhido da mesma conta.
- O anúncio é temporário e sai de circulação quando o celular para de compartilhar. Áudio e capas trafegam diretamente do celular para o computador por HTTPS.
- A API de compartilhamento do Desktop para Mobile e TV permanece compatível com as versões anteriores.

## 1.13.0 — Cópias de segurança automáticas

- Programe cópias criptografadas diárias, com até sete arquivos na pasta escolhida. O agendamento cria e verifica a primeira cópia na hora.
- O painel mostra a última cópia válida e sinaliza falhas de armazenamento. As cópias podem ser restauradas pelo mesmo fluxo do backup manual.

## 1.12.0 — Cobre Jam

- Uma TV autorizada abre uma sala com convite temporário. Celulares convidados buscam músicas e sugerem faixas para tocar na TV.
- Sala, busca e fila existem somente durante a sessão. O Server coordena as sugestões e o áudio continua saindo do Desktop.

## 1.11.0 — Correções da biblioteca

- A Conta Cobre guarda correções de metadados e capas por computador e edição. O Mobile publica as alterações do lote; o Desktop autorizado distribui a biblioteca atualizada.
- Revisões impedem que duas operações concorrentes sobrescrevam a mesma atualização. Arquivos de áudio continuam na origem.

## 1.10.0 — Conexão e reprodução

- Reenvia comandos do Connect até a confirmação em Mobile e TV compatíveis, usando o mesmo identificador para evitar repetição.
- O painel identifica as faixas interrompidas por rede, autorização ou indisponibilidade do Desktop.
- Mantém o fluxo anterior para aparelhos que ainda não anunciam suporte à confirmação.

## 1.9.0 — Coleção Cobre ID

- A coleção guarda favoritos, playlists e atividade recente por conta e biblioteca. O Desktop autoriza quais aparelhos podem acessar essa biblioteca.
- Alterações reapresentadas após falha de rede não são reaplicadas. Edições concorrentes de uma playlist exigem revisar a versão atual.
- **Continuar ouvindo** usa a última fila e posição recebidas do player. O tráfego de áudio continua indo direto do Desktop ao aparelho.

## 1.8.2 — presença e reprodução no painel

- O painel usa o mesmo estado de reprodução do Cobre Connect. As mudanças de faixa, pausa e fila vazia aparecem na consulta seguinte.
- A presença tolera até 75 segundos entre sinais regulares. Medições antigas da resposta do catálogo deixam de entrar na média do painel.

## 1.8.1 — aviso de atualização

- O painel verifica versões automaticamente ao abrir e avisa uma vez por versão disponível.
- Escolha **Ver atualização** para abrir as notas e o download nas configurações ou **Agora não** para continuar no painel.

## 1.8.0 — transferência no Cobre Connect

- Coordena a troca de reprodução entre dois aparelhos da mesma conta e autorizados para a mesma biblioteca do Desktop.
- A fila, a faixa atual e a posição passam em uma sessão temporária. O áudio sai da biblioteca do Desktop.
- O aparelho de origem só recebe a instrução de pausar depois que o destino confirma a reprodução. A transferência expira se os aparelhos não responderem.

## 1.7.1 — pacote de distribuição

- Atualiza a dependência de empacotamento tar e disponibiliza os controles do Cobre Connect da 1.7.0 no instalador.

## 1.7.0 — Cobre Connect para celular e TV

- Coordena a faixa atual e os comandos de reprodução enviados pelo Desktop a aparelhos da mesma Conta Cobre. O áudio continua no aparelho que está tocando.
- A confirmação vem do aparelho. Comandos expiram em segundos e a sessão de controle é descartada quando o aparelho para de responder.

## 1.6.0 — central de conexões

- Nova Central com aparelhos, faixa atual, endereços local/VPN e permissões em uma tela.
- Pedidos abrem a seção de acessos automaticamente. Configurações, contas e novidades mantêm acesso pela lateral.
- Consultas do painel têm limite de dez segundos, evitam sobreposição e pausam com a janela oculta.
- O painel exibe somente metadados sanitizados da faixa para aparelhos online. Presença e endereço disponível não comprovam transmissão.
- Dependências de empacotamento cross-spawn e tar atualizadas após auditoria.
- Conferidos 39 testes e navegação pelas seis páginas no Electron com dados de demonstração.

## 1.5.2 — faixa atual compartilhada entre aparelhos

- A presença pode incluir título, artista, álbum e estado de reprodução, com limites de tamanho e posição. O Server guarda esses metadados somente na conta Cobre ID proprietária do aparelho.
- Não aceita caminhos, tokens ou conteúdo de mídia nesse estado. Ao ficar offline, o aparelho deixa de expor a faixa atual na lista de dispositivos.
- A lista `/v1/devices` mantém os metadados adicionais opcionais e compatíveis com clientes antigos.
- Validação local: 39 testes passaram; instalador NSIS e ZIP Windows x64 compilados.

## 1.5.1 — aprovação guiada pelo Desktop

- As instruções agora mostram o caminho correto: Desktop → Conexões → Aprovar pedidos → Conta Cobre → Permitir.
- O painel reforça que o Server coordena a autorização e não retransmite mídia.

## 1.5.0 — conexões em um só lugar

- Conexões saiu de Mais opções e agora tem entrada própria na navegação principal.
- A página reúne endereço copiável do Server, passos de configuração, pedidos de acesso, permissões e estado de rede/áudio.
- O endereço Tailscale na porta 8080 aparece no mesmo fluxo usado para orientar a conexão com Mobile e Desktop.

## 1.4.0 — acesso pelo Tailscale

- API aceita conexões de origem Tailscale dentro da faixa 100.64.0.0/10 além da rede local.
- Painel e inicialização exibem o endereço VPN do computador quando o Tailscale está ativo.
- HTTP continua bloqueado para origens públicas. O túnel Tailscale cifra o tráfego sem abrir portas no roteador.
- O Server continua validando identidade e permissões; não retransmite arquivos de áudio.
- Testes cobrem os limites da faixa Tailscale e o bloqueio dos endereços públicos.

## 1.3.0 — exclusão segura da conta Cobre ID (em validação)

- Adicionada a rota autenticada `POST /v1/account/deletion`; exige a senha atual e aplica limite de tentativas.
- A exclusão transacional remove em cascata dispositivos, sessões, códigos de pareamento, solicitações e permissões.
- O Mobile agora permite solicitar a exclusão com confirmação explícita e senha; músicas e preferências locais permanecem no aparelho.
- Validação local: 39 testes passam e `npm audit --audit-level=moderate` não encontra vulnerabilidades conhecidas. Falta validar em aparelhos reais e disponibilizar um fluxo web público de solicitação para requisitos de publicação na Play Store.

## 1.2.0 — diagnóstico de stream de Mobile e TV

- O painel agora reconhece medições agregadas enviadas tanto pelo Cobre Mobile quanto pela TV, mantendo clara a origem Desktop → aparelho.
- A idade da amostra é calculada no Server a partir do tempo decorrido reportado pelo cliente; taxas com mais de dois minutos ou aparelhos sem presença recente não aparecem como velocidade atual.
- O Cobre TV envia presença periódica enquanto está aberto e mede somente bytes da rota de stream; o Cobre Server continua sem receber ou retransmitir áudio.
- A API mantém as mesmas rotas e o mesmo formato de sessão; a alteração não muda consentimentos, concessões ou regras de autorização.
- Validação local: 38 testes passam, `npm audit --audit-level=moderate` não encontra vulnerabilidades e `node --check dashboard/app.js` passa.
- Testes, auditoria e empacotamento passaram no [workflow de release](https://github.com/bruncosta077-boop/Cobre-Server/actions/runs/44949292127); ZIP portátil, instalador Windows x64 e checksums estão publicados na [release 1.2.0](https://github.com/bruncosta077-boop/Cobre-Server/releases/tag/v1.2.0). Confirmar telemetria com Mobile e TV físicos continua pendente.

## 1.1.0 — conexão mais clara e painel reorganizado

- A tela inicial agora mostra o endereço do Cobre Server que deve ser informado no celular, permite escolher entre os endereços de rede disponíveis e copiar o selecionado.
- O caminho do celular ficou direto: entrar no Cobre ID, informar o endereço do Server, pedir acesso ao Desktop e aprovar no Desktop.
- A seção de conexão separa presença Cobre ID, Desktop, Mobile e medição de áudio, sem indicar que “online” significa biblioteca ou reprodução funcionando.
- Textos e controles principais ganharam mais legibilidade; a navegação chama a ação principal de **Conectar celular**.
- O fluxo de autorização e a transmissão não mudaram: o Server coordena Cobre ID e permissões; a música continua indo diretamente do Desktop ao Mobile.

## 1.0.0 — disponibilidade contínua e primeira versão estável

- Fechar a janela agora mantém o serviço ativo na área de notificação; o menu oferece reabertura do painel e encerramento explícito do Server.
- Adicionada opção para iniciar a API em segundo plano junto com o Windows, sem abrir uma janela.
- O ícone da área de notificação é incluído no pacote instalado.
- Mantidas as proteções de conta, sessão, pareamento, autorização por aparelho, limite de tentativas, validação de origem local e cópia criptografada.
- O Cobre Server coordena contas e autorizações. A biblioteca e o áudio seguem diretamente do Desktop ao Mobile pela rede local.
- Verificação antes da publicação: 38 testes da API, segurança, backup e atualizações aprovados. A conexão física por telefone ainda depende da rede local e da permissão do Firewall do Windows.

## 0.5.0-beta.12 — autorização do Mobile visível e com prazo suficiente

- Aumenta para cinco minutos o prazo de uma solicitação de acesso, para dar tempo de abrir a Conta Cobre no Desktop e aprovar.
- A tela **Acesso ao Mobile** mostra pedidos pendentes, computador solicitante e expiração; a aprovação continua no Desktop e o token é entregue automaticamente ao celular.
- A página inicial explica onde aprovar. Navegação principal destaca acesso, aparelhos e conta; conexões, configurações e notas ficam em **Mais opções**.
- O Mobile agora aguarda pelo prazo informado pelo Server em vez de encerrar a espera em 84 segundos.

## 0.5.0-beta.11 — ícone alinhado à identidade Cobre

- O ícone do Server agora parte do ICO original do Desktop e preserva a moldura, o tom cobre e o brilho do C.
- Somente o símbolo central foi substituído por três módulos de servidor menores, centralizados e monocromáticos, mantendo o traço simples do ícone original.
- PNG, ICO com os sete tamanhos e marca do painel são gerados a partir da mesma arte base; a origem e o gerador ficam no repositório.

## 0.5.0-beta.10 — identidade visual própria do Server

- O ícone do aplicativo e do painel preserva a moldura Cobre em cobre, mas troca as barras de áudio por três módulos de servidor.
- O símbolo do Server agora é visualmente distinto do player Desktop; o logo geral do ecossistema continua disponível nos materiais institucionais.
- Inclui o SVG de origem e o script para regenerar PNG/ICO sem ferramentas externas.

## 0.5.0-beta.9 — permissões renováveis para uso contínuo

- Aprovar o acesso no Desktop cria consentimento por 30 dias; o Mobile/TV recebe tokens de acesso assinados com validade curta de 10 minutos.
- O aparelho autorizado pode renovar o token pelo Cobre ID sem repetir a aprovação enquanto o consentimento estiver válido.
- Revogação pelo Desktop ou painel local invalida a renovação e as validações seguintes. Remover o aparelho também elimina a permissão.
- A primeira resposta continua entregando o identificador da concessão para o aplicativo guardar e usar no endpoint de renovação.
- Inclui teste de expiração/renovação do token, expiração do consentimento, isolamento por host e bloqueio da renovação por outro aparelho.

## 0.5.0-beta.8 — painel de acessos ao Desktop

- A central do Cobre Server lista as concessões ativas por conta, aparelho, Desktop, permissões e prazo de validade.
- Permissões podem ser revogadas no painel local; a rota exige mesma origem, JSON e acesso ao painel restrito a loopback.
- O painel explica que Desktop e Mobile ainda precisam integrar a validação das concessões às rotas de biblioteca e áudio.
- Testes cobrem dados apresentados no painel e rejeição de tentativa de revogação com origem externa.

## 0.5.0-beta.7 — base de autorização por Desktop

- Mobile/TV podem abrir uma solicitação de acesso a um Desktop específico; o Desktop autenticado lista os pedidos e aprova ou recusa cada um.
- Aprovação emite uma permissão assinada, curta e limitada por escopos. O host pode validar e revogar concessões; a central lista concessões ativas por conta.
- Pedidos expiram e são limitados por aparelho. Solicitações e concessões ficam vinculadas à conta, ao cliente e ao host, e a remoção de um aparelho invalida o acesso.
- A API está implementada no Server, mas a integração do fluxo no Desktop e Mobile e a aplicação dos escopos à biblioteca/áudio ainda estão pendentes.
- Inclui testes de aprovação/recusa pelo host, expiração, revogação, tentativa cruzada entre hosts e metadados de concessão.

## 0.5.0-beta.6 — atualizador resiliente ao limite do GitHub

- Quando a API pública do GitHub responde com limite de consultas, o atualizador usa o feed Atom oficial de releases como alternativa.
- A alternativa aceita apenas tags e downloads do repositório oficial, confirma a disponibilidade/tamanho do instalador Windows x64 e mantém a validação SHA-256 antes de liberar o arquivo.
- Inclui testes cobrindo leitura segura das notas e o fluxo completo de fallback, manifesto, download e integridade.

## 0.5.0-beta.5 — HTTPS configurável

- A tela Configurações importa certificado e chave privada PEM, confere validade e correspondência e guarda os arquivos no perfil local do Windows.
- Com HTTPS ativado, a API passa a aceitar conexões somente por HTTPS na porta atual. O app mostra os endereços com o protocolo certo e reinicia após ativar/desativar.
- Os clientes precisam usar um endereço coberto por certificado confiável pelo sistema. Certificados autoassinados não são aceitos automaticamente; a configuração não altera as URLs já salvas nos outros aplicativos.
- A validação inclui teste de ponta a ponta do endpoint `/health` em HTTPS com certificado de teste gerado no Windows.
- O Server ainda precisa de validação física com os clientes e segue sem retransmitir áudio.

## 0.5.0-beta.4 — atualizações dentro do aplicativo

- A página Configurações agora verifica releases, apresenta as notas, baixa o instalador oficial para Windows x64 e abre a instalação após confirmação.
- O download aceita apenas o ativo da release oficial do Cobre Server no GitHub, limita o tamanho, segue somente redirecionamentos HTTPS permitidos e valida o SHA-256 antes de liberar o instalador.
- O hash é conferido novamente imediatamente antes de abrir o arquivo. Atualizar por cima mantém a base e a chave no perfil `%APPDATA%`; o instalador ainda solicita a confirmação normal do Windows.
- Testes automatizados cobrem ordem de versões, seleção do instalador, redirecionamentos, checksum correto/adulterado e descarte de arquivo inválido.
- Continua beta: API LAN HTTP sem criptografia; TLS e validação do pareamento em aparelhos reais continuam pendentes.

Todas as alterações relevantes são registradas aqui. O histórico geral do ecossistema fica em [`docs/REGISTRO-DE-TRABALHO.md`](docs/REGISTRO-DE-TRABALHO.md).

## 0.5.0-beta.3 — pareamento Cobre TV mais seguro

- Aprovação e resgate de códigos de dispositivo agora são operações transacionais: pedidos simultâneos não podem criar dispositivos duplicados nem emitir duas sessões para o mesmo código de TV.
- JSON válido precisa ser um objeto; arrays, valores escalares e `null` são recusados com erro 400 claro.
- Testes exercitam autorização aprovada, recusada, consumo único e corrida simultânea entre requisições.
- 24/24 testes passam e a auditoria não reporta vulnerabilidades conhecidas.
- Continua beta: a API da LAN usa HTTP sem criptografia, não retransmite áudio e ainda depende de validação e integração dos clientes reais. A TV permanece protótipo.

## 0.5.0-beta.2 — recuperação mais segura

- Se a substituição de dados falhar após o encerramento do serviço, remove arquivos temporários abertos e reinicia a aplicação usando a cópia criptografada prévia como recuperação.
- O build beta2 inclui todas as funções de backup/restauração da beta1.
- Continua beta: API da LAN usa HTTP sem criptografia, clientes ainda não completam pareamento e integração autorizada ao Desktop e falta teste visual de restauração com dados reais.

## 0.5.0-beta.1 — cópia de segurança criptografada

- Configurações agora permitem exportar e restaurar contas, dispositivos, sessões e chave desta instância em arquivo protegido por senha.
- A restauração valida autenticação e integridade SQLite antes de pedir confirmação; cria cópia criptografada dos dados atuais ao lado do arquivo escolhido e reinicia a instância.
- O backup usa AES-256-GCM e derivação scrypt; exige senha de 12 a 256 caracteres. O limite do banco é 128 MB.
- Inclui testes automatizados de conteúdo, senha incorreta, adulteração e dados inválidos.
- Continua beta: API da LAN usa HTTP sem criptografia; transmissão de mídia não passa pelo Server; falta validar a experiência de backup/restauração na interface Windows com dados reais.

## 0.4.0-beta.4 — diagnóstico de áudio medido pelo Mobile

- Painel distingue taxa real recebida e latência inicial do áudio da latência do catálogo.
- As medições vêm do Cobre Mobile durante reprodução de faixas do Desktop; heartbeat sem stream não é apresentado como transmissão.
- O Server continua coordenando contas/presença, sem receber nem retransmitir áudio; o stream segue direto pela rede local.

## 0.4.0-beta.3 — criação local de contas Cobre ID

- O painel do Cobre Server agora cria contas Cobre ID com email e senha, sem cadastrar um aparelho fictício.
- A conta fica pronta para login no Desktop, Mobile e TV; senha confirmada na interface e validada no serviço.
- A criação só aceita pedido JSON da mesma origem do painel local, que continua restrito a loopback.
- A API segue recusando conexões de origem pública. HTTP na LAN continua sem criptografia.

## 0.4.0-beta.2 — revisão de segurança em validação

- A API recusa, por padrão, conexões de origem fora de loopback e redes locais privadas, mesmo quando a porta está encaminhada para a internet.
- Cobertos endereços IPv4 privados, loopback, link-local, IPv6 ULA e endereços IPv4 mapeados em IPv6.
- A suíte atual tem 15 testes aprovados; a compilação e o uso em uma LAN real ainda precisam de validação antes de promover a beta.
- HTTP na rede local continua sem criptografia; mantenha a instância em Wi-Fi confiável e não use como servidor público.

## 0.4.0-beta.1 — pré-lançamento para validação

- Aplicativo desktop Electron para Windows com painel de visão geral, dispositivos, conexões, configurações e notas da versão.
- Pacotes portáteis ZIP e instalador NSIS automatizados pelo GitHub Actions.
- Logo e ícone oficiais do Cobre incorporados ao aplicativo.
- Cadastro agora valida o tipo de dispositivo antes de gravar a conta, evitando contas incompletas.
- Inicialização agora falha de forma segura se `secret.key` estiver truncada ou inválida, em vez de assinar tokens com chave fraca.
- Empacotamento do Windows impede publicação implícita do electron-builder; publicar release é uma etapa explícita e separada do workflow.
- Dashboard distingue presença Cobre ID de streaming de mídia e usa filtragem/pesquisa de dispositivos.
- Metadados de presença usam lista permitida; campos arbitrários, caminhos e segredos são descartados.
- Os testes ficaram independentes de tokens de acesso de 1 segundo e confirmam expiração em instância isolada.
- Testes locais: 13 passaram; `npm audit --audit-level=moderate` retornou zero vulnerabilidades conhecidas.
- Empacotamento Windows x64 validado localmente; o comando fixa `--publish never` para separar geração do pacote e publicação da release.
- Teste automatizado do painel confirma logo disponível, headers de proteção e bloqueio de Host/Origin não permitidos.
- Inclui contribuições de [@dilucas00](https://github.com/dilucas00).

### Limites conhecidos

- Integração atual é Cobre ID, sessões, pareamento inicial e presença. Descoberta e autorização efetiva do Desktop por aparelho ainda não foram finalizadas.
- A API usa HTTP para a rede local; não exponha portas à internet sem TLS e uma arquitetura de autenticação revisada.
- A taxa contínua do áudio só será exibida quando Desktop e Mobile/TV reportarem medições verificáveis.
- O binário ainda não é assinado digitalmente e a atualização dentro do aplicativo está pendente.

## 0.3.0

- Painel administrativo local para saúde da API, contas e dispositivos.
- Painel restrito a loopback; API de identidade disponível na rede local.
