/** Shared constants for the dsh-dy-living Host half. */

export const ROUTE_PREFIX = '/dsh-dy-living';

export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const HTML_HEADERS = Object.freeze({
  'User-Agent': BROWSER_UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
});

export const JSON_HEADERS = Object.freeze({
  'User-Agent': BROWSER_UA,
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  Referer: 'https://live.douyin.com/',
});

export const STREAM_HEADERS = Object.freeze({
  'User-Agent': BROWSER_UA,
  Accept: '*/*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  Referer: 'https://live.douyin.com/',
  Origin: 'https://live.douyin.com',
});

/** Hosts that resolve room metadata / short links. Not a proxy surface. */
const SOURCE_SUFFIXES = [
  '.douyin.com',
  '.iesdouyin.com',
  '.amemv.com',
  '.snssdk.com',
];

/** Upstream media hosts. A ticket is only ever created for one of these. */
export const MEDIA_HOST_SUFFIXES = Object.freeze([
  '.douyin.com',
  '.douyincdn.com',
  '.bytecdn.cn',
  '.volccdn.com',
  '.toutiaovod.com',
  '.amemv.com',
  '.ixigua.com',
  '.pstatp.com',
  '.snssdk.com',
  '.bytedance.com',
  '.douyinliving.com',
  '.douyinstatic.com',
  '.iesdouyin.com',
  '.toutiaoimg.com',
  '.bytegoocdn.com',
  '.volces.com',
  '.byteoversea.com',
  '.tiktokv.com',
  '.musical.ly',
  '.tiktokcdn.com',
  '.zjcdn.com',
  // Douyin HLS edge hostnames observed in playlists (e.g. <hash>.livehwc4.com).
  '.livehwc4.com',
]);

/** Quality catalogue in display order. */
export const QUALITY_DEFS = Object.freeze({
  origin: { label: '原画', code: 'OR4', order: 0 },
  uhd: { label: '超清', code: 'UHD', order: 1 },
  hd: { label: '高清', code: 'HD', order: 2 },
  sd: { label: '标清', code: 'SD', order: 3 },
  ld: { label: '流畅', code: 'LD', order: 4 },
  audio: { label: '纯音频', code: 'AO', order: 5 },
  alt1: { label: '其他线路 1', code: '', order: 20 },
  alt2: { label: '其他线路 2', code: '', order: 21 },
  alt3: { label: '其他线路 3', code: '', order: 22 },
});

export function hostAllowed(hostname, suffixes) {
  if (typeof hostname !== 'string' || hostname === '') return false;
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return suffixes.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}

export function isSourceHost(hostname) {
  return hostAllowed(hostname, SOURCE_SUFFIXES);
}

export function isMediaHost(hostname) {
  return hostAllowed(hostname, MEDIA_HOST_SUFFIXES);
}

/** Clean escaped URLs coming out of page JSON / HTML. */
export function cleanUrl(raw) {
  let url = String(raw ?? '').trim();
  url = url
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"');
  if (url.startsWith('//')) url = `https:${url}`;
  return url;
}

/** Normalize a stream URL and reject anything that is not an allowed CDN URL. */
export function normalizeStreamUrl(raw) {
  const cleaned = cleanUrl(raw);
  if (!cleaned) return null;
  let url;
  try {
    url = new URL(cleaned);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!isMediaHost(url.hostname)) return null;
  return url.toString();
}

/**
 * Map a Douyin quality key (OR4, UHD, HD1, SD2, ...) to the catalogue.
 * Unknown keys receive a stable alternative slot.
 */
export function qualityFor(rawKey, state) {
  const original = String(rawKey ?? '').trim();
  const compact = original.toLowerCase().replace(/[\s()_\-.]/g, '');
  let id = null;
  if (compact === 'origin' || compact === 'or4' || compact === 'fullhd1') id = 'origin';
  else if (compact === 'uhd') id = 'uhd';
  else if (compact === 'hd' || compact === 'hd1') id = 'hd';
  else if (compact === 'sd' || compact === 'sd2') id = 'sd';
  else if (compact === 'sd1' || compact === 'ld') id = 'ld';
  else if (compact === 'ao') id = 'audio';
  if (id !== null) {
    const def = QUALITY_DEFS[id];
    return { id, label: def.label, code: def.code, order: def.order };
  }
  // Unknown qualities keep a stable id per raw key for this extraction.
  if (!state.altIds) state.altIds = new Map();
  let alt = state.altIds.get(original);
  if (!alt) {
    const n = state.altIds.size + 1;
    alt = `alt${Math.min(n, 20)}`;
    state.altIds.set(original, alt);
    if (!state.altLabels) state.altLabels = new Map();
    state.altLabels.set(alt, original || '其他线路');
  }
  const order = 20 + (state.altIds.size - 1);
  return { id: alt, label: (state.altLabels && state.altLabels.get(alt)) || original || '其他线路', code: '', order };
}

/** Minimal HTML entity decode for titles. */
export function decodeEntities(text) {
  return String(text ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export function truncate(text, max = 120) {
  const chars = Array.from(String(text ?? ''));
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

export function toPositiveInt(value, fallback, min = 1, max = 100000) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
