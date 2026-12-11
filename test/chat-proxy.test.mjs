import assert from 'node:assert/strict';
import http from 'node:http';
import { Readable } from 'node:stream';
import test from 'node:test';

import handler, { cuerpoChat, reenviarChat } from '../files/api/chat.mjs';
import { reenviarClientes } from '../files/api/clientes.mjs';

test('cuerpoChat reenvía solo mensaje e historial', () => {
  const leido = cuerpoChat({ mensaje: 'hola', historial: [{ rol: 'usuario', texto: 'antes' }], extra: true });
  assert.deepEqual(leido.cuerpo, {
    mensaje: 'hola',
    historial: [{ rol: 'usuario', texto: 'antes' }],
  });
});

test('sin clave no llama al servicio', async () => {
  delete process.env.HARRY_API_KEY;
  const out = await reenviarChat({ mensaje: 'hola', historial: [] });
  assert.equal(out.status, 503);
  assert.equal(out.body.status, 'error');
});

test('el handler lee el JSON crudo y reenvía la pregunta', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', message: 'ok', respuesta: 'Listo.' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  process.env.HARRY_API_KEY = 'clave-de-prueba';
  process.env.HARRY_CHAT_URL = `http://127.0.0.1:${port}/chat`;
  const req = Readable.from([Buffer.from('{"mensaje":"hola","historial":[]}')]);
  req.method = 'POST';
  const res = {
    code: 0,
    body: null,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
  try {
    await handler(req, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.respuesta, 'Listo.');
  } finally {
    delete process.env.HARRY_API_KEY;
    delete process.env.HARRY_CHAT_URL;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('reenviarChat manda la clave y devuelve la respuesta', async () => {
  const server = http.createServer((req, res) => {
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', () => {
      assert.equal(req.method, 'POST');
      assert.equal(req.url, '/chat');
      assert.equal(req.headers['x-api-key'], 'clave-de-prueba');
      assert.deepEqual(JSON.parse(Buffer.concat(partes).toString('utf8')), {
        mensaje: '¿Cuánto tiene la fundación?',
        historial: [],
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', message: 'ok', respuesta: 'Tiene una cartera en pesos.' }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  process.env.HARRY_API_KEY = 'clave-de-prueba';
  process.env.HARRY_CHAT_URL = `http://127.0.0.1:${port}/chat`;
  try {
    const out = await reenviarChat({ mensaje: '¿Cuánto tiene la fundación?', historial: [] });
    assert.equal(out.status, 200);
    assert.equal(out.body.respuesta, 'Tiene una cartera en pesos.');
  } finally {
    delete process.env.HARRY_API_KEY;
    delete process.env.HARRY_CHAT_URL;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('reenviarClientes manda x-api-key para lista y detalle', async () => {
  const rutas = [];
  const server = http.createServer((req, res) => {
    assert.equal(req.method, 'GET');
    assert.equal(req.headers['x-api-key'], 'clave-de-prueba');
    rutas.push(req.url);
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url === '/clientes') {
      res.end(JSON.stringify({ status: 'ok', clientes: [{ id: 'c1', nombre: 'Familia Correa', carteras: [] }] }));
    } else {
      res.end(JSON.stringify({ status: 'ok', cliente: { id: 'c1', nombre: 'Familia Correa', carteras: [] } }));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  process.env.HARRY_API_KEY = 'clave-de-prueba';
  process.env.HARRY_API_URL = `http://127.0.0.1:${port}`;
  try {
    const lista = await reenviarClientes(null);
    assert.equal(lista.status, 200);
    assert.equal(lista.body.clientes[0].id, 'c1');
    const detalle = await reenviarClientes('c1');
    assert.equal(detalle.status, 200);
    assert.equal(detalle.body.cliente.id, 'c1');
    assert.deepEqual(rutas, ['/clientes', '/clientes/c1']);
  } finally {
    delete process.env.HARRY_API_KEY;
    delete process.env.HARRY_API_URL;
    await new Promise((resolve) => server.close(resolve));
  }
});
