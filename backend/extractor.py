"""
抖音直播流提取器
仅使用 Python 内置库，零依赖
"""

import json
import re
import urllib.request
import urllib.parse
import urllib.error
import ssl
import gzip
import io


class DouyinLiveExtractor:
    """抖音直播流地址提取器"""

    HEADERS = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate",
    }

    QUALITY_MAP = {
        "origin": "原画 (OR4)",
        "or4": "原画 (OR4)",
        "full_hd1": "原画 (OR4)",
        "uhd": "超清 (UHD)",
        "hd": "高清 (HD)",
        "hd1": "高清 (HD)",
        "sd": "标清 (SD)",
        "sd1": "流畅 (LD)",
        "sd2": "标清 (SD)",
        "ld": "流畅 (LD)",
        "ao": "纯音频 (AO)",
    }

    def __init__(self):
        self._ctx = ssl.create_default_context()
        self._ctx.check_hostname = False
        self._ctx.verify_mode = ssl.CERT_NONE
        self._ttwid = None

    # ─────────────────── 公共接口 ───────────────────

    def get_streams(self, raw_input: str) -> dict:
        """
        获取直播流地址
        :param raw_input: 房间号 / 直播间链接 / 短链
        :return: {"title": str, "flv": {quality: url}, "hls": {quality: url}}
        """
        room_id = self._parse_room_id(raw_input)
        if not room_id:
            raise ValueError("无法解析房间号，请检查输入")

        # 确保有 ttwid cookie
        self._ensure_ttwid()

        result = {"title": "", "flv": {}, "hls": {}}

        # 策略1: 通过直播间页面提取
        page_result = self._extract_from_page(room_id)
        if page_result:
            result["title"] = page_result.get("title", "")
            result["flv"].update(page_result.get("flv", {}))
            result["hls"].update(page_result.get("hls", {}))

        # 策略2: 通过 webcast API 提取（始终尝试，用于补充更多画质）
        api_result = self._extract_from_api(room_id)
        if api_result:
            result["title"] = api_result.get("title", "") or result["title"]
            result["flv"].update(api_result.get("flv", {}))
            result["hls"].update(api_result.get("hls", {}))

        # 修复 URL 中的转义字符
        for stream_map in (result["flv"], result["hls"]):
            for key in list(stream_map.keys()):
                url = stream_map[key]
                url = url.replace('\\u002F', '/')
                url = url.replace('\\u0026', '&')
                url = url.replace('\\/', '/')
                url = url.replace('\\"', '"')
                url = url.replace('&amp;', '&')
                url = url.replace('&quot;', '"')
                stream_map[key] = url

        return result

    # ─────────────────── 房间号解析 ───────────────────

    def _parse_room_id(self, raw: str) -> str | None:
        raw = raw.strip()
        # 纯数字 → 直接视为房间号
        if raw.isdigit():
            return raw

        # 短链 v.douyin.com → 跟随重定向拿到真实 URL
        if "v.douyin.com" in raw:
            raw = self._follow_redirect(raw)
            if not raw:
                return None

        # live.douyin.com/数字
        m = re.search(r"live\.douyin\.com/(\d+)", raw)
        if m:
            return m.group(1)

        # webcast.amemv.com/webcast/reflow/数字
        m = re.search(r"webcast\.amemv\.com/webcast/reflow/(\d+)", raw)
        if m:
            return m.group(1)

        return None

    def _follow_redirect(self, url: str) -> str | None:
        try:
            req = urllib.request.Request(url, headers=self.HEADERS, method="GET")
            resp = urllib.request.urlopen(req, context=self._ctx, timeout=10)
            return resp.url
        except Exception:
            return None

    # ─────────────────── Cookie 注册 ───────────────────

    def _ensure_ttwid(self):
        if self._ttwid:
            return
        try:
            payload = json.dumps({
                "region": "cn",
                "aid": 1768,
                "needFid": False,
                "service": "www.ixigua.com",
                "migrate_info": {"ticket": "", "source": "node"},
                "cbUrlProtocol": "https",
                "union": True,
            }).encode()
            req = urllib.request.Request(
                "https://ttwid.bytedance.com/ttwid/union/register/",
                data=payload,
                headers={**self.HEADERS, "Content-Type": "application/json"},
                method="POST",
            )
            resp = urllib.request.urlopen(req, context=self._ctx, timeout=10)
            for cookie_header in resp.headers.get_all("Set-Cookie") or []:
                m = re.search(r"ttwid=([^;]+)", cookie_header)
                if m:
                    self._ttwid = m.group(1)
                    return
        except Exception:
            pass

    def _build_cookie(self) -> str:
        parts = []
        if self._ttwid:
            parts.append(f"ttwid={self._ttwid}")
        return "; ".join(parts)

    # ─────────────────── HTTP 请求 ───────────────────

    def _fetch(self, url: str) -> str:
        headers = {**self.HEADERS, "Cookie": self._build_cookie()}
        req = urllib.request.Request(url, headers=headers)
        resp = urllib.request.urlopen(req, context=self._ctx, timeout=15)
        data = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            data = gzip.GzipFile(fileobj=io.BytesIO(data)).read()
        return data.decode("utf-8", errors="replace")

    # ─────────────────── 策略1: 页面提取 ───────────────────

    def _extract_from_page(self, room_id: str) -> dict | None:
        try:
            html = self._fetch(f"https://live.douyin.com/{room_id}")
        except Exception:
            return None

        result = {"title": "", "flv": {}, "hls": {}}

        # 策略1a: 从 RENDER_DATA 提取
        m = re.search(r'id="RENDER_DATA"[^>]*>([^<]+)<', html)
        if m:
            try:
                decoded = urllib.parse.unquote(m.group(1))
                render_data = json.loads(decoded)
                self._scan_json_for_streams(render_data, result)
            except Exception:
                pass

        # 策略1b: 从 __NEXT_DATA__ 提取
        if not result["flv"] and not result["hls"]:
            m = re.search(r'<script\s+id="__NEXT_DATA__"[^>]*>(.+?)</script>', html)
            if m:
                try:
                    next_data = json.loads(m.group(1))
                    self._scan_json_for_streams(next_data, result)
                except Exception:
                    pass

        # 策略1c: 从 self.__pace_f.push 中提取（抖音新版页面结构）
        if not result["flv"] and not result["hls"]:
            self._extract_from_pace_f(html, result)

        # 兜底: 正则直接提取 URL
        if not result["flv"]:
            flv_urls = re.findall(r'https?://[^\s"\'<>\\]+\.flv[^\s"\'<>\\]*', html)
            for i, url in enumerate(dict.fromkeys(flv_urls)):
                if not self._is_valid_stream_url(url):
                    continue
                quality = self._guess_quality_from_url(url) or f"画质{i+1}"
                result["flv"][quality] = url

        if not result["hls"]:
            hls_urls = re.findall(r'https?://[^\s"\'<>\\]+\.m3u8[^\s"\'<>\\]*', html)
            for i, url in enumerate(dict.fromkeys(hls_urls)):
                if not self._is_valid_stream_url(url):
                    continue
                quality = self._guess_quality_from_url(url) or f"画质{i+1}"
                result["hls"][quality] = url

        # 提取标题
        tm = re.search(r"<title>([^<]+)</title>", html)
        if tm:
            result["title"] = tm.group(1).replace("抖音直播 - ", "").strip()

        return result

    def _extract_brace_block(self, text: str, start_keyword: str) -> str | None:
        idx = text.find(start_keyword)
        if idx < 0:
            return None
        brace_start = text.find('{', idx)
        if brace_start < 0:
            return None
        depth = 0
        i = brace_start
        while i < len(text):
            if text[i] == '{':
                depth += 1
            elif text[i] == '}':
                depth -= 1
                if depth == 0:
                    return text[brace_start:i + 1]
            i += 1
        return None

    def _extract_from_pace_f(self, html: str, result: dict):
        flv_str = self._extract_brace_block(html, 'flv_pull_url')
        if flv_str:
            try:
                unescaped = flv_str.replace('\\"', '"').replace('\\\\', '\\')
                flv_data = json.loads(unescaped)
                for key, url in flv_data.items():
                    quality = self._normalize_quality(key)
                    url = url.replace("\\u0026", "&")
                    result["flv"][quality] = url
            except (json.JSONDecodeError, ValueError):
                pass

        hls_str = self._extract_brace_block(html, 'hls_pull_url_map')
        if hls_str:
            try:
                unescaped = hls_str.replace('\\"', '"').replace('\\\\', '\\')
                hls_data = json.loads(unescaped)
                for key, url in hls_data.items():
                    quality = self._normalize_quality(key)
                    url = url.replace("\\u0026", "&")
                    result["hls"][quality] = url
            except (json.JSONDecodeError, ValueError):
                pass

    # ─────────────────── 策略2: Webcast API ───────────────────

    def _extract_from_api(self, room_id: str) -> dict | None:
        params = urllib.parse.urlencode({
            "aid": "6383",
            "app_name": "douyin_web",
            "live_id": "1",
            "device_platform": "web",
            "language": "zh-CN",
            "browser_language": "zh-CN",
            "browser_platform": "Win32",
            "browser_name": "Chrome",
            "browser_version": "131.0.0.0",
            "web_rid": room_id,
        })
        url = f"https://live.douyin.com/webcast/room/web/enter/?{params}"
        try:
            text = self._fetch(url)
            data = json.loads(text)
        except Exception:
            return None

        result = {"title": "", "flv": {}, "hls": {}}
        room_info = data.get("data", {}).get("data", [{}])
        if isinstance(room_info, list) and room_info:
            room_info = room_info[0]

        result["title"] = room_info.get("title", "")
        self._scan_json_for_streams(room_info, result)
        return result

    # ─────────────────── JSON 递归扫描 ───────────────────

    def _scan_json_for_streams(self, obj, result: dict):
        if isinstance(obj, dict):
            # flv_pull_url
            if "flv_pull_url" in obj and isinstance(obj["flv_pull_url"], dict):
                for key, url in obj["flv_pull_url"].items():
                    quality = self._normalize_quality(key)
                    result["flv"][quality] = url

            # hls_pull_url_map
            if "hls_pull_url_map" in obj and isinstance(obj["hls_pull_url_map"], dict):
                for key, url in obj["hls_pull_url_map"].items():
                    quality = self._normalize_quality(key)
                    result["hls"][quality] = url

            # 继续递归
            for v in obj.values():
                self._scan_json_for_streams(v, result)

        elif isinstance(obj, list):
            for item in obj:
                self._scan_json_for_streams(item, result)

    # ─────────────────── 画质名称 ───────────────────

    def _normalize_quality(self, key: str) -> str:
        k = key.lower().strip()
        for tag, label in self.QUALITY_MAP.items():
            if tag in k:
                return label
        return key

    @staticmethod
    def _is_valid_stream_url(url: str) -> bool:
        try:
            parsed = urllib.parse.urlparse(url)
            if not parsed.scheme or not parsed.hostname:
                return False
            if not parsed.hostname.endswith((".flv", ".m3u8")) and not any(
                d in parsed.hostname for d in (
                    ".douyincdn.com", ".bytecdn.cn", ".volccdn.com",
                    ".douyinliving.com", ".amemv.com", ".ixigua.com",
                    ".pstatp.com", ".snssdk.com", ".bytedance.com",
                )
            ):
                return False
            return all(ord(c) < 128 for c in url)
        except Exception:
            return False

    def _guess_quality_from_url(self, url: str) -> str | None:
        u = url.lower()
        if "or4" in u or "origin" in u:
            return "原画 (OR4)"
        if "uhd" in u:
            return "超清 (UHD)"
        if "hd" in u:
            return "高清 (HD)"
        if "sd" in u:
            return "标清 (SD)"
        if "ld" in u:
            return "流畅 (LD)"
        return None
