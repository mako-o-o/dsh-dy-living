/** Local smoke probe: starts the runtime on a loopback port and calls endpoints. */
import http from 'node:http';
import { createRuntime } from '../host/index.js';

const input = process.argv[2] || '646454278948';
const mode = process.argv[3] || 'extract';
const runtime = createRuntime();
const server = http.createServer((req, res) => {
  void runtime.handle(req, res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}/dsh-dy-living`;

try {
  if (mode === 'extract') {
    const response = await fetch(`${base}/extract`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input }),
    });
    const text = await response.text();
    console.log('status', response.status);
    console.log(text.slice(0, 2000));
  } else if (mode === 'danmaku') {
    const controller = new AbortController();
    const response = await fetch(`${base}/danmaku/stream?room=${encodeURIComponent(input)}`, { signal: controller.signal });
    console.log('sse status', response.status, response.headers.get('content-type'));
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let messages = 0;
    const deadline = setTimeout(() => controller.abort(), 22_000);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          if (!block.trim() || block.startsWith(':')) continue;
          const event = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (event === 'status') console.log('STATUS', data);
          if (event === 'messages') {
            const parsed = JSON.parse(data);
            messages += parsed.messages.length;
            if (messages <= 8) console.log('MESSAGES', JSON.stringify(parsed.messages));
          }
        }
      }
    } catch (error) {
      if (error?.name !== 'AbortError') console.error('stream error', error.message);
    } finally {
      clearTimeout(deadline);
      console.log('total messages observed:', messages);
    }
  }
} finally {
  runtime.close();
  await new Promise((resolve) => server.close(resolve));
}
