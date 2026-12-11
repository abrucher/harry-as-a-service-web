import http from 'node:http';
import https from 'node:https';

const API_PUBLICA = 'https://xq3ff92z5b.execute-api.us-east-1.amazonaws.com';

export function destinoClientes(id) {
  const base = (process.env.HARRY_API_URL || API_PUBLICA).replace(/\/$/, '');
  if (id) return `${base}/clientes/${encodeURIComponent(String(id))}`;
  return `${base}/clientes`;
}

export function claveApi() {
  return process.env.HARRY_API_KEY || '';
}

export function reenviarClientes(id, { timeoutMs = 30000 } = {}) {
  return new Promise((resolve) => {
    const clave = claveApi();
    if (!clave) {
      resolve({ status: 503, body: { status: 'error', message: 'falta HARRY_API_KEY' } });
      return;
    }
    let target;
    try { target = new URL(destinoClientes(id)); }
    catch {
      resolve({ status: 502, body: { status: 'error', message: 'HARRY_API_URL no es una URL válida' } });
      return;
    }
    const lib = target.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: `${target.pathname}${target.search}`,
      method: 'GET',
      headers: {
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
      resolve({ status: 502, body: { status: 'error', message: 'No se pudo contactar la API de clientes.' } });
    });
    req.end();
  });
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ status: 'error', message: 'método no permitido' });
    return;
  }
  const { status, body } = await reenviarClientes(null);
  res.status(status).json(body);
}
