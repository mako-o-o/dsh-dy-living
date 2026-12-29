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

console.log(`\n${passed} store tests passed`);
