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

## abogus

- Package: `abogus` 2.1.1
- Project: <https://github.com/sobird/abogus>
- License: MIT
- Bundled into `host/index.js` for `a_bogus` / `ttwid` / `verifyFp` web request signing. The package declares MIT; see the upstream project for the full license text.

## Douyin web protocol references

The optional account, follow and live-reply features use Douyin's web passport and web endpoints. The protocol details (QR login flow, passport signing helper shape, follow-list/follow endpoints, live chat send parameters and `a_bogus` usage) were checked against these public projects. No source files from them are bundled; the implementation in `src/host/account.js` was written for this plugin.

- <https://github.com/56dz/DouyinAPI> — GPL-3.0 license declared in its package metadata.
- <https://github.com/mafqla/douyin-api> — GPL-3.0 license file in the repository.
- <https://github.com/cvv-cat/DouYin_Spider> — no LICENSE file was found during the 2026-12-30 inspection.
- <https://github.com/athlon18/douyin-live-client> — no LICENSE file was found during the 2026-12-30 inspection.

These references are listed for attribution and review. Before redistributing this plugin, review the upstream licenses and confirm whether any protocol-derived implementation needs additional permissions.

## Browser login reference

The browser-assisted login flow (launch a dedicated Chrome / Edge window with a temporary profile and read `Network.getAllCookies` over CDP) was informed by the MIT-licensed <https://github.com/miqian-nomad/dsh-douyin-watch> project. No source files from it are bundled; the implementation in `src/host/browser-login.js` was written for this plugin.

## esbuild

- Build-time only (not redistributed); MIT License.

## Original repository code

The original stand-alone web app in this repository (root `backend/`, `frontend/`, `static/`) has no `LICENSE` file in this clone. This DSH plugin ports its Douyin room extraction and player/danmaku UI ideas, and uses its `frontend/src/dycast/` copies. The plugin's `design/` mockups are derived from that design work.

## React

React is provided by DSH at runtime and is not bundled into `client.js`.
