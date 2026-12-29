/**
 * Official Douyin live discovery helpers:
 * - categories come from the live homepage's RSC `categoryData`;
 * - category rooms come from `/webcast/web/partition/detail/room/v2/`;
 * - username search uses a public search index only to find candidate
 *   `live.douyin.com/<id>` links, then verifies each candidate against the
 *   official room API (guest official search currently answers 2483 login required);
 * - favorite status uses the lightweight room API probe.
 *
 * No preview images are fetched or returned.
 */

import { ExtractError, fetchWithTimeout } from './extract.js';
import { HTML_HEADERS, JSON_HEADERS } from './constants.js';

const CATEGORY_TTL_MS = 5 * 60 * 1000;
const CATEGORY_ROOM_TTL_MS = 20 * 1000;
const STATUS_TTL_MS = 25 * 1000;
const SEARCH_TTL_MS = 15 * 1000;
const FAILURE_TTL_MS = 5 * 1000;
const MAX_SEARCH_RESULTS = 8;
const CATEGORY_PATH_RE = /^\d{1,4}_\d{1,8}(?:_\d{1,4}_\d{1,12})?$/;
const ROOM_ID_RE = /^\d{4,24}$/;

function randomMsToken(length = 182) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let result = '';
  for (let i = 0; i < length; i += 1) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
}

function bracketArrayAt(text, index) {
  const start = text.indexOf('[', index);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** Decode the RSC flight chunks in the live homepage. */
function decodePaceChunks(html) {
  const chunks = [];
  const re = /self\.__pace_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    try {
      chunks.push(JSON.parse(match[1]));
    } catch {
      /* one malformed flight row should not hide the others */
    }
  }
  return chunks;
}

function normalizeCategoryNode(node, parentPath = null) {
  const partition = node?.partition;
  if (!partition) return null;
  const idStr = String(partition.id_str ?? partition.id ?? '');
  const type = String(partition.type ?? '');
  const title = String(partition.title ?? '').trim();
  if (!idStr || !type || !title) return null;
  const id = parentPath ? `${parentPath}_${type}_${idStr}` : `${type}_${idStr}`;
  const children = [];
  if (Array.isArray(node.sub_partition)) {
    for (const child of node.sub_partition) {
      const normalized = normalizeCategoryNode(child, id);
      if (normalized) children.push(normalized);
    }
  }
  return { id, type, partitionId: idStr, title, parentId: parentPath, children };
}

/** Parse the category tree out of the live homepage HTML. */
export function parseCategoryData(html) {
  let source = String(html ?? '');
  const chunks = decodePaceChunks(source);
  if (chunks.length > 0) source = chunks.join('\n');
  const marker = '"categoryData":';
  let index = source.indexOf(marker);
  if (index < 0) {
    // Tolerate an unescaped SSR JSON variant as well.
    const escapedMarker = '\\"categoryData\\":';
    const escapedIndex = source.indexOf(escapedMarker);
    if (escapedIndex >= 0) {
      const raw = bracketArrayAt(source, escapedIndex);
      if (raw) {
        try {
          const decodedArray = JSON.parse(raw.replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
          return flattenCategoryTree(decodedArray);
        } catch {
          return [];
        }
      }
    }
    return [];
  }
  const arrayText = bracketArrayAt(source, index);
  if (!arrayText) return [];
  try {
    return flattenCategoryTree(JSON.parse(arrayText));
  } catch {
    return [];
  }
}

function flattenCategoryTree(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const node of raw) {
    const normalized = normalizeCategoryNode(node);
    if (normalized) out.push(normalized);
  }
  return out;
}

function numberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

/** Normalize one official list item (feed item or partition room item). */
export function normalizeCatalogRoom(item) {
  if (!item || typeof item !== 'object') return null;
  const room = item.room || item.data || item;
  if (!room || typeof room !== 'object') return null;
  const owner = room.owner || {};
  const roomId = String(item.web_rid || owner.web_rid || owner.web_rid_str || '');
  if (!ROOM_ID_RE.test(roomId)) return null;
  const status = room.status === undefined || room.status === null || room.status === ''
    ? null
    : Number(room.status);
  return {
    roomId,
    title: String(room.title || '').trim().slice(0, 200),
    nickname: String(owner.nickname || '').trim().slice(0, 80),
    viewerCount: numberOrZero(room.user_count ?? room.room_view_stats?.display_value),
    online: status === 4 ? false : true,
    status: Number.isFinite(status) ? status : null,
  };
}

/** Extract room ids from arbitrary search result text/URLs. */
export function extractRoomIdsFromText(text) {
  const source = String(text ?? '');
  const ids = [];
  const patterns = [
    /live\.douyin\.com\/(\d{4,24})/gi,
    /live\.douyin\.com%2F(\d{4,24})/gi,
    /live\.douyin\.com\\\/(\d{4,24})/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source)) !== null) {
      if (!ids.includes(match[1])) ids.push(match[1]);
    }
  }
  return ids;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

export class LiveCatalog {
  constructor({ extractor, webSearch = null } = {}) {
    if (!extractor) throw new Error('LiveCatalog requires an extractor');
    this.extractor = extractor;
    this.webSearch = typeof webSearch === 'function' ? webSearch : null;
    this.categoryCache = null;
    this.roomCache = new Map();
    this.statusCache = new Map();
    this.searchCache = new Map();
  }

  clear() {
    this.categoryCache = null;
    this.roomCache.clear();
    this.statusCache.clear();
    this.searchCache.clear();
  }

  /** Official live category tree (with game subcategories when provided). */
  async categories({ force = false } = {}) {
    const now = Date.now();
    if (!force && this.categoryCache && now - this.categoryCache.at < CATEGORY_TTL_MS) {
      return this.categoryCache.value;
    }
    await this.extractor.ensureTtwid();
    let response;
    try {
      response = await fetchWithTimeout('https://live.douyin.com/', {
        headers: { ...HTML_HEADERS, ...this.extractor.cookieHeader() },
      }, 15000);
    } catch {
      throw new ExtractError('CATEGORY_UPSTREAM', '读取直播分类超时了，请稍后再试', 504);
    }
    if (!response.ok) {
      try { await response.body?.cancel(); } catch { /* ignore */ }
      throw new ExtractError('CATEGORY_UPSTREAM', '读取直播分类失败，请稍后再试', 502);
    }
    const html = await response.text();
    const categories = parseCategoryData(html);
    if (categories.length === 0) {
      throw new ExtractError('CATEGORY_UPSTREAM', '直播分类解析失败，请稍后再试', 502);
    }
    this.categoryCache = { at: now, value: categories };
    return categories;
  }

  /** Live rooms for one category path. */
  async rooms(path, { offset = '0', count = 15 } = {}) {
    const categoryId = String(path || '');
    if (!CATEGORY_PATH_RE.test(categoryId)) {
      throw new ExtractError('INVALID_CATEGORY', '直播分类参数不正确', 400);
    }
    const offsetText = /^\d{1,10}$/.test(String(offset ?? '')) ? String(offset ?? '0') : '0';
    const countNumber = Math.min(30, Math.max(1, Math.round(Number(count) || 15)));
    const cacheKey = `${categoryId}@${offsetText}@${countNumber}`;
    const now = Date.now();
    const cached = this.roomCache.get(cacheKey);
    if (cached && now - cached.at < (cached.ttl ?? CATEGORY_ROOM_TTL_MS)) return cached.value;

    await this.extractor.ensureTtwid();
    const parts = categoryId.split('_');
    const partitionType = parts[parts.length - 2];
    const partitionId = parts[parts.length - 1];
    const params = new URLSearchParams({
      aid: '6383',
      app_name: 'douyin_web',
      live_id: '1',
      device_platform: 'web',
      language: 'zh-CN',
      cookie_enabled: 'true',
      screen_width: '1920',
      screen_height: '1080',
      browser_language: 'zh-CN',
      browser_platform: 'Win32',
      browser_name: 'Chrome',
      browser_version: '131.0.0.0',
      os_name: 'Windows',
      os_version: '10',
      count: String(countNumber),
      offset: offsetText,
      partition: partitionId,
      partition_type: partitionType,
      req_from: '2',
      msToken: randomMsToken(),
      a_bogus: '00000000',
    });
    let response;
    try {
      response = await fetchWithTimeout(
        `https://live.douyin.com/webcast/web/partition/detail/room/v2/?${params.toString()}`,
        {
          headers: {
            ...JSON_HEADERS,
            Referer: `https://live.douyin.com/categorynew/${categoryId}`,
            ...this.extractor.cookieHeader(),
          },
        },
        15000,
      );
    } catch {
      throw new ExtractError('CATEGORY_UPSTREAM', '读取分类直播间超时了，请稍后再试', 504);
    }
    const text = await response.text();
    if (!response.ok) {
      throw new ExtractError('CATEGORY_UPSTREAM', '读取分类直播间失败，请稍后再试', 502);
    }
    if (!text.trim()) {
      throw new ExtractError('CATEGORY_EMPTY', '这个分类暂时没有返回直播间，请稍后再试', 502);
    }
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new ExtractError('CATEGORY_UPSTREAM', '分类直播间返回格式异常', 502);
    }
    const data = json?.data;
    const rawRooms = Array.isArray(data?.data) ? data.data : [];
    const rooms = rawRooms.map(normalizeCatalogRoom).filter(Boolean);
    const nextOffset = data?.offset === undefined || data?.offset === null ? '' : String(data.offset);
    const value = {
      categoryId,
      offset: nextOffset,
      hasMore: rooms.length > 0 && nextOffset !== '' && nextOffset !== offsetText,
      rooms,
    };
    this.roomCache.set(cacheKey, { at: now, value });
    return value;
  }

  /** Live/offline status for a bounded list of room ids (favorite badges). */
  async statuses(roomIds) {
    const ids = [];
    if (Array.isArray(roomIds)) {
      for (const raw of roomIds) {
        const id = String(raw ?? '');
        if (ROOM_ID_RE.test(id) && !ids.includes(id)) ids.push(id);
        if (ids.length >= 24) break;
      }
    }
    const statuses = {};
    const now = Date.now();
    const pending = [];
    for (const id of ids) {
      const cached = this.statusCache.get(id);
      if (cached && now - cached.at < (cached.ttl ?? STATUS_TTL_MS)) statuses[id] = cached.value;
      else pending.push(id);
    }
    if (pending.length > 0) {
      await mapLimit(pending, 4, async (id) => {
        let value;
        try {
          value = await this.extractor.getRoomStatus(id);
        } catch (error) {
          value = {
            roomId: id,
            online: false,
            status: null,
            title: '',
            nickname: '',
            error: error?.message || '状态查询失败',
            checkedAt: Date.now(),
          };
        }
        statuses[id] = value;
        this.statusCache.set(id, {
          at: Date.now(),
          value,
          ttl: value.error ? FAILURE_TTL_MS : STATUS_TTL_MS,
        });
      });
    }
    return statuses;
  }

  async fetchBingRoomIds(keyword) {
    const queries = [`site:live.douyin.com ${keyword}`, `site:live.douyin.com "${keyword}"`];
    for (const query of queries) {
      const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=zh-CN&count=20`;
      try {
        const response = await fetchWithTimeout(url, {
          headers: {
            ...HTML_HEADERS,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Referer: 'https://www.bing.com/',
          },
        }, 12000);
        if (!response.ok) {
          try { await response.body?.cancel(); } catch { /* ignore */ }
          continue;
        }
        const text = await response.text();
        const ids = extractRoomIdsFromText(text);
        if (ids.length > 0) return ids.slice(0, MAX_SEARCH_RESULTS);
      } catch {
        /* try the next query / fallback */
      }
    }
    return [];
  }

  async webFallbackRoomIds(keyword) {
    if (!this.webSearch) return [];
    try {
      const result = await this.webSearch(`site:live.douyin.com ${keyword}`);
      if (!result) return [];
      const sources = Array.isArray(result.sources) ? result.sources : [];
      const ids = [];
      for (const source of sources) {
        const text = [
          source?.url,
          source?.title,
          source?.snippet,
          source?.summary,
        ].filter(Boolean).join('\n');
        for (const id of extractRoomIdsFromText(text)) {
          if (!ids.includes(id)) ids.push(id);
        }
      }
      return ids.slice(0, MAX_SEARCH_RESULTS);
    } catch {
      return [];
    }
  }

  /**
   * Search streamers by nickname/title. Public search engines are only an index
   * for candidate room links; every result is verified via the official room API.
   */
  async search(keyword) {
    const query = String(keyword ?? '').trim().slice(0, 80);
    if (!query) throw new ExtractError('INVALID_QUERY', '请输入要搜索的主播昵称', 400);
    const key = query.toLowerCase();
    const now = Date.now();
    const cached = this.searchCache.get(key);
    if (cached && now - cached.at < SEARCH_TTL_MS) return cached.value;

    let ids = await this.fetchBingRoomIds(query);
    if (ids.length === 0) ids = await this.webFallbackRoomIds(query);
    const statuses = ids.length > 0 ? await this.statuses(ids) : {};
    const results = ids.map((id) => statuses[id]).filter((item) => item && item.online === true).map((item) => ({
      roomId: item.roomId,
      title: item.title || '',
      nickname: item.nickname || '',
      online: true,
      status: item.status ?? 2,
    }));
    const value = { query, results, matchedLinks: ids.length };
    this.searchCache.set(key, { at: now, value });
    return value;
  }
}

export const __test = {
  decodePaceChunks,
  parseCategoryData,
  normalizeCatalogRoom,
  normalizeCategoryNode,
  bracketArrayAt,
  extractRoomIdsFromText,
  mapLimit,
};
