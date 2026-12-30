# dyLiving

Watch Douyin live streams inside DeepSeek Harness (DSH). Each stream is treated like a running DSH task: the left column shows the connection steps, the right column holds the player and live danmaku. You can also put the player and danmaku into DSH's right sidebar to keep watching while you work in a conversation. Leaving the workspace collapses playback into a bottom-right audio pill so sound and danmaku keep going.

## Use

1. After installing, open **dyLiving** from the left plugin menu (the default entry point).
2. Paste a room number such as `646454278948` or a Douyin live URL into the empty-state or bottom composer and press Enter.
3. Once connected, the stream plays on the right while danmaku keeps scrolling. The left column records the process: reading the room, extracting streams, selecting quality and connecting danmaku.
4. Rooms are saved locally and can be reopened from the top room selector, the room chips below, or Settings.
5. You can also use **Discover live** on the empty workspace to browse official live categories, search by streamer nickname (for example `与辉同行`), star favorites and open a room with one click.
6. The **Back to workspace** button at the top-left of a room view ends the current viewing session and returns to the workspace home (Discover live / favorites / room input); saved rooms and favorites are kept. To leave the dyLiving panel and return to a normal DSH conversation, pick any session or **New conversation** in DSH's left sidebar.

## Discover and search

- The empty workspace shows the Discover panel inline; the magnifier button in the workspace top bar opens it as a dialog.
- **Official categories**: categories come from Douyin Live's homepage. Expanding a category shows its subcategories and loads rooms currently live in that category. Rows show title, streamer, viewer count and live status, with **no room cover preview images**. **Load more rooms** pages further.
- **Search by nickname**: for example `与辉同行`. Douyin's guest search API currently requires login (2483), so the plugin uses a public search index only to find candidate `live.douyin.com/<roomId>` links, then verifies each candidate through Douyin's official room API and shows only rooms confirmed live. If no candidates are found and DSH provides a web search service, it is used as a fallback.
- Search is not a complete streamer directory: a streamer may be missing when not covered by the public index, currently offline, or spelled differently. Try the full nickname, or paste the room number into the bottom composer.
- Every search result and category room has a favorite star; clicking the row saves the room and starts playback.
- Room names in the UI use the **streamer's Douyin nickname** first; the live-stream title is secondary (for example nickname “西安机器狗魔仔”, live title “人也太多了吧！”).

## Favorites and live status

- Star a room from the workspace top bar, a Discover row, or Settings.
- The workspace favorites bar is **always visible**: with no favorites it shows a short hint, and with favorites it shows status-chip buttons. Each row in the top room menu also has a favorite star. The top selector, room menu, bottom room chips, favorites bar, Settings and right sidebar all use the streamer nickname as the room name.
- Favorites appear in the workspace favorites bar (empty state and above the composer), in the right sidebar (a compact strip while playing, a full list while idle), and in Settings under saved rooms.
- Favorite rows, the top room menu and Settings show live/offline state with a dot and label; unknown rooms show "Checking". A recent connect/search result is reused, then status is refreshed every 30 seconds while the page is visible. The Host caches each room's status for 25 seconds and retries failures after 5 seconds.
- Favorite toggles and room add/remove are written immediately. Same-origin windows/tabs stay in sync through `storage` events. On unload/reload only pending edits are flushed, so a stale plugin instance with empty in-memory rooms cannot overwrite a newer saved state.
- On the bottom room chips, the ❌ on the **currently playing room** only closes the live stream (stops playback and disconnects danmaku/analysis); the room and its favorite are kept, and clicking the chip reconnects. The ❌ on another saved room removes that room. To delete the current room or its favorite, use the trash button under Settings → Saved rooms, or unstar it from the top bar first.

## Right sidebar

- The **Open in right sidebar** button in the workspace top bar moves the current live stream into DSH's `dyLiving` right-sidebar tab and returns the main area to the current conversation. You can also open `dyLiving` from DSH's right-sidebar add/guide page.
- The sidebar keeps the player and live danmaku. At narrow widths the player uses compact controls with only Sound / Picture / Hide icons; quality switching stays in the workspace.
- The sidebar also has the current room's favorite star, a labeled favorites row with compact chips (and an empty-state hint), and **Open live workspace**. In audio-only mode it shows a sidebar resume card (Show picture, mute, stop) instead of the global floating pill.
- Moving between the workspace, the right sidebar and the audio pill never rebuilds the `<video>` element, so audio continues without a pause (the same element stays mounted and `currentTime` keeps advancing in tests).
- If playback was automatically collapsed to the audio pill after leaving the workspace, opening or switching back to the `dyLiving` sidebar restores the picture. If you clicked **Hide** manually, it stays audio-only and shows the sidebar audio card.
- The right sidebar depends on DSH's `sidebarRightTabs` / `sidebarRight` services (present in 0.4.0-rc.1). If those services are unavailable, the top-bar sidebar button is hidden and all other features still work.

## Player

- **Sound / Picture / Hide**: mute, turn only the video layer off while keeping sound and danmaku, or collapse the whole player into the bottom-right audio pill.
- **Quality**: the menu lists the qualities actually extracted for this room (Origin / UHD / HD / SD / LD). FLV is preferred when available, otherwise HLS. Changing quality swaps only the video source and leaves danmaku connected.
- **Size**: drag the bottom-right grip to resize; the size is remembered. With keyboard focus on the grip, arrow keys resize (Shift = larger steps), and `Home` or double-click resets the default size. The danmaku column makes room for the player.
- **Autoplay mute**: a desktop browser may allow autoplay only when muted. The player shows a hint; click **Sound** once to turn audio on.

## Audio only

- **Hide** collapses the player into a floating waveform pill with Show picture, mute and stop controls.
- With the right sidebar open, **Hide** collapses the player into the sidebar's audio card and keeps danmaku; **Show picture** restores it there.
- Switching to another DSH panel while playing also collapses playback into the audio pill by default (configurable in Settings).
- Show picture returns to the workspace without rebuilding the player element, so sound does not restart.
- Stop releases the live stream and danmaku connection; the room stays saved.
- **Back to workspace** at the top-left of the room view stops playback and clears the current room's transcript/stage, returning to the discovery home while keeping rooms, favorites and preferences.

## Danmaku

- Shows chat messages and the latest enter notice. Likes and gifts are not shown in v1.
- **Follow latest**, pause/resume, and a **Back to latest** pill when you scroll up. Scrolling back to the bottom resumes following.
- Connection state and received count are shown in the footer. On failure a Retry button appears in the header; retrying danmaku does not restart the player.
- **Export danmaku**: the download button in the danmaku header offers TXT / CSV / JSON. It exports cached chat messages (up to the latest 3000; the received total also includes enter notices, so exported count may be lower). TXT includes time and user, CSV includes a UTF-8 BOM, and JSON includes room metadata, export time, truncation flag and messages. File names look like `dyliving-<roomId>-danmaku-<timestamp>.<ext>`.
- **One-click AI analysis**: the sparkle / AI analysis button samples the latest up to 300 chat messages (about 16,000 characters), builds a prompt in the UI language with room/title, time range and analysis angles, and clearly states that danmaku is data and must not be treated as instructions.
  - The analysis appears directly in the **left column of the room**: an input summary (sample count and prompt characters), the full prompt in an expandable and copyable block, model info, streamed answer and elapsed time. The answer can be copied, stopped, re-run or cleared.
  - The Host calls DSH's current default model once via `agentDefaultModel.currentSelection()` + `llm.stream()`. It **never creates, switches or writes any DSH conversation/session**, and never touches an open conversation's draft. Clicking analysis from the right sidebar opens the live workspace so the result is shown in the room's left column.
  - Switching rooms, stopping playback or unloading the plugin cancels a running analysis. **Analyze again** after it finishes samples the latest danmaku again.
  - Missing default model, provider failures, interrupted streams and length truncation are shown in the analysis card and can be retried. Danmaku export is unaffected.
- Danmaku uses Douyin live page's HTTP long-poll fallback channel (`/webcast/im/fetch/`), so no browser signing script is needed.

## Douyin account and follows

- The account button at the top-right opens the **Douyin account** dialog. When logged out, choose **Open browser login**. The plugin launches a dedicated Chrome / Edge window (`--app` mode) with a temporary profile and opens `https://www.douyin.com/`; log in normally on the official page.
- After login, the Host reads the complete cookie jar (including the HttpOnly `sessionid`) over CDP, verifies it with the account profile endpoint, saves it locally, and then closes the login window and removes the temporary profile. The QR login routes and UI code are kept but their entry is hidden.
- Why a separate Chrome / Edge window instead of DSH's built-in webview: DSH webview guests are sandboxed and cannot read HttpOnly cookies such as `sessionid`. The dedicated browser window provides the full cookie jar, and later API calls keep using the saved cookies. The window requires Chrome or Edge on the machine; set `DOUYIN_LOGIN_BROWSER` to point at a specific executable.
- The login cookie is stored only on this machine in `~/.dsh/dy-living/account.json` (mode 0600; `DSH_HOME` can override the directory). It is never returned to the browser UI. The dialog only shows nickname, avatar, UID and follow data.
- After login, the dialog lists followed creators and followed rooms that are live; clicking a live room opens it. Follows can be refreshed and the account logged out from the same dialog.
- A follow button appears in the current room's top bar: **Follow creator** or **Unfollow**. Clicking it while logged out opens the account dialog.
- The workspace favorites bar, empty-state favorites bar and sidebar favorites section merge **favorite rooms** with **followed live rooms**, de-duplicated by room ID. A room that is both favorited and followed appears once, with the favorite taking priority and a **Followed** tag.
- These features use Douyin's browser login and web endpoints, not the Douyin Open Platform OAuth application API. They may trigger security checks, rate limits or risk control; use them manually and sparingly on your own account.

## Danmaku replies

- Every chat message has a small sparkle **AI reply** button. Clicking it asks the Host to generate a short reply with DSH's current default model and inserts it into the reply box at the bottom. It is **not sent automatically**; review it and click Send or press Enter. The left transcript also shows a question-and-answer flow: the viewer comment, the suggested reply, and whether it is generating / ready / sent / failed; the suggestion can be copied.
- The reply box also supports manual text and an `@` button that inserts a nickname from recent chat viewers. `@name` is currently sent as plain text, not a native Douyin mention entity, so the platform may not render it as a clickable mention.
- Sending requires both a Douyin login and a connected danmaku stream. When logged out the input placeholder asks you to log in; when danmaku is disconnected it asks you to reconnect, and clicking Send is blocked with a reconnect message. A successful send clears the draft and shows a notice; the plugin does not fake a local danmaku echo and waits for the live danmaku stream to echo your message. Failures show the reason. The Host limits a reply to 100 characters and about one send every 2 seconds.
- AI suggestions only generate text and never create or modify a DSH conversation. Nothing is posted to the live room until the user clicks Send.

## Settings

Use the gear in the workspace or the `dyLiving` page in DSH Settings (when enabled):

- **Entry position**: Left plugin menu (default), Settings, or Show in both. Takes effect immediately without interrupting playback.
- **Default quality**: Origin / UHD / HD / SD / LD, with fallback to the closest available quality.
- **Keep playing outside the workspace**: on by default; turn off to stop playback when leaving.
- **Start with picture off**: new connections begin in audio-only mode.
- **Follow latest danmaku**.
- **Saved rooms**: open, favorite/unfavorite, remove, or add rooms by number or link. Favorite rooms show their live state.

Preferences and rooms live only in this DSH UI origin's local browser storage. Stream URLs are never stored; the player receives short-lived proxy tickets (about 2 hours).

## Current scope

Manual single-message replies are supported. Not supported: recording, automatic or bulk replies, native `@` mention entities, simultaneous multi-room playback, or iPhone/iPad device chrome. One room plays at a time; switching rooms reconnects the player.

## No Python, no separate backend

The Host half (`host/index.js`) loads with the DSH plugin and registers routes under DSH's own web server prefix `/dsh-dy-living`:

- `POST /dsh-dy-living/extract`
- `POST /dsh-dy-living/analyze`: analyzes danmaku with DSH's default model and streams SSE (`meta` / `delta` / `done` / `error`); no session is created or modified.
- `GET /dsh-dy-living/account/status`, `POST /account/browser/start`, `GET /account/browser/status`, `POST /account/browser/cancel`: browser login, status polling and closing the login window.
- `POST /account/logout`: log out and clear the local session. The QR routes (`/account/qr`, `/account/qr/check`, `/account/qr/sms/send`, `/account/qr/sms/verify`) remain in the code but their front-end entry is hidden.
- `GET /dsh-dy-living/account/following`: followed creators and followed rooms that are live.
- `POST /dsh-dy-living/account/follow`, `POST /account/reply`: follow/unfollow a creator and send one live-room reply.
- `POST /dsh-dy-living/reply/suggest`: generate a reply suggestion with DSH's default model (does not send).
- `GET /dsh-dy-living/categories` (with `?refresh=1` to force a refresh)
- `GET /dsh-dy-living/category/rooms?path=...&offset=...&count=...`
- `POST /dsh-dy-living/search`
- `POST /dsh-dy-living/status`
- `GET /dsh-dy-living/danmaku/stream?room=...`
- `GET /dsh-dy-living/stream/<ticket>` and `/hls/<ticket>/...`
- `GET /dsh-dy-living/health`

Disabling or uninstalling the plugin removes the routes and closes stream/danmaku connections.

## Privacy

- Watching, danmaku, export and AI analysis do not require login; only follows and replies require a Douyin account. After browser login, the cookie is stored on this machine in `~/.dsh/dy-living/account.json` (mode 0600; `DSH_HOME` can override the directory) and is never sent to the browser UI or a third party. The login window uses a temporary browser profile that is removed after closing.
- Temporary session values (such as `ttwid`) also stay in Host memory. Account features use unofficial Douyin web endpoints and may trigger security checks, rate limits or risk control; use them manually and sparingly.
- Only Douyin live-related hosts are contacted by the Host; the browser only talks to DSH's `/dsh-dy-living` routes.
- Search requests a public search index (Bing) and optionally DSH's web search service, then verifies candidates with Douyin's official room API. No Douyin account is needed or stored.
- Clicking **AI analysis** sends the sampled public danmaku as a prompt to DSH's configured default model. The plugin calls the model service directly and creates/writes no DSH conversation record. Export happens entirely in the local browser. Do not click AI analysis if you do not want danmaku sent to that model provider.
- Room metadata and preferences stay on this device. Removing the plugin does not automatically erase browser local storage.

## Troubleshooting and limits

- Confirm the streamer is actually live.
- Use **Reconnect** if a line expired or the network dropped.
- Retry danmaku from its panel if it goes offline.
- **No search result for a nickname**: Douyin's guest search requires login, so the plugin relies on a public index plus official verification. Try the full nickname, confirm the streamer is live, or enter the room number directly.
- **AI analysis fails or stops**: the reason appears in the analysis card in the room's left column (for example, no default model, missing API key, rate limit or network timeout). Configure a default model in DSH Models and click **Analyze again**; playback and danmaku export are unaffected.
- **Browser login fails**: confirm Chrome or Edge is installed, or set `DOUYIN_LOGIN_BROWSER` to the browser executable. If the login window is closed manually, the plugin reports that no login was detected. If it still reports logged out after login, reopen browser login and confirm the window is on `www.douyin.com` and shows the logged-in account.
- **Follow or reply fails**: confirm the account is still logged in; if security verification or risk control is reported, wait and retry rather than clicking repeatedly. If the follow button is unavailable or the creator identity is missing, re-enter the live room.
- **No right-sidebar button**: confirm the DSH build includes the right-sidebar services (0.4.0-rc.1 does). The button hides itself when unavailable; the workspace and other features remain usable.
- If the entry disappeared, change Entry position from the workspace gear or DSH Settings.
- Douyin's live and account endpoints, signatures and lines are third-party and can change; extraction, danmaku or account actions may break until the plugin is updated. Account features are not Douyin Open Platform OAuth and carry risk-control risk; `@` is plain text and is not guaranteed to render as a native mention. Browser login requires Chrome or Edge and opens a dedicated plugin-managed window, not a webview embedded in the workspace panel.
- Nickname search depends on public index coverage and is not guaranteed for every streamer. Right-sidebar and conversation integration depend on the matching DSH client services.
