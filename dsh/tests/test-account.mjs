/**
 * Offline tests for the Douyin account, follow, reply and AI-suggestion
 * surfaces. The account and model services are local stubs; no Douyin or
 * model network request is made.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRuntime } from '../host/index.js';
import { AccountError, createAccountService } from '../src/host/account.js';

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

async function withRuntime(runtime, fn) {
  const server = http.createServer((req, res) => {
    void runtime.handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(`${origin}/dsh-dy-living`);
  } finally {
    runtime.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

function postJson(base, route, body) {
  return fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function fakeAccount(overrides = {}) {
  return {
    async status() { return { loggedIn: false, user: null }; },
    async getQrCode() {
      return {
        token: 'qr-token',
        qrDataUrl: 'data:image/png;base64,AAAA',
        expireSeconds: 120,
      };
    },
    async checkQr(token) { return { state: token === 'qr-token' ? 'scanned' : 'expired' }; },
    async sendSms(token) { return { ok: token === 'qr-token', sent: true }; },
    async verifySms(token, code) { return { ok: token === 'qr-token' && code === '123456' }; },
    async logout() { return { ok: true }; },
    async getFollowing() {
      return {
        ok: true,
        users: [{ uid: 'u1', secUid: 's1', nickname: '主播', uniqueId: 'anchor' }],
        liveRooms: [{ roomId: '646454278948', title: '直播', nickname: '主播', live: true }],
        fetchedAt: 123,
      };
    },
    async followUser(payload) { return { ok: true, following: payload.action !== 'unfollow', payload }; },
    async sendChat(payload) { return { ok: true, payload }; },
    ...overrides,
  };
}

await test('account status route reports logged-out state', async () => {
  const runtime = createRuntime({ account: fakeAccount() });
  await withRuntime(runtime, async (base) => {
    const response = await fetch(`${base}/account/status`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.loggedIn, false);
  });
});

await test('account QR route returns token and data URL', async () => {
  const runtime = createRuntime({ account: fakeAccount() });
  await withRuntime(runtime, async (base) => {
    const response = await postJson(base, '/account/qr', {});
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.token, 'qr-token');
    assert.match(body.qrDataUrl, /^data:image\/png;base64,/);
  });
});

await test('QR check, SMS and logout routes forward their arguments', async () => {
  const runtime = createRuntime({ account: fakeAccount() });
  await withRuntime(runtime, async (base) => {
    let response = await postJson(base, '/account/qr/check', { token: 'qr-token' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).state, 'scanned');

    response = await postJson(base, '/account/qr/sms/send', { token: 'qr-token' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).sent, true);

    response = await postJson(base, '/account/qr/sms/verify', { token: 'qr-token', code: '123456' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);

    response = await postJson(base, '/account/logout', {});
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  });
});

await test('following route returns followed users and live rooms', async () => {
  const runtime = createRuntime({ account: fakeAccount() });
  await withRuntime(runtime, async (base) => {
    const response = await fetch(`${base}/account/following`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.users[0].secUid, 's1');
    assert.equal(body.liveRooms[0].roomId, '646454278948');
  });
});

await test('follow and reply routes forward room, identity and content', async () => {
  const runtime = createRuntime({ account: fakeAccount() });
  await withRuntime(runtime, async (base) => {
    let response = await postJson(base, '/account/follow', {
      roomId: '646454278948',
      secUid: 's1',
      uid: 'u1',
      action: 'follow',
    });
    assert.equal(response.status, 200);
    let body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.following, true);
    assert.equal(body.payload.secUid, 's1');
    assert.equal(body.payload.uid, 'u1');

    response = await postJson(base, '/account/reply', {
      roomId: '646454278948',
      content: '@观众 谢谢支持',
    });
    assert.equal(response.status, 200);
    body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.payload.roomId, '646454278948');
    assert.equal(body.payload.content, '@观众 谢谢支持');
  });
});

await test('account errors keep their HTTP status and code', async () => {
  const runtime = createRuntime({
    account: fakeAccount({
      async getFollowing() {
        throw new AccountError('NOT_LOGGED_IN', '请先扫码登录抖音账号', 401);
      },
    }),
  });
  await withRuntime(runtime, async (base) => {
    const response = await fetch(`${base}/account/following`);
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'NOT_LOGGED_IN');
  });
});

await test('reply suggestion rejects empty content before calling the model', async () => {
  let calls = 0;
  const runtime = createRuntime({
    getLlm: () => ({ async *stream() { calls += 1; } }),
    getDefaultModel: () => ({ currentSelection: () => ({ provider: 'p', model: 'm' }) }),
  });
  await withRuntime(runtime, async (base) => {
    const response = await postJson(base, '/reply/suggest', { content: '   ' });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.code, 'INVALID_CONTENT');
    assert.equal(calls, 0);
  });
});

await test('reply suggestion reports a missing model service', async () => {
  const runtime = createRuntime();
  await withRuntime(runtime, async (base) => {
    const response = await postJson(base, '/reply/suggest', { content: '主播好' });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'LLM_UNAVAILABLE');
  });
});

await test('reply suggestion returns a short model reply without a conversation', async () => {
  let seen = null;
  const llm = {
    async *stream(options) {
      seen = options;
      yield { type: 'text-delta', index: 0, text: '谢谢' };
      yield { type: 'text-delta', index: 0, text: '支持！' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const runtime = createRuntime({
    getLlm: () => llm,
    getDefaultModel: () => ({
      currentSelection: () => ({ provider: 'test-provider', model: 'test-model', reasoningEffort: 'low' }),
    }),
  });
  await withRuntime(runtime, async (base) => {
    const response = await postJson(base, '/reply/suggest', {
      roomTitle: '测试直播间',
      nickname: '主播',
      userName: '观众甲',
      content: '讲得真好',
      lang: 'zh',
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.text, '谢谢支持！');
    assert.equal(body.provider, 'test-provider');
    assert.equal(body.model, 'test-model');
    assert.equal(seen.provider, 'test-provider');
    assert.equal(seen.model, 'test-model');
    assert.equal(seen.reasoningEffort, 'low');
    assert.match(seen.system, /untrusted data/);
    assert.match(seen.messages[0].content[0].text, /讲得真好/);
  });
});

await test('account service stays offline and refuses writes without a login', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-dy-living-account-'));
  const sessionPath = path.join(dir, 'account.json');
  let calls = 0;
  const service = createAccountService({
    sessionPath,
    requestDelayMs: 0,
    fetch: async () => {
      calls += 1;
      throw new Error('no network expected');
    },
  });
  try {
    assert.equal(service.loggedIn, false);
    assert.deepEqual(await service.status(), { loggedIn: false, user: null });
    await assert.rejects(() => service.getFollowing(), (error) => error.code === 'NOT_LOGGED_IN' && error.status === 401);
    await assert.rejects(() => service.followUser({ roomId: '646454278948', secUid: 's1', uid: 'u1' }), (error) => error.code === 'NOT_LOGGED_IN');
    await assert.rejects(() => service.sendChat({ roomId: '646454278948', content: '你好' }), (error) => error.code === 'NOT_LOGGED_IN');
    assert.equal(calls, 0);
    assert.equal(fs.existsSync(sessionPath), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await test('account service signs and sends one live chat message', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-dy-living-chat-'));
  let seenUrl = '';
  let seenOptions = null;
  const service = createAccountService({
    sessionPath: path.join(dir, 'account.json'),
    requestDelayMs: 0,
    fetch: async (url, options) => {
      seenUrl = String(url);
      seenOptions = options;
      return {
        ok: true,
        status: 200,
        headers: { get: () => null, getSetCookie: () => [] },
        text: async () => JSON.stringify({ status_code: 0 }),
      };
    },
  });
  try {
    service.jar.set('sessionid', 'session-cookie');
    service.jar.set('msToken', 'ms-token');
    service.resolveRoom = async () => ({ internalRoomId: '1234567890' });
    const result = await service.sendChat({ roomId: '646454278948', content: '你好 世界' });
    assert.equal(result.ok, true);
    const url = new URL(seenUrl);
    assert.equal(url.hostname, 'live.douyin.com');
    assert.equal(url.pathname, '/webcast/room/chat/');
    assert.equal(url.searchParams.get('room_id'), '1234567890');
    assert.equal(url.searchParams.get('content'), '你好 世界');
    assert.equal(url.searchParams.get('type'), '0');
    assert.equal(url.searchParams.get('msToken'), 'ms-token');
    assert.ok(url.searchParams.get('a_bogus'));
    assert.match(seenOptions.headers.Cookie, /sessionid=session-cookie/);
    assert.equal(seenOptions.headers.Referer, 'https://live.douyin.com/646454278948');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await test('account service posts follow/unfollow with identity fields', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-dy-living-follow-'));
  const requests = [];
  const service = createAccountService({
    sessionPath: path.join(dir, 'account.json'),
    requestDelayMs: 0,
    fetch: async (url, options) => {
      requests.push({ url: String(url), options });
      return {
        ok: true,
        status: 200,
        headers: { get: () => null, getSetCookie: () => [] },
        text: async () => JSON.stringify({ status_code: 0 }),
      };
    },
  });
  try {
    service.jar.set('sessionid', 'session-cookie');
    service.jar.set('uid', '999');
    service.refreshProfile = async () => ({ uid: 'me', secUid: 'me' });
    const followed = await service.followUser({ secUid: 'anchor', uid: 'a1', action: 'follow' });
    assert.equal(followed.ok, true);
    assert.equal(followed.following, true);
    let request = requests[0];
    let url = new URL(request.url);
    assert.equal(url.pathname, '/aweme/v1/web/commit/follow/user/');
    let form = new URLSearchParams(request.options.body);
    assert.equal(form.get('action_type'), '1');
    assert.equal(form.get('type'), '1');
    assert.equal(form.get('user_id'), 'a1');
    assert.equal(form.get('sec_user_id'), 'anchor');
    assert.equal(request.options.headers['x-secsdk-csrf-token'], 'DOWNGRADE');
    assert.ok(request.options.headers['bd-ticket-guard-ree-public-key']);

    const unfollowed = await service.followUser({ secUid: 'anchor', uid: 'a1', action: 'unfollow' });
    assert.equal(unfollowed.following, false);
    request = requests[1];
    form = new URLSearchParams(request.options.body);
    assert.equal(form.get('action_type'), '0');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await test('account service normalizes followed users and followed live rooms', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-dy-living-following-'));
  const service = createAccountService({
    sessionPath: path.join(dir, 'account.json'),
    requestDelayMs: 0,
    fetch: async (url) => {
      const target = new URL(String(url));
      if (target.pathname.includes('/user/following/list/')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null, getSetCookie: () => [] },
          text: async () => JSON.stringify({
            status_code: 0,
            has_more: 0,
            followings: [{
              user_info: { uid: 'a1', sec_uid: 'anchor', nickname: '主播甲', unique_id: 'anchor-a' },
            }],
          }),
        };
      }
      if (target.pathname === '/webcast/web/feed/follow/') {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null, getSetCookie: () => [] },
          text: async () => JSON.stringify({
            status_code: 0,
            data: {
              rooms: [{
                owner: { id_str: 'a1', sec_uid: 'anchor', nickname: '主播甲' },
                web_rid: '646454278948',
                title: '正在直播',
                status: 2,
              }],
            },
          }),
        };
      }
      throw new Error(`unexpected request ${url}`);
    },
  });
  try {
    service.jar.set('sessionid', 'session-cookie');
    service.refreshProfile = async () => ({ uid: 'me', secUid: 'me', nickname: '我' });
    const following = await service.getFollowing();
    assert.equal(following.ok, true);
    assert.equal(following.users.length, 1);
    assert.equal(following.users[0].secUid, 'anchor');
    assert.equal(following.users[0].uniqueId, 'anchor-a');
    assert.equal(following.liveRooms.length, 1);
    assert.equal(following.liveRooms[0].roomId, '646454278948');
    assert.equal(following.liveRooms[0].secUid, 'anchor');
    assert.equal(following.liveRooms[0].live, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

console.log(`\n${passed} account tests passed`);
