'use strict';

const { X509Certificate } = require('node:crypto');
const { isIPv4 } = require('node:net');

const idPattern = /^[0-9a-f-]{36}$/;
const tokenPattern = /^[0-9a-f]{64}$/;

function createMobileLibrary(now, getDevice, HttpError) {
  const shares = new Map();
  const fail = (status, code, message) => { throw new HttpError(status, code, message); };
  function deviceOf(id, user, ...types) {
    if (typeof id !== 'string' || !idPattern.test(id)) return null;
    const device = getDevice(id);
    return device?.user_id === user && types.includes(device.type) ? device : null;
  }
  function current(id) {
    const share = shares.get(id);
    if (share && share.expires > now() && deviceOf(id, share.uid, 'mobile') &&
        deviceOf(share.targetId, share.uid, 'desktop', 'tv')) return share;
    shares.delete(id);
    return null;
  }
  return {
    canConnect(device, id, instance) {
      if (!device || typeof id !== 'string' || !idPattern.test(id)) return false;
      const share = current(id);
      const target = share && getDevice(share.targetId);
      return !!share && target?.type === 'tv' && device.user_id === share.uid && share.instance === instance &&
        (device.id === id || device.id === share.targetId);
    },
    publish(account, body) {
      const { did, uid } = account;
      const targetId = body.targetId ?? body.desktopId;
      const target = body.targetId == null ? deviceOf(targetId, uid, 'desktop') : deviceOf(targetId, uid, 'desktop', 'tv');
      if (!deviceOf(did, uid, 'mobile') || !target) {
        return fail(403, 'mobile_library_forbidden', 'Escolha um computador ou TV vinculados à mesma conta Cobre ID.');
      }
      const host = typeof body.host === 'string' ? body.host : '';
      const [a, b] = host.split('.').map(Number);
      const validHost = isIPv4(host) && (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168));
      if (!validHost || !Number.isInteger(body.port) || body.port < 1024 || body.port > 65535 ||
          typeof body.instance !== 'string' || !idPattern.test(body.instance) ||
          typeof body.token !== 'string' || !tokenPattern.test(body.token) ||
          typeof body.cert !== 'string' || !/^[A-Za-z0-9+/=]{200,4096}$/.test(body.cert)) {
        return fail(400, 'bad_mobile_library', 'A biblioteca exige uma conexão HTTPS privada na rede local.');
      }
      try { new X509Certificate(Buffer.from(body.cert, 'base64')); }
      catch { return fail(400, 'bad_mobile_library_cert', 'O certificado do celular é inválido.'); }
      for (const id of shares.keys()) current(id);
      shares.set(did, {
        id: did, uid, targetId, instance: body.instance,
        origin: `https://${host}:${body.port}`, cert: body.cert, token: body.token, expires: now() + 60_000,
      });
      return { ok: true, id: did };
    },
    stop({ did }, { instance }) {
      if (shares.get(did)?.instance === instance) shares.delete(did);
      return { ok: true };
    },
    list({ did, uid }) {
      const sources = [];
      for (const id of shares.keys()) {
        const share = current(id);
        if (share?.uid === uid && share.targetId === did) sources.push({ id, name: getDevice(id).name });
      }
      return { sources };
    },
    grant({ did, uid }, { id }) {
      const share = current(id);
      if (share?.uid !== uid || share.targetId !== did) {
        return fail(404, 'mobile_library_offline', 'A biblioteca do celular não está disponível para este aparelho.');
      }
      const { origin, cert, token, instance } = share;
      return { origin, cert, token, instance };
    },
  };
}

module.exports = { createMobileLibrary };
