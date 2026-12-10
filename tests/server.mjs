// A local API for the end-to-end tests. Run it alone with: npm run test:server
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4787);

const json = (res, data, status = 200) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function echo(req, res, url) {
  const buffer = await readBody(req);
  const type = req.headers['content-type'] ?? '';
  let form;
  if (type.startsWith('multipart/form-data')) {
    const data = await new Response(buffer, { headers: { 'content-type': type } }).formData();
    form = await Promise.all(
      [...data].map(async ([name, value]) =>
        typeof value === 'string'
          ? { name, value }
          : { name, fileName: value.name, type: value.type, size: value.size, text: await value.text() },
      ),
    );
  }
  json(res, {
    method: req.method,
    path: url.pathname + url.search,
    headers: req.headers,
    cookies: (req.headers.cookie ?? '').split('; ').filter(Boolean).sort(),
    body: form ? undefined : buffer.toString(),
    form,
  });
}

const bigData = () => ({
  total: 30_000,
  items: Array.from({ length: 30_000 }, (_, id) => ({
    id,
    name: `Item ${id}`,
    price: id * 1.5,
    tags: ['a', 'b'],
    owner: { id: id % 100, email: `user${id % 100}@example.com`, active: id % 2 === 0 },
  })),
});

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const [, route, arg] = url.pathname.split('/');
  switch (route) {
    case 'health':
      return json(res, { ok: true });
    case 'set-cookie':
      res.setHeader('set-cookie', [
        'plain=1; Path=/',
        'httponly=1; Path=/; HttpOnly',
        'lax=1; Path=/; SameSite=Lax',
        'strict=1; Path=/; SameSite=Strict; HttpOnly',
      ]);
      res.setHeader('content-type', 'text/html');
      return res.end('<h1>Cookies set</h1>');
    case 'echo':
      return echo(req, res, url);
    case 'redirect':
      res.writeHead(307, { location: url.searchParams.get('to') ?? `http://127.0.0.1:${PORT}/echo` });
      return res.end();
    case 'big':
      return json(res, bigData());
    case 'status':
      return json(res, { status: Number(arg) }, Number(arg));
    case 'slow':
      return setTimeout(() => json(res, { slow: true }), Number(url.searchParams.get('ms') ?? 5000));
    case 'bigint':
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end('{"id":9007199254740993,"price":1.10}');
    case 'text':
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end('just text');
    default:
      return json(res, { error: 'not found' }, 404);
  }
}).listen(PORT, () => console.log(`Test server on http://localhost:${PORT}`));
