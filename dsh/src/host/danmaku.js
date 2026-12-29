/**
 * Host-side danmaku: one upstream HTTP long-poll loop per room, fanned out to
 * local clients as Server-Sent Events.
 *
 * Douyin's page advertises `im_path=/webcast/im/fetch/` as its fallback channel
 * when the signed WebSocket cannot connect. We use that official HTTP channel
 * (protobuf responses, no X-Bogus needed) so the plugin works without a browser
 * page or extra signing environment. The protobuf decoders come from the
 * repository's dycast SDK.
 */

import { gunzipSync } from 'node:zlib';
import {
  decodeChatMessage,
  decodeEmojiChatMessage,
  decodeMemberMessage,
  decodePushFrame,
  decodeResponse,
} from '../../../frontend/src/dycast/model.ts';
import { parseLiveHtml } from '../../../frontend/src/dycast/util.ts';
import { getMsToken } from '../../../frontend/src/dycast/signature.js';
import { JSON_HEADERS } from './constants.js';

const MAX_ATTEMPTS = 4;
const SSE_FEED_BUFFER = 30;
const SSE_CLIENT_GRACE_MS = 15_000;
const POLL_TIMEOUT_MS = 30_000;

const IM_FETCH_DEFAULTS = Object.freeze({
  aid: 6383,
  app_name: 'douyin_web',
  browser_language: 'zh-CN',
  browser_name: 'Mozilla',
  browser_online: true,
  browser_platform: 'Win32',
  browser_version:
    '5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  cookie_enabled: true,
  cursor: '',
  device_id: '',
  device_platform: 'web',
  did_rule: 3,
  endpoint: 'live_pc',
  fetch_rule: 1,
  identity: 'audience',
  insert_task_id: '',
  internal_ext: '',
  last_rtt: 0,
  live_id: 1,
  live_reason: '',
  need_persist_msg_count: 15,
  resp_content_type: 'protobuf',
  screen_height: 1080,
  screen_width: 1920,
  support_wrds: 1,
  tz_name: 'Asia/Shanghai',
  version_code: 180800,
});

const noop = () => {};

function debugLog(...args) {
  if (process.env.DSH_DY_LIVING_DEBUG === '1') {
    try {
      console.warn('[dsh-dy-living]', ...args);
    } catch {
      /* ignore */
    }
  }
}

function cleanTitle(raw) {
  return String(raw ?? '')
    .replace(/\\u0026/g, '&')
    .replace(/^抖音直播\s*[-|－]\s*/u, '')
    .replace(/\s*[-|－]\s*抖音直播$/u, '')
    .trim();
}

function deriveLiveInfo(html) {
  const roomId = /"roomId":"(\d+)"/.exec(html)?.[1]
    || /"roomInfo":\{[\s\S]{0,4000}?"id_str":"(\d+)"/.exec(html)?.[1]
    || /"id_str":"(\d{10,})"/.exec(html)?.[1]
    || '';
  const uniqueId = /"user_unique_id":"(\d+)"/.exec(html)?.[1]
    || /"odin":\{[\s\S]{0,800}?"user_unique_id":"(\d+)"/.exec(html)?.[1]
    || '';
  const status = Number(/"roomInfo":\{[\s\S]{0,3000}?"status":(\d)/.exec(html)?.[1] || 0) || null;
  const title = /"roomInfo":\{[\s\S]{0,4000}?"title":"([^"]+)"/.exec(html)?.[1] || '';
  const nickname = /"anchor":\{[\s\S]{0,1000}?"nickname":"([^"]+)"/.exec(html)?.[1] || '';
  if (!roomId) return null;
  return {
    roomId,
    uniqueId,
    avatar: '',
    cover: '',
    nickname: cleanTitle(nickname),
    title: cleanTitle(title),
    status,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toUint8Array(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return null;
}

function castUser(user) {
  if (!user) return { name: '观众', avatar: '' };
  return {
    name: String(user.nickname || '观众').slice(0, 80),
    avatar: user.avatarThumb?.urlList?.[0] || user.avatarThumb?.uri || '',
  };
}

function rtfText(rtf) {
  const pieces = rtf && Array.isArray(rtf.pieces) ? rtf.pieces : [];
  if (pieces.length === 0) return '';
  return pieces.map((piece) => {
    if (piece.stringValue) return piece.stringValue;
    if (piece.userValue?.user?.nickname) return `@${piece.userValue.user.nickname}`;
    if (piece.imageValue) return `[${piece.imageValue.image?.content?.name || '表情'}]`;
    return '';
  }).join('');
}

function formatSse(event, payload) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

/**
 * One upstream long-poll loop + protobuf decoder for one web room id.
 */
export class HostDyCast {
  constructor({ webRid, extractor, onMessages, onStatus }) {
    this.webRid = webRid;
    this.extractor = extractor;
    this.onMessages = onMessages || noop;
    this.onStatus = onStatus || noop;
    this.stopped = false;
    this.ended = false;
    this.cursor = '';
    this.internalExt = '';
    this.pollController = null;
    this.pending = [];
    this.flushTimer = null;
    this.seenIds = new Set();
    this.fallbackCounter = 0;
    this.roomInfo = null;
  }

  emitStatus(state, message = '', attempt = 0) {
    if (this.stopped) return;
    try {
      this.onStatus({ state, message, attempt, ts: Date.now() });
    } catch {
      /* ignore listener failures */
    }
  }

  async start() {
    if (this.stopped) return;
    this.emitStatus('connecting', '正在连接弹幕…');
    try {
      await this.runPolling();
      this.flushPending();
    } catch (error) {
      if (this.stopped) return;
      debugLog('danmaku start failed', error?.message || error);
      this.emitStatus('error', `弹幕连接失败：${error?.message || '网络错误'}，点击重试`);
    }
  }

  async runPolling() {
    const info = await this.fetchLiveInfo();
    if (this.stopped) return;
    if (info.status !== null && info.status !== undefined && Number(info.status) !== 2) {
      this.ended = true;
      this.emitStatus('ended', '主播当前不在直播，弹幕未连接');
      return;
    }
    this.roomInfo = info;
    const imInfo = await this.fetchImInfo(info.roomId, info.uniqueId);
    if (this.stopped) return;
    this.cursor = imInfo.cursor || '';
    this.internalExt = imInfo.internalExt || '';
    let failures = 0;
    let connected = false;
    while (!this.stopped && !this.ended) {
      try {
        const outcome = await this.pollOnce(info);
        if (this.stopped) break;
        failures = 0;
        if (!connected) {
          connected = true;
          this.emitStatus('connected', '弹幕已连接');
        }
        if (outcome?.ended) {
          this.ended = true;
          this.emitStatus('ended', '直播已结束，弹幕已断开');
          break;
        }
      } catch (error) {
        if (this.stopped) break;
        failures += 1;
        debugLog('poll failed', failures, error?.message || error);
        if (failures >= MAX_ATTEMPTS) {
          this.emitStatus('error', `弹幕连接失败：${error?.message || '网络错误'}，点击重试`);
          break;
        }
        this.emitStatus('reconnecting', `弹幕连接中断，正在重试（${failures}/${MAX_ATTEMPTS - 1}）…`, failures);
        await sleep(Math.min(8000, 1000 * 2 ** (failures - 1)));
      }
    }
  }

  async fetchLiveInfo() {
    await this.extractor.ensureTtwid();
    let lastError = null;
    for (let i = 0; i < 2; i += 1) {
      try {
        const html = await this.extractor.fetchPage(this.webRid);
        let info = parseLiveHtml(html);
        const derived = deriveLiveInfo(html);
        if (!info && derived) info = derived;
        if (info) {
          if (!info.uniqueId && derived?.uniqueId) info.uniqueId = derived.uniqueId;
          if (!info.roomId && derived?.roomId) info.roomId = derived.roomId;
          if (info.status === undefined || info.status === null || Number.isNaN(Number(info.status))) {
            info.status = derived?.status ?? 2;
          }
        }
        if (info?.roomId && info?.uniqueId) return info;
        lastError = new Error('直播间页面里没有找到内部房间信息');
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error('无法读取直播间信息');
  }

  async fetchImInfo(roomId, uniqueId) {
    const params = {
      ...IM_FETCH_DEFAULTS,
      msToken: getMsToken(184),
      room_id: roomId,
      user_unique_id: uniqueId,
      live_pc: roomId,
      a_bogus: '00000000',
    };
    const url = `https://live.douyin.com/webcast/im/fetch/?${new URLSearchParams(params)}`;
    try {
      const response = await fetch(url, {
        headers: {
          ...JSON_HEADERS,
          Accept: '*/*',
          Referer: `https://live.douyin.com/${this.webRid}`,
          ...this.extractor.cookieHeader(),
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error(`IM fetch ${response.status}`);
      const buffer = await response.arrayBuffer();
      const res = decodeResponse(new Uint8Array(buffer));
      return { cursor: res.cursor || '', internalExt: res.internalExt || '' };
    } catch (error) {
      debugLog('initial IM fetch failed', error?.message || error);
      const now = Date.now();
      return {
        cursor: `r-7497180536918546638_d-1_u-1_fh-7497179772733760010_t-${now}`,
        internalExt: `internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|first_req_ms:${now - 100}|fetch_time:${now}|seq:1|wss_info:0-${now}-0-0|wrds_v:7497180515443673855`,
      };
    }
  }

  async pollOnce(info) {
    const params = {
      ...IM_FETCH_DEFAULTS,
      room_id: info.roomId,
      user_unique_id: info.uniqueId,
      cursor: this.cursor,
      internal_ext: this.internalExt,
      resp_content_type: 'protobuf',
    };
    const url = `https://live.douyin.com/webcast/im/fetch/?${new URLSearchParams(params)}`;
    const controller = new AbortController();
    this.pollController = controller;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, POLL_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          ...JSON_HEADERS,
          Accept: '*/*',
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: `https://live.douyin.com/${this.webRid}`,
          ...this.extractor.cookieHeader(),
        },
        body: '',
        signal: controller.signal,
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`弹幕接口返回 ${response.status}${text ? `：${text.slice(0, 80).replace(/\s+/g, ' ')}` : ''}`);
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) return { ended: false };
      const bytes = new Uint8Array(buffer);
      let res = null;
      let frame = null;
      try {
        res = decodeResponse(bytes);
      } catch {
        res = null;
      }
      const looksLikeResponse = Boolean(res && (res.messages?.length || res.cursor || res.internalExt
        || res.needAck !== undefined || res.fetchInterval !== undefined));
      if (!looksLikeResponse) {
        try {
          const candidate = decodePushFrame(bytes);
          const headers = candidate.headersList || {};
          let payload = candidate.payload;
          if (payload && headers.compress_type === 'gzip') {
            payload = new Uint8Array(gunzipSync(Buffer.from(payload)));
          }
          if (payload) {
            const unwrapped = decodeResponse(payload);
            if (unwrapped && (unwrapped.messages?.length || unwrapped.cursor || unwrapped.internalExt
              || headers['im-cursor'] || headers['im-internal_ext'])) {
              res = unwrapped;
              frame = candidate;
            }
          }
        } catch {
          /* not a PushFrame either */
        }
      }
      if (!res) return { ended: false };
      const headers = frame?.headersList || {};
      if (headers['im-cursor']) this.cursor = headers['im-cursor'];
      if (headers['im-internal_ext']) this.internalExt = headers['im-internal_ext'];
      if (res.cursor) this.cursor = res.cursor;
      if (res.internalExt) this.internalExt = res.internalExt;
      if (Array.isArray(res.messages) && res.messages.length > 0) this.decodeMessages(res.messages);
      return { ended: false };
    } catch (error) {
      if (timedOut) return { ended: false };
      throw error;
    } finally {
      clearTimeout(timer);
      if (this.pollController === controller) this.pollController = null;
    }
  }

  decodeMessages(messages) {
    for (const msg of messages) {
      try {
        const method = msg.method;
        if (method !== 'WebcastChatMessage' && method !== 'WebcastMemberMessage' && method !== 'WebcastEmojiChatMessage') continue;
        let event = null;
        if (method === 'WebcastChatMessage') {
          const data = decodeChatMessage(msg.payload);
          const content = (data.content || rtfText(data.rtfContentV2) || '').trim();
          if (!content) continue;
          event = {
            id: msg.msgId || data.msgId || '',
            type: 'chat',
            user: castUser(data.user),
            content: content.slice(0, 300),
            ts: Date.now(),
          };
        } else if (method === 'WebcastMemberMessage') {
          const data = decodeMemberMessage(msg.payload);
          event = {
            id: msg.msgId || data.msgId || '',
            type: 'enter',
            user: castUser(data.user),
            content: '进入直播间',
            ts: Date.now(),
          };
        } else {
          const data = decodeEmojiChatMessage(msg.payload);
          const hasEmoji = Boolean(data.emojiContent?.pieces?.[0]?.imageValue?.image?.urlList?.[0] || data.emojiContent?.pieces?.length);
          if (!hasEmoji) continue;
          event = {
            id: msg.msgId || data.msgId || '',
            type: 'chat',
            user: castUser(data.user),
            content: '[表情]',
            ts: Date.now(),
          };
        }
        if (!event) continue;
        if (!event.id) event.id = `local-${Date.now()}-${this.fallbackCounter++}`;
        if (this.seenIds.has(event.id)) continue;
        this.seenIds.add(event.id);
        if (this.seenIds.size > 2500) {
          let remove = 500;
          for (const id of this.seenIds) {
            this.seenIds.delete(id);
            remove -= 1;
            if (remove <= 0) break;
          }
        }
        this.pending.push(event);
      } catch {
        /* one malformed message should not kill the stream */
      }
    }
    if (this.pending.length === 0) return;
    if (this.pending.length >= 40) this.flushPending();
    else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flushPending(), 40);
      this.flushTimer.unref?.();
    }
  }

  flushPending() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.pending.length === 0) return;
    const messages = this.pending.splice(0, this.pending.length);
    try {
      this.onMessages(messages);
    } catch {
      /* listener failure must not break the decoder */
    }
  }

  close() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.pending.length = 0;
    try {
      this.pollController?.abort();
    } catch {
      /* ignore */
    }
    this.pollController = null;
  }
}

class DanmakuRoom {
  constructor(webRid, extractor, rooms) {
    this.webRid = webRid;
    this.extractor = extractor;
    this.rooms = rooms;
    this.clients = new Set();
    this.recent = [];
    this.status = { state: 'connecting', message: '正在连接弹幕…', attempt: 0, ts: Date.now() };
    this.conn = null;
    this.graceTimer = null;
    this.started = false;
    this.disposed = false;
  }

  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    this.conn = new HostDyCast({
      webRid: this.webRid,
      extractor: this.extractor,
      onMessages: (messages) => this.onMessages(messages),
      onStatus: (status) => this.onStatus(status),
    });
    void this.conn.start();
  }

  onMessages(messages) {
    if (this.disposed) return;
    this.recent.push(...messages);
    if (this.recent.length > SSE_FEED_BUFFER) this.recent.splice(0, this.recent.length - SSE_FEED_BUFFER);
    this.broadcast('messages', { messages });
  }

  onStatus(status) {
    if (this.disposed) return;
    this.status = status;
    this.broadcast('status', status);
    if (status.state === 'error' || status.state === 'ended') {
      const finished = this.conn;
      this.conn = null;
      this.started = false;
      try {
        finished?.close();
      } catch {
        /* ignore */
      }
    }
  }

  broadcast(event, payload) {
    const frame = formatSse(event, payload);
    for (const res of [...this.clients]) {
      try {
        res.write(frame);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  addClient(res) {
    this.clients.add(res);
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    try {
      res.write('retry: 2500\n\n');
      res.write(formatSse('status', this.status));
      if (this.recent.length > 0) res.write(formatSse('messages', { messages: this.recent }));
    } catch {
      /* ignore */
    }
    this.start();
  }

  removeClient(res) {
    this.clients.delete(res);
    if (this.clients.size === 0 && !this.disposed && !this.graceTimer) {
      this.graceTimer = setTimeout(() => this.dispose(), SSE_CLIENT_GRACE_MS);
      this.graceTimer.unref?.();
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    for (const res of [...this.clients]) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
    this.clients.clear();
    try {
      this.conn?.close();
    } catch {
      /* ignore */
    }
    if (this.rooms.get(this.webRid) === this) this.rooms.delete(this.webRid);
  }
}

/**
 * Fan-out registry for danmaku SSE clients.
 */
export class DanmakuHub {
  constructor({ extractor }) {
    this.extractor = extractor;
    this.rooms = new Map();
    this.closed = false;
  }

  stream(webRid, res) {
    if (this.closed) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, code: 'SHUTDOWN', message: '插件正在重载，请稍后重试' }));
      return;
    }
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    let room = this.rooms.get(webRid);
    if (!room || room.disposed) {
      room = new DanmakuRoom(webRid, this.extractor, this.rooms);
      this.rooms.set(webRid, room);
    }
    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        /* close handlers clean up */
      }
    }, 15_000);
    heartbeat.unref?.();
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(heartbeat);
      room.removeClient(res);
    };
    // res 'close' fires when the SSE client disconnects (or after res.end()).
    res.on('close', cleanup);
    res.on('error', cleanup);
    room.addClient(res);
  }

  close() {
    this.closed = true;
    for (const room of [...this.rooms.values()]) room.dispose();
    this.rooms.clear();
  }
}

export const __test = { deriveLiveInfo, rtfText, castUser, toUint8Array };
