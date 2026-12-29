/** Small browser-side helpers shared by the store and views. */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clampSize(width, height) {
  return {
    width: Math.round(clamp(Number(width) || 400, 320, 820)),
    height: Math.round(clamp(Number(height) || 284, 220, 760)),
  };
}

export function parseDirectRoomId(raw) {
  const value = String(raw ?? '').trim();
  if (/^\d{4,24}$/.test(value)) return value;
  const live = /live\.douyin\.com\/(\d+)/i.exec(value);
  if (live) return live[1];
  const reflow = /webcast\.amemv\.com\/webcast\/reflow\/(\d+)/i.exec(value);
  if (reflow) return reflow[1];
  return null;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatElapsed(startedAt, now = Date.now()) {
  if (!startedAt) return '00:00';
  return formatClock((now - startedAt) / 1000);
}

export function formatWhen(timestamp, lang = 'zh', now = Date.now()) {
  const ts = Number(timestamp) || 0;
  if (!ts) return '';
  const delta = Math.max(0, now - ts);
  const minutes = Math.floor(delta / 60000);
  const zh = lang === 'zh';
  if (minutes < 1) return zh ? '刚刚' : 'just now';
  if (minutes < 60) return zh ? `${minutes} 分钟前` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return zh ? `${hours} 小时前` : `${hours}h ago`;
  const date = new Date(ts);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return zh ? `${month}月${day}日` : `${month}/${day}`;
}

export function formatViewerCount(count, lang = 'zh') {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 10000) {
    const v = n / 10000;
    const text = v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '');
    return `${text}${lang === 'zh' ? '万' : 'w'}`;
  }
  if (n >= 1000) {
    const v = n / 1000;
    const text = v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '');
    return `${text}${lang === 'zh' ? '千' : 'k'}`;
  }
  return String(n);
}

export function hashColorIndex(text, buckets = 6) {
  let hash = 0;
  for (const ch of String(text ?? '')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % buckets;
}

export function truncateText(text, max = 36) {
  const chars = Array.from(String(text ?? ''));
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

export function protocolLabel(protocol) {
  return protocol === 'hls' ? 'HLS' : 'FLV';
}

export function preferredProtocolFor(quality) {
  if (!quality || !quality.protocols) return null;
  if (quality.protocols.flv) return 'flv';
  if (quality.protocols.hls) return 'hls';
  return null;
}
