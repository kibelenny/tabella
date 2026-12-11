// A made-up tea shop: a page that calls a small API, for trying Tabella and taking screenshots.
// Run it with: npm run demo, then open http://localhost:3000
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const page = readFileSync(new URL('./index.html', import.meta.url));

const order = (id, name, city, total, items, status = 'paid') => ({
  id,
  reference: `ORD-2026-${id}`,
  status,
  total,
  currency: 'KES',
  customer: { id: `cus_${id * 7}`, name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, verified: id % 2 === 0 },
  delivery: { city, method: 'courier', notes: null },
  items: items.map(([sku, quantity]) => ({ sku, quantity })),
});

const freshOrders = () => [
  order(1042, 'Amina Otieno', 'Nairobi', 4850.5, [['TEA-500', 2], ['MUG-BLUE', 1]]),
  order(1041, 'Brian Mwangi', 'Kisumu', 1200, [['TEA-250', 4]]),
  order(1038, 'Chloe Njeri', 'Mombasa', 9900, [['KETTLE-1L', 1], ['TEA-500', 1], ['MUG-RED', 2]]),
  order(1035, 'David Kimani', 'Nakuru', 640, [['MUG-BLUE', 1]], 'shipped'),
];

/** Starts the demo. Resolves once it is listening, and rejects if the port is taken. */
export function startDemo(port = 3000) {
  let orders = freshOrders();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const reply = (status, data, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(data));
    };
    const cookies = req.headers.cookie ?? '';

    if (url.pathname === '/') {
      // Visiting the page "logs you in", like a real app would.
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'set-cookie': ['session=demo-7f3a; Path=/; HttpOnly; SameSite=Strict', 'csrf_token=c9d2; Path=/; SameSite=Lax', 'locale=en; Path=/'],
      });
      return res.end(page);
    }
    if (url.pathname === '/reset') {
      orders = freshOrders();
      return reply(200, { reset: true });
    }
    if (url.pathname.startsWith('/v1/') && !cookies.includes('session=demo-7f3a')) {
      return reply(401, { error: { code: 'unauthorized', message: 'Log in first: open the shop page to get a session cookie.' } });
    }

    const body = ['POST', 'PATCH'].includes(req.method) ? await readJson(req) : null;
    const [, , resource, id] = url.pathname.split('/');
    const found = orders.find((o) => String(o.id) === id);

    if (url.pathname === '/v1/session') return reply(200, { user: { name: 'Demo admin', role: 'manager' }, shop: 'Chai & Co' });
    if (url.pathname === '/v1/orders/search' && req.method === 'POST') {
      const status = body?.status;
      const data = orders.filter((o) => !status || status === 'all' || o.status === status);
      return reply(200, { data, page: { number: 1, size: 20, total: data.length } });
    }
    if (resource === 'orders' && found && req.method === 'GET') return reply(200, found);
    if (resource === 'orders' && found && req.method === 'PATCH') {
      Object.assign(found, { status: body?.status ?? found.status });
      return reply(200, found);
    }
    if (resource === 'customers') {
      const owner = orders.find((o) => o.customer.id === id);
      if (owner) return reply(200, { ...owner.customer, orders: orders.filter((o) => o.customer.id === id).map((o) => o.reference) });
    }
    return reply(404, { error: { code: 'not_found', message: 'No such resource' } });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(server));
  });
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || 'null');
  } catch {
    return null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  await startDemo(port);
  console.log(`Demo shop on http://localhost:${port}`);
}
