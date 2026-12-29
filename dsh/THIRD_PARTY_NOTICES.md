# Third-party notices

This plugin bundles or adapts the following third-party code:

## skmcj/dycast

- Repository: <https://github.com/skmcj/dycast>
- Files reused (from this repository's own copy under `frontend/src/dycast/`):
  - `model.ts` — protobuf wire codec for Webcast `PushFrame` / `Response` / chat and member messages (imported by `src/host/danmaku.js` and bundled into `host/index.js`)
  - `util.ts` — `parseLiveHtml` live-room page state reader
  - `signature.js` — `getMsToken` helper
- Upstream repository inspection on 2026-12-29: no `LICENSE` file was present in the repository tree. Attribution is provided here; if you redistribute this plugin, review the upstream repository for any license updates and obtain permission from the author where required.

## flv.js

- Package: `flv.js` 1.6.2
- Project: <https://github.com/bilibili/flv.js>
- License: Apache License 2.0
- Bundled into `client.js` for FLV live playback. Third-party license comments found in the dependency are kept at the end of the bundle (`legalComments: 'eof'`).

## hls.js

- Package: `hls.js` 1.7.5
- Project: <https://github.com/video-dev/hls.js>
- License: Apache License 2.0
- Bundled into `client.js` as the HLS fallback player. The package declares Apache-2.0; see the upstream project for the full license text.

## esbuild

- Build-time only (not redistributed); MIT License.

## Original repository code

The original stand-alone web app in this repository (root `backend/`, `frontend/`, `static/`) has no `LICENSE` file in this clone. This DSH plugin ports its Douyin room extraction and player/danmaku UI ideas, and uses its `frontend/src/dycast/` copies. The plugin's `design/` mockups are derived from that design work.

## React

React is provided by DSH at runtime and is not bundled into `client.js`.
