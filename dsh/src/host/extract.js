/** Douyin live room extraction, ported from the repository's Python extractor. */

import {
  HTML_HEADERS,
  JSON_HEADERS,
  cleanUrl,
  decodeEntities,
  isSourceHost,
  normalizeStreamUrl,
  qualityFor,
} from './constants.js';

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export class ExtractError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.name = 'ExtractError';
    this.code = code;
    this.status = status;
  }
}

export function fetchWithTimeout(url, init = {}, timeoutMs = 12000) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}

async function discardBody(res) {
  try {
    await res.body?.cancel();
  } catch {
    /* ignore */
  }
}

/**
 * Follow redirects manually, validating every hop against the source suffix list.
 * @returns {Promise<{ response: Response, url: string }>}
 */
async function fetchSource(url, { headers = HTML_HEADERS, timeoutMs = 12000, maxRedirects = 5, method = 'GET', body } = {}) {
  let current = new URL(url);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (!isSourceHost(current.hostname)) {
      throw new ExtractError('UPSTREAM', `不允许访问该地址：${current.hostname}`, 502);
    }
    const response = await fetchWithTimeout(current.toString(), { method, headers, body, redirect: 'manual' }, timeoutMs);
    if (REDIRECTS.has(response.status)) {
      const location = response.headers.get('location');
      await discardBody(response);
      if (!location) break;
      current = new URL(location, current);
      continue;
    }
    return { response, url: current.toString() };
  }
  throw new ExtractError('UPSTREAM', '直播间链接跳转次数过多', 502);
}

function parseRoomFromText(text) {
  const value = String(text ?? '').trim();
  if (/^\d{4,24}$/.test(value)) return value;
  const live = /live\.douyin\.com\/(\d+)/i.exec(value);
  if (live) return live[1];
  const reflow = /webcast\.amemv\.com\/webcast\/reflow\/(\d+)/i.exec(value);
  if (reflow) return reflow[1];
  return null;
}

/**
 * Resolve a numeric room id, live URL, reflow URL or v.douyin.com short link.
 * @param {unknown} rawInput
 * @returns {Promise<string>}
 */
export async function resolveRoomInput(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw) throw new ExtractError('INVALID_INPUT', '请输入抖音直播间链接或房间号', 400);
  if (raw.length > 800) throw new ExtractError('INVALID_INPUT', '输入内容太长了，只填房间号或直播间链接就行', 400);

  const direct = parseRoomFromText(raw);
  if (direct) return direct;

  if (/v\.douyin\.com/i.test(raw)) {
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let destination;
    try {
      const { response, url } = await fetchSource(candidate, { timeoutMs: 10000 });
      destination = response.url || url;
      await discardBody(response);
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      throw new ExtractError('UPSTREAM', '短链接打不开，请检查链接或直接填房间号', 502);
    }
    const roomId = parseRoomFromText(destination);
    if (roomId) return roomId;
    throw new ExtractError('INVALID_INPUT', '这个短链接没有指向可识别的抖音直播间', 400);
  }

  throw new ExtractError('INVALID_INPUT', '没认出房间号，请输入纯数字，或粘贴 live.douyin.com 的直播间链接', 400);
}

function extractBraceBlock(text, startKeyword) {
  const start = text.indexOf(startKeyword);
  if (start < 0) return null;
  const open = text.indexOf('{', start);
  if (open < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(open, i + 1);
    }
  }
  return null;
}

function guessQuality(url, state) {
  const target = (() => {
    try {
      const parsed = new URL(url);
      return `${parsed.pathname}${parsed.search}`.toLowerCase();
    } catch {
      return url.toLowerCase();
    }
  })();
  const match = /(?:^|[^a-z])(or4|origin|uhd|hd1?|sd2?|ld)(?:[^a-z]|$)/i.exec(target);
  return match ? qualityFor(match[1], state) : null;
}

function createCollector() {
  return {
    flv: new Map(),
    hls: new Map(),
    qualityMeta: new Map(),
    state: { altIds: null, altLabels: null },
  };
}

function addStream(collector, protocol, rawKey, rawUrl, fallbackIndex = 1) {
  const url = normalizeStreamUrl(rawUrl);
  if (!url) return false;
  let quality;
  if (rawKey === null || rawKey === undefined || rawKey === '') {
    quality = guessQuality(url, collector.state) || qualityFor(`自动线路 ${fallbackIndex}`, collector.state);
  } else {
    quality = qualityFor(rawKey, collector.state);
  }
  const bucket = protocol === 'flv' ? collector.flv : collector.hls;
  if (!bucket.has(quality.id)) bucket.set(quality.id, url);
  if (!collector.qualityMeta.has(quality.id)) {
    collector.qualityMeta.set(quality.id, {
      label: quality.label,
      code: quality.code,
      order: quality.order,
    });
  }
  return true;
}

function scanJsonStreams(node, collector, depth = 0) {
  if (depth > 80 || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) scanJsonStreams(item, collector, depth + 1);
    return;
  }
  if (node.flv_pull_url && typeof node.flv_pull_url === 'object') {
    for (const [key, url] of Object.entries(node.flv_pull_url)) {
      if (typeof url === 'string') addStream(collector, 'flv', key, url);
    }
  }
  if (node.hls_pull_url_map && typeof node.hls_pull_url_map === 'object') {
    for (const [key, url] of Object.entries(node.hls_pull_url_map)) {
      if (typeof url === 'string') addStream(collector, 'hls', key, url);
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') scanJsonStreams(value, collector, depth + 1);
  }
}

function cleanTitle(raw) {
  return decodeEntities(String(raw ?? '').trim())
    .replace(/^抖音直播\s*[-|－]\s*/u, '')
    .replace(/\s*[-|－]\s*抖音直播$/u, '')
    .trim();
}

function scanRawUrls(text, collector) {
  const unescaped = cleanUrl(text);
  const pattern = /https?:\/\/[^\s"'<>\\]+?\.(flv|m3u8)(?:\?[^\s"'<>\\]*)?/gi;
  let match;
  let index = 0;
  while ((match = pattern.exec(unescaped)) !== null) {
    index += 1;
    addStream(collector, match[1].toLowerCase() === 'flv' ? 'flv' : 'hls', null, match[0], index);
  }
}

function scanPaceChunks(html, collector) {
  for (const keyword of ['flv_pull_url', 'hls_pull_url_map']) {
    const block = extractBraceBlock(html, keyword);
    if (!block) continue;
    const raw = block
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u002F/gi, '/');
    try {
      const data = JSON.parse(raw);
      scanJsonStreams({ [keyword]: data }, collector);
    } catch {
      /* the regex fallback below still has a chance */
    }
  }
}

function scanPage(html, roomId) {
  const collector = createCollector();
  let title = '';
  let nickname = '';
  let status = null;
  let owner = null;

  const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
  if (titleMatch) title = cleanTitle(titleMatch[1]);

  const renderMatch = /<script[^>]*id=["']RENDER_DATA["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (renderMatch) {
    try {
      let data = renderMatch[1].trim();
      try {
        data = decodeURIComponent(data);
      } catch {
        /* sometimes already decoded */
      }
      scanJsonStreams(JSON.parse(data), collector);
    } catch {
      /* fall through */
    }
  }

  if (collector.flv.size === 0 && collector.hls.size === 0) {
    const nextMatch = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
    if (nextMatch) {
      try {
        scanJsonStreams(JSON.parse(nextMatch[1]), collector);
      } catch {
        /* fall through */
      }
    }
  }

  if (collector.flv.size === 0 && collector.hls.size === 0) scanPaceChunks(html, collector);

  // Broad last-resort regex only when structured extraction found nothing.
  if (collector.flv.size === 0 && collector.hls.size === 0) scanRawUrls(html, collector);

  const nickMatch = /"(?:nickname|nickName)":"([^"]{1,80})"/.exec(html);
  if (nickMatch) nickname = decodeEntities(nickMatch[1]);
  const statusMatch = /"roomInfo":\{[\s\S]{0,2500}?"status":(\d)/.exec(html);
  if (statusMatch) status = Number(statusMatch[1]);
  const ownerMatch = /"owner":\{[^{}]{0,700}?"id_str":"(\d+)"[^{}]{0,700}?"sec_uid":"([^"]+)"[^{}]{0,700}?"nickname":"([^"]+)"/.exec(html);
  if (ownerMatch) {
    owner = {
      uid: ownerMatch[1],
      secUid: ownerMatch[2],
      nickname: decodeEntities(ownerMatch[3]),
    };
    if (!nickname) nickname = owner.nickname;
  }

  return { collector, title, nickname, status, owner, roomId };
}

function scanApiResponse(json) {
  const collector = createCollector();
  const data = json && typeof json === 'object' ? json.data : null;
  if (!data || typeof data !== 'object') return null;

  let roomInfo = null;
  if (Array.isArray(data.data) && data.data.length > 0) roomInfo = data.data[0];
  else if (data.data && typeof data.data === 'object') roomInfo = data.data;
  if (!roomInfo && data.room_info) roomInfo = data.room_info;
  if (!roomInfo) return null;

  scanJsonStreams(JSON.parse(JSON.stringify(roomInfo)), collector);

  let title = cleanTitle(roomInfo.title || data.room_info?.title || '');
  let nickname = roomInfo.owner?.nickname || data.anchor?.nickname || data.room_info?.owner?.nickname || '';
  const rawOwner = roomInfo.owner || data.anchor || data.room_info?.owner || null;
  const owner = rawOwner ? {
    uid: String(rawOwner.id_str ?? rawOwner.uid ?? rawOwner.id ?? ''),
    secUid: String(rawOwner.sec_uid ?? rawOwner.secUid ?? ''),
    nickname: String(rawOwner.nickname || '').slice(0, 80),
  } : null;
  let status = roomInfo.status ?? data.room_status ?? data.room_status_str ?? null;
  status = status === null || status === undefined || status === '' ? null : Number(status);

  // Some responses put streams under a sibling object rather than roomInfo.
  if (collector.flv.size === 0 && collector.hls.size === 0) {
    scanJsonStreams(data, collector);
  }
  if (!title) {
    const infoTitle = data.room_info?.title || data.title;
    if (typeof infoTitle === 'string') title = cleanTitle(infoTitle);
  }
  if (status === null) {
    const rawStatus = data.room_status ?? data.anchor?.room_status ?? data.room_info?.status;
    if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') status = Number(rawStatus);
  }
  return { collector, title, nickname, status, owner };
}

function hasStreams(collector) {
  return collector.flv.size > 0 || collector.hls.size > 0;
}

/**
 * Extract page and Webcast API information for a web room id.
 */
export class DouyinExtractor {
  constructor(tickets) {
    this.tickets = tickets;
    this.ttwid = null;
    this.ttwidAt = 0;
  }

  async ensureTtwid() {
    if (this.ttwid && Date.now() - this.ttwidAt < 6 * 60 * 60 * 1000) return this.ttwid;
    try {
      const payload = JSON.stringify({
        region: 'cn',
        aid: 1768,
        needFid: false,
        service: 'www.ixigua.com',
        migrate_info: { ticket: '', source: 'node' },
        cbUrlProtocol: 'https',
        union: true,
      });
      const response = await fetchWithTimeout('https://ttwid.bytedance.com/ttwid/union/register/', {
        method: 'POST',
        headers: { ...JSON_HEADERS, 'Content-Type': 'application/json' },
        body: payload,
      }, 10000);
      const cookies = typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [response.headers.get('set-cookie') || ''];
      for (const cookie of cookies) {
        const match = /ttwid=([^;]+)/.exec(cookie);
        if (match) {
          this.ttwid = match[1];
          this.ttwidAt = Date.now();
          break;
        }
      }
      await discardBody(response);
    } catch {
      /* continue without ttwid; API and page may still respond */
    }
    return this.ttwid;
  }

  cookieHeader() {
    return this.ttwid ? { Cookie: `ttwid=${this.ttwid}` } : {};
  }

  async fetchPage(roomId) {
    const { response } = await fetchSource(`https://live.douyin.com/${roomId}`, {
      headers: { ...HTML_HEADERS, ...this.cookieHeader() },
      timeoutMs: 12000,
    });
    if (!response.ok) {
      await discardBody(response);
      throw new Error(`直播间页面返回 ${response.status}`);
    }
    return await response.text();
  }

  async fetchRoomApi(roomId) {
    const params = new URLSearchParams({
      aid: '6383',
      app_name: 'douyin_web',
      live_id: '1',
      device_platform: 'web',
      language: 'zh-CN',
      browser_language: 'zh-CN',
      browser_platform: 'Win32',
      browser_name: 'Chrome',
      browser_version: '131.0.0.0',
      web_rid: roomId,
    });
    const { response } = await fetchSource(`https://live.douyin.com/webcast/room/web/enter/?${params}`, {
      headers: { ...JSON_HEADERS, ...this.cookieHeader() },
      timeoutMs: 12000,
    });
    if (!response.ok) {
      await discardBody(response);
      throw new Error(`直播间接口返回 ${response.status}`);
    }
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('直播间接口返回了无法解析的内容');
    }
  }

  /**
   * Lightweight live status probe for favorites / search verification.
   * Uses the room API only (no stream tickets, no page scan unless the API fails).
   */
  async getRoomStatus(roomId) {
    await this.ensureTtwid();
    try {
      const json = await this.fetchRoomApi(roomId);
      const data = json && typeof json === 'object' ? json.data : null;
      if (data && typeof data === 'object') {
        const roomInfo = Array.isArray(data.data)
          ? data.data[0]
          : (data.room_info || data.roomInfo || null);
        const rawStatus = roomInfo && roomInfo.status !== undefined && roomInfo.status !== null
          ? roomInfo.status
          : (data.room_status ?? data.room_status_str ?? null);
        const numeric = rawStatus === null || rawStatus === undefined || rawStatus === ''
          ? null
          : Number(rawStatus);
        if (roomInfo || numeric !== null) {
          return {
            roomId,
            online: numeric === 2,
            status: Number.isFinite(numeric) ? numeric : null,
            title: cleanTitle(roomInfo?.title || ''),
            nickname: cleanTitle(roomInfo?.owner?.nickname || data.anchor?.nickname || ''),
            checkedAt: Date.now(),
          };
        }
      }
    } catch {
      /* fall back to the room page below */
    }
    try {
      const html = await this.fetchPage(roomId);
      const page = scanPage(html, roomId);
      const numeric = page.status === null || page.status === undefined || page.status === ''
        ? null
        : Number(page.status);
      return {
        roomId,
        online: numeric === 2,
        status: Number.isFinite(numeric) ? numeric : null,
        title: page.title || '',
        nickname: page.nickname || '',
        checkedAt: Date.now(),
      };
    } catch (error) {
      return {
        roomId,
        online: false,
        status: null,
        title: '',
        nickname: '',
        checkedAt: Date.now(),
        error: error?.message || '状态查询失败',
      };
    }
  }

  async getLiveRoom(roomId) {
    await this.ensureTtwid();
    let page = null;
    let pageError = null;
    let api = null;
    let apiError = null;

    const [pageOutcome, apiOutcome] = await Promise.allSettled([
      this.fetchPage(roomId),
      this.fetchRoomApi(roomId),
    ]);
    if (pageOutcome.status === 'fulfilled') {
      page = scanPage(pageOutcome.value, roomId);
    } else {
      pageError = pageOutcome.reason;
    }
    if (apiOutcome.status === 'fulfilled') {
      api = scanApiResponse(apiOutcome.value);
    } else {
      apiError = apiOutcome.reason;
    }

    if (!page && !api) {
      throw new ExtractError(
        'UPSTREAM',
        '连接抖音直播失败，请检查网络后重试',
        apiError instanceof ExtractError ? apiError.status : 502,
      );
    }

    // Prefer the API's target room streams; page data may contain recommended rooms.
    const collector = api && hasStreams(api.collector) ? api.collector : (page ? page.collector : createCollector());
    const title = (api && api.title) || (page && page.title) || `直播间 ${roomId}`;
    const nickname = (api && api.nickname) || (page && page.nickname) || '';
    const owner = (api && api.owner) || (page && page.owner) || null;
    let status = api && api.status !== null && api.status !== undefined ? api.status : (page ? page.status : null);
    if (!Number.isFinite(status)) status = null;

    if (!hasStreams(collector)) {
      if (status !== null && status !== 2) {
        throw new ExtractError('NOT_LIVE', '主播还没开播，等开播后再试一次', 422);
      }
      throw new ExtractError('NO_STREAM', '没找到可用的直播线路，可能还没开播，或抖音改了接口', 422);
    }
    if (status === null) status = 2;

    const qualities = [];
    const allIds = new Set([...collector.flv.keys(), ...collector.hls.keys()]);
    for (const id of allIds) {
      const meta = collector.qualityMeta.get(id) || { label: id, code: '', order: 50 };
      const entry = {
        id,
        label: meta.label,
        code: meta.code,
        order: meta.order,
        protocols: {},
      };
      const flvUrl = collector.flv.get(id);
      if (flvUrl) {
        const ticket = this.tickets.create({ kind: 'flv', url: flvUrl, roomId });
        entry.protocols.flv = `/dsh-dy-living/stream/${ticket}`;
      }
      const hlsUrl = collector.hls.get(id);
      if (hlsUrl) {
        const ticket = this.tickets.create({ kind: 'hls', url: hlsUrl, roomId });
        entry.protocols.hls = `/dsh-dy-living/hls/${ticket}/index.m3u8`;
      }
      if (Object.keys(entry.protocols).length > 0) qualities.push(entry);
    }
    qualities.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
    if (qualities.length === 0) {
      throw new ExtractError('NO_STREAM', '直播线路都没能通过校验，请稍后重试', 422);
    }
    for (const q of qualities) delete q.order;

    return {
      roomId,
      title,
      nickname,
      owner,
      status,
      qualities,
      preferredProtocol: qualities[0].protocols.flv ? 'flv' : 'hls',
    };
  }
}
