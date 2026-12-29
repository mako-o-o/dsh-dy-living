/** Smoke probe for both proxy paths: FLV first bytes and HLS manifest rewriting. */
import http from 'node:http';
import { createRuntime } from '../host/index.js';

const input = process.argv[2] || '646454278948';
const runtime = createRuntime();
const server = http.createServer((req, res) => {
  void runtime.handle(req, res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const base = `${origin}/dsh-dy-living`;

try {
  const extracted = await fetch(`${base}/extract`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input }),
  }).then((r) => r.json());
  console.log('extract', extracted.ok, extracted.title, extracted.qualities?.map((q) => q.id));
  if (!extracted.ok) process.exitCode = 1;
  else {
    const quality = extracted.qualities[0];
    if (quality.protocols.flv) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const flv = await fetch(origin + quality.protocols.flv, { signal: controller.signal });
        console.log('flv status', flv.status, flv.headers.get('content-type'));
        const reader = flv.body.getReader();
        const { value } = await reader.read();
        console.log('flv first chunk bytes', value?.length, 'magic', value ? Buffer.from(value.subarray(0, 3)).toString('ascii') : '');
        controller.abort();
        await reader.cancel().catch(() => {});
      } catch (error) {
        if (error?.name !== 'AbortError') console.error('flv error', error.message);
      } finally {
        clearTimeout(timer);
      }
    }
    if (quality.protocols.hls) {
      const manifest = await fetch(origin + quality.protocols.hls);
      console.log('hls status', manifest.status, manifest.headers.get('content-type'));
      const text = await manifest.text();
      console.log(text.split('\n').slice(0, 12).join('\n'));
      const firstUri = /^\/dsh-dy-living\/hls\/[^\s]+$/m.exec(text)?.[0];
      if (firstUri) {
        const child = await fetch(origin + firstUri);
        console.log('hls child status', child.status, child.headers.get('content-type'), child.headers.get('content-length'));
        const buf = await child.arrayBuffer();
        console.log('hls child bytes', buf.byteLength, 'head', Buffer.from(buf).subarray(0, 16).toString('hex'));
      }
    }
  }
} finally {
  runtime.close();
  await new Promise((resolve) => server.close(resolve));
}
