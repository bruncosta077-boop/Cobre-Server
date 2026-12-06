'use strict';

const $ = (id) => document.getElementById(id);
const formatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const typeNames = { desktop: 'Desktop', mobile: 'Mobile', tv: 'Google TV / Android TV' };
let snapshot = null;
let refreshing = false;
let activeFilter = 'all';

function relativeTime(timestamp) {
  if (!timestamp) return 'Ainda não conectado';
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 5) return 'Agora';
  if (seconds < 60) return `Há ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Há ${minutes} min`;
  return formatter.format(new Date(timestamp));
}

function cell(row, value) {
  const td = document.createElement('td');
  td.textContent = value || '—';
  row.append(td);
}

function deviceRow(device, compact = false) {
  const row = document.createElement('tr');
  cell(row, device.name);
  cell(row, typeNames[device.type] || 'Outro');
  if (!compact) cell(row, device.platform || '—');
  cell(row, device.appVersion || '—');
  cell(row, relativeTime(device.lastSeen));
  const state = document.createElement('td');
  const badge = document.createElement('span');
  badge.className = `badge ${device.online ? 'badge-online' : 'badge-offline'}`;
  const dot = document.createElement('span');
  badge.append(dot, document.createTextNode(device.online ? 'Online' : 'Offline'));
  state.append(badge);
  row.append(state);
  return row;
}

function renderDevices(devices) {
  const overview = $('overview-rows');
  const rows = $('device-rows');
  overview.replaceChildren();
  rows.replaceChildren();
  if (!devices.length) {
    for (const [target, colspan] of [[overview, 5], [rows, 6]]) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = colspan; td.className = 'empty'; td.textContent = 'Nenhum aparelho cadastrado ainda.';
      tr.append(td); target.append(tr);
    }
    return;
  }
  devices.slice(0, 6).forEach((device) => overview.append(deviceRow(device, true)));
  const query = ($('device-search')?.value || '').trim().toLocaleLowerCase('pt-BR');
  const filtered = devices.filter((device) => {
    const matchesState = activeFilter === 'all' || (activeFilter === 'online') === device.online;
    const matchesText = `${device.name} ${device.type} ${device.platform || ''} ${device.appVersion || ''}`.toLocaleLowerCase('pt-BR').includes(query);
    return matchesState && matchesText;
  });
  if (!filtered.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 6; td.className = 'empty'; td.textContent = 'Nenhum aparelho corresponde a este filtro.';
    tr.append(td); rows.append(tr); return;
  }
  filtered.forEach((device) => rows.append(deviceRow(device)));
}

function renderAccessGrants(grants) {
  const rows = $('access-rows');
  if (!rows) return;
  rows.replaceChildren();
  if (!grants.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 6; td.className = 'empty'; td.textContent = 'Nenhuma permissão ativa para um Desktop.';
    tr.append(td); rows.append(tr); return;
  }
  const names = { 'library.read': 'Biblioteca', 'playback.read': 'Estado do player', 'playback.control': 'Controles', stream: 'Áudio' };
  for (const grant of grants) {
    const row = document.createElement('tr');
    cell(row, grant.accountEmail);
    cell(row, `${grant.clientName} · ${typeNames[grant.clientType] || grant.clientType}`);
    cell(row, grant.hostName);
    cell(row, (grant.scopes || []).map((scope) => names[scope] || scope).join(', '));
    cell(row, new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(grant.expiresAt)));
    const action = document.createElement('td');
    const revoke = document.createElement('button'); revoke.type = 'button'; revoke.className = 'danger-button'; revoke.textContent = 'Revogar';
    revoke.addEventListener('click', async () => {
      if (!window.confirm(`Revogar o acesso de "${grant.clientName}" ao Desktop "${grant.hostName}"?`)) return;
      revoke.disabled = true;
      try {
        const response = await fetch(`/api/access-grants/${encodeURIComponent(grant.grantId)}/revoke`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          cache: 'no-store', body: '{}',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Não foi possível revogar a permissão.');
        $('access-message').textContent = 'Permissão revogada.';
        $('access-message').className = 'account-message success';
        await refresh();
      } catch (error) {
        $('access-message').textContent = error.message || 'Não foi possível revogar a permissão.';
        $('access-message').className = 'account-message error';
        revoke.disabled = false;
      }
    });
    action.append(revoke); row.append(action); rows.append(row);
  }
}

function renderAccessRequests(requests) {
  const rows = $('request-rows');
  if (!rows) return;
  rows.replaceChildren();
  if (!requests.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 6; td.className = 'empty';
    td.textContent = 'Nenhum pedido pendente. Se você acabou de pedir no Mobile, abra Conta Cobre no Desktop e aprove o acesso.';
    tr.append(td); rows.append(tr); return;
  }
  const date = (timestamp) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(timestamp));
  for (const request of requests) {
    const row = document.createElement('tr');
    cell(row, request.accountEmail);
    cell(row, `${request.clientName} · ${typeNames[request.clientType] || request.clientType}`);
    cell(row, request.hostName);
    cell(row, date(request.createdAt));
    cell(row, date(request.expiresAt));
    const state = document.createElement('td');
    const badge = document.createElement('span'); badge.className = 'request-pending'; badge.textContent = 'Aprove no Desktop';
    state.append(badge); row.append(state); rows.append(row);
  }
}

function showPage(name) {
  if (name === 'connections') name = 'overview';
  const labels = { overview: 'Central', accounts: 'Contas Cobre ID', devices: 'Dispositivos', connections: 'Conexões', settings: 'Configurações', releases: 'Notas da versão' };
  if (!labels[name]) return;
  document.querySelectorAll('.page').forEach((page) => page.classList.toggle('active', page.id === `page-${name}`));
  document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.page === name));
  document.querySelector('.nav-more')?.removeAttribute('open');
  $('breadcrumb-page').textContent = labels[name];
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  const button = $('refresh');
  if (button) button.disabled = true;
  const started = performance.now();
  try {
    const response = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('Serviço sem resposta');
    snapshot = await response.json();
    const online = snapshot.devices.filter((device) => device.online).length;
    const elapsed = Math.round(performance.now() - started);
    $('service-label').textContent = 'Servidor ativo';
    $('side-service').textContent = 'Servidor ativo';
    $('api-status').textContent = 'Operacional';
    $('identity-status').textContent = 'Serviço ativo';
    $('uptime').textContent = `Ativo há ${Math.floor(snapshot.uptimeSeconds / 60)} min`;
    $('accounts').textContent = snapshot.accountCount;
    $('account-total').textContent = snapshot.accountCount;
    $('online').textContent = online;
    $('device-count').textContent = snapshot.deviceCount;
    $('identity-online').textContent = online;
    $('nav-online').textContent = online;
    const pendingRequests = snapshot.pendingAccessRequests || [];
    renderCentral(snapshot);
    $('latency').textContent = elapsed;
    $('last-update').textContent = `Atualizado às ${formatter.format(new Date())}`;
    const apiProtocol = snapshot.secureTransport ? 'https' : 'http';
    const hosts = snapshot.secureTransport
      ? (snapshot.certificateInfo?.hosts || [])
      : (snapshot.lanAddresses || []);
    const apiAddresses = hosts.map((host) => `${apiProtocol}://${host.includes(':') ? `[${host}]` : host}:${snapshot.apiPort || 8080}`);
    const addressDescription = apiAddresses.length
      ? apiAddresses.join(' · ')
      : snapshot.secureTransport ? 'Use o nome/IP incluído no certificado' : 'Nenhum endereço de rede encontrado';
    $('api-address-settings').textContent = addressDescription;
    const addressSelect = $('server-address-choice');
    const oldAddress = addressSelect.value;
    addressSelect.replaceChildren();
    const usableAddresses = apiAddresses.filter((address) => !address.includes('169.254.'));
    for (const address of usableAddresses) {
      const option = document.createElement('option'); option.value = address; option.textContent = (/\/\/100\.(6[4-9]|[78]\d|9\d|1[01]\d|12[0-7])\./.test(address) ? 'VPN · ' : 'Local · ') + address; addressSelect.append(option);
    }
    if (!usableAddresses.length) {
      const option = document.createElement('option'); option.value = ''; option.textContent = 'Nenhum endereço de rede encontrado'; addressSelect.append(option);
    }
    addressSelect.disabled = !usableAddresses.length;
    if (usableAddresses.includes(oldAddress)) addressSelect.value = oldAddress;
    $('server-address-note').textContent = snapshot.secureTransport
      ? 'O endereço precisa corresponder ao certificado HTTPS e ser confiável no celular.'
      : 'Na mesma rede, use o endereço local. Fora de casa, use o endereço 100.x do Tailscale; não abra portas no roteador.';
    $('tls-status').textContent = snapshot.secureTransport ? 'HTTPS · criptografado' : 'HTTP · sem criptografia';
    $('tls-enable').hidden = Boolean(snapshot.secureTransport);
    $('tls-disable').hidden = !snapshot.secureTransport;
    $('tls-details').textContent = snapshot.secureTransport
      ? `Certificado HTTPS ativo${snapshot.certificateInfo?.hosts?.length ? ` · válido para ${snapshot.certificateInfo.hosts.join(', ')}` : ''}${snapshot.certificateInfo?.validTo ? ` · expira ${snapshot.certificateInfo.validTo}` : ''}. Os aparelhos precisam usar um desses endereços.`
      : 'Na rede local, HTTP fica restrito a endereços privados. No Tailscale, o túnel VPN criptografa o tráfego entre os aparelhos; o Cobre Server ainda aceita apenas clientes da rede local ou da VPN.';
    for (const id of ['side-version', 'footer-version']) $(id).textContent = `v${snapshot.version}`;
    const recentStream = (device) => ['mobile', 'tv'].includes(device.type) && device.online &&
      Number.isSafeInteger(device.streamBytesPerSecond) && device.streamBytesPerSecond > 0 &&
      Number.isSafeInteger(device.streamLatencyMs) && Number.isSafeInteger(device.streamMeasuredAt) &&
      snapshot.serverTime - device.streamMeasuredAt >= 0 && snapshot.serverTime - device.streamMeasuredAt <= 120_000;
    const streamSamples = snapshot.devices.filter(recentStream);
    if (streamSamples.length) {
      const averageRate = Math.round(streamSamples.reduce((sum, device) => sum + device.streamBytesPerSecond, 0) / streamSamples.length);
      const averageLatency = Math.round(streamSamples.reduce((sum, device) => sum + device.streamLatencyMs, 0) / streamSamples.length);
      const rateLabel = averageRate >= 1_000_000 ? `${(averageRate / 1_000_000).toFixed(2)} MB/s` : `${Math.round(averageRate / 1_000)} KB/s`;
      $('stream-title').textContent = `Recepção de áudio: ${rateLabel}`;
      $('stream-note').textContent = `Leitura recente informada por ${streamSamples.length} aparelho(s) Mobile/TV; latência média para o primeiro dado: ${averageLatency} ms. Mede Desktop → aparelho pela rede local, não a conexão com o Cobre Server.`;
      $('stream-pill').textContent = 'Medição Mobile/TV';
    } else {
      const catalogSamples = snapshot.devices.filter((device) => Number.isSafeInteger(device.catalogResponseMs));
      if (catalogSamples.length) {
        const average = Math.round(catalogSamples.reduce((sum, device) => sum + device.catalogResponseMs, 0) / catalogSamples.length);
        $('stream-title').textContent = `Catálogo do Desktop: ${average} ms`;
        $('stream-note').textContent = `Média de ${catalogSamples.length} consulta(s) enviada(s) pelo Mobile. Essa medida não representa a velocidade do áudio.`;
        $('stream-pill').textContent = 'Resposta do catálogo';
      } else {
        $('stream-title').textContent = 'Streaming aguardando reprodução';
        $('stream-note').textContent = 'Ao tocar uma faixa do computador no Mobile ou na TV, o aparelho envia a taxa e a latência medidas no próprio recebimento do áudio.';
        $('stream-pill').textContent = 'Sem reprodução medida';
      }
    }
    const desktop = snapshot.devices.find((device) => device.type === 'desktop' && device.online) || snapshot.devices.find((device) => device.type === 'desktop');
    const mobile = snapshot.devices.find((device) => device.type === 'mobile' && device.online) || snapshot.devices.find((device) => device.type === 'mobile');
    const tv = snapshot.devices.find((device) => device.type === 'tv' && device.online);
    const desktopOnline = Boolean(desktop?.online);
    const mobileOnline = Boolean(mobile?.online);
    $('desktop-state').textContent = desktopOnline ? 'Online' : 'Aguardando';
    $('client-state').textContent = mobileOnline || Boolean(tv) ? 'Online' : 'Aguardando';
    $('library-status').textContent = desktopOnline ? 'Computador online' : 'Desktop não conectado';
    $('library-note').textContent = desktopOnline
      ? 'Último sinal ' + relativeTime(desktop.lastSeen) + '. A disponibilidade da biblioteca também depende da autorização do aparelho.'
      : 'Abra o Cobre Desktop, entre na mesma conta Cobre ID e confira se ele aparece como online.';
    $('desktop-last-seen').textContent = desktop?.lastSeen ? relativeTime(desktop.lastSeen) : '—';
    $('mobile-status').textContent = mobileOnline ? 'Celular online' : 'Celular não conectado';
    $('mobile-note').textContent = mobileOnline
      ? 'Último sinal ' + relativeTime(mobile.lastSeen) + '. Isso confirma Cobre ID, não a reprodução.'
      : 'Confira o endereço do Server, a rede Wi-Fi e o estado do Server no computador.';
    $('mobile-last-seen').textContent = mobile?.lastSeen ? relativeTime(mobile.lastSeen) : '—';
    $('pairing-summary').textContent = desktopOnline && mobileOnline ? 'Desktop e celular conectados ao Cobre ID'
      : desktopOnline ? 'Desktop conectado · aguardando celular'
      : mobileOnline ? 'Celular conectado · aguardando Desktop' : 'Aguardando aparelhos';
    const measuredStream = streamSamples[0];
    $('stream-connection-status').textContent = measuredStream ? 'Última medição de áudio' : 'Aguardando reprodução';
    $('stream-connection-note').textContent = measuredStream
      ? `Medição recente do trecho Desktop → ${measuredStream.type === 'tv' ? 'TV' : 'Mobile'}. O Server só coordena conta e autorização.`
      : 'O Desktop envia a música diretamente ao Mobile/TV; o Server não recebe nem retransmite áudio.';
    $('stream-connection-rate').textContent = measuredStream
      ? (measuredStream.streamBytesPerSecond >= 1_000_000 ? (measuredStream.streamBytesPerSecond / 1_000_000).toFixed(2) + ' MB/s' : Math.round(measuredStream.streamBytesPerSecond / 1_000) + ' KB/s')
      : '—';
    $('stream-connection-latency').textContent = measuredStream ? measuredStream.streamLatencyMs + ' ms até o primeiro dado' : 'sem medição';
    renderDevices(snapshot.devices);
    renderAccessGrants(snapshot.accessGrants);
    renderAccessRequests(pendingRequests);
  } catch {
    $('central-health').textContent = 'Serviço sem resposta · tente atualizar';
    document.body.dataset.service = 'offline';
    $('service-label').textContent = 'Serviço indisponível';
    $('side-service').textContent = 'Sem conexão';
    $('api-status').textContent = 'Indisponível';
  } finally {
    refreshing = false;
    if (button) button.disabled = false;
  }
}

organizeCentral();
if (window.cobreApp?.lastFmStatus) {
  const card = document.createElement('section');
  card.className = 'panel settings-card';
  card.innerHTML = `
    <h2>Last.fm</h2>
    <p class="settings-copy">Salve as credenciais de aplicativo. Depois, vincule a conta pelo QR em Configurações → Replay e Last.fm na TV.</p>
    <form class="account-form">
      <label>Chave da API<input name="apiKey" maxlength="32" pattern="[a-fA-F0-9]{32}" autocomplete="off" required></label>
      <label>Segredo compartilhado<input name="apiSecret" type="password" maxlength="32" pattern="[a-fA-F0-9]{32}" autocomplete="off" required></label>
      <button type="submit" class="secondary-button">Salvar Last.fm</button>
      <p class="settings-copy" role="status" aria-live="polite"></p>
    </form>`;
  document.querySelector('#page-settings .settings-grid').append(card);
  const form = card.querySelector('form');
  const info = form.querySelector('[role=status]');
  const inputs = form.elements;
  window.cobreApp.lastFmStatus().then(({ configured }) => {
    info.textContent = configured ? 'Configurado. O QR está disponível na TV.' : 'Credenciais aguardando configuração.';
  }).catch(() => { info.textContent = 'Status do Last.fm indisponível.'; });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await window.cobreApp.saveLastFm(inputs.apiKey.value, inputs.apiSecret.value);
      form.reset();
      info.textContent = 'Credenciais salvas. Vincule a conta na TV.';
    } catch {
      info.textContent = 'Não foi possível salvar. Confira as credenciais e o armazenamento seguro do Windows.';
    } finally {
      inputs.apiSecret.value = '';
      button.disabled = false;
    }
  });
}
document.querySelectorAll('.nav-item').forEach((item) => item.addEventListener('click', () => showPage(item.dataset.page)));
document.querySelectorAll('[data-go]').forEach((item) => item.addEventListener('click', () => showPage(item.dataset.go)));
document.querySelectorAll('.filter').forEach((item) => item.addEventListener('click', () => {
  activeFilter = item.dataset.filter;
  document.querySelectorAll('.filter').forEach((filter) => filter.classList.toggle('active', filter === item));
  if (snapshot) renderDevices(snapshot.devices);
}));
$('device-search').addEventListener('input', () => { if (snapshot) renderDevices(snapshot.devices); });
$('refresh').addEventListener('click', refresh);
$('copy-server-address').addEventListener('click', async () => {
  const value = $('server-address-choice').value;
  const button = $('copy-server-address');
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea'); field.value = value; field.style.position = 'fixed'; field.style.opacity = '0';
    document.body.append(field); field.select();
    const copied = document.execCommand('copy'); field.remove();
    if (!copied) { $('server-address-note').textContent = 'Não foi possível copiar. Selecione o endereço e copie manualmente.'; return; }
  }
  button.textContent = 'Copiado';
  window.setTimeout(() => { button.textContent = 'Copiar'; }, 1600);
});
$('open-data').addEventListener('click', () => window.cobreApp?.openDataFolder());
$('quit-app').addEventListener('click', () => window.cobreApp?.closeServer());
const startupToggle = $('startup-toggle');
const startupNote = $('startup-note');
async function loadStartupSettings() {
  try {
    const state = await window.cobreApp?.startupSettings();
    startupToggle.disabled = !state?.supported;
    startupToggle.checked = Boolean(state?.enabled);
    startupNote.textContent = state?.supported ? '' : 'Disponível na versão instalada do Cobre Server para Windows.';
  } catch (error) { startupNote.textContent = error.message || 'Não consegui consultar a inicialização do Windows.'; }
}
startupToggle.addEventListener('change', async () => {
  startupToggle.disabled = true;
  try {
    const state = await window.cobreApp?.setStartupEnabled(startupToggle.checked);
    if (!state) throw new Error('Não consegui salvar esta opção.');
    startupToggle.checked = Boolean(state.enabled);
    startupNote.textContent = state.enabled ? 'O Cobre Server abrirá em segundo plano ao entrar no Windows.' : 'A inicialização automática foi desativada.';
  } catch (error) {
    startupToggle.checked = !startupToggle.checked;
    startupNote.textContent = error.message || 'Não consegui alterar esta opção.';
  } finally { startupToggle.disabled = false; }
});
loadStartupSettings();
$('tls-enable').addEventListener('click', async () => {
  const button = $('tls-enable'); button.disabled = true;
  try { const changed = await window.cobreApp?.configureTls(); if (changed) $('tls-details').textContent = 'HTTPS validado. O Cobre Server está reiniciando…'; }
  catch (error) { $('tls-details').textContent = error.message || 'Não foi possível configurar HTTPS.'; }
  finally { button.disabled = false; }
});
$('tls-disable').addEventListener('click', async () => {
  const button = $('tls-disable'); button.disabled = true;
  try { const changed = await window.cobreApp?.disableTls(); if (changed) $('tls-details').textContent = 'O Cobre Server está reiniciando em HTTP…'; }
  catch (error) { $('tls-details').textContent = error.message || 'Não foi possível desativar HTTPS.'; }
  finally { button.disabled = false; }
});

const updateBox = document.createElement('div');
updateBox.className = 'server-update';
const updateLabel = document.createElement('p');
updateLabel.className = 'eyebrow'; updateLabel.textContent = 'ATUALIZAÇÕES';
const updateHeading = document.createElement('h3'); updateHeading.textContent = 'Atualizar Cobre Server';
const updateDescription = document.createElement('p');
updateDescription.className = 'settings-copy';
updateDescription.textContent = 'Confira as notas, baixe o instalador oficial e atualize por cima. A cópia de contas e configurações fica no perfil do Windows.';
const updateStatus = document.createElement('p');
updateStatus.className = 'update-status'; updateStatus.setAttribute('role', 'status'); updateStatus.setAttribute('aria-live', 'polite');
updateStatus.textContent = 'A busca por versões é automática. Você também pode verificar agora.';
const updateActions = document.createElement('div'); updateActions.className = 'update-actions';
const checkUpdateButton = document.createElement('button'); checkUpdateButton.className = 'secondary-button'; checkUpdateButton.textContent = 'Verificar atualizações';
const downloadUpdateButton = document.createElement('button'); downloadUpdateButton.className = 'secondary-button'; downloadUpdateButton.textContent = 'Baixar e conferir'; downloadUpdateButton.hidden = true;
const installUpdateButton = document.createElement('button'); installUpdateButton.className = 'primary-button'; installUpdateButton.textContent = 'Fechar e abrir instalador'; installUpdateButton.hidden = true;
updateActions.append(checkUpdateButton, downloadUpdateButton, installUpdateButton);
const updateDetails = document.createElement('div'); updateDetails.className = 'update-details'; updateDetails.hidden = true;
const updateVersion = document.createElement('b');
const updateNotes = document.createElement('pre'); updateNotes.className = 'update-notes';
updateDetails.append(updateVersion, updateNotes);
updateBox.append(updateLabel, updateHeading, updateDescription, updateStatus, updateDetails, updateActions);
$('quit-app').closest('.settings-card').insertBefore(updateBox, $('quit-app'));
const latestNotesCard = document.createElement('article'); latestNotesCard.className = 'panel note-panel release-entry dynamic-release-notes'; latestNotesCard.hidden = true;
const latestTitleRow = document.createElement('div'); latestTitleRow.className = 'release-title';
const latestTitleGroup = document.createElement('div');
const latestVersionLabel = document.createElement('p'); latestVersionLabel.className = 'eyebrow';
const latestReleaseTitle = document.createElement('h2');
latestTitleGroup.append(latestVersionLabel, latestReleaseTitle);
const latestReleaseBadge = document.createElement('span'); latestReleaseBadge.className = 'release-badge';
latestTitleRow.append(latestTitleGroup, latestReleaseBadge);
const latestReleaseNotes = document.createElement('pre'); latestReleaseNotes.className = 'dynamic-release-body';
latestNotesCard.append(latestTitleRow, latestReleaseNotes);
$('page-releases').prepend(latestNotesCard);
let availableUpdate = null;
let downloadedVersion = null;
let lastAutomaticUpdateCheck = 0;
let updateNoticeTimer;
const updateNotice = $('update-notice');

function presentServerUpdateNotice() {
  clearTimeout(updateNoticeTimer);
  const version = availableUpdate?.latestVersion;
  if (!version || document.hidden || localStorage.cobreServerUpdateNotice === version) return;
  if (document.querySelector('dialog[open], .backup-modal:not([hidden])')) {
    updateNoticeTimer = setTimeout(presentServerUpdateNotice, 1500);
    return;
  }
  $('update-notice-version').textContent = `O Cobre Server ${version} já pode ser baixado.`;
  updateNotice.returnValue = '';
  updateNotice.showModal();
  localStorage.cobreServerUpdateNotice = version;
}

updateNotice.addEventListener('close', () => {
  if (updateNotice.returnValue !== 'view' || !availableUpdate) return;
  showPage('settings');
  updateBox.scrollIntoView({ block: 'center' });
  (downloadedVersion === availableUpdate.latestVersion ? installUpdateButton : downloadUpdateButton).focus();
});

async function checkServerUpdate(automatic = false) {
  if (!window.cobreApp?.checkUpdate || checkUpdateButton.disabled ||
      downloadUpdateButton.disabled || installUpdateButton.disabled) return;
  if (automatic) {
    if (document.hidden || Date.now() - lastAutomaticUpdateCheck < 10 * 60_000) return;
    lastAutomaticUpdateCheck = Date.now();
  }
  checkUpdateButton.disabled = true;
  if (!automatic) {
    updateStatus.textContent = 'Consultando as versões oficiais…';
    updateStatus.className = 'update-status';
  }
  try {
    const update = await window.cobreApp.checkUpdate();
    if (!update) throw new Error('Não foi possível consultar atualizações.');
    latestVersionLabel.textContent = `VERSÃO ${update.latestVersion}`;
    latestReleaseTitle.textContent = update.name;
    latestReleaseBadge.textContent = update.prerelease ? 'BETA' : 'ESTÁVEL';
    latestReleaseNotes.textContent = update.notes;
    latestNotesCard.hidden = false;
    updateVersion.textContent = `${update.name} · ${update.latestVersion} · ${(update.asset.size / 1024 / 1024).toFixed(1)} MB`;
    updateNotes.textContent = update.notes;
    updateDetails.hidden = false;
    const ready = update.available && downloadedVersion === update.latestVersion;
    availableUpdate = update.available ? update : null;
    downloadUpdateButton.hidden = !update.available || ready;
    installUpdateButton.hidden = !ready;
    updateStatus.className = 'update-status';
    if (!update.available) {
      updateStatus.textContent = `O Cobre Server ${update.currentVersion} já está na versão mais recente.`;
    } else {
      updateStatus.textContent = ready ? `Instalador ${downloadedVersion} baixado e verificado.`
        : 'Nova versão disponível. Confira as notas antes de instalar.';
      if (automatic) presentServerUpdateNotice();
      else localStorage.cobreServerUpdateNotice = update.latestVersion;
    }
  } catch (error) {
    if (!automatic) {
      updateStatus.textContent = error.message || 'Não foi possível verificar atualizações.';
      updateStatus.classList.add('error');
    }
  } finally { checkUpdateButton.disabled = false; }
}

checkUpdateButton.addEventListener('click', () => void checkServerUpdate());
const autoCheckServerUpdate = () => void checkServerUpdate(true);
setTimeout(autoCheckServerUpdate, 5_000);
setInterval(autoCheckServerUpdate, 6 * 60 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  presentServerUpdateNotice();
  autoCheckServerUpdate();
});

downloadUpdateButton.addEventListener('click', async () => {
  if (!availableUpdate) return;
  downloadUpdateButton.disabled = true;
  updateStatus.textContent = 'Baixando e conferindo SHA-256…'; updateStatus.className = 'update-status';
  try {
    const result = await window.cobreApp?.downloadUpdate(availableUpdate.latestVersion);
    if (!result || result.version !== availableUpdate.latestVersion) throw new Error('O instalador não foi preparado corretamente.');
    downloadedVersion = result.version;
    updateStatus.textContent = `Instalador ${result.version} baixado e verificado.`;
    downloadUpdateButton.hidden = true; installUpdateButton.hidden = false;
  } catch (error) {
    updateStatus.textContent = error.message || 'Não foi possível baixar a atualização.';
    updateStatus.classList.add('error');
  } finally { downloadUpdateButton.disabled = false; }
});

installUpdateButton.addEventListener('click', async () => {
  if (!downloadedVersion || !window.confirm(`O Cobre Server vai fechar para abrir o instalador ${downloadedVersion}. Suas contas e configurações continuam no perfil do Windows. Continuar?`)) return;
  installUpdateButton.disabled = true;
  updateStatus.textContent = 'Conferindo o instalador e abrindo a atualização…'; updateStatus.className = 'update-status';
  try { await window.cobreApp?.installUpdate(downloadedVersion); }
  catch (error) { updateStatus.textContent = error.message || 'Não foi possível abrir o instalador.'; updateStatus.classList.add('error'); installUpdateButton.disabled = false; }
});

let backupMode = 'export';
function showBackupSchedule(plan) {
  if (!plan) return;
  $('backup-auto-enable').textContent = plan.enabled ? 'Alterar agendamento…' : 'Agendar cópias diárias…';
  $('backup-auto-disable').hidden = !plan.enabled;
  const date = plan.lastValidAt ? new Date(plan.lastValidAt).toLocaleString('pt-BR') : '';
  const current = plan.enabled ? (date ? 'Última cópia válida em ' + date + '.' : 'Aguardando cópia válida.') : 'Cópias diárias desativadas.';
  $('backup-auto-status').textContent = [current, plan.folder, plan.error].filter(Boolean).join(' · ');
}
async function refreshBackupSchedule() {
  try { showBackupSchedule(await window.cobreApp?.backupSchedule()); }
  catch { $('backup-auto-status').textContent = 'Não foi possível ler o agendamento.'; }
}
$('backup-auto-enable').addEventListener('click', () => openBackupDialog('schedule'));
$('backup-auto-disable').addEventListener('click', async () => {
  try { showBackupSchedule(await window.cobreApp?.disableBackupSchedule()); }
  catch { $('backup-auto-status').textContent = 'Não foi possível desativar o agendamento.'; }
});
refreshBackupSchedule();
window.setInterval(() => { if (!document.hidden) refreshBackupSchedule(); }, 60_000);
function openBackupDialog(mode) {
  backupMode = mode;
  $('backup-title').textContent = mode === 'schedule' ? 'Cópias criptografadas diárias'
    : mode === 'export' ? 'Salvar cópia criptografada' : 'Restaurar cópia';
  $('backup-description').textContent = mode === 'schedule'
    ? 'Escolha uma senha e a pasta das cópias. O Server guarda até sete cópias desta rotina enquanto estiver aberto.'
    : mode === 'export'
    ? 'Crie uma senha com pelo menos 12 caracteres. Você precisará dela para restaurar este arquivo.'
    : 'Informe a senha usada ao criar o arquivo. O Cobre valida o backup antes de alterar os dados.';
  $('backup-confirm-wrap').hidden = mode === 'restore';
  $('backup-passphrase').value = '';
  $('backup-confirm').value = '';
  $('backup-status').textContent = '';
  $('backup-status').className = 'backup-status';
  $('backup-modal').hidden = false;
  $('backup-passphrase').focus();
}
function closeBackupDialog() { $('backup-modal').hidden = true; $('backup-form').reset(); }
$('backup-export').addEventListener('click', () => openBackupDialog('export'));
$('backup-restore').addEventListener('click', () => openBackupDialog('restore'));
$('backup-close').addEventListener('click', closeBackupDialog);
$('backup-cancel').addEventListener('click', closeBackupDialog);
$('backup-modal').addEventListener('click', (event) => { if (event.target === $('backup-modal')) closeBackupDialog(); });
$('backup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const passphrase = $('backup-passphrase').value;
  const status = $('backup-status');
  const submit = $('backup-submit');
  if (passphrase.length < 12) { status.textContent = 'A senha precisa ter pelo menos 12 caracteres.'; status.classList.add('error'); return; }
  if (backupMode !== 'restore' && passphrase !== $('backup-confirm').value) { status.textContent = 'As senhas não coincidem.'; status.classList.add('error'); return; }
  submit.disabled = true;
  status.textContent = backupMode === 'export' ? 'Preparando a cópia criptografada…' : 'Validando a cópia…';
  try {
    if (backupMode === 'schedule') {
      const plan = await window.cobreApp?.enableBackupSchedule(passphrase);
      if (plan) { showBackupSchedule(plan); closeBackupDialog(); }
      else status.textContent = 'Nenhuma pasta selecionada.';
      return;
    }
    const result = backupMode === 'export'
      ? await window.cobreApp?.exportBackup(passphrase)
      : await window.cobreApp?.restoreBackup(passphrase);
    if (result) {
      status.textContent = backupMode === 'export' ? 'Cópia salva com segurança.' : 'Restauração iniciada. O Cobre Server vai reiniciar.';
      status.classList.add('success');
      if (backupMode === 'export') window.setTimeout(closeBackupDialog, 1200);
    } else if (backupMode === 'restore') {
      status.textContent = 'Restauração cancelada; os dados atuais não foram alterados.';
    }
  } catch (error) {
    status.textContent = error.message || 'Não foi possível processar esta cópia.';
    status.classList.add('error');
  } finally { submit.disabled = false; }
});
$('account-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('account-email').value.trim();
  const password = $('account-password').value;
  const confirm = $('account-confirm').value;
  const message = $('account-message');
  const submit = $('account-submit');
  message.className = 'account-message';
  if (password !== confirm) { message.textContent = 'As senhas não coincidem.'; message.classList.add('error'); return; }
  submit.disabled = true; submit.textContent = 'Criando conta…'; message.textContent = '';
  try {
    const response = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, cache: 'no-store', body: JSON.stringify({ email, password }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'Não foi possível criar a conta.');
    $('account-email').value = '';
    $('account-password').value = '';
    $('account-confirm').value = '';
    message.textContent = `Conta ${result.account.email} criada. Já pode entrar nos aplicativos Cobre.`;
    message.classList.add('success');
    await refresh();
  } catch (error) {
    message.textContent = error.message || 'Não foi possível criar a conta.';
    message.classList.add('error');
  } finally {
    submit.disabled = false; submit.textContent = 'Criar conta Cobre ID';
  }
});
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.setInterval(() => { if (!document.hidden) refresh(); }, 15_000);

function organizeCentral() {
  const central = $('page-overview');
  $('central-address').append(document.querySelector('.server-address'));
  const pairing = $('pairing-summary');
  $('central-address').append(pairing);
  const connections = $('page-connections');
  connections.querySelectorAll('.access-callout,.access-steps,.page-heading').forEach(node => node.remove());
  $('central-access').append(...connections.children);
  const details = document.createElement('details'); details.className = 'central-details';
  const summary = document.createElement('summary'); summary.textContent = 'Diagnóstico e atividade';
  details.append(summary);
  central.querySelectorAll(':scope > .page-heading,:scope > .metrics,:scope > .overview-grid,:scope > .stream-panel').forEach(node => details.append(node));
  central.append(details);
}
function renderCentral(state) {
  document.body.dataset.service = 'online';
  const online = state.devices.filter(d => d.online);
  const pending = (state.pendingAccessRequests || []).length;
  $('central-health').textContent = pending ? pending + ' pedido(s) de acesso' : online.length + ' aparelho(s) online';
  $('pending-count').textContent = pending ? '· ' + pending + ' pendente(s)' : '';
  if (pending) $('central-permissions').open = true;
  const routes = $('network-routes'); routes.replaceChildren();
  const isVpn = ip => /^100\.(6[4-9]|[78]\d|9\d|1[01]\d|12[0-7])\./.test(ip);
  const local = (state.lanAddresses || []).filter(ip => !isVpn(ip) && !ip.startsWith('169.254.'));
  const vpn = (state.lanAddresses || []).filter(isVpn);
  for (const [title,note,available] of [
    ['Na mesma rede','Aparelhos no mesmo Wi-Fi ou cabo.',local.length>0],
    ['Fora de casa',vpn.length?'Use o Tailscale nos aparelhos da sua rede privada.':'Abra o Tailscale neste computador para encontrar o endereço VPN.',vpn.length>0],
  ]) {
    const row = document.createElement('div');
    row.className='route-row';
    const copy=document.createElement('div'), label=document.createElement('b'),text=document.createElement('p');
    label.textContent=title;
    text.textContent=note;
    copy.append(label,text);
    const badge = document.createElement('span');
    badge.className='badge '+(available?'badge-online':'badge-offline');
    badge.textContent=available?'Endereço disponível':'Configurar';
    row.append(copy,badge);
    routes.append(row);
  }
  const target = $('live-devices');target.replaceChildren();
  if(!state.devices.length){const empty=document.createElement('p');empty.className='empty';empty.textContent='Entre na mesma conta Cobre ID no Desktop, Mobile ou TV.';
    target.append(empty)}
  for(const device of [...state.devices].sort((a,b)=>Number(b.online)-Number(a.online)).slice(0,6)){
    const row = document.createElement('div');
    row.className='live-device';
    const mark = document.createElement('span');
    mark.className='device-mark';
    mark.textContent=device.type==='desktop'?'PC':device.type==='tv'?'TV':'M';
    const info=document.createElement('div'),title=document.createElement('b'),caption=document.createElement('p');
    title.textContent=device.name;
    const track = device.nowPlaying;
    const issue = new Map([
      ['network', 'Conexão com o Desktop interrompida'],
      ['authorization', 'Acesso ao Desktop precisa de atenção'],
      ['desktop_service', 'Serviço de áudio indisponível'],
      ['track', 'Falha nesta faixa'],
    ]).get(device.playbackIssue);
    const playback = track?.playing ? 'Tocando' : issue || 'Pausado';
    const source = device.type === 'desktop' && device.online
      ? (device.desktopHostActive ? 'Compartilhamento ligado' : 'Compartilhamento desligado')
      : null;
    caption.textContent = device.online && track ? [playback, track.title, track.artist, source].filter(Boolean).join(' · ')
      : [typeNames[device.type] || device.type, source].filter(Boolean).join(' · ');
    const badge = document.createElement('span');
    badge.className='badge '+(device.online?'badge-online':'badge-offline');
    badge.textContent=device.online?'Online':'Offline';
    info.append(title,caption);
    row.append(mark,info,badge);
    target.append(row);
  }
}
