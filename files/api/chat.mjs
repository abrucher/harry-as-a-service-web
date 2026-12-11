import http from 'node:http';
import https from 'node:https';

const API_PUBLICA = 'https://xq3ff92z5b.execute-api.us-east-1.amazonaws.com';

export function destinoChat() {
  if (process.env.HARRY_CHAT_URL) return process.env.HARRY_CHAT_URL;
  const base = (process.env.HARRY_API_URL || API_PUBLICA).replace(/\/$/, '');
  return `${base}/chat`;
}

export function claveChat() {
  return process.env.HARRY_API_KEY || '';
}

export function cuerpoChat(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return { error: 'el cuerpo debe ser un objeto JSON' };
  }
  return {
    cuerpo: {
      mensaje: entrada.mensaje,
      historial: Array.isArray(entrada.historial) ? entrada.historial : [],
    },
  };
}

export function reenviarChat(cuerpo, { timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    const clave = claveChat();
    if (!clave) {
      resolve({ status: 503, body: { status: 'error', message: 'falta HARRY_API_KEY' } });
      return;
    }
    let target;
    try { target = new URL(destinoChat()); }
    catch {
      resolve({ status: 502, body: { status: 'error', message: 'HARRY_CHAT_URL no es una URL válida' } });
      return;
    }
    const payload = Buffer.from(JSON.stringify(cuerpo), 'utf8');
    const lib = target.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: `${target.pathname}${target.search}`,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': payload.length,
        'x-api-key': clave,
      },
    }, (up) => {
      const partes = [];
      up.on('data', (c) => partes.push(c));
      up.on('end', () => {
        const raw = Buffer.concat(partes).toString('utf8');
        let body;
        try { body = JSON.parse(raw); }
        catch { body = { status: 'error', message: 'respuesta no es JSON' }; }
        resolve({ status: up.statusCode || 502, body });
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy());
    req.on('error', () => {
      resolve({ status: 502, body: { status: 'error', message: 'No se pudo contactar el chat de Harry.' } });
    });
    req.end(payload);
  });
}

function leerEntrada(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try { return Promise.resolve(JSON.parse(req.body)); }
    catch { return Promise.resolve(null); }
  }
  return new Promise((resolve) => {
    const partes = [];
    req.on('data', (c) => partes.push(Buffer.from(c)));
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); }
      catch { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

export const maxDuration = 60;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ status: 'error', message: 'método no permitido' });
    return;
  }
  const leido = cuerpoChat(await leerEntrada(req));
  if (leido.error) {
    res.status(400).json({ status: 'error', message: leido.error });
    return;
  }
  const { status, body } = await reenviarChat(leido.cuerpo, { timeoutMs: 55000 });
  res.status(status).json(body);
}
