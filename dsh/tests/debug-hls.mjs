/** Debug helper: inspect the raw upstream HLS manifest and its URI hosts. */
import http from 'node:http';
import { createRuntime } from '../host/index.js';
import { BROWSER_UA } from '../src/host/constants.js';

const input = process.argv[2] || '646454278948';
const runtime = createRuntime();
const server = http.createServer((req, res) => void runtime.handle(req, res));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/dsh-dy-living`;
try {
  const extracted = await fetch(`${base}/extract`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input }),
  }).then((r) => r.json());
  const hlsTicket = [...runtime.tickets.items.entries()].find(([, rec]) => rec.kind === 'hls');
  if (!hlsTicket) {
    console.log('no hls ticket');
  } else {
    const [id, rec] = hlsTicket;
    console.log('upstream hls url', rec.url);
    const headers = { 'User-Agent': BROWSER_UA, Referer: 'https://live.douyin.com/', ...runtime.extractor.cookieHeader() };
    async function inspect(url, level) {
      const res = await fetch(url, { headers, redirect: 'follow' });
      console.log(`--- level ${level} status`, res.status, res.headers.get('content-type'), 'final', res.url);
      const text = await res.text();
      if (level === 0) console.log(text.split('\n').slice(0, 20).join('\n'));
      const uris = [...text.matchAll(/URI="([^"]+)"/g)].map((m) => m[1]);
      const lines = text.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
      const entries = [...uris, ...lines].map((uri) => { try { return new URL(uri, res.url).toString(); } catch { return null; } }).filter(Boolean);
      const uniq = [...new Set(entries)];
      for (const abs of uniq.slice(0, 5)) console.log(`L${level} URI`, new URL(abs).hostname, abs.slice(0, 150));
      if (level === 0 && uniq[0] && /\.m3u8/i.test(uniq[0])) return inspect(uniq[0], 1);
    }
    await inspect(rec.url, 0);
  }
} finally {
  runtime.close();
  await new Promise((resolve) => server.close(resolve));
}
