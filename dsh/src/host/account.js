/**
 * Local Douyin web account helper for dsh-dy-living.
 *
 * This uses Douyin's web passport QR login and logged-in web endpoints
 * (unofficial, not the Douyin Open Platform OAuth API). Session cookies stay
 * on this machine and are never sent to the browser plugin UI. All writes are
 * manual, low-frequency and explicitly initiated by the user.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { abogus, DEFAULT_ENV, getTtwidCookie, getVerifyFp } from 'abogus';
import { BROWSER_UA } from './constants.js';

export const ACCOUNT_UA = DEFAULT_ENV.userAgent;
const APP_ID = '6383';
const PASSPORT_APP_KEY = '163e7ce78d58971a41f5b969996d85c2';
const PAGE_ID = { passport: 6241, www: 11881, live: 7571 };
const DEFAULT_REQUEST_DELAY_MS = 1200;
const CHAT_MIN_INTERVAL_MS = 2000;

export class AccountError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'AccountError';
    this.code = code;
    this.status = status;
  }
}

function defaultSessionPath() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'dy-living', 'account.json');
}

function parseCookieString(value) {
  const out = {};
  for (const part of String(value || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) out[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return out;
}

function randomToken(length = 32) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  return Array.from({ length }, () => chars[crypto.randomInt(chars.length)]).join('');
}

function generateMsToken(length = 107) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789=';
  return Array.from({ length }, () => chars[crypto.randomInt(chars.length)]).join('');
}

class CookieJar {
  constructor(initial = {}) {
    this.map = typeof initial === 'string' ? parseCookieString(initial) : { ...initial };
  }

  get(name) {
    return this.map[name];
  }

  set(name, value) {
    if (name) this.map[name] = String(value);
  }

  merge(other) {
    for (const [name, value] of Object.entries(other?.map || other || {})) {
      this.map[name] = String(value);
    }
    return this;
  }

  absorb(response) {
    if (!response?.headers) return;
    const lines = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
    for (const line of lines) {
      const first = String(line).split(';')[0];
      const index = first.indexOf('=');
      if (index > 0) this.map[first.slice(0, index).trim()] = first.slice(index + 1).trim();
    }
    const msToken = response.headers.get('x-ms-token');
    if (msToken) this.map.msToken = msToken;
    const mfaToken = response.headers.get('x-tt-passport-mfa-token');
    if (mfaToken) this.map.passport_mfa_token = mfaToken;
    return this;
  }

  toString() {
    return Object.entries(this.map).map(([key, value]) => `${key}=${value}`).join('; ');
  }

  get uifid() {
    return this.map.UIFID || this.map.UIFID_TEMP || '';
  }
}

function encodeRFC3986(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function serializeQuery(params) {
  return Object.entries(params || {})
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${encodeRFC3986(key)}=${encodeRFC3986(value == null ? '' : value)}`)
    .join('&');
}

function serializeForm(form) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(form || {})) {
    if (value !== undefined) body.append(key, value == null ? '' : String(value));
  }
  return body.toString();
}

function passportEncrypt(text) {
  return Array.from(Buffer.from(String(text), 'utf8')).map((byte) => (byte ^ 5).toString(16)).join('');
}

function todayNoonTimestamp() {
  const date = new Date();
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12, 0, 0) / 1000);
}

function passportAidSign(pathname, ts = todayNoonTimestamp()) {
  const prk = crypto.createHmac('sha256', String(ts)).update(PASSPORT_APP_KEY).digest();
  const okm = crypto.createHmac('sha256', prk).update(Buffer.from([1])).digest();
  return crypto.createHmac('sha256', okm).update(`aid=${APP_ID}&path=${pathname}&ts=${ts}`).digest('hex');
}

function passportSign(query, body = null) {
  const signable = {};
  for (const [key, value] of Object.entries(query || {})) {
    if (!['sign', 'qs', 'msToken', 'a_bogus'].includes(key) && value !== undefined) {
      signable[key] = value == null ? '' : String(value);
    }
  }
  const keys = Object.keys(signable).sort().slice(0, 10);
  const queryString = keys.map((key) => `${key}=${signable[key]}`).join('&');
  let bodyString = '';
  if (body && typeof body === 'object') {
    bodyString = Object.keys(body)
      .filter((key) => body[key] !== undefined)
      .sort()
      .map((key) => `${key}=${body[key]}`)
      .join('&');
  }
  return {
    sign: crypto.createHash('sha256').update(`${queryString}&${bodyString}&app_key=${PASSPORT_APP_KEY}`).digest('hex'),
    qs: passportEncrypt(keys.join(',')),
  };
}

function md5Hex(value) {
  return crypto.createHash('md5').update(String(value)).digest('hex');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function firstUrl(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0] && typeof value[0] === 'string' ? value[0] : '';
  if (value && typeof value.url_list?.[0] === 'string') return value.url_list[0];
  return '';
}

function parseOwner(owner) {
  if (!owner || typeof owner !== 'object') return null;
  const uid = String(owner.id_str ?? owner.uid ?? owner.id ?? '').trim();
  const secUid = String(owner.sec_uid ?? owner.secUid ?? '').trim();
  const nickname = String(owner.nickname ?? owner.name ?? '').trim().slice(0, 80);
  if (!uid && !secUid) return null;
  return {
    uid,
    secUid,
    nickname,
    avatar: firstUrl(owner.avatar_thumb) || firstUrl(owner.avatar_medium) || firstUrl(owner.avatar) || '',
  };
}

function parseUserRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const user = raw.user_info || raw.user || raw;
  const owner = parseOwner(user);
  if (!owner) return null;
  return {
    ...owner,
    uniqueId: String(user.unique_id || user.short_id || '').trim(),
  };
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeLiveRoom(raw, fallback = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const owner = parseOwner(raw.owner || raw.anchor || raw.author || raw.user) || null;
  const roomId = String(
    raw.web_rid || raw.webRid || raw.web_room_id || raw.room_id_str || raw.roomId
    || fallback.roomId
    || raw.owner?.web_rid || raw.anchor?.web_rid || raw.id_str || raw.room_id
    || '',
  ).trim();
  if (!/^\d{4,24}$/.test(roomId)) return null;
  const title = String(raw.title || raw.room_name || raw.roomname || raw.name || fallback.title || '').trim().slice(0, 160);
  const nickname = String(owner?.nickname || raw.nickname || raw.nick_name || fallback.nickname || '').trim().slice(0, 80);
  const status = numberOrNull(raw.status ?? raw.room_status ?? raw.live_status ?? raw.room_status_str);
  const viewerCount = numberOrNull(raw.user_count ?? raw.userCount ?? raw.viewer_count ?? raw.room_view_stats?.display_value ?? raw.online);
  return {
    roomId,
    title: title || `直播间 ${roomId}`,
    nickname,
    secUid: owner?.secUid || raw.sec_uid || '',
    uid: owner?.uid || String(raw.uid || raw.id_str || '').trim(),
    avatar: owner?.avatar || firstUrl(raw.cover) || firstUrl(raw.cover_url) || '',
    viewerCount,
    status: status === null ? 2 : status,
    live: fallback.live === true ? true : (status === null ? true : status === 2),
  };
}

function collectLiveRooms(value, out, seen, depth = 0) {
  if (depth > 7 || value == null) return;
  if (Array.isArray(value)) {
    for (const item of value) collectLiveRooms(item, out, seen, depth + 1);
    return;
  }
  if (typeof value !== 'object') return;
  // Followed-live feed items wrap the actual room in `room` and carry the
  // public web_rid on the wrapper. The inner room's id_str is an internal
  // room id, so use the wrapper's web_rid as the public room id.
  if (value.room && typeof value.room === 'object') {
    const normalized = normalizeLiveRoom(value.room, {
      roomId: value.web_rid || value.webRid || '',
      title: value.room.title,
      nickname: value.room.owner?.nickname,
      live: true,
    });
    if (normalized && !seen.has(normalized.roomId)) {
      // This feed only returns followed rooms that are currently live. The
      // wrapped room often reports status 0, so mark it live explicitly.
      normalized.status = 2;
      normalized.live = true;
      seen.add(normalized.roomId);
      out.push(normalized);
    }
  }
  if (value.owner || value.anchor || value.web_rid || value.webRid) {
    const normalized = normalizeLiveRoom(value);
    if (normalized && !seen.has(normalized.roomId)) {
      // Feed items may wrap a room object; prefer the concrete room object.
      if (value.owner || value.anchor) {
        seen.add(normalized.roomId);
        out.push(normalized);
      }
    }
  }
  // Only descend through likely wrappers/arrays, not arbitrary deep room metadata.
  for (const key of ['data', 'rooms', 'room_info', 'roomInfo', 'room_list', 'roomList', 'list', 'lives', 'feeds', 'items']) {
    if (value[key]) collectLiveRooms(value[key], out, seen, depth + 1);
  }
  if (Array.isArray(value.data)) collectLiveRooms(value.data, out, seen, depth + 1);
}

function parsePassportState(json) {
  const data = json?.data || {};
  if (data.error_code === 7 || data.error_code === 1105) return { state: 'throttled' };
  if (data.account_flow === 'verify' || (data.error_code === 2046 && data.biz_params)) {
    let biz = data.biz_params || {};
    if (typeof biz === 'string') {
      try { biz = JSON.parse(biz); } catch { biz = {}; }
    }
    return {
      state: 'mfa',
      verifyContext: { encrypt_uid: data.encrypt_uid || biz.encrypt_uid || '', ...biz },
    };
  }
  if (data.status === 'confirmed') return { state: 'confirmed', redirectUrl: data.redirect_url, data };
  if (data.status === 'expired' || data.status === 'timeout') return { state: 'expired', data };
  if (data.status === 'scanned') return { state: 'scanned', data };
  return { state: data.status || 'new', data };
}

export class DouyinAccount {
  constructor(options = {}) {
    this.fetchImpl = options.fetch || globalThis.fetch;
    this.sessionPath = options.sessionPath || defaultSessionPath();
    this.requestDelayMs = Number.isFinite(Number(options.requestDelayMs))
      ? Math.max(0, Number(options.requestDelayMs))
      : DEFAULT_REQUEST_DELAY_MS;
    this.jar = new CookieJar();
    this.profile = null;
    this.qr = null;
    this.lastRequestAt = 0;
    this.lastChatAt = 0;
    this.roomCache = new Map();
    this.guestReady = false;
    this.redirectLock = Promise.resolve();
    this.ticketKey = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const spki = this.ticketKey.publicKey.export({ type: 'spki', format: 'der' });
    this.ticketPublicKey = spki.subarray(spki.length - 65).toString('base64');
    this.load();
  }

  get loggedIn() {
    return Boolean(this.jar.get('sessionid') || this.jar.get('sessionid_ss'));
  }

  load() {
    try {
      const raw = fs.readFileSync(this.sessionPath, 'utf8');
      const data = JSON.parse(raw);
      if (data?.cookies && typeof data.cookies === 'object') {
        this.jar = new CookieJar(data.cookies);
        this.profile = data.user && typeof data.user === 'object' ? data.user : null;
      }
    } catch {
      /* missing or unreadable session: stay logged out */
    }
  }

  save() {
    try {
      const dir = path.dirname(this.sessionPath);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const temp = `${this.sessionPath}.${process.pid}.tmp`;
      const payload = JSON.stringify({
        version: 1,
        cookies: this.jar.map,
        user: this.profile,
        savedAt: Date.now(),
      });
      fs.writeFileSync(temp, payload, { mode: 0o600 });
      fs.renameSync(temp, this.sessionPath);
    } catch {
      /* persistence failure must not break the in-memory session */
    }
  }

  clearSession() {
    this.jar = new CookieJar();
    this.profile = null;
    this.qr = null;
    this.roomCache.clear();
    this.guestReady = false;
    try {
      fs.rmSync(this.sessionPath, { force: true });
    } catch {
      /* ignore */
    }
  }

  baseParams(extra = {}, jar = this.jar) {
    const fp = jar.get('s_v_web_id') || getVerifyFp();
    if (!jar.get('s_v_web_id')) jar.set('s_v_web_id', fp);
    if (!jar.get('msToken')) jar.set('msToken', generateMsToken());
    const params = {
      device_platform: 'webapp',
      aid: APP_ID,
      channel: 'channel_pc_web',
      update_version_code: '170400',
      pc_client_type: '1',
      pc_libra_divert: 'Mac',
      support_h265: '1',
      support_dash: '0',
      version_code: '170400',
      version_name: '17.4.0',
      cookie_enabled: 'true',
      screen_width: '1440',
      screen_height: '900',
      browser_language: 'zh-CN',
      browser_platform: 'MacIntel',
      browser_name: 'Chrome',
      browser_version: '150.0.0.0',
      browser_online: 'true',
      engine_name: 'Blink',
      engine_version: '150.0.0.0',
      os_name: 'Mac OS',
      os_version: '10.15.7',
      cpu_core_num: '8',
      device_memory: '8',
      platform: 'PC',
      downlink: '10',
      effective_type: '4g',
      round_trip_time: '50',
      verifyFp: fp,
      fp,
      msToken: jar.get('msToken') || '',
      ...extra,
    };
    if (jar.uifid) params.uifid = jar.uifid;
    const webid = jar.get('webid');
    if (webid) params.webid = webid;
    return params;
  }

  async throttle() {
    if (this.requestDelayMs <= 0) return;
    const wait = this.requestDelayMs - (Date.now() - this.lastRequestAt);
    if (wait > 0) await sleep(wait);
    this.lastRequestAt = Date.now();
  }

  signedQuery(raw, body, pageId) {
    if (!raw) return '';
    const signature = abogus(raw, body || '', {
      env: { ...DEFAULT_ENV, pageId, userAgent: ACCOUNT_UA },
    });
    return `${raw}&a_bogus=${encodeURIComponent(signature)}`;
  }

  async request(jar, { method = 'GET', url, params = null, form = null, headers = {}, referer = 'https://www.douyin.com/', pageId = PAGE_ID.www }) {
    await this.throttle();
    const raw = params ? serializeQuery(params) : '';
    const bodyText = form ? serializeForm(form) : '';
    const query = this.signedQuery(raw, bodyText, pageId);
    const fullUrl = `${url}${query ? `?${query}` : ''}`;
    const finalHeaders = {
      'User-Agent': ACCOUNT_UA,
      Cookie: jar.toString(),
      Referer: referer,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9',
      ...headers,
    };
    if (form) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/x-www-form-urlencoded; charset=UTF-8';
      finalHeaders.Origin = finalHeaders.Origin || 'https://www.douyin.com';
    }
    let response;
    try {
      response = await this.fetchImpl(fullUrl, {
        method,
        headers: finalHeaders,
        body: method === 'GET' || method === 'HEAD' ? undefined : bodyText,
        signal: AbortSignal.timeout(20000),
      });
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new AccountError('TIMEOUT', '访问抖音超时了，请稍后再试', 504);
      }
      throw new AccountError('NETWORK', '无法连接抖音，请检查网络后重试', 502);
    }
    jar.absorb(response);
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = null;
    }
    if (!response.ok) {
      const message = json?.status_msg || json?.message || json?.data?.message || `抖音接口返回 ${response.status}`;
      if (response.status === 401 || response.status === 403) {
        throw new AccountError('RISK_CONTROL', '抖音要求安全验证或拒绝了本次请求，请稍后重试', 403);
      }
      throw new AccountError('UPSTREAM', String(message).slice(0, 160), 502);
    }
    if (json === null) {
      throw new AccountError('UPSTREAM', '抖音返回了无法解析的内容，请稍后再试', 502);
    }
    return json;
  }

  async ensureGuestJar(jar) {
    if (!jar.get('msToken')) jar.set('msToken', generateMsToken());
    if (!jar.get('s_v_web_id')) jar.set('s_v_web_id', getVerifyFp());
    if (!jar.get('ttwid')) {
      try {
        const pair = await getTtwidCookie();
        if (pair?.name && pair?.value) jar.set(pair.name, pair.value);
      } catch {
        /* ttwid is optional for passport QR requests */
      }
    }
  }

  async ensureMainJar() {
    if (this.guestReady) return;
    await this.ensureGuestJar(this.jar);
    this.guestReady = true;
  }

  passportCommonQuery(jar, { verify = false, extra = {} } = {}) {
    if (!this.qrVerifyPortrait) this.qrVerifyPortrait = `${crypto.randomUUID()}.login`;
    if (!this.qrBizTraceId) this.qrBizTraceId = crypto.randomBytes(4).toString('hex');
    const fp = jar.get('s_v_web_id') || getVerifyFp();
    jar.set('s_v_web_id', fp);
    return {
      passport_jssdk_version: '3.4.25',
      passport_jssdk_type: 'normal',
      is_from_ttaccountsdk: '1',
      aid: APP_ID,
      language: 'zh',
      account_app_language: 'zh-CN',
      ts: String(todayNoonTimestamp()),
      is_from_iesaccountsaas: '1',
      p_ui: '2.4.28',
      p_ca: '4.0.26',
      p_ca_real: '1.0.0.1138',
      fp,
      verifyFp: fp,
      account_sdk_source: 'web',
      account_sdk_source_info: passportEncrypt(JSON.stringify({
        hardwareConcurrency: 8,
        deviceMemory: 8,
        screenWidth: 1440,
        screenHeight: 900,
        devicePixelRatio: 1,
        os: 'Mac OS',
        browser: 'Chrome',
        browserVersion: '150.0.0.0',
      })),
      p_js_v: '3.4.25',
      p_js_t: 'pro',
      p_zt: '3.3.44-beta.0',
      p_ver: '1.1.4-beta.5',
      p_ver_real: verify ? '1.0.0.444' : '0',
      request_host: 'https://www.douyin.com',
      p_bd: '1.0.1.19-fix.01',
      p_ts: String(Date.now()),
      p_no: crypto.randomBytes(32).toString('hex'),
      biz_trace_id: this.qrBizTraceId,
      device_platform: 'web_app',
      ...extra,
    };
  }

  passportHeaders(pathname, includeAidSign = true) {
    const headers = {
      'web-sdk-version': '1',
      'x-tt-passport-csrf-token': '',
      'x-tt-passport-trace-id': this.qrBizTraceId || '',
      'x-tt-passport-verify-portrait': this.qrVerifyPortrait || '',
    };
    if (includeAidSign) headers['x-tt-passport-aid-sign'] = passportAidSign(pathname);
    return headers;
  }

  async getQrCode() {
    await this.ensureMainJar();
    const jar = new CookieJar({
      msToken: generateMsToken(),
      s_v_web_id: getVerifyFp(),
    });
    this.qrVerifyPortrait = `${crypto.randomUUID()}.login`;
    this.qrBizTraceId = crypto.randomBytes(4).toString('hex');
    const pathname = '/passport/web/get_qrcode/';
    const baseQ = this.passportCommonQuery(jar, {
      extra: { next: 'https://www.douyin.com', need_short_url: 'true', need_logo: 'false', is_new_login: '1' },
    });
    const { sign, qs } = passportSign(baseQ, {});
    const params = { ...baseQ, sign, qs, msToken: jar.get('msToken') || '' };
    const json = await this.request(jar, {
      method: 'GET',
      url: `https://www.douyin.com${pathname}`,
      params,
      headers: this.passportHeaders(pathname),
      pageId: PAGE_ID.passport,
    });
    if (json.message !== 'success' || !json.data?.token) {
      throw new AccountError('QR_FAILED', `获取登录二维码失败${json?.data?.description ? `：${String(json.data.description).slice(0, 80)}` : ''}`, 502);
    }
    const base64 = String(json.data.qrcode || '').replace(/^data:image\/[^;]+;base64,/, '');
    const token = String(json.data.token);
    this.qr = {
      token,
      jar,
      createdAt: Date.now(),
      verifyContext: null,
      verifyPortrait: this.qrVerifyPortrait,
      bizTraceId: this.qrBizTraceId,
    };
    return {
      token,
      qrDataUrl: `data:image/png;base64,${base64}`,
      expireSeconds: Number(json.data.expire_time)
        ? Math.max(30, Math.min(180, Number(json.data.expire_time) - Math.floor(Date.now() / 1000)))
        : 120,
    };
  }

  getQrSession(token) {
    if (!this.qr || !token || String(token) !== this.qr.token) {
      throw new AccountError('QR_EXPIRED', '二维码已失效，请重新生成', 410);
    }
    return this.qr;
  }

  async checkQr(token) {
    const qr = this.getQrSession(token);
    const pathname = '/passport/web/check_qrconnect/';
    const formObj = {
      need_logo: 'false',
      is_frontier: 'true',
      token: qr.token,
      is_new_login: '1',
      next: 'https://www.douyin.com',
      need_short_url: 'true',
    };
    let signBody = { ...formObj };
    if (qr.verifyContext) {
      const vc = qr.verifyContext;
      if (vc.passport_mfa_retry_tag) {
        Object.assign(formObj, {
          passport_mfa_retry_tag: vc.passport_mfa_retry_tag || '1',
          std_verify_flow_id: vc.std_verify_flow_id,
          std_verify_scene: vc.std_verify_scene || 'account_login',
          std_verify_template: vc.std_verify_template || 'ato_web',
          std_verify_token: vc.std_verify_token,
          std_verify_type: vc.std_verify_type || 'MFA',
          std_verify_way: 'mobile_sms_verify',
        });
      }
      signBody = Object.fromEntries(Object.entries(formObj).slice(0, 6));
    }
    this.qrVerifyPortrait = qr.verifyPortrait;
    this.qrBizTraceId = qr.bizTraceId;
    const baseQ = this.passportCommonQuery(qr.jar, { verify: Boolean(qr.verifyContext) });
    const { sign, qs } = passportSign(baseQ, signBody);
    const params = { ...baseQ, sign, qs, msToken: qr.jar.get('msToken') || '' };
    const headers = this.passportHeaders(pathname, true);
    if (qr.verifyContext?.passport_mfa_retry_tag) headers['x-secsdk-csrf-token'] = 'DOWNGRADE';
    const json = await this.request(qr.jar, {
      method: 'POST',
      url: `https://www.douyin.com${pathname}`,
      params,
      form: formObj,
      headers,
      pageId: PAGE_ID.passport,
    });
    const parsed = parsePassportState(json);
    if (parsed.state === 'mfa') {
      qr.verifyContext = { ...(qr.verifyContext || {}), ...parsed.verifyContext };
      return { state: 'mfa' };
    }
    if (parsed.state === 'confirmed') {
      this.qrVerifyPortrait = qr.verifyPortrait;
      this.qrBizTraceId = qr.bizTraceId;
      if (parsed.redirectUrl) {
        try {
          const redirectResponse = await this.fetchImpl(parsed.redirectUrl, {
            redirect: 'manual',
            headers: {
              'User-Agent': ACCOUNT_UA,
              Cookie: qr.jar.toString(),
              Referer: 'https://www.douyin.com/',
            },
            signal: AbortSignal.timeout(15000),
          });
          qr.jar.absorb(redirectResponse);
          await redirectResponse.text().catch(() => {});
        } catch {
          /* cookies from check response are usually enough */
        }
      }
      this.jar.merge(qr.jar);
      this.guestReady = true;
      const user = await this.refreshProfile(true);
      this.save();
      this.qr = null;
      if (!user) {
        this.clearSession();
        throw new AccountError('LOGIN_FAILED', '扫码已确认，但读取账号信息失败，请重试或检查网络', 502);
      }
      return { state: 'confirmed', user };
    }
    if (parsed.state === 'expired') {
      this.qr = null;
      return { state: 'expired' };
    }
    return { state: parsed.state };
  }

  async sendSms(token) {
    const qr = this.getQrSession(token);
    if (!qr.verifyContext) throw new AccountError('MFA_REQUIRED', '当前不需要短信验证', 409);
    const pathname = '/passport/web/send_code/';
    this.qrVerifyPortrait = qr.verifyPortrait;
    this.qrBizTraceId = qr.bizTraceId;
    const q = {
      passport_jssdk_version: '5.1.2',
      passport_jssdk_type: 'lite',
      is_from_ttaccountsdk: '1',
      aid: APP_ID,
      language: 'zh',
      account_app_language: 'zh-CN',
      new_authn_sdk_version: '1.0.0.444-web',
      device_platform: 'web',
      biz_trace_id: qr.bizTraceId,
      msToken: qr.jar.get('msToken') || '',
    };
    const vc = qr.verifyContext;
    const formObj = {
      mix_mode: '1',
      type: passportEncrypt('39'),
      encrypt_uid: vc.encrypt_uid || '',
      verify_ticket: vc.verify_ticket || '',
      copywriting_key: 'qr_connect',
      ies_safety_diversion_tag: 'mfa',
      new_verify_flow: '',
      std_verify_flow_id: vc.std_verify_flow_id || '',
      std_verify_scene: vc.std_verify_scene || 'account_login',
      std_verify_template: vc.std_verify_template || 'ato_web',
      std_verify_token: vc.std_verify_token || '',
      std_verify_type: vc.std_verify_type || 'MFA',
      std_verify_way: 'assist_mobile_sms_verify',
      is6Digits: '1',
      aid: APP_ID,
      new_authn_sdk_version: '1.0.0.444-web',
    };
    const json = await this.request(qr.jar, {
      method: 'POST',
      url: `https://www.douyin.com${pathname}`,
      params: q,
      form: formObj,
      headers: { ...this.passportHeaders(pathname, false), 'x-secsdk-csrf-token': 'DOWNGRADE' },
      pageId: PAGE_ID.passport,
    });
    if (json.message !== 'success') {
      throw new AccountError('SMS_FAILED', json?.data?.description || json?.message || '发送短信验证码失败', 502);
    }
    return { ok: true, message: '验证码已发送' };
  }

  async verifySms(token, code) {
    const qr = this.getQrSession(token);
    const smsCode = String(code || '').replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(smsCode)) throw new AccountError('INVALID_CODE', '请输入短信验证码', 400);
    if (!qr.verifyContext) throw new AccountError('MFA_REQUIRED', '当前不需要短信验证', 409);
    const pathname = '/passport/web/validate_code/';
    const vc = qr.verifyContext;
    const q = {
      passport_jssdk_version: '5.1.2',
      passport_jssdk_type: 'lite',
      is_from_ttaccountsdk: '1',
      aid: APP_ID,
      language: 'zh',
      account_app_language: 'zh-CN',
      new_authn_sdk_version: '1.0.0.444-web',
      device_platform: 'web',
      biz_trace_id: qr.bizTraceId,
      msToken: qr.jar.get('msToken') || '',
    };
    const formObj = {
      mix_mode: '1',
      type: passportEncrypt('39'),
      encrypt_uid: vc.encrypt_uid || '',
      verify_ticket: vc.verify_ticket || '',
      copywriting_key: 'qr_connect',
      ies_safety_diversion_tag: 'mfa',
      new_verify_flow: '',
      std_verify_flow_id: vc.std_verify_flow_id || '',
      std_verify_scene: vc.std_verify_scene || 'account_login',
      std_verify_template: vc.std_verify_template || 'ato_web',
      std_verify_token: vc.std_verify_token || '',
      std_verify_type: vc.std_verify_type || 'MFA',
      std_verify_way: 'assist_mobile_sms_verify',
      code: passportEncrypt(smsCode),
      aid: APP_ID,
      new_authn_sdk_version: '1.0.0.444-web',
    };
    const json = await this.request(qr.jar, {
      method: 'POST',
      url: `https://www.douyin.com${pathname}`,
      params: q,
      form: formObj,
      headers: { ...this.passportHeaders(pathname, false), 'x-secsdk-csrf-token': 'DOWNGRADE' },
      pageId: PAGE_ID.passport,
    });
    if (json.message !== 'success') {
      throw new AccountError('SMS_FAILED', json?.data?.description || json?.message || '短信验证码校验失败', 400);
    }
    if (json.data?.ticket) qr.verifyContext.verify_ticket = json.data.ticket;
    qr.verifyContext.passport_mfa_retry_tag = '1';
    return { ok: true };
  }

  async refreshProfile(force = false) {
    if (!this.loggedIn) {
      this.profile = null;
      return null;
    }
    if (this.profile && !force) return this.profile;
    await this.ensureMainJar();
    const params = this.baseParams({
      source: 'channel_pc_web',
      publish_video_strategy_type: '2',
      personal_center_strategy: '1',
      land_to: '1',
    });
    const json = await this.request(this.jar, {
      method: 'GET',
      url: 'https://www.douyin.com/aweme/v1/web/user/profile/self/',
      params,
      referer: 'https://www.douyin.com/user/self',
      pageId: PAGE_ID.www,
    });
    if (json.status_code === 8) {
      this.clearSession();
      return null;
    }
    const raw = json.user || json.data?.user || json.user_info || json.data?.user_info;
    const owner = parseOwner(raw);
    if (!owner) return null;
    this.profile = {
      ...owner,
      uniqueId: String(raw.unique_id || raw.short_id || '').trim(),
    };
    this.save();
    return this.profile;
  }

  async status() {
    if (!this.loggedIn) return { loggedIn: false, user: null };
    try {
      const user = await this.refreshProfile(false);
      return { loggedIn: Boolean(user), user: user || null };
    } catch (error) {
      if (error?.code === 'RISK_CONTROL' || error?.code === 'TIMEOUT' || error?.code === 'NETWORK') {
        return { loggedIn: true, user: this.profile || null, error: error.message };
      }
      return { loggedIn: false, user: null };
    }
  }

  async logout() {
    this.clearSession();
    return { ok: true };
  }

  /**
   * Adopt a cookie jar captured from a real browser login and verify it with
   * the profile endpoint. The browser owns HttpOnly cookies; this is the
   * bridge that lets the Host use the same session for later API calls.
   */
  async adoptCookies(cookies) {
    const map = {};
    for (const [name, value] of Object.entries(cookies || {})) {
      if (name && value !== undefined && value !== null) map[name] = String(value);
    }
    if (!map.sessionid && !map.sessionid_ss) {
      throw new AccountError('NOT_LOGGED_IN', '浏览器中还没有检测到抖音登录态', 401);
    }
    this.jar = new CookieJar(map);
    this.profile = null;
    this.guestReady = false;
    this.roomCache.clear();
    const user = await this.refreshProfile(true);
    if (!user) return null;
    this.save();
    return user;
  }

  async fetchFollowingUsers() {
    if (!this.loggedIn) throw new AccountError('NOT_LOGGED_IN', '请先扫码登录抖音账号', 401);
    const profile = await this.refreshProfile();
    if (!profile) throw new AccountError('NOT_LOGGED_IN', '登录状态已失效，请重新扫码', 401);
    const users = [];
    let offset = 0;
    let maxTime = 0;
    // The endpoint currently returns 20 rows per page even when count=50.
    // Keep paging until has_more is false (or a generous safety limit).
    for (let page = 0; page < 50; page += 1) {
      const params = this.baseParams({
        user_id: profile.uid,
        sec_user_id: profile.secUid,
        offset,
        min_time: 0,
        max_time: maxTime,
        count: 50,
        source_type: maxTime === 0 ? 4 : 1,
        gps_access: 0,
        address_book_access: 0,
        is_top: 1,
        webcast_sdk_version: '170400',
        webcast_version_code: '170400',
      });
      // The following-list endpoint rejects the uifid variant used by other
      // web APIs; the reference client explicitly omits it here.
      delete params.uifid;
      let json;
      try {
        json = await this.request(this.jar, {
          method: 'GET',
          url: 'https://www-hj.douyin.com/aweme/v1/web/user/following/list/',
          params,
          referer: `https://www.douyin.com/user/${profile.secUid}`,
          pageId: PAGE_ID.www,
        });
      } catch {
        json = await this.request(this.jar, {
          method: 'GET',
          url: 'https://www.douyin.com/aweme/v1/web/user/following/list/',
          params,
          referer: `https://www.douyin.com/user/${profile.secUid}`,
          pageId: PAGE_ID.www,
        });
      }
      if (json.status_code === 8) throw new AccountError('NOT_LOGGED_IN', '登录状态已失效，请重新扫码', 401);
      if (json.status_code && json.status_code !== 0) {
        throw new AccountError('UPSTREAM', String(json.status_msg || '读取关注列表失败').slice(0, 120), 502);
      }
      const rows = Array.isArray(json.followings) ? json.followings : (Array.isArray(json.data?.followings) ? json.data.followings : []);
      for (const row of rows) {
        const user = parseUserRecord(row);
        if (user && !users.some((item) => item.secUid && item.secUid === user.secUid)) {
          users.push(user);
        }
      }
      if (!json.has_more || rows.length === 0) break;
      const nextOffset = Number(json.offset);
      offset = Number.isFinite(nextOffset) && nextOffset > offset ? nextOffset : offset + rows.length;
      maxTime = Number(json.min_time || json.next_max_time || maxTime) || maxTime;
    }
    return users;
  }

  async fetchFollowedLiveRooms() {
    if (!this.loggedIn) throw new AccountError('NOT_LOGGED_IN', '请先扫码登录抖音账号', 401);
    const params = this.baseParams({ scene: 'aweme_pc_follow_top' });
    const json = await this.request(this.jar, {
      method: 'GET',
      url: 'https://www.douyin.com/webcast/web/feed/follow/',
      params,
      referer: 'https://www.douyin.com/',
      pageId: PAGE_ID.www,
    });
    if (json.status_code === 20003) throw new AccountError('NOT_LOGGED_IN', '登录状态已失效，请重新扫码', 401);
    if (json.status_code && json.status_code !== 0) {
      throw new AccountError('UPSTREAM', String(json.status_msg || json.data?.message || '读取关注直播失败').slice(0, 120), 502);
    }
    const rooms = [];
    collectLiveRooms(json.data ?? json, rooms, new Set());
    return rooms.filter((room) => room.live);
  }

  async getFollowing() {
    let liveError = '';
    const [users, liveRooms] = await Promise.all([
      this.fetchFollowingUsers(),
      this.fetchFollowedLiveRooms().catch((error) => {
        liveError = error?.message || '读取关注直播失败';
        return [];
      }),
    ]);
    return {
      ok: true,
      users,
      liveRooms,
      fetchedAt: Date.now(),
      ...(liveError ? { liveError } : {}),
    };
  }

  async resolveRoom(webRid) {
    const id = String(webRid || '').trim();
    if (!/^\d{4,24}$/.test(id)) throw new AccountError('INVALID_ROOM', '房间号不正确', 400);
    const cached = this.roomCache.get(id);
    if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) return cached;
    await this.throttle();
    await this.ensureMainJar().catch(() => {});
    const ttwid = this.jar.get('ttwid') || '';
    const liveHeaders = {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Referer: 'https://live.douyin.com/',
      ...(ttwid ? { Cookie: `ttwid=${ttwid}` } : {}),
    };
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
      web_rid: id,
    });
    try {
      const response = await this.fetchImpl(`https://live.douyin.com/webcast/room/web/enter/?${params}`, {
        headers: liveHeaders,
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) {
        const text = await response.text();
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        const data = json?.data;
        const roomInfo = Array.isArray(data?.data) ? data.data[0] : (data?.room_info || data?.roomInfo || null);
        const internalRoomId = String(roomInfo?.id_str || '');
        const owner = parseOwner(roomInfo?.owner || data?.anchor || null);
        if (internalRoomId || owner) {
          const result = { webRid: id, internalRoomId, owner, fetchedAt: Date.now() };
          this.roomCache.set(id, result);
          return result;
        }
      }
    } catch {
      /* fall back to the room page below */
    }
    // Page fallback (kept for older room layouts). Use only ttwid for the
    // live host: the full logged-in jar can make the page return an empty
    // roomStore.
    let html = '';
    try {
      const response = await this.fetchImpl(`https://live.douyin.com/${id}`, {
        headers: {
          'User-Agent': BROWSER_UA,
          Cookie: ttwid ? `ttwid=${ttwid}` : '',
          Referer: 'https://live.douyin.com/',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(20000),
      });
      html = await response.text();
    } catch {
      throw new AccountError('NETWORK', '无法读取直播间信息，请稍后重试', 502);
    }
    const ownerMatch = /"owner":\{[^{}]{0,700}?"id_str":"(\d+)"[^{}]{0,700}?"sec_uid":"([^"]+)"[^{}]{0,700}?"nickname":"([^"]+)"/.exec(html);
    const roomIdMatch = /"roomId":"(\d{10,})"/.exec(html) || /"roomInfo":\{[\s\S]{0,4000}?"id_str":"(\d{10,})"/.exec(html);
    const internalRoomId = roomIdMatch?.[1] || '';
    const owner = ownerMatch ? {
      uid: ownerMatch[1],
      secUid: ownerMatch[2],
      nickname: ownerMatch[3],
    } : null;
    const result = { webRid: id, internalRoomId, owner, fetchedAt: Date.now() };
    if (!internalRoomId && !owner) throw new AccountError('UPSTREAM', '直播间信息里没有找到主播或房间编号', 502);
    this.roomCache.set(id, result);
    return result;
  }

  async followUser({ roomId, secUid = '', uid = '', action = 'follow' }) {
    if (!this.loggedIn) throw new AccountError('NOT_LOGGED_IN', '请先扫码登录抖音账号', 401);
    await this.refreshProfile();
    let target = {
      secUid: String(secUid || ''),
      uid: String(uid || ''),
      nickname: '',
    };
    if ((!target.secUid || !target.uid) && roomId) {
      const resolved = await this.resolveRoom(roomId);
      if (!target.secUid && resolved.owner?.secUid) target.secUid = resolved.owner.secUid;
      if (!target.uid && resolved.owner?.uid) target.uid = resolved.owner.uid;
      target.nickname = resolved.owner?.nickname || '';
    }
    if (!target.secUid && !target.uid) {
      throw new AccountError('NO_TARGET', '没有找到要关注的主播信息', 422);
    }
    if (target.secUid && this.profile?.secUid && target.secUid === this.profile.secUid) {
      throw new AccountError('SELF_FOLLOW', '不能关注你自己', 400);
    }
    const actionType = action === 'unfollow' ? 0 : 1;
    const form = {
      action_type: String(actionType),
      type: String(actionType),
    };
    if (target.uid) form.user_id = target.uid;
    if (target.secUid) form.sec_user_id = target.secUid;
    const cookieUid = this.jar.get('uid');
    const params = this.baseParams(cookieUid ? { uid: md5Hex(cookieUid) } : {});
    const headers = {
      Origin: 'https://www.douyin.com',
      'x-secsdk-csrf-token': 'DOWNGRADE',
      'bd-ticket-guard-ree-public-key': this.ticketPublicKey,
      'bd-ticket-guard-version': '2',
      'bd-ticket-guard-web-version': '2',
      'bd-ticket-guard-web-sign-type': '0',
    };
    const json = await this.request(this.jar, {
      method: 'POST',
      url: 'https://www.douyin.com/aweme/v1/web/commit/follow/user/',
      params,
      form,
      headers,
      referer: target.secUid ? `https://www.douyin.com/user/${target.secUid}` : 'https://www.douyin.com/',
      pageId: PAGE_ID.www,
    });
    if (json.status_code === 0 || json.status_code === undefined) {
      return { ok: true, following: actionType === 1, user: { secUid: target.secUid, uid: target.uid } };
    }
    if (json.status_code === 8) throw new AccountError('NOT_LOGGED_IN', '登录状态已失效，请重新扫码', 401);
    if (json.status_code === 20000 || json.verify_data || json.status_msg?.includes('验证')) {
      throw new AccountError('RISK_CONTROL', '抖音要求完成安全验证后才能关注，请稍后再试', 403);
    }
    throw new AccountError('UPSTREAM', String(json.status_msg || '关注操作失败').slice(0, 120), 502);
  }

  async sendChat({ roomId, content }) {
    if (!this.loggedIn) throw new AccountError('NOT_LOGGED_IN', '请先扫码登录抖音账号', 401);
    const text = String(content || '').replace(/\s+/g, ' ').trim();
    if (!text) throw new AccountError('EMPTY_CONTENT', '回复内容不能为空', 400);
    if (Array.from(text).length > 100) throw new AccountError('CONTENT_TOO_LONG', '回复内容不能超过 100 个字', 400);
    const now = Date.now();
    if (now - this.lastChatAt < CHAT_MIN_INTERVAL_MS) {
      throw new AccountError('RATE_LIMIT', '发送太快了，请稍等一秒再发', 429);
    }
    const resolved = await this.resolveRoom(roomId);
    const internalRoomId = resolved.internalRoomId;
    if (!internalRoomId) throw new AccountError('UPSTREAM', '没有找到直播间内部编号，无法发送', 502);
    const params = {
      aid: APP_ID,
      app_name: 'douyin_web',
      live_id: '1',
      language: 'zh-CN',
      device_platform: 'web',
      cookie_enabled: 'true',
      browser_language: 'zh-CN',
      browser_platform: 'MacIntel',
      browser_name: 'Mozilla',
      browser_version: '150.0.0.0',
      screen_width: '1440',
      screen_height: '900',
      room_id: internalRoomId,
      content: text,
      type: '0',
      msToken: this.jar.get('msToken') || '',
    };
    const raw = serializeQuery(params);
    const signature = abogus(raw, '', {
      env: { ...DEFAULT_ENV, pageId: PAGE_ID.live, userAgent: ACCOUNT_UA },
    });
    const url = `https://live.douyin.com/webcast/room/chat/?${raw}&a_bogus=${encodeURIComponent(signature)}`;
    await this.throttle();
    let response;
    try {
      response = await this.fetchImpl(url, {
        headers: {
          'User-Agent': ACCOUNT_UA,
          Cookie: this.jar.toString(),
          Origin: 'https://live.douyin.com',
          Referer: `https://live.douyin.com/${roomId}`,
          Accept: 'application/json, text/plain, */*',
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new AccountError('NETWORK', '发送弹幕超时了，请稍后再试', 504);
    }
    const body = await response.text();
    let json = null;
    try { json = JSON.parse(body); } catch { json = null; }
    if (json && (json.status_code === 0 || json.statusCode === 0)) {
      this.lastChatAt = Date.now();
      return { ok: true };
    }
    if (json?.status_code === 20003) throw new AccountError('NOT_LOGGED_IN', '登录状态已失效，请重新扫码', 401);
    const message = json?.data?.message || json?.data?.prompts || json?.status_msg || `发送失败（HTTP ${response.status}）`;
    if (/安全|验证|captcha|risk/i.test(String(message))) {
      throw new AccountError('RISK_CONTROL', '抖音要求安全验证，暂时无法发送弹幕', 403);
    }
    throw new AccountError('UPSTREAM', String(message).slice(0, 120), 502);
  }
}

export function createAccountService(options = {}) {
  return new DouyinAccount(options);
}
