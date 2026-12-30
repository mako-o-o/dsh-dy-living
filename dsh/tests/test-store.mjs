/**
 * Offline store tests for room naming fallbacks and persistence. They use a
 * tiny in-memory localStorage/window shim, so no browser or network is needed.
 */
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../src/client/store.js';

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

function makeStorage(initial = null) {
  const values = new Map();
  if (initial !== null) values.set(STORAGE_KEY, initial);
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function makeWindow() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of [...(listeners.get(type) || [])]) fn(event);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
  };
}

const prefs = {
  entryPlacement: 'sidebar',
  defaultQuality: 'origin',
  continueOffPanel: true,
  startAudioOnly: false,
  followLatest: true,
  playerSize: { width: 400, height: 284 },
};

const room = {
  roomId: '646454278948',
  title: '2026行稳致远',
  nickname: '与辉同行',
  inputRaw: '646454278948',
  lastQuality: 'origin',
  lastPlayedAt: 1798520622712,
  addedAt: 1798520621902,
  favorite: false,
};

const windowShim = makeWindow();
globalThis.window = windowShim;
globalThis.localStorage = makeStorage();
globalThis.fetch = async (_url, options = {}) => {
  let body = {};
  try {
    body = JSON.parse(options.body || '{}');
  } catch {
    body = {};
  }
  const statuses = {};
  for (const id of body.roomIds || []) {
    statuses[id] = {
      roomId: id,
      online: true,
      status: 2,
      title: room.title,
      nickname: room.nickname,
      checkedAt: Date.now(),
    };
  }
  return { ok: true, status: 200, json: async () => ({ ok: true, statuses }) };
};

const withRoom = JSON.stringify({ version: 1, prefs, rooms: [room] });
const withFavorite = JSON.stringify({
  version: 1,
  prefs,
  rooms: [{ ...room, favorite: true }],
});
const emptyRooms = JSON.stringify({ version: 1, prefs, rooms: [] });

await test('favorite toggles are written immediately with the room state', async () => {
  globalThis.localStorage = makeStorage(withRoom);
  const store = createStore();
  assert.equal(store.getState().rooms[0].favorite, false);
  assert.equal(store.toggleFavorite(room.roomId), true);
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.rooms[0].favorite, true);
  assert.equal(persisted.rooms[0].nickname, '与辉同行');
  store.dispose();
  assert.equal(windowShim.listenerCount('storage'), 0);
  assert.equal(windowShim.listenerCount('pagehide'), 0);
});

await test('a stale store with empty rooms does not overwrite on dispose', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  const stale = createStore();
  assert.equal(stale.getState().rooms.length, 0);
  // Simulate another window saving while this stale instance still has [].
  globalThis.localStorage.setItem(STORAGE_KEY, withFavorite);
  stale.dispose();
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.rooms.length, 1);
  assert.equal(persisted.rooms[0].favorite, true);
});

await test('storage events keep another open store in sync', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  const other = createStore();
  assert.equal(other.getState().rooms.length, 0);
  globalThis.localStorage.setItem(STORAGE_KEY, withFavorite);
  windowShim.dispatch('storage', { key: STORAGE_KEY, newValue: withFavorite });
  assert.equal(other.getState().rooms.length, 1);
  assert.equal(other.getState().rooms[0].favorite, true);
  other.dispose();
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.rooms[0].favorite, true);
});

await test('pending preference edits are flushed when the store is disposed', async () => {
  globalThis.localStorage = makeStorage(withRoom);
  const store = createStore();
  store.updatePrefs({ continueOffPanel: false });
  store.dispose();
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.prefs.continueOffPanel, false);
  assert.equal(persisted.rooms.length, 1);
});

await test('stopping playback keeps the room and its favorite intact', async () => {
  globalThis.localStorage = makeStorage(withFavorite);
  const store = createStore();
  assert.equal(store.getState().rooms[0].favorite, true);
  store.stopPlayback();
  const state = store.getState();
  assert.equal(state.playback.request, null);
  assert.equal(state.rooms.length, 1);
  assert.equal(state.rooms[0].roomId, room.roomId);
  assert.equal(state.rooms[0].favorite, true);
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.rooms.length, 1);
  assert.equal(persisted.rooms[0].favorite, true);
  store.dispose();
});

await test('returning to the workspace clears the room view but keeps favorites', async () => {
  globalThis.localStorage = makeStorage(withFavorite);
  const store = createStore();
  store.returnToWorkspace();
  const state = store.getState();
  assert.equal(state.activeRoomId, null);
  assert.equal(state.roomData, null);
  assert.equal(state.turns.length, 0);
  assert.equal(state.analysis, null);
  assert.equal(state.rooms.length, 1);
  assert.equal(state.rooms[0].roomId, room.roomId);
  assert.equal(state.rooms[0].favorite, true);
  const persisted = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
  assert.equal(persisted.rooms.length, 1);
  assert.equal(persisted.rooms[0].favorite, true);
  store.dispose();
});

const realFetch = globalThis.fetch;

function mockApi(routes) {
  globalThis.fetch = async (url, options = {}) => {
    const pathname = String(url).replace(/^.*\/dsh-dy-living/, '');
    let body = null;
    try {
      body = options.body ? JSON.parse(options.body) : null;
    } catch {
      body = null;
    }
    const handler = routes[pathname];
    if (!handler) throw new Error(`unexpected fetch: ${url}`);
    const data = typeof handler === 'function' ? await handler(body, url, options) : handler;
    return {
      ok: true,
      status: 200,
      json: async () => data,
    };
  };
  return () => {
    globalThis.fetch = realFetch;
  };
}

const loggedInUser = { uid: 'u1', secUid: 'me', nickname: '我', avatar: '' };

await test('account init reports a logged-out session without loading follows', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  let followingCalls = 0;
  const restore = mockApi({
    '/account/status': { ok: true, loggedIn: false, user: null },
    '/account/following': () => {
      followingCalls += 1;
      return { ok: true, users: [], liveRooms: [], fetchedAt: 1 };
    },
  });
  const store = createStore();
  try {
    await store.initAccount();
    assert.equal(store.getState().account.status, 'loggedOut');
    assert.equal(store.getState().account.user, null);
    assert.equal(followingCalls, 0);
  } finally {
    store.dispose();
    restore();
  }
});

await test('account init loads followed users and live rooms when logged in', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  const restore = mockApi({
    '/account/status': { ok: true, loggedIn: true, user: loggedInUser },
    '/account/following': {
      ok: true,
      users: [{ uid: 'a1', secUid: 'anchor', nickname: '主播甲', uniqueId: 'anchor-a' }],
      liveRooms: [{ roomId: room.roomId, title: room.title, nickname: '主播甲', live: true }],
      fetchedAt: 42,
    },
  });
  const store = createStore();
  try {
    await store.initAccount();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const account = store.getState().account;
    assert.equal(account.status, 'loggedIn');
    assert.equal(account.user.secUid, 'me');
    assert.equal(account.followingUsers.length, 1);
    assert.equal(account.followingUsers[0].nickname, '主播甲');
    assert.equal(account.followingLive.length, 1);
    assert.equal(account.followingLive[0].roomId, room.roomId);
    assert.equal(account.followingLoadedAt, 42);
  } finally {
    store.dispose();
    restore();
  }
});

await test('QR login polls to confirmation and switches to logged in', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  let checks = 0;
  const restore = mockApi({
    '/account/qr': {
      ok: true,
      token: 'qr-token',
      qrDataUrl: 'data:image/png;base64,AAAA',
      expireSeconds: 120,
    },
    '/account/qr/check': () => {
      checks += 1;
      return checks === 1
        ? { ok: true, state: 'scanned' }
        : { ok: true, state: 'confirmed', user: loggedInUser };
    },
    '/account/following': { ok: true, users: [], liveRooms: [], fetchedAt: 7 },
  });
  const store = createStore();
  try {
    await store.startQrLogin();
    assert.equal(store.getState().account.qr.token, 'qr-token');
    assert.equal(store.getState().account.qr.state, 'waiting');
    await store.pollQr('qr-token');
    assert.equal(store.getState().account.qr.state, 'scanned');
    await store.pollQr('qr-token');
    const account = store.getState().account;
    assert.equal(account.status, 'loggedIn');
    assert.equal(account.user.secUid, 'me');
    assert.equal(account.qr.state, 'confirmed');
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(store.getState().account.followingLoadedAt, 7);
  } finally {
    store.dispose();
    restore();
  }
});

await test('AI suggestion fills the reply draft without sending, then manual send clears it', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  let replyBody = null;
  const restore = mockApi({
    '/account/status': { ok: true, loggedIn: true, user: loggedInUser },
    '/account/following': { ok: true, users: [], liveRooms: [], fetchedAt: 1 },
    '/reply/suggest': { ok: true, text: '谢谢支持' },
    '/account/reply': (body) => {
      replyBody = body;
      return { ok: true };
    },
  });
  const store = createStore();
  try {
    await store.initAccount();
    const ok = await store.suggestReply({
      id: 'm1',
      content: '讲得真好',
      user: { name: '观众甲' },
    });
    assert.equal(ok, true);
    let reply = store.getState().reply;
    assert.equal(reply.draft, '@观众甲 谢谢支持');
    assert.equal(reply.targetId, 'm1');
    assert.equal(reply.busyId, '');
    assert.equal(reply.sending, false);
    assert.equal(reply.flowId, 'rf1');
    assert.equal(replyBody, null);
    const flows = store.getState().replyFlows;
    assert.equal(flows.length, 1);
    assert.equal(flows[0].userName, '观众甲');
    assert.equal(flows[0].question, '讲得真好');
    assert.equal(flows[0].answer, '谢谢支持');
    assert.equal(flows[0].status, 'done');
    assert.equal(flows[0].sent, false);

    store.getState().danmaku.status = 'connected';
    const sent = await store.sendReply(room.roomId);
    assert.equal(sent.ok, true);
    reply = store.getState().reply;
    assert.equal(reply.draft, '');
    assert.equal(reply.sending, false);
    assert.equal(reply.notice, '回复已发送');
    assert.equal(reply.flowId, '');
    assert.equal(store.getState().replyFlows[0].sent, true);
    assert.equal(store.getState().replyFlows[0].answer, '@观众甲 谢谢支持');
    assert.deepEqual(replyBody, { roomId: room.roomId, content: '@观众甲 谢谢支持' });
    assert.equal(store.getState().danmaku.messages.length, 0);
  } finally {
    store.dispose();
    restore();
  }
});

await test('reply send is blocked while danmaku is disconnected', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  let calls = 0;
  const restore = mockApi({
    '/account/status': { ok: true, loggedIn: true, user: loggedInUser },
    '/account/following': { ok: true, users: [], liveRooms: [], fetchedAt: 1 },
    '/reply/suggest': { ok: true, text: '谢谢支持' },
    '/account/reply': () => {
      calls += 1;
      return { ok: true };
    },
  });
  const store = createStore();
  try {
    await store.initAccount();
    await store.suggestReply({ id: 'm1', content: '讲得真好', user: { name: '观众甲' } });
    store.getState().danmaku.status = 'reconnecting';
    const result = await store.sendReply(room.roomId);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'DANMAKU_DISCONNECTED');
    assert.equal(calls, 0);
    assert.match(store.getState().reply.error, /重连/);
    assert.equal(store.getState().reply.draft, '@观众甲 谢谢支持');
    assert.equal(store.getState().replyFlows[0].sent, false);
    assert.match(store.getState().replyFlows[0].sendError, /重连/);
  } finally {
    store.dispose();
    restore();
  }
});

await test('reply send refuses to post without a login', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  let calls = 0;
  const restore = mockApi({
    '/account/reply': () => {
      calls += 1;
      return { ok: true };
    },
  });
  const store = createStore();
  try {
    store.setReplyDraft('你好');
    const result = await store.sendReply(room.roomId);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'NOT_LOGGED_IN');
    assert.equal(calls, 0);
    assert.match(store.getState().reply.error, /登录/);
  } finally {
    store.dispose();
    restore();
  }
});

await test('follow toggles update followed users and live rooms locally', async () => {
  const withOwner = JSON.stringify({
    version: 1,
    prefs,
    rooms: [{
      ...room,
      favorite: true,
      owner: { uid: 'a1', secUid: 'anchor', nickname: '主播甲', avatar: '' },
    }],
  });
  globalThis.localStorage = makeStorage(withOwner);
  const actions = [];
  const restore = mockApi({
    '/account/status': { ok: true, loggedIn: true, user: loggedInUser },
    '/account/following': { ok: true, users: [], liveRooms: [], fetchedAt: 1 },
    '/account/follow': (body) => {
      actions.push(body);
      return {
        ok: true,
        following: body.action !== 'unfollow',
        user: { secUid: body.secUid, uid: body.uid },
      };
    },
  });
  const store = createStore();
  try {
    await store.initAccount();
    await store.toggleFollow(room.roomId);
    let account = store.getState().account;
    assert.equal(account.followingUsers.length, 1);
    assert.equal(account.followingUsers[0].secUid, 'anchor');
    assert.equal(account.followingLive.length, 1);
    assert.equal(account.followingLive[0].roomId, room.roomId);
    assert.equal(store.isFollowing('anchor'), true);
    assert.equal(actions[0].action, 'follow');
    assert.equal(actions[0].secUid, 'anchor');
    assert.equal(actions[0].uid, 'a1');

    await store.toggleFollow(room.roomId);
    account = store.getState().account;
    assert.equal(account.followingUsers.length, 0);
    assert.equal(account.followingLive.length, 0);
    assert.equal(store.isFollowing('anchor'), false);
    assert.equal(actions[1].action, 'unfollow');
  } finally {
    store.dispose();
    restore();
  }
});

await test('browser login polls to confirmation and switches to logged in', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  const restore = mockApi({
    '/account/browser/start': { ok: true, state: 'opening', error: '', openedAt: 1 },
    '/account/browser/status': { ok: true, state: 'confirmed', error: '', user: loggedInUser, openedAt: 1 },
    '/account/browser/cancel': { ok: true, state: 'idle', error: '', user: null, openedAt: 0 },
    '/account/following': { ok: true, users: [], liveRooms: [], fetchedAt: 9 },
  });
  const store = createStore();
  try {
    await store.startBrowserLogin();
    assert.equal(store.getState().account.browserLogin.status, 'opening');
    await store.pollBrowserLogin();
    const account = store.getState().account;
    assert.equal(account.status, 'loggedIn');
    assert.equal(account.user.secUid, 'me');
    assert.equal(account.browserLogin.status, 'confirmed');
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(store.getState().account.followingLoadedAt, 9);
  } finally {
    store.dispose();
    restore();
  }
});

await test('browser login can be cancelled and returns to idle', async () => {
  globalThis.localStorage = makeStorage(emptyRooms);
  const restore = mockApi({
    '/account/browser/start': { ok: true, state: 'waiting', error: '', openedAt: 2 },
    '/account/browser/cancel': { ok: true, state: 'idle', error: '', user: null, openedAt: 0 },
  });
  const store = createStore();
  try {
    await store.startBrowserLogin();
    assert.equal(store.getState().account.browserLogin.status, 'waiting');
    await store.cancelBrowserLogin();
    assert.equal(store.getState().account.browserLogin.status, 'idle');
  } finally {
    store.dispose();
    restore();
  }
});

console.log(`\n${passed} store tests passed`);
