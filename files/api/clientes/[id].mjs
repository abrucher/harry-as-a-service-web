import { reenviarClientes } from '../clientes.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ status: 'error', message: 'método no permitido' });
    return;
  }
  const id = req.query && req.query.id ? String(req.query.id) : '';
  if (!id) {
    res.status(400).json({ status: 'error', message: 'falta id' });
    return;
  }
  const { status, body } = await reenviarClientes(id);
  res.status(status).json(body);
}
