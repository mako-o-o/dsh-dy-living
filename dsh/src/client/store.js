/**
 * Runtime store for dsh-dy-living. One store is shared by the workspace,
 * settings section and the persistent player overlay.
 */

import { getCopy, normalizeLang, qualityFull, qualityName } from './copy.js';
import { buildDanmakuAnalysisPrompt, parseSseEvents, pickDanmakuSample } from './analysis.js';
import {
  clampSize,
  parseDirectRoomId,
  preferredProtocolFor,
  truncateText,
} from './helpers.js';

export const STORAGE_KEY = 'dsh-dy-living:v1';
export const API_BASE = '/dsh-dy-living';
export const PLAYER_DEFAULT_SIZE = Object.freeze({ width: 400, height: 284 });
const FINALIZE_TIMEOUT_MS = 9000;
const DM_BATCH_MS = 80;
const MAX_DM_STORED = 3000;
const MAX_ROOMS = 60;

function defaultPrefs() {
  return {
    entryPlacement: 'sidebar',
    defaultQuality: 'origin',
    continueOffPanel: true,
    startAudioOnly: false,
    followLatest: true,
    playerSize: { ...PLAYER_DEFAULT_SIZE },
  };
}

function sanitizePrefs(raw) {
  const base = defaultPrefs();
  if (!raw || typeof raw !== 'object') return base;
  const placement = raw.entryPlacement === 'settings' || raw.entryPlacement === 'both' ? raw.entryPlacement : 'sidebar';
  base.entryPlacement = placement;
  if (typeof raw.defaultQuality === 'string' && raw.defaultQuality.trim()) base.defaultQuality = raw.defaultQuality.trim();
  if (typeof raw.continueOffPanel === 'boolean') base.continueOffPanel = raw.continueOffPanel;
  if (typeof raw.startAudioOnly === 'boolean') base.startAudioOnly = raw.startAudioOnly;
  if (typeof raw.followLatest === 'boolean') base.followLatest = raw.followLatest;
  if (raw.playerSize && typeof raw.playerSize === 'object') {
    base.playerSize = clampSize(raw.playerSize.width, raw.playerSize.height);
  }
  return base;
}

function sanitizeRooms(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const rooms = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const roomId = String(item.roomId || '');
    if (!/^\d{4,24}$/.test(roomId) || seen.has(roomId)) continue;
    seen.add(roomId);
    rooms.push({
      roomId,
      title: typeof item.title === 'string' ? item.title.slice(0, 160) : '',
      nickname: typeof item.nickname === 'string' ? item.nickname.slice(0, 80) : '',
      inputRaw: typeof item.inputRaw === 'string' ? item.inputRaw.slice(0, 500) : '',
      lastQuality: typeof item.lastQuality === 'string' ? item.lastQuality : '',
      lastPlayedAt: Number.isFinite(Number(item.lastPlayedAt)) ? Number(item.lastPlayedAt) : 0,
      addedAt: Number.isFinite(Number(item.addedAt)) ? Number(item.addedAt) : Date.now(),
      favorite: item.favorite === true,
      owner: item.owner && typeof item.owner === 'object' ? {
        uid: String(item.owner.uid || ''),
        secUid: String(item.owner.secUid || ''),
        nickname: typeof item.owner.nickname === 'string' ? item.owner.nickname.slice(0, 80) : '',
        avatar: typeof item.owner.avatar === 'string' ? item.owner.avatar.slice(0, 500) : '',
      } : null,
    });
    if (rooms.length >= MAX_ROOMS) break;
  }
  rooms.sort((a, b) => (b.lastPlayedAt - a.lastPlayedAt) || (b.addedAt - a.addedAt));
  return rooms;
}

function loadPersisted() {
  let parsed = null;
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  return {
    prefs: sanitizePrefs(parsed?.prefs),
    rooms: sanitizeRooms(parsed?.rooms),
  };
}

function idlePlayback(surface = 'dock') {
  return {
    request: null,
    status: 'idle',
    error: null,
    surface,
    pictureOn: true,
    muted: false,
    autoplayMuted: false,
    autoCollapsed: false,
  };
}

function idleDanmaku() {
  return {
    status: 'idle',
    message: '',
    attempt: 0,
    messages: [],
    total: 0,
    paused: false,
    frozen: null,
    connectedAt: null,
  };
}

function idleDiscovery() {
  return {
    categories: [],
    categoriesStatus: 'idle',
    categoriesError: '',
    categoryRooms: {},
    search: { query: '', status: 'idle', results: [], matchedLinks: 0, error: '' },
  };
}

function idleAccount() {
  return {
    status: 'idle',
    user: null,
    error: '',
    qr: null,
    browserLogin: { status: 'idle', error: '', openedAt: 0 },
    followingUsers: [],
    followingLive: [],
    followingStatus: 'idle',
    followingError: '',
    followingLoadedAt: 0,
    followBusy: false,
    followError: '',
  };
}

function idleReply() {
  return {
    draft: '',
    targetId: '',
    targetName: '',
    busyId: '',
    sending: false,
    error: '',
    notice: '',
    code: '',
    flowId: '',
    focusAt: 0,
  };
}

function findLastIndex(list, predicate) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (predicate(list[i], i)) return i;
  }
  return -1;
}

export function createStore() {
  const saved = loadPersisted();
  let state = {
    lang: 'zh',
    prefs: saved.prefs,
    rooms: saved.rooms,
    activeRoomId: null,
    roomData: null,
    turns: [],
    playback: idlePlayback(saved.prefs.startAudioOnly ? 'audio' : 'dock'),
    sessionStartedAt: null,
    danmaku: idleDanmaku(),
    roomStatus: {},
    discovery: idleDiscovery(),
    workspaceMounted: false,
    sidebarVisible: false,
    rightSidebarAvailable: false,
    analysis: null,
    account: idleAccount(),
    reply: idleReply(),
    replyFlows: [],
  };

  const listeners = new Set();
  let disposed = false;
  let workspaceMounted = false;
  const sidebarVisibleIds = new Set();
  let openWorkspaceAction = null;
  let openRightSidebarAction = null;
  let analysisController = null;
  let analysisSeq = 0;
  let accountInitStarted = false;
  let qrPollTimer = null;
  let browserPollTimer = null;
  let qrSeq = 0;
  let replyNoticeTimer = null;
  let replyFlowSeq = 0;
  let surfaceTimer = null;
  let statusPollTimer = null;
  let statusInFlight = false;
  const statusPending = new Set();
  const statusActive = new Set();
  let searchSeq = 0;
  let categoriesSeq = 0;
  let persistTimer = null;
  let persistDirty = false;
  let sse = null;
  let sseRoomId = null;
  let sseInbox = [];
  let sseFlushTimer = null;
  let sseSeen = new Set();
  let opSeq = 0;
  let extractController = null;
  let loadSeq = 0;
  let turnSeq = 0;
  let stepSeq = 0;
  const finalizeTimers = new Map();
  let lastCommittedSize = { ...state.prefs.playerSize };

  function getState() {
    return state;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function emit(patch) {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        /* a broken view must not break the store */
      }
    }
  }

  function persistNow() {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    persistDirty = false;
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        prefs: state.prefs,
        rooms: state.rooms,
      }));
    } catch {
      /* localStorage may be unavailable; runtime state still works */
    }
  }

  function persistSoon() {
    persistDirty = true;
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistNow();
    }, 120);
  }

  function flushPendingPersist() {
    if (!persistDirty && !persistTimer) return;
    persistNow();
  }

  function handleStorage(event) {
    if (!event || event.key !== STORAGE_KEY || !event.newValue) return;
    // A local edit that has not reached disk yet wins over a stale peer.
    if (persistTimer) return;
    try {
      const parsed = JSON.parse(event.newValue);
      emit({
        prefs: sanitizePrefs(parsed?.prefs),
        rooms: sanitizeRooms(parsed?.rooms),
      });
    } catch {
      /* malformed values from another window must not break this one */
    }
  }

  function makeStep(kind, title, extra = {}) {
    stepSeq += 1;
    return { id: `st${stepSeq}`, kind, title, detail: '', state: 'running', ...extra };
  }

  function doneStep(kind, title, detail) {
    return makeStep(kind, title, { detail, state: 'done' });
  }

  function makeTurn(fields) {
    turnSeq += 1;
    return {
      id: `tr${turnSeq}`,
      kind: 'action',
      prompt: '',
      thinking: { preview: '', detail: '' },
      steps: [],
      reply: null,
      replyTone: 'normal',
      retryable: false,
      retry: null,
      status: 'running',
      pendingKind: null,
      pendingLoadId: null,
      pendingDanmaku: false,
      pendingPlayed: false,
      pendingQualityId: null,
      pendingQualityLabel: '',
      pendingProtocol: '',
      pendingTitle: '',
      roomId: null,
      inputRaw: '',
      startedAt: Date.now(),
      finishedAt: null,
      ...fields,
    };
  }

  function quickTurn({ kind, prompt, thinking, steps, reply, replyTone = 'normal', retryable = false, retry = null }) {
    return makeTurn({
      kind,
      prompt,
      thinking: thinking || { preview: '', detail: '' },
      steps: steps || [],
      reply,
      replyTone,
      retryable,
      retry,
      status: 'done',
      finishedAt: Date.now(),
    });
  }

  function cloneTurn(turn) {
    return {
      ...turn,
      thinking: { ...turn.thinking },
      steps: turn.steps.map((step) => ({ ...step })),
    };
  }

  function clearFinalizeTimer(turnId) {
    const timer = finalizeTimers.get(turnId);
    if (timer) {
      clearTimeout(timer);
      finalizeTimers.delete(turnId);
    }
  }

  function clearAllFinalizeTimers() {
    for (const timer of finalizeTimers.values()) clearTimeout(timer);
    finalizeTimers.clear();
  }

  function scheduleFinalizeTimeout(turnId) {
    clearFinalizeTimer(turnId);
    const timer = setTimeout(() => {
      finalizeTimers.delete(turnId);
      handleFinalizeTimeout(turnId);
    }, FINALIZE_TIMEOUT_MS);
    finalizeTimers.set(turnId, timer);
  }

  function finalizeTurn(turnId, {
    reply = null,
    replyTone = 'normal',
    retryable,
    retry,
    completeSteps = true,
    pendingStepDetail = '',
  } = {}) {
    const index = state.turns.findIndex((turn) => turn.id === turnId);
    if (index < 0) return;
    const turn = cloneTurn(state.turns[index]);
    if (reply !== null) turn.reply = reply;
    turn.replyTone = replyTone;
    if (retryable !== undefined) turn.retryable = retryable;
    if (retry !== undefined) turn.retry = retry;
    turn.status = 'done';
    turn.finishedAt = Date.now();
    if (completeSteps) {
      for (const step of turn.steps) {
        if (step.state === 'running') {
          step.state = 'done';
          if (!step.detail && pendingStepDetail) step.detail = pendingStepDetail;
        }
      }
    }
    const turns = state.turns.slice();
    turns[index] = turn;
    emit({ turns });
    clearFinalizeTimer(turnId);
  }

  function handleFinalizeTimeout(turnId) {
    const turn = state.turns.find((item) => item.id === turnId);
    if (!turn || turn.status !== 'running') return;
    const c = getCopy(state.lang);
    const p = c.process;
    const proto = String(turn.pendingProtocol || '').toUpperCase();
    const playing = state.playback.status === 'playing';
    if (turn.pendingKind === 'connect') {
      if (state.playback.status === 'error') {
        finalizeTurn(turnId, {
          reply: p.replyConnectFailed(state.playback.error || c.mediaErrorTitle),
          replyTone: 'error',
          retryable: true,
          retry: turn.retry,
        });
        return;
      }
      const dmOk = state.danmaku.status === 'connected';
      const reply = playing
        ? (dmOk
          ? p.replyConnect(turn.pendingTitle, turn.pendingQualityLabel, proto)
          : p.replyConnectNoDm(turn.pendingTitle, turn.pendingQualityLabel, proto))
        : p.replyConnectLoading(turn.pendingTitle, turn.pendingQualityLabel, proto);
      finalizeTurn(turnId, { reply, pendingStepDetail: p.dmStillConnecting });
    } else if (turn.pendingKind === 'quality') {
      if (state.playback.status === 'error') {
        finalizeTurn(turnId, {
          reply: p.replyQualityFailed(turn.pendingQualityLabel, state.playback.error || c.mediaErrorTitle),
          replyTone: 'error',
          retryable: true,
          retry: turn.retry,
        });
      } else if (playing) {
        finalizeTurn(turnId, { reply: p.replyQuality(turn.pendingQualityLabel, proto) });
      } else {
        finalizeTurn(turnId, { reply: p.replyQualityLoading(turn.pendingQualityLabel, proto) });
      }
    } else if (turn.pendingKind === 'danmaku') {
      if (state.danmaku.status === 'error') {
        finalizeTurn(turnId, {
          reply: p.replyDmRetryError(state.danmaku.message || c.dmFooterOffline),
          replyTone: 'error',
          retryable: true,
          retry: { kind: 'danmaku' },
        });
      } else if (state.danmaku.status === 'connected') {
        finalizeTurn(turnId, { reply: p.replyDmRetry });
      } else {
        finalizeTurn(turnId, { reply: p.replyDmRetryError(c.dmReconnecting), retryable: true, retry: { kind: 'danmaku' } });
      }
    }
  }

  function maybeFinalizeConnect(turnId) {
    const index = state.turns.findIndex((turn) => turn.id === turnId);
    if (index < 0) return;
    const turn = state.turns[index];
    if (turn.status !== 'running' || turn.pendingKind !== 'connect') return;
    if (!turn.pendingPlayed || !turn.pendingDanmaku) return;
    const c = getCopy(state.lang);
    const p = c.process;
    const proto = String(turn.pendingProtocol || '').toUpperCase();
    const dmOk = state.danmaku.status === 'connected';
    const reply = dmOk
      ? p.replyConnect(turn.pendingTitle, turn.pendingQualityLabel, proto)
      : p.replyConnectNoDm(turn.pendingTitle, turn.pendingQualityLabel, proto);
    finalizeTurn(turnId, { reply, pendingStepDetail: p.dmStillConnecting });
  }

  // ── persistence + preferences ───────────────────────────────────────────

  function setLang(localeId) {
    const next = normalizeLang(localeId);
    if (state.lang === next) return;
    emit({ lang: next });
  }

  function updatePrefs(patch) {
    const next = { ...state.prefs, ...patch };
    if (next.entryPlacement !== 'sidebar' && next.entryPlacement !== 'settings' && next.entryPlacement !== 'both') {
      next.entryPlacement = 'sidebar';
    }
    for (const key of ['continueOffPanel', 'startAudioOnly', 'followLatest']) {
      if (key in patch) next[key] = Boolean(patch[key]);
    }
    if (typeof next.defaultQuality !== 'string' || !next.defaultQuality) next.defaultQuality = 'origin';
    emit({ prefs: next });
    persistSoon();
  }

  function setPlayerSize(width, height) {
    const size = clampSize(width, height);
    const previous = state.prefs.playerSize;
    if (previous.width === size.width && previous.height === size.height) return size;
    emit({ prefs: { ...state.prefs, playerSize: size } });
    persistSoon();
    return size;
  }

  function commitResize() {
    const size = state.prefs.playerSize;
    if (size.width === lastCommittedSize.width && size.height === lastCommittedSize.height) return;
    lastCommittedSize = { ...size };
    persistNow();
    if (!state.playback.request || state.playback.surface !== 'dock' || state.playback.status === 'error') return;
    const c = getCopy(state.lang);
    const p = c.process;
    const turn = quickTurn({
      kind: 'resize',
      prompt: p.promptResize(size.width, size.height),
      thinking: { preview: p.resizeThoughtPreview(size.width, size.height), detail: p.resizeThoughtDetail },
      steps: [doneStep('resize', p.stepResize, p.detailResize(size.width, size.height))],
      reply: p.replyResize(size.width, size.height),
    });
    emit({ turns: [...state.turns, turn] });
  }

  function resetPlayerSize() {
    setPlayerSize(PLAYER_DEFAULT_SIZE.width, PLAYER_DEFAULT_SIZE.height);
    commitResize();
  }

  function roomDisplayTitle(room, c) {
    const nickname = room && typeof room.nickname === 'string' ? room.nickname.trim() : '';
    const title = room && typeof room.title === 'string' ? room.title.trim() : '';
    return nickname || title || `${c.roomIdFallback} ${room?.roomId || ''}`.trim();
  }

  function sortRooms(rooms) {
    return rooms.sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0) || (b.addedAt || 0) - (a.addedAt || 0));
  }

  function upsertRoom(partial, { touch = false } = {}) {
    const roomId = String(partial?.roomId || '');
    if (!/^\d{4,24}$/.test(roomId)) return null;
    const existingIndex = state.rooms.findIndex((room) => room.roomId === roomId);
    const clean = {};
    for (const key of ['title', 'nickname', 'inputRaw', 'lastQuality']) {
      if (typeof partial[key] === 'string' && partial[key].trim() !== '') clean[key] = partial[key].trim().slice(0, key === 'inputRaw' ? 500 : 160);
    }
    if (typeof partial.favorite === 'boolean') clean.favorite = partial.favorite;
    if (partial.owner && typeof partial.owner === 'object') {
      clean.owner = {
        uid: String(partial.owner.uid || ''),
        secUid: String(partial.owner.secUid || ''),
        nickname: typeof partial.owner.nickname === 'string' ? partial.owner.nickname.slice(0, 80) : '',
        avatar: typeof partial.owner.avatar === 'string' ? partial.owner.avatar.slice(0, 500) : '',
      };
    }
    if (Number.isFinite(Number(partial.lastPlayedAt))) clean.lastPlayedAt = Number(partial.lastPlayedAt);
    else if (touch) clean.lastPlayedAt = Date.now();
    let room;
    if (existingIndex >= 0) {
      room = { ...state.rooms[existingIndex], ...clean };
    } else {
      room = {
        roomId,
        title: '',
        nickname: '',
        inputRaw: '',
        lastQuality: '',
        lastPlayedAt: 0,
        addedAt: Date.now(),
        favorite: false,
        owner: null,
        ...clean,
      };
    }
    let rooms = state.rooms.slice();
    if (existingIndex >= 0) rooms[existingIndex] = room;
    else rooms.push(room);
    sortRooms(rooms);
    if (rooms.length > MAX_ROOMS) {
      const favorites = rooms.filter((item) => item.favorite).slice(0, MAX_ROOMS);
      const others = rooms.filter((item) => !item.favorite).slice(0, Math.max(0, MAX_ROOMS - favorites.length));
      rooms = sortRooms([...favorites, ...others]);
    }
    emit({ rooms });
    persistNow();
    return room;
  }

  function favoriteRoomIds() {
    return state.rooms.filter((room) => room.favorite).map((room) => room.roomId);
  }

  function toggleFavorite(roomId) {
    const id = String(roomId || '');
    const existing = state.rooms.find((room) => room.roomId === id);
    if (!existing) return false;
    const favorite = !existing.favorite;
    upsertRoom({ roomId: id, favorite });
    ensureStatusPolling();
    void refreshRoomStatuses([id]);
    return favorite;
  }

  function toggleFavoriteWithData(roomId, meta = {}) {
    const id = String(roomId || '');
    if (!/^\d{4,24}$/.test(id)) return false;
    const existing = state.rooms.find((room) => room.roomId === id);
    if (existing) return toggleFavorite(id);
    upsertRoom({
      roomId: id,
      title: typeof meta.title === 'string' ? meta.title : '',
      nickname: typeof meta.nickname === 'string' ? meta.nickname : '',
      favorite: true,
    });
    ensureStatusPolling();
    void refreshRoomStatuses([id]);
    return true;
  }

  function removeSavedRoom(roomId) {
    const id = String(roomId || '');
    const wasActive = state.activeRoomId === id;
    if (wasActive) {
      cancelPendingOperation();
      stopPlayback({ clearTimeline: true, quiet: true });
    }
    emit({ rooms: state.rooms.filter((room) => room.roomId !== id) });
    persistNow();
  }

  function writeRoomStatus(roomId, patch) {
    const id = String(roomId || '');
    if (!/^\d{4,24}$/.test(id)) return;
    const previous = state.roomStatus[id] || { roomId: id };
    const next = { ...previous, ...patch, roomId: id };
    if (!Number.isFinite(Number(next.checkedAt))) next.checkedAt = Date.now();
    emit({ roomStatus: { ...state.roomStatus, [id]: next } });
  }

  async function refreshRoomStatuses(ids) {
    const wanted = Array.isArray(ids)
      ? ids
      : [...favoriteRoomIds(), ...(state.activeRoomId ? [state.activeRoomId] : [])];
    const list = [];
    for (const raw of wanted) {
      const id = String(raw ?? '');
      if (/^\d{4,24}$/.test(id) && !statusPending.has(id) && !statusActive.has(id) && !list.includes(id)) list.push(id);
    }
    if (list.length === 0) return;
    for (const id of list) {
      statusPending.add(id);
      statusActive.add(id);
    }
    if (statusInFlight) return;
    statusInFlight = true;
    try {
      while (statusPending.size > 0 && !disposed) {
        const batch = [...statusPending].slice(0, 24);
        for (const id of batch) statusPending.delete(id);
        let data;
        try {
          data = await callApi('/status', { method: 'POST', body: { roomIds: batch } });
        } finally {
          for (const id of batch) statusActive.delete(id);
        }
        if (disposed) return;
        if (!data.ok || !data.statuses || typeof data.statuses !== 'object') continue;
        const next = { ...state.roomStatus };
        for (const id of batch) {
          const status = data.statuses[id];
          if (!status || typeof status !== 'object') continue;
          next[id] = {
            roomId: id,
            online: status.online === true,
            status: Number.isFinite(Number(status.status)) ? Number(status.status) : null,
            title: typeof status.title === 'string' ? status.title : '',
            nickname: typeof status.nickname === 'string' ? status.nickname : '',
            checkedAt: Number.isFinite(Number(status.checkedAt)) ? Number(status.checkedAt) : Date.now(),
            error: typeof status.error === 'string' ? status.error : '',
          };
        }
        emit({ roomStatus: next });
      }
    } finally {
      statusInFlight = false;
    }
  }

  function statusPollTick() {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const ids = favoriteRoomIds();
    if (state.activeRoomId && !ids.includes(state.activeRoomId)) ids.push(state.activeRoomId);
    if (ids.length > 0) void refreshRoomStatuses(ids);
  }

  function ensureStatusPolling() {
    if (statusPollTimer || disposed) return;
    statusPollTimer = setInterval(statusPollTick, 30000);
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', statusPollTick);
    }
  }

  function openDiscoveredRoom(room) {
    const id = String(room?.roomId || '');
    if (!/^\d{4,24}$/.test(id)) return;
    const existing = state.rooms.find((item) => item.roomId === id);
    upsertRoom({
      roomId: id,
      title: typeof room.title === 'string' ? room.title : '',
      nickname: typeof room.nickname === 'string' ? room.nickname : '',
      ...(existing ? { favorite: existing.favorite } : {}),
    });
    if (room.online === true) {
      writeRoomStatus(id, {
        online: true,
        status: Number.isFinite(Number(room.status)) ? Number(room.status) : 2,
        title: typeof room.title === 'string' ? room.title : '',
        nickname: typeof room.nickname === 'string' ? room.nickname : '',
        error: '',
      });
    }
    openRoom(id);
  }

  async function loadCategories(force = false) {
    const current = state.discovery;
    if (!force && (current.categoriesStatus === 'loading' || current.categories.length > 0)) return;
    const seq = ++categoriesSeq;
    emit({
      discovery: { ...current, categoriesStatus: 'loading', categoriesError: '' },
    });
    const data = await callApi(`/categories${force ? '?refresh=1' : ''}`);
    if (disposed || seq !== categoriesSeq) return;
    if (data.ok && Array.isArray(data.categories)) {
      emit({
        discovery: {
          ...state.discovery,
          categories: data.categories,
          categoriesStatus: 'ready',
          categoriesError: '',
        },
      });
    } else {
      emit({
        discovery: {
          ...state.discovery,
          categoriesStatus: 'error',
          categoriesError: data.message || '',
        },
      });
    }
  }

  async function loadCategoryRooms(path, { append = false, force = false } = {}) {
    const categoryId = String(path || '');
    if (!/^\d{1,4}_\d{1,8}(?:_\d{1,4}_\d{1,12})?$/.test(categoryId)) return;
    const current = state.discovery.categoryRooms[categoryId];
    if (!append && !force && current && (current.status === 'loading' || current.status === 'ready')) return;
    if (append && (!current || current.status !== 'ready' || current.loadingMore || !current.hasMore)) return;
    const offset = append ? String(current.offset || '0') : '0';
    const initial = append
      ? { ...current, loadingMore: true, error: '' }
      : { status: 'loading', rooms: [], offset: '0', hasMore: false, loadingMore: false, error: '' };
    emit({
      discovery: {
        ...state.discovery,
        categoryRooms: { ...state.discovery.categoryRooms, [categoryId]: initial },
      },
    });
    const data = await callApi(`/category/rooms?path=${encodeURIComponent(categoryId)}&offset=${encodeURIComponent(offset)}&count=15`);
    if (disposed) return;
    const latest = state.discovery.categoryRooms[categoryId] || initial;
    if (data.ok && Array.isArray(data.rooms)) {
      const seen = new Set();
      const rooms = [];
      for (const room of [...(append ? (latest.rooms || []) : []), ...data.rooms]) {
        const id = String(room?.roomId || '');
        if (!/^\d{4,24}$/.test(id) || seen.has(id)) continue;
        seen.add(id);
        rooms.push(room);
      }
      const next = {
        status: 'ready',
        rooms,
        offset: String(data.offset ?? ''),
        hasMore: Boolean(data.hasMore),
        loadingMore: false,
        error: '',
      };
      emit({
        discovery: {
          ...state.discovery,
          categoryRooms: { ...state.discovery.categoryRooms, [categoryId]: next },
        },
      });
    } else {
      const next = {
        ...latest,
        status: (latest.rooms && latest.rooms.length > 0) ? 'ready' : 'error',
        loadingMore: false,
        error: data.message || '',
      };
      emit({
        discovery: {
          ...state.discovery,
          categoryRooms: { ...state.discovery.categoryRooms, [categoryId]: next },
        },
      });
    }
  }

  async function searchRooms(query) {
    const value = String(query ?? '').trim();
    if (!value) return;
    const seq = ++searchSeq;
    emit({
      discovery: {
        ...state.discovery,
        search: { query: value, status: 'loading', results: [], matchedLinks: 0, error: '' },
      },
    });
    const data = await callApi('/search', { method: 'POST', body: { query: value } });
    if (disposed || seq !== searchSeq) return;
    if (data.ok && Array.isArray(data.results)) {
      const nextStatus = { ...state.roomStatus };
      for (const item of data.results) {
        const id = String(item?.roomId || '');
        if (!/^\d{4,24}$/.test(id) || item.online !== true) continue;
        nextStatus[id] = {
          roomId: id,
          online: true,
          status: Number.isFinite(Number(item.status)) ? Number(item.status) : 2,
          title: typeof item.title === 'string' ? item.title : '',
          nickname: typeof item.nickname === 'string' ? item.nickname : '',
          checkedAt: Date.now(),
          error: '',
        };
      }
      emit({
        roomStatus: nextStatus,
        discovery: {
          ...state.discovery,
          search: {
            query: value,
            status: 'ready',
            results: data.results,
            matchedLinks: Number(data.matchedLinks) || 0,
            error: '',
          },
        },
      });
    } else {
      emit({
        discovery: {
          ...state.discovery,
          search: {
            query: value,
            status: 'error',
            results: [],
            matchedLinks: 0,
            error: data.message || '',
          },
        },
      });
    }
  }

  function clearSearch() {
    searchSeq += 1;
    emit({
      discovery: {
        ...state.discovery,
        search: { query: '', status: 'idle', results: [], matchedLinks: 0, error: '' },
      },
    });
  }

  // ── media / quality helpers ─────────────────────────────────────────────

  function chooseQuality(qualities, preferredIds) {
    if (!Array.isArray(qualities) || qualities.length === 0) return null;
    const usable = qualities.filter((quality) => preferredProtocolFor(quality));
    if (usable.length === 0) return null;
    for (const id of preferredIds) {
      const match = usable.find((quality) => quality.id === id);
      if (match) return { quality: match, fellBack: id !== preferredIds[0], requestedId: preferredIds[0] };
    }
    return { quality: usable[0], fellBack: true, requestedId: preferredIds[0] };
  }

  function buildRoomData(room, quality) {
    const protocol = preferredProtocolFor(quality);
    return {
      roomId: room.roomId,
      title: room.title,
      nickname: room.nickname || '',
      owner: room.owner || null,
      qualities: room.qualities,
      currentQualityId: quality.id,
      currentQualityLabel: qualityFull(quality),
      currentProtocol: protocol,
    };
  }

  function makePlaybackRequest(room, quality, protocol, loadId, { newSession = false } = {}) {
    const previous = state.playback;
    return {
      ...previous,
      request: {
        loadId,
        url: quality.protocols[protocol],
        protocol,
        qualityId: quality.id,
        qualityLabel: qualityFull(quality),
        title: room.title,
        roomId: room.roomId,
      },
      status: 'loading',
      error: null,
      surface: newSession ? (state.prefs.startAudioOnly ? 'audio' : 'dock') : previous.surface,
      pictureOn: newSession ? true : previous.pictureOn,
      muted: newSession ? false : previous.muted,
      autoplayMuted: false,
      autoCollapsed: false,
    };
  }

  async function callExtract(input, signal) {
    const response = await fetch(`${API_BASE}/extract`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input }),
      credentials: 'same-origin',
      signal,
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') {
      return { ok: false, code: 'HTTP', message: `请求失败（${response.status}）` };
    }
    if (!response.ok && data.ok !== false) return { ...data, ok: false };
    return data;
  }

  async function callApi(path, { method = 'GET', body, signal } = {}) {
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
        signal,
      });
    } catch (error) {
      return { ok: false, code: error?.name === 'AbortError' ? 'ABORT' : 'NETWORK', message: '' };
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') {
      return { ok: false, code: 'HTTP', message: `请求失败（${response.status}）` };
    }
    if (!response.ok && data.ok !== false) return { ...data, ok: false };
    return data;
  }

  // ── SSE danmaku ─────────────────────────────────────────────────────────

  function closeSSE() {
    if (sse) {
      try {
        sse.close();
      } catch {
        /* ignore */
      }
      sse = null;
    }
    sseRoomId = null;
    sseInbox = [];
    sseSeen = new Set();
    if (sseFlushTimer) {
      clearTimeout(sseFlushTimer);
      sseFlushTimer = null;
    }
  }

  function scheduleDmFlush() {
    if (sseFlushTimer) return;
    sseFlushTimer = setTimeout(() => {
      sseFlushTimer = null;
      flushDmInbox();
    }, DM_BATCH_MS);
  }

  function flushDmInbox() {
    if (sseInbox.length === 0) return;
    const batch = sseInbox.splice(0, sseInbox.length);
    const existing = new Set(state.danmaku.messages.map((message) => message.id));
    const fresh = [];
    for (const message of batch) {
      if (!message || !message.id) continue;
      if (sseSeen.has(message.id) || existing.has(message.id)) continue;
      sseSeen.add(message.id);
      existing.add(message.id);
      fresh.push(message);
    }
    if (fresh.length === 0) return;
    if (sseSeen.size > 2500) {
      let remove = 500;
      for (const id of sseSeen) {
        sseSeen.delete(id);
        remove -= 1;
        if (remove <= 0) break;
      }
    }
    const dm = state.danmaku;
    const messages = [...dm.messages, ...fresh].slice(-MAX_DM_STORED);
    emit({
      danmaku: {
        ...dm,
        messages,
        total: dm.total + fresh.length,
        frozen: dm.paused ? dm.frozen : null,
      },
    });
  }

  function handleDmStatus(status) {
    if (!status || typeof status !== 'object') return;
    const allowed = new Set(['connecting', 'connected', 'reconnecting', 'ended', 'error']);
    const dm = state.danmaku;
    const nextState = allowed.has(status.state) ? status.state : 'error';
    const next = {
      ...dm,
      status: nextState,
      message: typeof status.message === 'string' ? status.message : '',
      attempt: Number(status.attempt) || 0,
      connectedAt: nextState === 'connected' ? (dm.connectedAt || Date.now()) : dm.connectedAt,
    };
    emit({ danmaku: next });
    if (nextState === 'connected' && state.reply.code === 'DANMAKU_DISCONNECTED') {
      emit({ reply: { ...state.reply, error: '', notice: '', code: '' } });
    }

    const index = findLastIndex(state.turns, (turn) => turn.pendingKind === 'connect' || turn.pendingKind === 'danmaku');
    if (index < 0) return;
    const turn = cloneTurn(state.turns[index]);
    const step = turn.steps.find((item) => item.kind === 'danmaku');
    if (!step) return;
    const c = getCopy(state.lang);
    const p = c.process;

    if (turn.status === 'done' && (nextState === 'connecting' || nextState === 'reconnecting')) return;
    let changed = false;
    if (nextState === 'connected') {
      step.state = 'done';
      step.detail = p.dmConnected;
      changed = true;
      turn.pendingDanmaku = true;
    } else if (nextState === 'connecting') {
      if (step.state !== 'error') {
        step.state = 'running';
        step.detail = p.dmConnecting;
        changed = true;
      }
    } else if (nextState === 'reconnecting') {
      step.state = 'running';
      step.detail = next.message || c.dmReconnecting;
      changed = true;
    } else if (nextState === 'error' || nextState === 'ended') {
      step.state = 'error';
      step.detail = next.message || c.dmFooterOffline;
      changed = true;
      turn.pendingDanmaku = true;
    }
    if (!changed) return;
    const turns = state.turns.slice();
    turns[index] = turn;
    emit({ turns });

    if (nextState === 'connected') {
      if (turn.pendingKind === 'danmaku' && turn.status === 'running') {
        finalizeTurn(turn.id, { reply: p.replyDmRetry });
      } else if (turn.pendingKind === 'connect') {
        maybeFinalizeConnect(turn.id);
      }
    } else if (nextState === 'error' || nextState === 'ended') {
      if (turn.pendingKind === 'danmaku' && turn.status === 'running') {
        finalizeTurn(turn.id, {
          reply: p.replyDmRetryError(next.message || c.dmFooterOffline),
          replyTone: 'error',
          retryable: true,
          retry: { kind: 'danmaku' },
        });
      } else if (turn.pendingKind === 'connect') {
        maybeFinalizeConnect(turn.id);
      }
    }
  }

  function openSSE(roomId) {
    closeSSE();
    if (disposed) return;
    if (typeof EventSource === 'undefined') {
      emit({ danmaku: { ...idleDanmaku(), status: 'error', message: getCopy(state.lang).dmUnsupported } });
      handleDmStatus({ state: 'error', message: getCopy(state.lang).dmUnsupported });
      return;
    }
    sseRoomId = roomId;
    sseSeen = new Set();
    sseInbox = [];
    emit({ danmaku: { ...idleDanmaku(), status: 'connecting' } });
    const es = new EventSource(`${API_BASE}/danmaku/stream?room=${encodeURIComponent(roomId)}`);
    sse = es;
    es.addEventListener('status', (event) => {
      if (sse !== es) return;
      try {
        handleDmStatus(JSON.parse(event.data));
      } catch {
        /* ignore malformed status */
      }
    });
    es.addEventListener('messages', (event) => {
      if (sse !== es) return;
      try {
        const data = JSON.parse(event.data);
        if (Array.isArray(data.messages)) {
          sseInbox.push(...data.messages);
          scheduleDmFlush();
        }
      } catch {
        /* ignore malformed batch */
      }
    });
    es.onerror = () => {
      if (sse !== es || state.danmaku.status === 'idle' || state.danmaku.status === 'ended') return;
      handleDmStatus({ state: 'reconnecting', message: getCopy(state.lang).dmReconnecting, attempt: state.danmaku.attempt + 1 });
    };
  }

  function retryDanmaku() {
    if (!state.playback.request || !state.roomData || !state.activeRoomId) return;
    if (state.danmaku.status === 'connected' || state.danmaku.status === 'connecting') return;
    const c = getCopy(state.lang);
    const p = c.process;
    const turn = makeTurn({
      kind: 'danmaku',
      prompt: p.promptRetryDm(),
      thinking: { preview: p.dmRetryThoughtPreview, detail: '' },
      steps: [makeStep('danmaku', p.reconnectDmStep, { detail: p.detailDmRetry })],
      pendingKind: 'danmaku',
      retry: { kind: 'danmaku' },
      roomId: state.activeRoomId,
    });
    emit({ turns: [...state.turns, turn] });
    openSSE(state.activeRoomId);
    scheduleFinalizeTimeout(turn.id);
  }

  // ── operations ──────────────────────────────────────────────────────────

  function cancelPendingOperation() {
    opSeq += 1;
    if (extractController) {
      try {
        extractController.abort();
      } catch {
        /* ignore */
      }
      extractController = null;
    }
  }

  function beginOperation() {
    cancelPendingOperation();
    extractController = new AbortController();
    return { token: opSeq, signal: extractController.signal };
  }

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
  }

  async function connectFlow(opts) {
    if (disposed) return;
    const { token, signal } = beginOperation();
    clearAllFinalizeTimers();
    closeSSE();
    abortAnalysis();
    const c = getCopy(state.lang);
    const p = c.process;
    const prefs = state.prefs;
    const isInput = opts.mode === 'input';
    const inputRaw = isInput ? String(opts.inputRaw ?? '').trim() : String(opts.roomId ?? '').trim();
    let targetRoomId = isInput ? (opts.directRoomId || null) : opts.roomId;
    const requestedQualityId = isInput
      ? prefs.defaultQuality
      : ((opts.room && opts.room.lastQuality) || prefs.defaultQuality);
    const requestedQualityLabel = qualityName(requestedQualityId, state.lang);
    const existingRoom = targetRoomId ? state.rooms.find((room) => room.roomId === targetRoomId) : null;
    if (targetRoomId) {
      upsertRoom({
        roomId: targetRoomId,
        inputRaw: isInput ? inputRaw : '',
        title: opts.room?.title || '',
        nickname: opts.room?.nickname || '',
        owner: opts.room?.owner || null,
      });
    }
    const displayTarget = targetRoomId ? targetRoomId : truncateText(inputRaw, 46);
    const promptText = isInput
      ? p.promptConnect(displayTarget, requestedQualityLabel)
      : p.promptOpenRoom(roomDisplayTitle(opts.room, c), opts.roomId, requestedQualityLabel);
    const retryInfo = targetRoomId ? { kind: 'room', value: targetRoomId } : { kind: 'input', value: inputRaw };
    const turn = makeTurn({
      kind: 'connect',
      prompt: promptText,
      thinking: { preview: p.connectThoughtPreview, detail: p.connectThoughtDetail(requestedQualityLabel) },
      steps: [makeStep('read', p.stepRead)],
      retry: retryInfo,
      roomId: targetRoomId,
      inputRaw,
    });
    const baseSurface = prefs.startAudioOnly ? 'audio' : 'dock';
    emit({
      activeRoomId: targetRoomId,
      roomData: null,
      turns: [turn],
      playback: idlePlayback(baseSurface),
      danmaku: idleDanmaku(),
      sessionStartedAt: null,
      analysis: null,
      replyFlows: [],
    });

    const started = nowMs();
    let data;
    let networkError = false;
    try {
      data = await callExtract(isInput ? inputRaw : opts.roomId, signal);
    } catch (error) {
      if (error?.name === 'AbortError' || token !== opSeq) return;
      networkError = true;
      data = null;
    }
    if (token !== opSeq || disposed) return;
    if (extractController === signal) extractController = null;
    const elapsed = Math.max(0, Math.round(nowMs() - started));

    const fail = (message, roomIdHint) => {
      const hint = roomIdHint && /^\d{4,24}$/.test(String(roomIdHint)) ? String(roomIdHint) : null;
      const savedId = hint || (opts.mode === 'room' ? opts.roomId : (isInput && opts.directRoomId ? opts.directRoomId : null));
      if (savedId) upsertRoom({ roomId: savedId, inputRaw: isInput ? inputRaw : '' });
      const idx = state.turns.findIndex((item) => item.id === turn.id);
      if (idx < 0) return;
      const current = cloneTurn(state.turns[idx]);
      const first = current.steps[0];
      if (first) {
        first.state = 'error';
        first.detail = message;
        first.durationMs = elapsed;
      }
      current.status = 'done';
      current.finishedAt = Date.now();
      current.replyTone = 'error';
      current.reply = networkError ? p.replyNetworkFailed() : p.replyConnectFailed(message);
      current.retryable = true;
      current.retry = savedId ? { kind: 'room', value: savedId } : { kind: 'input', value: inputRaw };
      const turns = state.turns.slice();
      turns[idx] = current;
      emit({
        turns,
        activeRoomId: savedId || null,
        roomData: null,
        playback: idlePlayback(prefs.startAudioOnly ? 'audio' : 'dock'),
        danmaku: idleDanmaku(),
        sessionStartedAt: null,
      });
      persistSoon();
    };

    if (!data || !data.ok) {
      const message = networkError
        ? p.replyNetworkFailed()
        : (data?.message || c.mediaErrorTitle);
      fail(message, data?.roomId);
      return;
    }

    const room = data;
    if (!/^\d{4,24}$/.test(String(room.roomId || '')) || !Array.isArray(room.qualities) || room.qualities.length === 0) {
      fail(c.mediaErrorTitle, room.roomId);
      return;
    }
    const picked = chooseQuality(room.qualities, [requestedQualityId, prefs.defaultQuality]);
    if (!picked) {
      fail(c.mediaErrorTitle, room.roomId);
      return;
    }
    const quality = picked.quality;
    const protocol = preferredProtocolFor(quality);
    const protoLabel = protocol.toUpperCase();
    const qLabel = qualityFull(quality);
    const title = String(room.title || '').trim() || `${c.roomIdFallback} ${room.roomId}`;
    const labels = room.qualities.map((item) => qualityFull(item));
    const loadId = ++loadSeq;

    const idx = state.turns.findIndex((item) => item.id === turn.id);
    if (idx < 0) return;
    const current = cloneTurn(state.turns[idx]);
    const readStep = current.steps.find((step) => step.kind === 'read') || current.steps[0];
    if (readStep) {
      readStep.state = 'done';
      readStep.detail = p.readDone(title);
      readStep.durationMs = elapsed;
    }
    current.steps.push({
      ...makeStep('extract', p.stepExtract),
      state: 'done',
      detail: p.extractDone(labels, room.qualities.length),
      durationMs: elapsed,
    });
    current.steps.push(doneStep(
      'quality',
      p.stepQuality,
      p.qualityDone(qLabel, protoLabel, picked.fellBack ? p.qualityFallbackNote : ''),
    ));
    current.steps.push(makeStep('danmaku', p.stepDanmaku, { detail: p.dmConnecting }));
    current.pendingKind = 'connect';
    current.pendingLoadId = loadId;
    current.pendingDanmaku = false;
    current.pendingPlayed = false;
    current.pendingQualityId = quality.id;
    current.pendingQualityLabel = qLabel;
    current.pendingProtocol = protocol;
    current.pendingTitle = title;
    current.retry = { kind: 'room', value: room.roomId };
    current.roomId = room.roomId;
    const turns = state.turns.slice();
    turns[idx] = current;

    const updatedRoom = upsertRoom({
      roomId: room.roomId,
      title,
      nickname: room.nickname || '',
      owner: room.owner || null,
      inputRaw: isInput ? inputRaw : (existingRoom?.inputRaw || ''),
      lastQuality: quality.id,
      lastPlayedAt: Date.now(),
    });
    const playback = makePlaybackRequest(updatedRoom || { ...room, title }, quality, protocol, loadId, { newSession: true });
    emit({
      turns,
      activeRoomId: room.roomId,
      roomData: buildRoomData({ ...room, title }, quality),
      playback,
      sessionStartedAt: Date.now(),
      danmaku: idleDanmaku(),
    });
    openSSE(room.roomId);
    writeRoomStatus(room.roomId, {
      online: true,
      status: Number.isFinite(Number(room.status)) ? Number(room.status) : 2,
      title,
      nickname: typeof room.nickname === 'string' ? room.nickname : '',
      error: '',
    });
    scheduleFinalizeTimeout(current.id);
  }

  function submitInput(raw) {
    const value = String(raw ?? '').trim();
    if (!value) return false;
    const direct = parseDirectRoomId(value);
    if (direct && state.rooms.some((room) => room.roomId === direct)) {
      openRoom(direct);
      return true;
    }
    void connectFlow({ mode: 'input', inputRaw: value, directRoomId: direct });
    return true;
  }

  function openRoom(roomId, roomMeta = null) {
    const id = String(roomId || '').trim();
    if (!id) return;
    const room = state.rooms.find((item) => item.roomId === id)
      || (roomMeta && String(roomMeta.roomId || '') === id ? roomMeta : null);
    if (!room) {
      if (/^\d{4,24}$/.test(id)) submitInput(id);
      return;
    }
    if (state.activeRoomId === id && state.playback.request && state.playback.status !== 'error') return;
    void connectFlow({ mode: 'room', roomId: id, room });
  }

  async function saveRoomFromInput(raw) {
    const value = String(raw ?? '').trim();
    if (!value) return { ok: false, message: '' };
    try {
      const data = await callExtract(value, undefined);
      if (data?.ok && /^\d{4,24}$/.test(String(data.roomId || ''))) {
        upsertRoom({
          roomId: data.roomId,
          title: data.title || '',
          nickname: data.nickname || '',
          inputRaw: value,
        });
        return { ok: true, roomId: data.roomId };
      }
      if (data?.roomId && /^\d{4,24}$/.test(String(data.roomId))) {
        upsertRoom({ roomId: data.roomId, inputRaw: value });
        return { ok: true, roomId: data.roomId, title: data.title || '' };
      }
      return { ok: false, message: data?.message || getCopy(state.lang).mediaErrorTitle };
    } catch {
      return { ok: false, message: getCopy(state.lang).process.replyNetworkFailed() };
    }
  }

  function switchQuality(qualityId) {
    const data = state.roomData;
    if (!data || !state.playback.request) return;
    const quality = data.qualities.find((item) => item.id === qualityId);
    if (!quality) return;
    if (data.currentQualityId === qualityId && state.playback.status !== 'error') return;
    const protocol = preferredProtocolFor(quality);
    if (!protocol) return;
    cancelPendingOperation();
    const c = getCopy(state.lang);
    const p = c.process;
    const qLabel = qualityFull(quality);
    const protoLabel = protocol.toUpperCase();
    const loadId = ++loadSeq;
    const turn = makeTurn({
      kind: 'quality',
      prompt: p.promptQuality(qLabel),
      thinking: { preview: p.qualityThoughtPreview, detail: p.qualityThoughtDetail(qLabel) },
      steps: [makeStep('quality', p.stepSwitchQuality)],
      retry: { kind: 'quality', value: qualityId },
      pendingKind: 'quality',
      pendingLoadId: loadId,
      pendingQualityId: quality.id,
      pendingQualityLabel: qLabel,
      pendingProtocol: protocol,
      pendingTitle: data.title,
      roomId: data.roomId,
    });
    const playback = {
      ...state.playback,
      request: {
        loadId,
        url: quality.protocols[protocol],
        protocol,
        qualityId: quality.id,
        qualityLabel: qLabel,
        title: data.title,
        roomId: data.roomId,
      },
      status: 'loading',
      error: null,
      autoplayMuted: false,
    };
    emit({
      turns: [...state.turns, turn],
      playback,
      roomData: {
        ...data,
        currentQualityId: quality.id,
        currentQualityLabel: qLabel,
        currentProtocol: protocol,
      },
    });
    upsertRoom({ roomId: data.roomId, lastQuality: quality.id, lastPlayedAt: Date.now() });
    scheduleFinalizeTimeout(turn.id);
  }

  function toggleMute() {
    if (!state.playback.request) return;
    const muted = !state.playback.muted;
    emit({ playback: { ...state.playback, muted, autoplayMuted: muted ? state.playback.autoplayMuted : false } });
  }

  function hidePlayer() {
    if (!state.playback.request || state.playback.surface === 'audio') return;
    const c = getCopy(state.lang);
    const p = c.process;
    const playback = { ...state.playback, surface: 'audio', autoCollapsed: false };
    if (state.playback.status === 'error') {
      emit({ playback });
      return;
    }
    const turn = quickTurn({
      kind: 'hide',
      prompt: p.promptHide(),
      thinking: { preview: p.hideThoughtPreview, detail: p.hideThoughtDetail },
      steps: [doneStep('playMode', p.stepPlayMode, p.detailHide)],
      reply: p.replyHide,
    });
    emit({ playback, turns: [...state.turns, turn] });
  }

  function showPlayer() {
    if (state.playback.surface !== 'audio') return;
    const c = getCopy(state.lang);
    const p = c.process;
    // "Show picture" from the audio pill should always bring the video layer back,
    // even if the picture was off before the player was collapsed.
    const playback = { ...state.playback, surface: 'dock', pictureOn: true, autoCollapsed: false };
    if (!state.playback.request) {
      emit({ playback });
      return;
    }
    if (state.playback.status !== 'error') {
      const turn = quickTurn({
        kind: 'show',
        prompt: p.promptShow(),
        thinking: { preview: p.showThoughtPreview, detail: p.showThoughtDetail },
        steps: [doneStep('playMode', p.stepPlayMode, p.detailShow)],
        reply: p.replyShow,
      });
      emit({ playback, turns: [...state.turns, turn] });
    } else {
      emit({ playback });
    }
    if (!workspaceMounted && sidebarVisibleIds.size === 0) openWorkspaceAction?.();
  }

  function togglePicture() {
    if (!state.playback.request || state.playback.surface !== 'dock') return;
    const turningOff = state.playback.pictureOn;
    const c = getCopy(state.lang);
    const p = c.process;
    const playback = { ...state.playback, pictureOn: !turningOff };
    if (state.playback.status === 'error') {
      emit({ playback });
      return;
    }
    const turn = quickTurn({
      kind: 'picture',
      prompt: turningOff ? p.promptPictureOff() : p.promptPictureOn(),
      thinking: turningOff
        ? { preview: p.pictureOffThoughtPreview, detail: p.pictureOffThoughtDetail }
        : { preview: p.showThoughtPreview, detail: p.showThoughtDetail },
      steps: [doneStep('picture', p.stepPicture, turningOff ? p.detailPictureOff : p.detailPictureOn)],
      reply: turningOff ? p.replyPictureOff : p.replyPictureOn,
    });
    emit({ playback, turns: [...state.turns, turn] });
  }

  function resetResizeDebounce() {
    /* resize commits are driven by the player host; nothing to cancel here */
  }

  function stopPlayback({ clearTimeline = false, quiet = false, reason = 'user' } = {}) {
    cancelPendingOperation();
    clearAllFinalizeTimers();
    closeSSE();
    abortAnalysis();
    resetResizeDebounce();
    let turns = state.turns.slice();
    let activeRoomId = state.activeRoomId;
    let roomData = state.roomData;
    const hadRequest = Boolean(state.playback.request);
    if (clearTimeline) {
      turns = [];
      activeRoomId = null;
      roomData = null;
    } else if (!quiet && hadRequest) {
      const c = getCopy(state.lang);
      const p = c.process;
      const turn = quickTurn({
        kind: 'stop',
        prompt: p.promptStop(),
        thinking: { preview: p.stopThoughtPreview, detail: p.stopThoughtDetail },
        steps: [doneStep('stop', p.stepStop, p.detailStop)],
        reply: reason === 'leave' ? p.replyLeaveStop : p.replyStop,
      });
      turns.push(turn);
    }
    const surface = state.prefs.startAudioOnly ? 'audio' : 'dock';
    emit({
      turns,
      activeRoomId,
      roomData,
      playback: idlePlayback(surface),
      danmaku: idleDanmaku(),
      sessionStartedAt: null,
      analysis: null,
      replyFlows: [],
    });
  }

  function returnToWorkspace() {
    // Leave the current room view and return to the discovery/hero workspace.
    // Saved rooms and favorites are intentionally untouched.
    stopPlayback({ clearTimeline: true, quiet: true });
  }

  function retryFailed(retry) {
    if (!retry || typeof retry !== 'object') return;
    if (retry.kind === 'room') openRoom(retry.value);
    else if (retry.kind === 'input') submitInput(retry.value);
    else if (retry.kind === 'quality') switchQuality(retry.value);
    else if (retry.kind === 'danmaku') retryDanmaku();
  }

  function retryActive() {
    if (state.activeRoomId) openRoom(state.activeRoomId);
    else {
      const last = findLastIndex(state.turns, (turn) => turn.retryable && turn.retry);
      if (last >= 0) retryFailed(state.turns[last].retry);
    }
  }

  function setDanmakuPaused(paused) {
    const dm = state.danmaku;
    const nextPaused = Boolean(paused);
    if (dm.paused === nextPaused) return;
    emit({
      danmaku: {
        ...dm,
        paused: nextPaused,
        frozen: nextPaused ? dm.messages.slice() : null,
      },
    });
  }

  function setFollowLatest(value) {
    updatePrefs({ followLatest: Boolean(value) });
  }

  // ── player events (from the overlay host) ──────────────────────────────

  function playerPlaying(loadId) {
    const request = state.playback.request;
    if (!request || request.loadId !== loadId) return;
    if (state.playback.status !== 'playing' || state.playback.error) {
      emit({ playback: { ...state.playback, status: 'playing', error: null } });
    }
    const index = findLastIndex(state.turns, (turn) => turn.pendingLoadId === loadId && turn.status === 'running');
    if (index < 0) return;
    const turn = cloneTurn(state.turns[index]);
    const p = getCopy(state.lang).process;
    if (turn.pendingKind === 'connect') {
      turn.pendingPlayed = true;
      const turns = state.turns.slice();
      turns[index] = turn;
      emit({ turns });
      maybeFinalizeConnect(turn.id);
    } else if (turn.pendingKind === 'quality') {
      const step = turn.steps.find((item) => item.kind === 'quality');
      if (step) {
        step.state = 'done';
        step.detail = p.qualityDone(turn.pendingQualityLabel, String(turn.pendingProtocol || '').toUpperCase(), '');
      }
      const turns = state.turns.slice();
      turns[index] = turn;
      emit({ turns });
      finalizeTurn(turn.id, { reply: p.replyQuality(turn.pendingQualityLabel, String(turn.pendingProtocol || '').toUpperCase()) });
    }
  }

  function playerBuffering(loadId) {
    const request = state.playback.request;
    if (!request || request.loadId !== loadId || state.playback.status === 'error') return;
    if (state.playback.status === 'buffering') return;
    emit({ playback: { ...state.playback, status: 'buffering' } });
  }

  function playerError(loadId, message) {
    const request = state.playback.request;
    if (!request || request.loadId !== loadId) return;
    const c = getCopy(state.lang);
    const p = c.process;
    const error = String(message || c.mediaErrorTitle);
    emit({ playback: { ...state.playback, status: 'error', error } });
    const index = findLastIndex(state.turns, (turn) => turn.pendingLoadId === loadId && turn.status === 'running');
    if (index < 0) return;
    const turn = cloneTurn(state.turns[index]);
    if (turn.pendingKind === 'connect') {
      const step = [...turn.steps].reverse().find((item) => item.kind === 'quality' || item.kind === 'extract');
      if (step) {
        step.state = 'error';
        step.detail = error;
      }
      const turns = state.turns.slice();
      turns[index] = turn;
      emit({ turns });
      finalizeTurn(turn.id, {
        reply: `${p.replyConnectFailed(error)} ${p.retryHint}`,
        replyTone: 'error',
        retryable: true,
        retry: turn.retry,
        pendingStepDetail: p.dmStillConnecting,
      });
    } else if (turn.pendingKind === 'quality') {
      const step = turn.steps.find((item) => item.kind === 'quality');
      if (step) {
        step.state = 'error';
        step.detail = error;
      }
      const turns = state.turns.slice();
      turns[index] = turn;
      emit({ turns });
      finalizeTurn(turn.id, {
        reply: p.replyQualityFailed(turn.pendingQualityLabel, error),
        replyTone: 'error',
        retryable: true,
        retry: turn.retry,
      });
    }
  }

  function playerEnded(loadId) {
    playerError(loadId, getCopy(state.lang).dmEmptyEnded);
  }

  function reportAutoplayMuted(loadId) {
    const request = state.playback.request;
    if (!request || request.loadId !== loadId) return;
    if (state.playback.muted && state.playback.autoplayMuted) return;
    emit({ playback: { ...state.playback, muted: true, autoplayMuted: true } });
  }

  function setWorkspaceMounted(mounted) {
    const next = Boolean(mounted);
    if (workspaceMounted === next) return;
    workspaceMounted = next;
    if (next) {
      if (surfaceTimer) {
        clearTimeout(surfaceTimer);
        surfaceTimer = null;
      }
      emit({ workspaceMounted: true });
      return;
    }
    emit({ workspaceMounted: false });
    scheduleLeaveIfNoSurface();
  }

  function scheduleLeaveIfNoSurface() {
    if (surfaceTimer) {
      clearTimeout(surfaceTimer);
      surfaceTimer = null;
    }
    surfaceTimer = setTimeout(() => {
      surfaceTimer = null;
      if (disposed || workspaceMounted || sidebarVisibleIds.size > 0) return;
      if (!state.playback.request) return;
      if (!state.prefs.continueOffPanel) {
        stopPlayback({ reason: 'leave' });
      } else if (state.playback.surface === 'dock') {
        emit({
          playback: { ...state.playback, surface: 'audio', autoCollapsed: true },
        });
      }
    }, 240);
  }

  function reportSidebarVisible(instanceId, visible) {
    const id = String(instanceId || 'default');
    const wasVisible = sidebarVisibleIds.has(id);
    if (visible) sidebarVisibleIds.add(id);
    else sidebarVisibleIds.delete(id);
    if (visible === wasVisible && state.sidebarVisible === (sidebarVisibleIds.size > 0)) return;
    const nextVisible = sidebarVisibleIds.size > 0;
    if (nextVisible) {
      if (surfaceTimer) {
        clearTimeout(surfaceTimer);
        surfaceTimer = null;
      }
      if (
        !workspaceMounted
        && state.playback.request
        && state.playback.surface === 'audio'
        && state.playback.autoCollapsed
      ) {
        emit({
          sidebarVisible: true,
          playback: { ...state.playback, surface: 'dock', autoCollapsed: false },
        });
        return;
      }
    }
    emit({ sidebarVisible: nextVisible });
    if (!nextVisible && !workspaceMounted) scheduleLeaveIfNoSurface();
  }

  function setOpenWorkspaceAction(action) {
    openWorkspaceAction = typeof action === 'function' ? action : null;
  }

  function setOpenRightSidebarAction(action) {
    openRightSidebarAction = typeof action === 'function' ? action : null;
    const available = Boolean(openRightSidebarAction);
    if (state.rightSidebarAvailable !== available) emit({ rightSidebarAvailable: available });
  }

  function openRightSidebar() {
    if (typeof openRightSidebarAction !== 'function') return false;
    try {
      const result = openRightSidebarAction();
      if (result && typeof result.catch === 'function') result.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  function abortAnalysis() {
    const controller = analysisController;
    analysisController = null;
    if (controller) {
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
    }
    analysisSeq += 1;
  }

  function stopAnalysis() {
    abortAnalysis();
    if (state.analysis && state.analysis.status === 'running') {
      emit({
        analysis: {
          ...state.analysis,
          status: 'stopped',
          finishedAt: Date.now(),
        },
      });
    }
  }

  function clearAnalysis() {
    abortAnalysis();
    if (state.analysis) emit({ analysis: null });
  }

  // ── 抖音账号 / 关注 / 回复 ─────────────────────────────────────────────

  function patchAccount(patch) {
    if (disposed) return;
    emit({ account: { ...state.account, ...patch } });
  }

  function updateReplyFlow(flowId, patch) {
    if (disposed || !flowId) return;
    let changed = false;
    const flows = state.replyFlows.map((flow) => {
      if (flow.id !== flowId) return flow;
      changed = true;
      return { ...flow, ...patch };
    });
    if (changed) emit({ replyFlows: flows });
  }

  function stopQrPoll() {
    if (qrPollTimer) {
      clearTimeout(qrPollTimer);
      qrPollTimer = null;
    }
  }

  function stopBrowserPoll() {
    if (browserPollTimer) {
      clearTimeout(browserPollTimer);
      browserPollTimer = null;
    }
  }

  function scheduleBrowserPoll(delay = 1500) {
    if (browserPollTimer || disposed) return;
    browserPollTimer = setTimeout(() => {
      browserPollTimer = null;
      void pollBrowserLogin();
    }, delay);
  }

  async function startBrowserLogin() {
    if (disposed) return false;
    stopQrPoll();
    qrSeq += 1;
    stopBrowserPoll();
    patchAccount({
      error: '',
      qr: null,
      browserLogin: { status: 'opening', error: '', openedAt: Date.now() },
    });
    const data = await callApi('/account/browser/start', { method: 'POST', body: {} });
    if (disposed) return false;
    if (!data?.ok) {
      patchAccount({
        browserLogin: {
          status: 'error',
          error: data?.message || getCopy(state.lang).accountFailed,
          openedAt: 0,
        },
      });
      return false;
    }
    patchAccount({
      browserLogin: {
        status: data.state || 'opening',
        error: data.error || '',
        openedAt: Number(data.openedAt) || Date.now(),
      },
    });
    scheduleBrowserPoll();
    return true;
  }

  async function pollBrowserLogin() {
    if (disposed) return;
    const current = state.account.browserLogin;
    if (!current || !['opening', 'waiting', 'confirming'].includes(current.status)) return;
    const data = await callApi('/account/browser/status');
    if (disposed) return;
    const latest = state.account.browserLogin;
    if (!latest || !['opening', 'waiting', 'confirming'].includes(latest.status)) return;
    if (!data?.ok) {
      patchAccount({
        browserLogin: {
          ...latest,
          status: 'error',
          error: data?.message || getCopy(state.lang).accountFailed,
        },
      });
      return;
    }
    if (data.state === 'confirmed') {
      patchAccount({
        status: 'loggedIn',
        user: data.user || null,
        error: '',
        browserLogin: { ...latest, status: 'confirmed', error: '' },
      });
      void refreshFollowing();
      return;
    }
    if (data.state === 'opening' || data.state === 'waiting' || data.state === 'confirming') {
      patchAccount({
        browserLogin: { ...latest, status: data.state, error: data.error || '' },
      });
      scheduleBrowserPoll();
      return;
    }
    patchAccount({
      browserLogin: {
        ...latest,
        status: data.state || 'closed',
        error: data.error || '',
      },
    });
  }

  async function cancelBrowserLogin() {
    stopBrowserPoll();
    const data = await callApi('/account/browser/cancel', { method: 'POST', body: {} });
    if (disposed) return data;
    patchAccount({ browserLogin: { status: 'idle', error: '', openedAt: 0 } });
    return data;
  }

  async function initAccount() {
    if (accountInitStarted || disposed) return;
    accountInitStarted = true;
    patchAccount({
      status: 'loading',
      error: '',
      browserLogin: { status: 'idle', error: '', openedAt: 0 },
    });
    const data = await callApi('/account/status');
    if (disposed) return;
    if (data?.ok) {
      const loggedIn = Boolean(data.loggedIn && data.user);
      patchAccount({
        status: loggedIn ? 'loggedIn' : 'loggedOut',
        user: data.user || null,
        error: data.error || '',
      });
      if (loggedIn) void refreshFollowing();
    } else {
      patchAccount({ status: 'error', error: data?.message || getCopy(state.lang).accountFailed });
    }
  }

  async function startQrLogin() {
    if (disposed) return false;
    stopQrPoll();
    stopBrowserPoll();
    const seq = ++qrSeq;
    patchAccount({
      error: '',
      qr: { token: '', dataUrl: '', state: 'loading', expireAt: 0, error: '', mfa: false, smsSent: false },
      browserLogin: { status: 'idle', error: '', openedAt: 0 },
    });
    const data = await callApi('/account/qr', { method: 'POST', body: {} });
    if (disposed || seq !== qrSeq) return false;
    if (!data?.ok) {
      patchAccount({
        qr: {
          ...(state.account.qr || {}),
          state: 'error',
          error: data?.message || getCopy(state.lang).accountFailed,
        },
      });
      return false;
    }
    const qr = {
      token: data.token,
      dataUrl: data.qrDataUrl,
      state: 'waiting',
      expireAt: Date.now() + (Number(data.expireSeconds) || 120) * 1000,
      error: '',
      mfa: false,
      smsSent: false,
    };
    patchAccount({ qr });
    scheduleQrPoll(qr.token, seq);
    return true;
  }

  function scheduleQrPoll(token, seq, delay = 2000) {
    stopQrPoll();
    qrPollTimer = setTimeout(() => {
      qrPollTimer = null;
      void pollQr(token, seq);
    }, delay);
  }

  async function pollQr(token, seq = qrSeq) {
    if (disposed || seq !== qrSeq) return;
    const current = state.account.qr;
    if (!current || current.token !== token || current.state === 'mfa') return;
    const data = await callApi('/account/qr/check', { method: 'POST', body: { token } });
    if (disposed || seq !== qrSeq || !state.account.qr || state.account.qr.token !== token) return;
    if (data?.ok) {
      if (data.state === 'confirmed') {
        stopQrPoll();
        patchAccount({
          status: 'loggedIn',
          user: data.user || null,
          error: '',
          qr: { ...state.account.qr, state: 'confirmed', error: '' },
        });
        void refreshFollowing();
        return;
      }
      if (data.state === 'expired' || data.state === 'error') {
        patchAccount({ qr: { ...state.account.qr, state: data.state, error: data?.message || '' } });
        return;
      }
      if (data.state === 'mfa') {
        patchAccount({ qr: { ...state.account.qr, state: 'mfa', mfa: true, smsSent: Boolean(state.account.qr.smsSent), error: '' } });
        return;
      }
      patchAccount({ qr: { ...state.account.qr, state: data.state || 'waiting', error: '' } });
      scheduleQrPoll(token, seq);
      return;
    }
    if (data?.code === 'QR_EXPIRED') {
      patchAccount({ qr: { ...state.account.qr, state: 'expired', error: data.message || '' } });
      return;
    }
    if (data?.code === 'NETWORK' || data?.code === 'TIMEOUT') {
      scheduleQrPoll(token, seq, 3000);
      return;
    }
    patchAccount({ qr: { ...state.account.qr, state: 'error', error: data?.message || getCopy(state.lang).accountFailed } });
  }

  async function sendQrSms() {
    const qr = state.account.qr;
    if (!qr?.token) return false;
    const data = await callApi('/account/qr/sms/send', { method: 'POST', body: { token: qr.token } });
    if (disposed || !state.account.qr || state.account.qr.token !== qr.token) return false;
    if (!data?.ok) {
      patchAccount({ qr: { ...state.account.qr, error: data?.message || getCopy(state.lang).accountFailed } });
      return false;
    }
    patchAccount({ qr: { ...state.account.qr, smsSent: true, error: '' } });
    return true;
  }

  async function verifyQrSms(code) {
    const qr = state.account.qr;
    if (!qr?.token) return false;
    const value = String(code || '').trim();
    if (!value) {
      patchAccount({ qr: { ...state.account.qr, error: getCopy(state.lang).smsCodeRequired } });
      return false;
    }
    const data = await callApi('/account/qr/sms/verify', { method: 'POST', body: { token: qr.token, code: value } });
    if (disposed || !state.account.qr || state.account.qr.token !== qr.token) return false;
    if (!data?.ok) {
      patchAccount({ qr: { ...state.account.qr, error: data?.message || getCopy(state.lang).accountFailed } });
      return false;
    }
    patchAccount({ qr: { ...state.account.qr, state: 'waiting', mfa: false, smsSent: false, error: '' } });
    scheduleQrPoll(qr.token, qrSeq, 900);
    return true;
  }

  function cancelQrLogin() {
    stopQrPoll();
    qrSeq += 1;
    if (state.account.qr) patchAccount({ qr: null });
  }

  async function logoutAccount() {
    stopQrPoll();
    stopBrowserPoll();
    qrSeq += 1;
    const data = await callApi('/account/logout', { method: 'POST', body: {} });
    if (disposed) return;
    if (data?.ok) {
      patchAccount({ ...idleAccount(), status: 'loggedOut' });
    } else {
      patchAccount({ error: data?.message || getCopy(state.lang).accountFailed });
    }
    return data;
  }

  async function refreshFollowing() {
    if (disposed || !state.account.user) return;
    patchAccount({ followingStatus: 'loading', followingError: '' });
    const data = await callApi('/account/following');
    if (disposed) return;
    if (data?.ok) {
      patchAccount({
        followingStatus: 'idle',
        followingUsers: Array.isArray(data.users) ? data.users : [],
        followingLive: Array.isArray(data.liveRooms) ? data.liveRooms : [],
        followingLoadedAt: Number(data.fetchedAt) || Date.now(),
        followingError: data.liveError || '',
      });
      return;
    }
    if (data?.code === 'NOT_LOGGED_IN') {
      patchAccount({ ...idleAccount(), status: 'loggedOut', followingError: data.message || '' });
      return;
    }
    patchAccount({ followingStatus: 'error', followingError: data?.message || getCopy(state.lang).followingFailed });
  }

  function isFollowing(secUid) {
    const id = String(secUid || '');
    if (!id) return false;
    return state.account.followingUsers.some((user) => user.secUid === id);
  }

  async function toggleFollow(roomId = state.activeRoomId) {
    const id = String(roomId || '').trim();
    if (!id) return { ok: false, message: getCopy(state.lang).followingNoRoom };
    if (!state.account.user) return { ok: false, code: 'NOT_LOGGED_IN', message: getCopy(state.lang).replyNeedLogin };
    if (state.account.followBusy) return { ok: false, message: '' };
    const owner = (state.roomData?.roomId === id ? state.roomData?.owner : null)
      || state.rooms.find((room) => room.roomId === id)?.owner
      || state.account.followingLive.find((room) => room.roomId === id)
      || {};
    const secUid = owner.secUid || '';
    const uid = owner.uid || '';
    const following = isFollowing(secUid);
    patchAccount({ followBusy: true, followError: '' });
    const data = await callApi('/account/follow', {
      method: 'POST',
      body: { roomId: id, secUid, uid, action: following ? 'unfollow' : 'follow' },
    });
    if (disposed) return data;
    if (!data?.ok) {
      patchAccount({ followBusy: false, followError: data?.message || getCopy(state.lang).followFailed });
      return data;
    }
    let users = state.account.followingUsers.slice();
    let live = state.account.followingLive.slice();
    const targetSec = secUid || data.user?.secUid || '';
    if (data.following) {
      if (targetSec && !users.some((user) => user.secUid === targetSec)) {
        users.push({
          secUid: targetSec,
          uid: uid || data.user?.uid || '',
          nickname: owner.nickname || state.roomData?.nickname || state.rooms.find((room) => room.roomId === id)?.nickname || '',
          avatar: owner.avatar || '',
          uniqueId: '',
        });
      }
      if (!live.some((room) => room.roomId === id)) {
        const saved = state.rooms.find((room) => room.roomId === id) || {};
        live.push({
          roomId: id,
          title: state.roomData?.title || saved.title || `直播间 ${id}`,
          nickname: owner.nickname || state.roomData?.nickname || saved.nickname || '',
          secUid: targetSec,
          uid,
          avatar: owner.avatar || '',
          live: true,
          status: 2,
          viewerCount: null,
        });
      }
    } else {
      users = users.filter((user) => user.secUid !== targetSec && (!uid || user.uid !== uid));
      live = live.filter((room) => room.roomId !== id && (!targetSec || room.secUid !== targetSec));
    }
    patchAccount({ followBusy: false, followingUsers: users, followingLive: live, followError: '' });
    return data;
  }

  function scheduleReplyNoticeClear() {
    if (replyNoticeTimer) clearTimeout(replyNoticeTimer);
    replyNoticeTimer = setTimeout(() => {
      replyNoticeTimer = null;
      if (disposed) return;
      if (state.reply.notice || state.reply.error) {
        emit({ reply: { ...state.reply, notice: '', error: '', code: '' } });
      }
    }, 3200);
  }

  function setReplyDraft(draft) {
    emit({ reply: { ...state.reply, draft: String(draft ?? ''), error: '', notice: '', code: '' } });
  }

  function appendReplyMention(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const current = String(state.reply.draft || '');
    const separator = current && !/\s$/.test(current) ? ' ' : '';
    emit({
      reply: {
        ...state.reply,
        draft: `${current}${separator}@${clean} `,
        targetName: clean,
        error: '',
        notice: '',
        code: '',
        focusAt: Date.now(),
      },
    });
  }

  async function suggestReply(message) {
    if (disposed || state.reply.busyId) return false;
    const content = String(message?.content || '').trim();
    if (!content) return false;
    const messageId = String(message.id || '');
    const name = String(message.user?.name || '').trim();
    const roomId = state.activeRoomId || state.playback?.request?.roomId || '';
    replyFlowSeq += 1;
    const flowId = `rf${replyFlowSeq}`;
    const flow = {
      id: flowId,
      roomId,
      messageId,
      userName: name,
      question: content,
      answer: '',
      status: 'running',
      error: '',
      sendError: '',
      sent: false,
      sentAt: 0,
      provider: '',
      model: '',
      createdAt: Date.now(),
    };
    emit({
      replyFlows: [...state.replyFlows, flow].slice(-20),
      reply: {
        ...state.reply,
        flowId,
        busyId: messageId,
        targetId: messageId,
        targetName: name,
        error: '',
        notice: '',
        code: '',
      },
    });
    const room = state.rooms.find((item) => item.roomId === roomId) || null;
    const data = await callApi('/reply/suggest', {
      method: 'POST',
      body: {
        roomTitle: state.roomData?.title || room?.title || '',
        nickname: state.roomData?.nickname || room?.nickname || '',
        userName: message.user?.name || '',
        content,
        lang: state.lang,
      },
    });
    if (disposed) return false;
    if (!data?.ok) {
      const messageText = data?.message || getCopy(state.lang).replySuggestFailed;
      updateReplyFlow(flowId, { status: 'error', error: messageText });
      emit({ reply: { ...state.reply, busyId: '', flowId: '', error: messageText } });
      scheduleReplyNoticeClear();
      return false;
    }
    const text = data.text || '';
    updateReplyFlow(flowId, {
      status: 'done',
      answer: text,
      provider: data.provider || '',
      model: data.model || '',
      error: '',
    });
    emit({
      reply: {
        ...state.reply,
        busyId: '',
        flowId,
        targetId: messageId,
        targetName: name,
        draft: `${name ? `@${name} ` : ''}${text}`,
        focusAt: Date.now(),
        notice: getCopy(state.lang).replyFilled,
        error: '',
      },
    });
    scheduleReplyNoticeClear();
    return true;
  }

  async function sendReply(roomIdOverride = '') {
    if (disposed || state.reply.sending) return { ok: false };
    const content = String(state.reply.draft || '').trim();
    if (!content) return { ok: false, code: 'EMPTY', message: '' };
    if (!state.account.user) {
      emit({ reply: { ...state.reply, error: getCopy(state.lang).replyNeedLogin, notice: '' } });
      scheduleReplyNoticeClear();
      return { ok: false, code: 'NOT_LOGGED_IN', message: getCopy(state.lang).replyNeedLogin };
    }
    const roomId = String(roomIdOverride || state.activeRoomId || state.playback?.request?.roomId || '').trim();
    if (!roomId) return { ok: false, code: 'NO_ROOM', message: '' };
    if (state.danmaku.status !== 'connected') {
      const message = getCopy(state.lang).replyNeedDanmaku;
      if (state.reply.flowId) updateReplyFlow(state.reply.flowId, { sendError: message });
      emit({
        reply: {
          ...state.reply,
          sending: false,
          error: message,
          notice: '',
          code: 'DANMAKU_DISCONNECTED',
        },
      });
      return { ok: false, code: 'DANMAKU_DISCONNECTED', message };
    }
    emit({ reply: { ...state.reply, sending: true, error: '', notice: '' } });
    const data = await callApi('/account/reply', { method: 'POST', body: { roomId, content } });
    if (disposed) return data;
    if (!data?.ok) {
      const messageText = data?.message || getCopy(state.lang).replyFailed;
      if (state.reply.flowId) updateReplyFlow(state.reply.flowId, { sendError: messageText });
      emit({ reply: { ...state.reply, sending: false, error: messageText, notice: '' } });
      scheduleReplyNoticeClear();
      return data || { ok: false };
    }
    if (state.reply.flowId) {
      updateReplyFlow(state.reply.flowId, {
        sent: true,
        sentAt: Date.now(),
        answer: content,
        sendError: '',
      });
    }
    emit({
      reply: {
        ...state.reply,
        sending: false,
        draft: '',
        targetId: '',
        targetName: '',
        flowId: '',
        error: '',
        notice: getCopy(state.lang).replySent,
        code: '',
      },
    });
    scheduleReplyNoticeClear();
    return data;
  }

  async function startAnalysis() {
    if (disposed) return false;
    const prompt = buildDanmakuAnalysisPrompt(state, state.lang);
    if (!prompt) return false;
    abortAnalysis();
    const token = ++analysisSeq;
    const c = getCopy(state.lang);
    const sample = pickDanmakuSample(state.danmaku.messages);
    const controller = new AbortController();
    analysisController = controller;
    emit({
      analysis: {
        status: 'running',
        prompt,
        promptChars: prompt.length,
        sampleCount: sample.length,
        roomId: state.activeRoomId || state.playback?.request?.roomId || '',
        startedAt: Date.now(),
        finishedAt: null,
        answer: '',
        error: '',
        code: '',
        provider: '',
        model: '',
        truncated: false,
      },
    });
    // The result belongs in the workspace left column, even when the button was
    // pressed in the right sidebar. It never creates or touches a conversation.
    if (!workspaceMounted) {
      try {
        openWorkspaceAction?.();
      } catch {
        /* ignore */
      }
    }
    try {
      const response = await fetch(`${API_BASE}/analyze`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt }),
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (token !== analysisSeq) return true;
      const contentType = response.headers?.get?.('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        let data = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }
        if (token !== analysisSeq) return true;
        emit({
          analysis: {
            ...state.analysis,
            status: 'error',
            error: data?.message || `请求失败（${response.status}）`,
            code: data?.code || 'ANALYSIS_FAILED',
            finishedAt: Date.now(),
          },
        });
        return false;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let answer = '';
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (token !== analysisSeq) {
          try {
            await reader.cancel();
          } catch {
            /* ignore */
          }
          return true;
        }
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseEvents(buffer);
        buffer = parsed.rest;
        for (const item of parsed.events) {
          if (token !== analysisSeq) return true;
          const payload = item.payload || {};
          if (item.event === 'meta') {
            emit({
              analysis: {
                ...state.analysis,
                provider: typeof payload.provider === 'string' ? payload.provider : '',
                model: typeof payload.model === 'string' ? payload.model : '',
              },
            });
          } else if (item.event === 'delta') {
            const text = typeof payload.text === 'string' ? payload.text : '';
            if (text) {
              answer += text;
              emit({ analysis: { ...state.analysis, answer } });
            }
          } else if (item.event === 'done') {
            if (typeof payload.text === 'string') answer = payload.text;
            emit({
              analysis: {
                ...state.analysis,
                answer,
                status: 'done',
                truncated: Boolean(payload.truncated),
                finishedAt: Date.now(),
              },
            });
            finished = true;
          } else if (item.event === 'error') {
            emit({
              analysis: {
                ...state.analysis,
                status: 'error',
                error: typeof payload.message === 'string' ? payload.message : '',
                code: typeof payload.code === 'string' ? payload.code : '',
                finishedAt: Date.now(),
              },
            });
            finished = true;
          }
        }
      }
      if (token !== analysisSeq) return true;
      if (!finished && state.analysis && state.analysis.status === 'running') {
        emit({
          analysis: {
            ...state.analysis,
            status: 'error',
            error: c.analysisIncomplete,
            code: 'INCOMPLETE_STREAM',
            finishedAt: Date.now(),
          },
        });
        return false;
      }
      return state.analysis?.status !== 'error';
    } catch (error) {
      if (token !== analysisSeq) return true;
      if (error?.name === 'AbortError') {
        if (state.analysis && state.analysis.status === 'running') {
          emit({
            analysis: {
              ...state.analysis,
              status: 'stopped',
              finishedAt: Date.now(),
            },
          });
        }
        return true;
      }
      emit({
        analysis: {
          ...state.analysis,
          status: 'error',
          error: error?.message || '',
          code: typeof error?.code === 'string' ? error.code : 'ANALYSIS_FAILED',
          finishedAt: Date.now(),
        },
      });
      return false;
    } finally {
      if (analysisController === controller) analysisController = null;
    }
  }

  function isWorkspaceMounted() {
    return workspaceMounted;
  }

  function dispose() {
    disposed = true;
    if (qrPollTimer) {
      clearTimeout(qrPollTimer);
      qrPollTimer = null;
    }
    if (browserPollTimer) {
      clearTimeout(browserPollTimer);
      browserPollTimer = null;
    }
    if (replyNoticeTimer) {
      clearTimeout(replyNoticeTimer);
      replyNoticeTimer = null;
    }
    if (surfaceTimer) {
      clearTimeout(surfaceTimer);
      surfaceTimer = null;
    }
    if (statusPollTimer) {
      clearInterval(statusPollTimer);
      statusPollTimer = null;
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', statusPollTick);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pagehide', flushPendingPersist);
      window.removeEventListener('storage', handleStorage);
    }
    cancelPendingOperation();
    clearAllFinalizeTimers();
    closeSSE();
    abortAnalysis();
    // Only flush a real pending edit. A stale plugin instance (for example one
    // left behind by a hot reload) must never overwrite a newer saved state
    // with its empty in-memory rooms.
    flushPendingPersist();
    listeners.clear();
  }

  // Persist pending edits before the page unloads; keep separate windows/tabs
  // (including an embedded panel that owns another Store) in sync.
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', flushPendingPersist);
    window.addEventListener('storage', handleStorage);
  }
  if (saved.rooms.some((room) => room.favorite)) {
    ensureStatusPolling();
    void refreshRoomStatuses();
  }

  return {
    getState,
    subscribe,
    setLang,
    updatePrefs,
    setPlayerSize,
    commitResize,
    resetPlayerSize,
    removeSavedRoom,
    toggleFavorite,
    toggleFavoriteWithData,
    openDiscoveredRoom,
    refreshRoomStatuses,
    loadCategories,
    loadCategoryRooms,
    searchRooms,
    clearSearch,
    submitInput,
    openRoom,
    saveRoomFromInput,
    switchQuality,
    toggleMute,
    hidePlayer,
    showPlayer,
    togglePicture,
    stopPlayback,
    returnToWorkspace,
    retryFailed,
    retryActive,
    retryDanmaku,
    setDanmakuPaused,
    setFollowLatest,
    playerPlaying,
    playerBuffering,
    playerError,
    playerEnded,
    reportAutoplayMuted,
    setWorkspaceMounted,
    setOpenWorkspaceAction,
    setOpenRightSidebarAction,
    openRightSidebar,
    initAccount,
    startQrLogin,
    startBrowserLogin,
    pollBrowserLogin,
    cancelBrowserLogin,
    pollQr,
    sendQrSms,
    verifyQrSms,
    cancelQrLogin,
    logoutAccount,
    refreshFollowing,
    isFollowing,
    toggleFollow,
    setReplyDraft,
    appendReplyMention,
    suggestReply,
    sendReply,
    startAnalysis,
    stopAnalysis,
    clearAnalysis,
    reportSidebarVisible,
    isWorkspaceMounted,
    dispose,
    _nowMs: nowMs,
  };
}
