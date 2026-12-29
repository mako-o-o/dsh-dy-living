/**
 * Short-lived media tickets + FLV/HLS proxying.
 *
 * The browser only ever sees /dsh-dy-living/stream/<ticket> or /hls/<ticket>/...
 * forms. Each ticket maps to one allow-listed upstream URL; playlist rewriting
 * creates child tickets, so the proxy never accepts a caller-supplied URL.
 */

import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { cleanUrl, isMediaHost, normalizeStreamUrl } from './constants.js';

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export class ProxyError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'ProxyError';
    this.status = status;
  }
}

export class TicketStore {
  constructor({ ttlMs = 2 * 60 * 60 * 1000, maxEntries = 800 } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.items = new Map();
  }

  prune() {
    const now = Date.now();
    for (const [id, rec] of this.items) {
      if (now - rec.createdAt > this.ttlMs) this.items.delete(id);
    }
    while (this.items.size > this.maxEntries) {
      const oldest = this.items.keys().next().value;
      if (oldest === undefined) break;
      this.items.delete(oldest);
    }
  }

  create({ kind, url, roomId = '', trustedHost = '' }) {
    const normalized = normalizeTicketUrl(url, trustedHost);
    if (!normalized) throw new ProxyError('媒体地址不在允许的域名范围内', 403);
    const host = new URL(normalized).hostname;
    const hostTrusted = trustedHost && isMediaHost(trustedHost)
      ? trustedHost
      : (isMediaHost(host) ? host : '');
    this.prune();
    const id = randomBytes(18).toString('base64url');
    this.items.set(id, { kind, url: normalized, roomId, trustedHost: hostTrusted, createdAt: Date.now() });
    return id;
  }

  get(id) {
    this.prune();
    return this.items.get(id);
  }

  clear() {
    this.items.clear();
  }
}

function cancelBody(response) {
  try {
    return response.body?.cancel?.().catch(() => {});
  } catch {
    return undefined;
  }
}

/**
 * Fetch an upstream media resource, validating every redirect target.
 * The connection timer is cleared once headers arrive so live streams can last.
 */
async function fetchMedia(url, headers, { connectTimeoutMs = 15000, maxRedirects = 4, trustedHost = '' } = {}) {
  let current = new URL(url);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    // Direct allow-listed hosts pass; raw-IP wrapper URLs are accepted only when
    // their path carries the already-trusted parent playlist host.
    if (!normalizeTicketUrl(current.toString(), trustedHost)) {
      throw new ProxyError('媒体地址不在允许的域名范围内', 403);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), connectTimeoutMs);
    let response;
    try {
      response = await fetch(current, { headers, redirect: 'manual', signal: controller.signal });
    } catch (error) {
      clearTimeout(timer);
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        throw new ProxyError('直播线路连接超时', 504);
      }
      throw new ProxyError('直播线路连接失败', 502);
    }
    if (REDIRECTS.has(response.status)) {
      clearTimeout(timer);
      const location = response.headers.get('location');
      await cancelBody(response);
      if (!location) throw new ProxyError('直播线路跳转失败', 502);
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) {
      clearTimeout(timer);
      await cancelBody(response);
      throw new ProxyError(`直播线路返回 ${response.status}`, response.status === 404 ? 404 : 502);
    }
    return { response, controller, timer, url: current.toString() };
  }
  throw new ProxyError('直播线路跳转次数过多', 502);
}

function isPlaylistUrl(url) {
  try {
    return /\.m3u8(?:$|\?)/i.test(new URL(url).pathname + new URL(url).search);
  } catch {
    return false;
  }
}

/**
 * Douyin's HLS CDN sometimes wraps a playlist hostname into a raw-IP URL:
 *   http://113.142.209.186/pull-hls-f1.douyinliving.com/fantasy/...
 * The IP itself is not in any suffix allow-list, so accept it only when the
 * path begins with the already-trusted parent playlist host.
 */
function normalizeTicketUrl(raw, trustedHost) {
  const direct = normalizeStreamUrl(raw);
  if (direct) return direct;
  if (!trustedHost || !isMediaHost(trustedHost)) return null;
  try {
    const url = new URL(cleanUrl(raw));
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!isIP(url.hostname)) return null;
    if (!url.pathname.toLowerCase().includes(`/${trustedHost.toLowerCase()}/`)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function rewriteHlsManifest(text, baseUrl, tickets, roomId, trustedHost = '') {
  const lines = text.split(/\r?\n/);
  const out = [];
  const parentHost = trustedHost && isMediaHost(trustedHost) ? trustedHost : new URL(baseUrl).hostname;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      out.push('');
      continue;
    }
    if (line.startsWith('#')) {
      out.push(line.replace(/URI="([^"]+)"/g, (match, rawUri) => {
        const uri = cleanUrl(rawUri);
        if (/^(data:|skd:|local:)/i.test(uri)) return match;
        let absolute;
        try {
          absolute = new URL(uri, baseUrl).toString();
        } catch {
          throw new ProxyError('HLS 清单包含无法解析的地址', 502);
        }
        if (!normalizeTicketUrl(absolute, parentHost)) throw new ProxyError(`HLS 清单指向了未允许的域名：${new URL(absolute).hostname}`, 403);
        const kind = isPlaylistUrl(absolute) ? 'hls' : 'segment';
        const ticket = tickets.create({ kind, url: absolute, roomId, trustedHost: parentHost });
        return `URI="/dsh-dy-living/hls/${ticket}/${kind === 'hls' ? 'index.m3u8' : 'seg'}"`;
      }));
      continue;
    }
    let absolute;
    try {
      absolute = new URL(cleanUrl(line), baseUrl).toString();
    } catch {
      throw new ProxyError('HLS 清单包含无法解析的地址', 502);
    }
    const normalized = normalizeTicketUrl(absolute, parentHost);
    if (!normalized) throw new ProxyError(`HLS 清单指向了未允许的域名：${new URL(absolute).hostname}`, 403);
    const kind = isPlaylistUrl(absolute) ? 'hls' : 'segment';
    const ticket = tickets.create({ kind, url: normalized, roomId, trustedHost: parentHost });
    out.push(`/dsh-dy-living/hls/${ticket}/${kind === 'hls' ? 'index.m3u8' : 'seg'}`);
  }
  return `${out.join('\n')}\n`;
}

function sendProxyError(res, error) {
  if (res.headersSent) {
    try {
      res.destroy();
    } catch {
      /* ignore */
    }
    return;
  }
  const status = error instanceof ProxyError ? error.status : 502;
  const payload = JSON.stringify({ ok: false, code: 'PROXY', message: error.message || '直播线路代理失败' });
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(payload);
}

function pipeBody(response, res, controller, timer) {
  if (timer) clearTimeout(timer);
  const nodeStream = Readable.fromWeb(response.body);
  const abort = () => {
    try {
      controller.abort();
    } catch {
      /* ignore */
    }
    try {
      nodeStream.destroy();
    } catch {
      /* ignore */
    }
  };
  res.once('close', abort);
  nodeStream.on('error', () => {
    res.removeListener('close', abort);
    if (!res.headersSent) sendProxyError(res, new ProxyError('直播流传输中断', 502));
    else {
      try {
        res.destroy();
      } catch {
        /* ignore */
      }
    }
  });
  res.once('finish', () => res.removeListener('close', abort));
  nodeStream.pipe(res);
}

/**
 * Proxy an FLV live stream.
 */
export async function handleFlvStream(req, res, ticket, headers) {
  try {
    const { response, controller, timer } = await fetchMedia(ticket.url, headers, {
      trustedHost: ticket.trustedHost || '',
    });
    res.writeHead(200, {
      'content-type': 'video/x-flv',
      'cache-control': 'no-store, no-cache, must-revalidate',
      pragma: 'no-cache',
      connection: 'keep-alive',
    });
    if (req.method === 'HEAD') {
      clearTimeout(timer);
      await cancelBody(response);
      res.end();
      return;
    }
    pipeBody(response, res, controller, timer);
  } catch (error) {
    sendProxyError(res, error);
  }
}

/**
 * Proxy an HLS playlist or segment.
 */
export async function handleHlsResource(req, res, ticket, tickets, headers) {
  try {
    if (ticket.kind === 'hls') {
      const { response, controller, timer, url: finalUrl } = await fetchMedia(ticket.url, headers, {
        connectTimeoutMs: 15000,
        trustedHost: ticket.trustedHost || '',
      });
      clearTimeout(timer);
      const text = await response.text();
      // The body read can still fail (connection reset); surface as a proxy error.
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
      const rewritten = rewriteHlsManifest(
        text,
        finalUrl || ticket.url,
        tickets,
        ticket.roomId,
        ticket.trustedHost || new URL(ticket.url).hostname,
      );
      res.writeHead(200, {
        'content-type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : rewritten);
      return;
    }

    const { response, controller, timer } = await fetchMedia(ticket.url, headers, {
      trustedHost: ticket.trustedHost || '',
    });
    const contentType = response.headers.get('content-type') || 'video/mp2t';
    res.writeHead(200, {
      'content-type': contentType,
      'cache-control': 'no-store',
      ...(response.headers.get('content-range') ? { 'content-range': response.headers.get('content-range') } : {}),
      ...(response.headers.get('accept-ranges') ? { 'accept-ranges': response.headers.get('accept-ranges') } : {}),
    });
    if (req.method === 'HEAD') {
      clearTimeout(timer);
      await cancelBody(response);
      res.end();
      return;
    }
    pipeBody(response, res, controller, timer);
  } catch (error) {
    sendProxyError(res, error);
  }
}

/** Export the manifest rewriter for unit tests. */
export const __test = { rewriteHlsManifest, isPlaylistUrl };
