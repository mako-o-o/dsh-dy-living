"""
抖音直播播放器 — 后端 API
Flask + CORS，提供直播流提取接口
"""

import json
import logging
import re as _re
import urllib.request
import urllib.error
import urllib.parse
import ssl
import gzip
import io
from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
from extractor import DouyinLiveExtractor

app = Flask(__name__)
CORS(app)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

extractor = DouyinLiveExtractor()

# 画质排序
QUALITY_ORDER = ["原画 (OR4)", "超清 (UHD)", "高清 (HD)", "标清 (SD)", "流畅 (LD)"]


def sort_by_quality(stream_dict: dict) -> list:
    sorted_list = []
    for q in QUALITY_ORDER:
        if q in stream_dict:
            sorted_list.append({"quality": q, "url": stream_dict[q]})
    return sorted_list


@app.route("/api/extract", methods=["POST"])
def api_extract():
    """提取直播流地址"""
    data = request.get_json(silent=True) or {}
    url = data.get("url", "").strip()

    app.logger.info(f"收到提取请求 | URL: {url}")

    if not url:
        return jsonify({"success": False, "message": "请输入直播间链接或房间号"}), 400

    try:
        results = extractor.get_streams(url)
    except Exception as e:
        app.logger.error(f"提取失败: {e}")
        return jsonify({"success": False, "message": f"提取失败：{e}"}), 500

    flv_list = sort_by_quality(results.get("flv", {}))
    hls_list = sort_by_quality(results.get("hls", {}))

    if not flv_list and not hls_list:
        return jsonify({
            "success": False,
            "message": "未提取到直播流地址，可能原因：直播间不存在 / 未开播 / 链接有误",
        })

    return jsonify({
        "success": True,
        "title": results.get("title", ""),
        "flv": flv_list,
        "hls": hls_list,
    })


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/proxy")
def stream_proxy():
    """代理直播流，携带正确的请求头绕过 CDN 403 限制"""
    stream_url = request.args.get("url", "").strip()
    if not stream_url:
        return jsonify({"error": "缺少 url 参数"}), 400

    # 仅允许代理已知的直播流域名，防止被滥用为开放代理
    allowed_hosts = [
        ".douyincdn.com", ".bytecdn.cn", ".volccdn.com",
        ".toutiaovod.com", ".amemv.com", ".ixigua.com",
        ".pstatp.com", ".snssdk.com", ".bytedance.com",
        ".douyinliving.com", ".douyinstatic.com",
        ".iesdouyin.com", ".toutiaoimg.com", ".bytegoocdn.com",
        ".volces.com", ".byteoversea.com", ".tiktokv.com",
        ".musical.ly", ".tiktokcdn.com",
    ]
    parsed = urllib.parse.urlparse(stream_url)
    host = parsed.hostname or ""
    if not any(host.endswith(d) for d in allowed_hosts):
        app.logger.warning(f"[proxy] 拒绝代理域名: {host} | 完整URL: {stream_url[:120]}")
        return jsonify({"error": f"不允许代理该域名: {host}"}), 403

    app.logger.info(f"[proxy] 请求开始 | host={host} | url={stream_url[:100]}")

    proxy_headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/131.0.0.0 Safari/537.36"
        ),
        "Referer": "https://live.douyin.com/",
        "Origin": "https://live.douyin.com",
        "Accept": "*/*",
    }

    ttwid = getattr(extractor, "_ttwid", None)
    if ttwid:
        proxy_headers["Cookie"] = f"ttwid={ttwid}"
        app.logger.info(f"[proxy] 已附加 ttwid cookie")
    else:
        extractor._ensure_ttwid()
        ttwid = getattr(extractor, "_ttwid", None)
        if ttwid:
            proxy_headers["Cookie"] = f"ttwid={ttwid}"
            app.logger.info(f"[proxy] 重新获取 ttwid cookie 成功")
        else:
            app.logger.warning(f"[proxy] 无法获取 ttwid cookie，可能导致 403")

    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE

    # 判断流类型（从原始 URL 参数判断，不从代理包装后的路径判断）
    raw_path = parsed.path.lower()
    raw_query = parsed.query.lower()
    is_flv = ".flv" in raw_path or ".flv" in raw_query
    is_m3u8 = ".m3u8" in raw_path or ".m3u8" in raw_query

    try:
        req = urllib.request.Request(stream_url, headers=proxy_headers)
        resp = urllib.request.urlopen(req, context=ctx, timeout=20)
        resp_status = resp.status
        final_url = resp.url
        app.logger.info(f"[proxy] 上游响应 | status={resp_status} | final_url={final_url[:120]}")

        content_type = resp.headers.get("Content-Type", "application/octet-stream")
        if is_flv:
            content_type = "video/x-flv"
        elif is_m3u8:
            content_type = "application/vnd.apple.mpegurl"

        resp_headers = {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        }

        if resp_status != 200:
            body = resp.read(512)
            app.logger.error(f"[proxy] 上游返回非200 | status={resp_status} | url={stream_url[:100]} | body={body[:200]}")
            return jsonify({"error": f"上游返回 {resp_status}"}), resp_status

        if is_m3u8:
            raw = resp.read()
            if resp.headers.get("Content-Encoding") == "gzip":
                raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
            text = raw.decode("utf-8", errors="replace")

            base_url = final_url.rsplit("/", 1)[0] + "/"

            def rewrite_line(line):
                line = line.strip()
                if not line or line.startswith("#"):
                    if "URI=" in line:
                        def replace_uri(m):
                            uri = m.group(1)
                            if uri.startswith("http://") or uri.startswith("https://"):
                                abs_url = uri
                            else:
                                abs_url = urllib.parse.urljoin(base_url, uri)
                            return f'URI="/api/proxy?url={urllib.parse.quote(abs_url, safe="")}"'
                        return _re.sub(r'URI="([^"]+)"', replace_uri, line)
                    return line
                if line.startswith("http://") or line.startswith("https://"):
                    abs_url = line
                else:
                    abs_url = urllib.parse.urljoin(base_url, line)
                return f"/api/proxy?url={urllib.parse.quote(abs_url, safe='')}"

            rewritten = "\n".join(rewrite_line(l) for l in text.splitlines()) + "\n"
            return Response(rewritten, content_type=content_type, headers=resp_headers)

        def generate():
            try:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    yield chunk
            except Exception as ex:
                app.logger.warning(f"[proxy] 流传输中断: {ex}")

        return Response(
            stream_with_context(generate()),
            content_type=content_type,
            headers=resp_headers,
        )
    except urllib.error.HTTPError as e:
        app.logger.error(f"[proxy] 上游HTTP错误 | code={e.code} | url={stream_url[:100]}")
        return jsonify({"error": f"上游返回 {e.code}"}), e.code
    except Exception as e:
        app.logger.error(f"[proxy] 代理异常: {type(e).__name__}: {e} | url={stream_url[:100]}")
        return jsonify({"error": str(e)}), 502


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
