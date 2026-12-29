/**
 * Offline Host tests: HTTP surface, ticket security, HLS rewriting and
 * extraction error mapping. No Douyin network requests are made.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRuntime, name, ExtractError, resolveRoomInput } from '../host/index.js';
import { TicketStore, __test as ticketTest } from '../src/host/tickets.js';
import { __test as catalogTest } from '../src/host/catalog.js';

let passed = 0;
async function test(label, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${label}`);
  } catch (error) {
    console.error(`FAIL ${label}`);
    throw error;
  }
}

async function postJson(origin, path, body) {
  return fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function withStub(target, key, replacement, fn) {
  const original = target[key];
  target[key] = replacement;
  try {
    return await fn();
  } finally {
    target[key] = original;
  }
}

const runtime = createRuntime();
const server = http.createServer((req, res) => {
  void runtime.handle(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const base = `${origin}/dsh-dy-living`;

try {
  await test('host module name', async () => {
    assert.equal(name, 'dsh-dy-living');
  });

  await test('health route', async () => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'dsh-dy-living');
  });

  await test('unknown route returns 404 JSON', async () => {
    const response = await fetch(`${base}/does-not-exist`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.code, 'NOT_FOUND');
  });

  await test('invalid JSON returns 400', async () => {
    const response = await postJson(origin, '/dsh-dy-living/extract', '{');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_JSON');
  });

  await test('empty and invalid input return 400 without network', async () => {
    let response = await postJson(origin, '/dsh-dy-living/extract', {});
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_INPUT');
    response = await postJson(origin, '/dsh-dy-living/extract', { input: 'not-a-room' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_INPUT');
    await assert.rejects(resolveRoomInput(''), ExtractError);
  });

  await test('invalid danmaku room returns 400', async () => {
    const response = await fetch(`${base}/danmaku/stream?room=abc`);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_ROOM');
  });

  await test('category tree parses escaped RSC flight chunks', async () => {
    const payload = [
      {
        partition: { id_str: '103', type: 4, title: '游戏' },
        sub_partition: [
          { partition: { id_str: '1', type: 1, title: '王者荣耀' }, sub_partition: [] },
          { partition: { id_str: '2', type: 1, title: '和平精英' }, sub_partition: [] },
        ],
      },
      { partition: { id_str: '107', type: 4, title: '生活' }, sub_partition: [] },
    ];
    const flight = `self.__pace_f.push([1,${JSON.stringify(JSON.stringify({ categoryData: payload }))}])`;
    const parsed = catalogTest.parseCategoryData(flight);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].id, '4_103');
    assert.equal(parsed[0].title, '游戏');
    assert.deepEqual(parsed[0].children.map((item) => item.id), ['4_103_1_1', '4_103_1_2']);
    assert.equal(parsed[0].children[0].parentId, '4_103');
    assert.equal(parsed[0].children[0].title, '王者荣耀');
    assert.equal(parsed[1].id, '4_107');
    assert.equal(parsed[1].children.length, 0);
    const plain = catalogTest.parseCategoryData(`<script>{"categoryData":${JSON.stringify(payload)}}</script>`);
    assert.equal(plain.length, 2);
    assert.deepEqual(catalogTest.parseCategoryData('no categories here'), []);
  });

  await test('catalog rooms normalize live, offline and invalid items', async () => {
    const live = catalogTest.normalizeCatalogRoom({
      web_rid: '646454278948',
      room: {
        title: ' 2026行稳致远 ',
        owner: { nickname: '与辉同行' },
        status: 2,
        user_count: '12800',
      },
    });
    assert.deepEqual(live, {
      roomId: '646454278948',
      title: '2026行稳致远',
      nickname: '与辉同行',
      viewerCount: 12800,
      online: true,
      status: 2,
    });
    const offline = catalogTest.normalizeCatalogRoom({
      data: {
        title: '离线测试',
        owner: { web_rid: '123456', nickname: 'tester' },
        status: 4,
        user_count: 0,
      },
    });
    assert.equal(offline.roomId, '123456');
    assert.equal(offline.online, false);
    assert.equal(offline.viewerCount, 0);
    assert.equal(catalogTest.normalizeCatalogRoom({ room: { owner: { web_rid: 'abc' } } }), null);
  });

  await test('search text room ids are extracted and de-duplicated', async () => {
    const ids = catalogTest.extractRoomIdsFromText([
      'https://live.douyin.com/646454278948?from=search',
      'https://live.douyin.com/123456789',
      'https%3A%2F%2Flive.douyin.com%2F646454278948',
    ].join(' '));
    assert.deepEqual(ids, ['646454278948', '123456789']);
  });

  await test('catalog categories route forwards refresh and errors', async () => {
    let captured = null;
    await withStub(runtime.catalog, 'categories', async (options) => {
      captured = options;
      return [{ id: '4_107', type: '4', partitionId: '107', title: '生活', parentId: null, children: [] }];
    }, async () => {
      const response = await fetch(`${base}/categories?refresh=1`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.categories[0].title, '生活');
      assert.deepEqual(captured, { force: true });
    });
    await withStub(runtime.catalog, 'categories', async () => {
      throw new ExtractError('CATEGORY_UPSTREAM', '分类服务暂时不可用', 502);
    }, async () => {
      const response = await fetch(`${base}/categories`);
      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.equal(body.code, 'CATEGORY_UPSTREAM');
      assert.equal(body.message, '分类服务暂时不可用');
    });
  });

  await test('catalog category rooms route forwards paging arguments', async () => {
    let captured = null;
    await withStub(runtime.catalog, 'rooms', async (path, options) => {
      captured = { path, ...options };
      return {
        categoryId: path,
        offset: '30',
        hasMore: true,
        rooms: [{ roomId: '646454278948', title: '2026行稳致远', nickname: '与辉同行', viewerCount: 12800, online: true, status: 2 }],
      };
    }, async () => {
      const response = await fetch(`${base}/category/rooms?path=4_103&offset=15&count=7`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.categoryId, '4_103');
      assert.equal(body.hasMore, true);
      assert.equal(body.offset, '30');
      assert.equal(body.rooms[0].nickname, '与辉同行');
      assert.deepEqual(captured, { path: '4_103', offset: '15', count: 7 });
    });
    await assert.rejects(
      runtime.catalog.rooms('not-a-category'),
      (error) => error instanceof ExtractError && error.status === 400 && error.code === 'INVALID_CATEGORY',
    );
  });

  await test('catalog status route validates ids and returns statuses', async () => {
    let captured = null;
    await withStub(runtime.catalog, 'statuses', async (ids) => {
      captured = ids;
      return {
        '646454278948': { roomId: '646454278948', online: true, status: 2, title: '2026行稳致远', nickname: '与辉同行', checkedAt: 1 },
        '123456789012': { roomId: '123456789012', online: false, status: null, title: '', nickname: '', checkedAt: 1 },
      };
    }, async () => {
      const response = await postJson(origin, '/dsh-dy-living/status', { roomIds: ['646454278948', '123456789012'] });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.statuses['646454278948'].online, true);
      assert.equal(body.statuses['123456789012'].online, false);
      assert.deepEqual(captured, ['646454278948', '123456789012']);
    });
    const invalid = await postJson(origin, '/dsh-dy-living/status', { roomIds: '646454278948' });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).code, 'INVALID_ROOMS');
  });

  await test('catalog search route verifies through the catalog service', async () => {
    let captured = null;
    await withStub(runtime.catalog, 'search', async (query) => {
      captured = query;
      return {
        query,
        matchedLinks: 1,
        results: [{
          roomId: '646454278948',
          title: '2026行稳致远',
          nickname: '与辉同行',
          online: true,
          status: 2,
        }],
      };
    }, async () => {
      const response = await postJson(origin, '/dsh-dy-living/search', { query: '与辉同行' });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(captured, '与辉同行');
      assert.equal(body.results[0].online, true);
      assert.equal(body.results[0].roomId, '646454278948');
    });
    const invalid = await postJson(origin, '/dsh-dy-living/search', '{');
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).code, 'INVALID_JSON');
  });

  await test('missing or malformed tickets return 404', async () => {
    for (const path of [
      '/dsh-dy-living/stream/AAAAAAAAAAAAAAAAAAAA',
      '/dsh-dy-living/hls/AAAAAAAAAAAAAAAAAAAA/index.m3u8',
      '/dsh-dy-living/stream/not-a-ticket',
    ]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 404, path);
      assert.equal((await response.json()).code, 'TICKET_NOT_FOUND', path);
    }
  });

  await test('ticket store rejects non-media hosts', async () => {
    assert.throws(
      () => runtime.tickets.create({ kind: 'flv', url: 'https://example.com/live.flv' }),
      /允许的域名/,
    );
    assert.throws(
      () => runtime.tickets.create({ kind: 'flv', url: 'file:///etc/passwd' }),
      /允许的域名/,
    );
  });

  await test('ticket store accepts allow-listed media host', async () => {
    const id = runtime.tickets.create({
      kind: 'flv',
      url: 'https://pull-flv-f1.douyinliving.com/fantasy/test.flv?expire=1',
      roomId: '123456',
    });
    assert.match(id, /^[A-Za-z0-9_-]{12,80}$/);
    const record = runtime.tickets.get(id);
    assert.equal(record.kind, 'flv');
    assert.equal(record.roomId, '123456');
    assert.equal(record.trustedHost, 'pull-flv-f1.douyinliving.com');
  });

  await test('HLS manifest rewriting proxies child playlists and segments', async () => {
    const store = new TicketStore();
    const baseUrl = 'http://pull-hls-f1.douyinliving.com/fantasy/test/playlist.m3u8';
    const manifest = [
      '#EXTM3U',
      '#EXT-X-STREAM-INF:PROGRAM-ID=1, BANDWIDTH=5127000',
      'http://113.142.209.186/pull-hls-f1.douyinliving.com/fantasy/test/index.m3u8?x=1',
      '#EXTINF:4.000,',
      '1798514394955.ts',
      '',
    ].join('\n');
    const rewritten = ticketTest.rewriteHlsManifest(
      manifest,
      baseUrl,
      store,
      '123456',
      'pull-hls-f1.douyinliving.com',
    );
    assert.doesNotMatch(rewritten, /113\.142\.209\.186/);
    assert.doesNotMatch(rewritten, /douyinliving\.com\/fantasy/);
    const ids = [...rewritten.matchAll(/\/dsh-dy-living\/hls\/([A-Za-z0-9_-]+)\//g)].map((match) => match[1]);
    assert.equal(ids.length, 2);
    assert.match(rewritten, /\/index\.m3u8/);
    assert.match(rewritten, /\/seg/);
    for (const id of ids) {
      const record = store.get(id);
      assert.ok(record);
      assert.equal(record.trustedHost, 'pull-hls-f1.douyinliving.com');
    }
    assert.equal(store.get(ids[0]).kind, 'hls');
    assert.equal(store.get(ids[1]).kind, 'segment');
  });

  await test('HLS rewriting rejects unapproved hosts', async () => {
    const store = new TicketStore();
    assert.throws(
      () => ticketTest.rewriteHlsManifest(
        '#EXTM3U\nhttps://evil.example/segment.ts\n',
        'http://pull-hls-f1.douyinliving.com/fantasy/test/playlist.m3u8',
        store,
        '123456',
        'pull-hls-f1.douyinliving.com',
      ),
      /未允许的域名/,
    );
    assert.equal(store.items.size, 0);
  });

  await test('successful extraction returns normalized room JSON', async () => {
    const original = runtime.extractor.getLiveRoom;
    runtime.extractor.getLiveRoom = async (roomId) => ({
      roomId,
      title: '离线测试直播间',
      nickname: 'tester',
      status: 2,
      qualities: [{
        id: 'origin',
        label: '原画',
        code: 'OR4',
        protocols: { flv: '/dsh-dy-living/stream/placeholder', hls: null },
      }],
      preferredProtocol: 'flv',
    });
    try {
      const response = await postJson(origin, '/dsh-dy-living/extract', { input: '123456' });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.roomId, '123456');
      assert.equal(body.title, '离线测试直播间');
      assert.equal(body.qualities[0].id, 'origin');
      assert.equal(body.preferredProtocol, 'flv');
    } finally {
      runtime.extractor.getLiveRoom = original;
    }
  });

  await test('extraction failure keeps the resolved room id', async () => {
    const original = runtime.extractor.getLiveRoom;
    runtime.extractor.getLiveRoom = async () => {
      throw new ExtractError('NOT_LIVE', '主播当前不在直播', 409);
    };
    try {
      const response = await postJson(origin, '/dsh-dy-living/extract', { input: '646454278948' });
      assert.equal(response.status, 409);
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.equal(body.code, 'NOT_LIVE');
      assert.equal(body.roomId, '646454278948');
    } finally {
      runtime.extractor.getLiveRoom = original;
    }
  });
} finally {
  runtime.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(`\n${passed} tests passed`);
