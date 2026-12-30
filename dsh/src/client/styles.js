/** All plugin styling lives in this string; every colour is a DSH token with a safe fallback. */
export const CSS = `
.dv-root, .dv-overlay-root, .dv-sheet-layer, .dv-settings-section {
  --dv-bg: var(--dsw-alias-bg-base, #151517);
  --dv-surface1: var(--dsw-alias-bg-layer-1, #232324);
  --dv-surface2: var(--dsw-alias-bg-layer-2, #2c2c2e);
  --dv-surface3: var(--dsw-alias-bg-layer-3, #353536);
  --dv-hover: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08));
  --dv-border: var(--dsw-alias-border-l2, rgba(255,255,255,.12));
  --dv-border-strong: var(--dsw-alias-border-l4, rgba(255,255,255,.2));
  --dv-text: var(--dsw-alias-label-primary, #f9fafb);
  --dv-text2: var(--dsw-alias-label-secondary, #cfd6de);
  --dv-text3: var(--dsw-alias-label-tertiary, #adb2b8);
  --dv-text4: var(--dsw-alias-label-caption, #979da6);
  --dv-blue: #4d6bfe;
  --dv-blue-soft: color-mix(in srgb, #4d6bfe 17%, transparent);
  --dv-rose: #ff4664;
  --dv-rose-soft: color-mix(in srgb, #ff4664 16%, transparent);
  --dv-green: var(--dsw-alias-state-success-primary, #22c55e);
  --dv-deep: var(--dsw-alias-label-deep-diving, #86a5e6);
  --dv-deep-hi: var(--dsw-alias-label-deep-diving-shimmer, #c3dcff);
  --dv-mono: var(--ds-font-family-code, "SF Mono", "JetBrains Mono", Consolas, "Microsoft YaHei", monospace);
  --dv-sans: var(--dsh-font-family-text, var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif));
  --dv-input: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-2, #2c2c2e));
  --dv-shadow: var(--dsw-elevation-prominent, 0 18px 50px rgba(0,0,0,.35));
}

.dv-root {
  position: relative; height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--dv-bg); color: var(--dv-text); font-family: var(--dv-sans); font-size: 14px; line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.dv-root *, .dv-overlay-root *, .dv-sheet-layer *, .dv-settings-section * { box-sizing: border-box; }
.dv-root button, .dv-overlay-root button, .dv-sheet-layer button, .dv-settings-section button, .dv-root input, .dv-sheet-layer input, .dv-settings-section input, .dv-settings-section select { font-family: inherit; }
.dv-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.dv-icon { display: block; flex: none; }
.dv-btn { cursor: pointer; border: none; background: transparent; color: inherit; padding: 0; }
.dv-btn:disabled { cursor: default; opacity: .42; }
.dv-btn:focus-visible, .dv-chip:focus-visible, .dv-resize-grip:focus-visible, .dv-choice:focus-visible, .dv-set-select:focus-visible { outline: 2px solid var(--dv-blue); outline-offset: 2px; }
.dv-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; flex: none; background: var(--dv-text4); }
.dv-dot.rose { background: var(--dv-rose); box-shadow: 0 0 0 3px var(--dv-rose-soft); }
.dv-dot.green { background: var(--dv-green); }
.dv-dot.blue { background: var(--dv-blue); }
.dv-spinner { width: 13px; height: 13px; border-radius: 50%; border: 1.6px solid currentColor; border-top-color: transparent; animation: dv-spin .7s linear infinite; display: inline-block; flex: none; opacity: .85; }

/* topbar */
.dv-topbar { flex: none; height: 56px; padding: 0 20px 0 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--dv-border); min-width: 0; }
.dv-topbar-left { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--dv-text3); font-size: 12.5px; }
.dv-brand { display: inline-flex; align-items: center; gap: 7px; flex: none; color: var(--dv-text); font-size: 14px; font-weight: 600; letter-spacing: -.1px; }
.dv-brand .dv-icon { color: var(--dv-text); }
.dv-topbar-sep { color: var(--dv-text4); }
.dv-topbar-sub { color: var(--dv-text2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-topbar-home { margin-left: 4px; height: 28px; padding: 0 9px 0 7px; display: inline-flex; align-items: center; gap: 3px; border: 1px solid var(--dv-border); border-radius: 8px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12px; cursor: pointer; flex: none; white-space: nowrap; }
.dv-topbar-home:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-topbar-home:focus-visible { outline: 2px solid var(--dv-blue); outline-offset: 2px; }
.dv-pill { flex: none; height: 23px; padding: 0 9px; display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; background: var(--dv-rose-soft); color: var(--dv-text2); font-size: 11.5px; font-weight: 500; white-space: nowrap; }
.dv-pill.blue { background: var(--dv-blue-soft); }
.dv-pill.gray { background: var(--dv-surface2); }
.dv-pill .dv-icon { width: 12px; height: 12px; }
.dv-topbar-right { display: flex; align-items: center; gap: 8px; flex: none; position: relative; }
.dv-room-select { height: 34px; max-width: 280px; padding: 0 9px 0 12px; display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface2); color: var(--dv-text); font-size: 12.5px; cursor: pointer; }
.dv-room-select:hover { background: var(--dv-surface3); }
.dv-room-select b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px; }
.dv-room-select .dv-rid { font-family: var(--dv-mono); font-size: 10.5px; color: var(--dv-text3); white-space: nowrap; }
.dv-icon-box { width: 34px; height: 34px; display: grid; place-items: center; flex: none; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface1); color: var(--dv-text2); cursor: pointer; }
.dv-icon-box:hover { background: var(--dv-surface2); color: var(--dv-text); }
.dv-room-menu { position: absolute; top: 42px; right: 46px; z-index: 30; width: 272px; max-height: 320px; overflow-y: auto; padding: 6px; border: 1px solid var(--dv-border-strong); border-radius: 14px; background: var(--dv-surface2); box-shadow: var(--dv-shadow); }
.dv-room-menu-title { padding: 5px 8px 7px; color: var(--dv-text3); font-size: 11.5px; }
.dv-room-menu-row { display: flex; align-items: center; gap: 1px; border-radius: 9px; }
.dv-room-menu-item { width: 100%; flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 8px; border: none; border-radius: 9px; background: transparent; color: var(--dv-text); text-align: left; cursor: pointer; }
.dv-room-menu-item:hover, .dv-room-menu-item.is-active { background: var(--dv-hover); }
.dv-room-menu-star { width: 27px; height: 27px; flex: none; display: grid; place-items: center; border: none; border-radius: 8px; background: transparent; color: var(--dv-text4); cursor: pointer; }
.dv-room-menu-star:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-room-menu-star.is-fav { color: #f7b731; }
.dv-room-menu-item .dv-rm-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.dv-room-menu-item .dv-rm-title { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-room-menu-item .dv-rm-id { font-family: var(--dv-mono); font-size: 10px; color: var(--dv-text4); }

/* main layout */
.dv-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) var(--dv-stage-w, 436px); }
.dv-transcript-col { min-width: 0; min-height: 0; display: flex; flex-direction: column; position: relative; }
.dv-transcript-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 24px 34px 4px 42px; display: flex; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-thread { width: 100%; max-width: 694px; margin: 0 auto; flex: 1; min-height: min-content; display: flex; flex-direction: column; align-items: stretch; }
.dv-turn { display: flex; flex-direction: column; align-items: stretch; min-width: 0; }
.dv-user-msg { align-self: flex-end; max-width: 82%; padding: 9px 14px; border-radius: 18px; border-bottom-right-radius: 6px; background: var(--dv-surface2); color: var(--dv-text); font-size: 13.5px; line-height: 1.62; overflow-wrap: anywhere; }
.dv-process { display: flex; flex-direction: column; gap: 1px; margin-top: 14px; min-width: 0; }
.dv-proc-row { display: flex; align-items: center; gap: 8px; min-height: 28px; padding: 0 4px; border-radius: 8px; font-size: 13px; line-height: 1.45; min-width: 0; }
.dv-proc-lead { width: 16px; height: 16px; display: grid; place-items: center; flex: none; color: var(--dv-text3); }
.dv-proc-title { flex: none; color: var(--dv-text2); }
.dv-proc-title.is-strong { color: var(--dv-text); font-weight: 500; }
.dv-proc-detail { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dv-text3); font-size: 12px; }
.dv-proc-status { margin-left: auto; flex: none; display: inline-flex; align-items: center; gap: 5px; color: var(--dv-text4); font-family: var(--dv-mono); font-size: 10.5px; white-space: nowrap; }
.dv-proc-status.is-error { color: var(--dv-rose); }
.dv-check-mini { width: 13px; height: 13px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--dv-green) 16%, transparent); color: var(--dv-green); flex: none; }
.dv-proc-row.is-thinking { align-items: flex-start; padding-top: 2px; margin-top: 1px; }
.dv-proc-row.is-thinking .dv-proc-lead { margin-top: 3px; }
.dv-think-toggle { flex: none; border: none; background: transparent; color: inherit; cursor: pointer; padding: 0; font: inherit; text-align: left; min-width: 0; flex: 1; display: flex; align-items: flex-start; gap: 8px; border-radius: 8px; }
.dv-think-line { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; overflow: hidden; white-space: nowrap; }
.dv-think-label { flex: none; color: var(--dv-text2); font-size: 13px; }
.dv-think-preview { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dv-text3); font-size: 12.5px; }
.dv-think-chevron { flex: none; margin-top: 3px; color: var(--dv-text4); }
.dv-think-body { margin: 1px 0 6px 28px; max-width: 610px; color: var(--dv-text3); font-size: 12.5px; line-height: 1.72; white-space: pre-wrap; overflow-wrap: anywhere; }
.dv-assistant { margin-top: 16px; color: var(--dv-text); font-size: 14px; line-height: 1.72; letter-spacing: .005em; overflow-wrap: anywhere; }
.dv-assistant.is-error { color: var(--dv-text); }
.dv-msg-actions { display: flex; align-items: center; gap: 4px; min-height: 24px; margin-top: 4px; color: var(--dv-text4); }
.dv-msg-action { width: 24px; height: 24px; display: grid; place-items: center; border: none; background: transparent; color: var(--dv-text4); border-radius: 7px; cursor: pointer; }
.dv-msg-action:hover { background: var(--dv-hover); color: var(--dv-text2); }
.dv-msg-action.is-retry { width: auto; padding: 0 8px; gap: 5px; display: inline-flex; font-size: 11.5px; color: var(--dv-text2); }
.dv-turn-gap { height: 20px; flex: none; }

/* inline AI danmaku analysis */
.dv-analysis { margin-top: 22px; padding-top: 2px; min-width: 0; }
.dv-analysis-head { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.dv-analysis-badge { display: inline-flex; align-items: center; gap: 6px; height: 25px; padding: 0 10px; border-radius: 8px; background: var(--dv-blue-soft); color: var(--dv-text); font-size: 12px; font-weight: 500; flex: none; }
.dv-analysis-badge .dv-icon { color: var(--dv-deep); }
.dv-analysis-room { min-width: 0; color: var(--dv-text3); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-analysis-input { margin-top: 10px; border: 1px solid var(--dv-border); border-radius: 13px; background: var(--dv-surface1); overflow: hidden; }
.dv-analysis-input-head { min-height: 38px; display: flex; align-items: center; gap: 9px; padding: 5px 8px 5px 12px; min-width: 0; flex-wrap: wrap; }
.dv-analysis-input-label { display: inline-flex; align-items: center; gap: 5px; color: var(--dv-text2); font-size: 12px; font-weight: 500; flex: none; }
.dv-analysis-input-summary { display: inline-flex; align-items: center; gap: 6px; color: var(--dv-text3); font-size: 11.5px; min-width: 0; flex: 1; flex-wrap: wrap; }
.dv-analysis-sep { color: var(--dv-text4); }
.dv-analysis-prompt-toggle { margin-left: auto; height: 26px; padding: 0 8px; display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--dv-border); border-radius: 8px; background: transparent; color: var(--dv-text2); font-size: 11.5px; cursor: pointer; flex: none; }
.dv-analysis-prompt-toggle:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-analysis-prompt-toggle:focus-visible { outline: 2px solid var(--dv-blue); outline-offset: 2px; }
.dv-analysis-prompt-wrap { border-top: 1px solid var(--dv-border); }
.dv-analysis-prompt-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 7px 5px 12px; color: var(--dv-text4); font-size: 11px; }
.dv-analysis-prompt { margin: 0; padding: 0 12px 12px; max-height: 240px; overflow: auto; color: var(--dv-text2); font-family: var(--dv-mono); font-size: 11.5px; line-height: 1.62; white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-analysis .dv-process { margin-top: 8px; }
.dv-analysis-answer { margin-top: 6px; white-space: pre-wrap; }
.dv-analysis-waiting { margin-top: 10px; color: var(--dv-text3); font-size: 13px; }
.dv-analysis-error { margin-top: 8px; padding: 9px 12px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dv-rose) 28%, transparent); background: var(--dv-rose-soft); color: var(--dv-text); font-size: 12.5px; line-height: 1.6; overflow-wrap: anywhere; }
.dv-analysis-note { margin-top: 8px; padding: 8px 12px; border-radius: 10px; background: var(--dv-surface2); color: var(--dv-text2); font-size: 12px; line-height: 1.6; }

.dv-thinking-shimmer { background: linear-gradient(90deg, var(--dv-deep) 0%, var(--dv-deep) 26%, var(--dv-deep-hi) 45%, #eef5ff 50%, var(--dv-deep-hi) 55%, var(--dv-deep) 74%, var(--dv-deep) 100%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: dv-shimmer 2.6s linear infinite; font-weight: 500; }
.dv-thinking .dv-think-preview { color: var(--dv-text3); }
.dv-running-wrap { margin-top: auto; padding-top: 18px; }
.dv-running-divider { height: .5px; background: var(--dv-border); }
.dv-running-row { display: flex; align-items: center; gap: 7px; min-height: 30px; margin-top: 3px; color: var(--dv-deep); font-size: 13px; }
.dv-running-row .dv-whale { width: 15px; height: 15px; flex: none; display: block; color: var(--dv-deep); }

/* composer */
.dv-composer-dock { flex: none; padding: 8px 32px 14px 40px; background: linear-gradient(to top, var(--dv-bg) 78%, transparent); position: relative; z-index: 2; }
.dv-rooms-bar { max-width: 694px; margin: 0 auto 9px; display: flex; align-items: center; gap: 7px; min-width: 0; }
.dv-rooms-label { flex: none; display: inline-flex; align-items: center; gap: 6px; color: var(--dv-text3); font-size: 11.5px; margin-right: 2px; }
.dv-rooms-count { font-family: var(--dv-mono); font-size: 10px; padding: 2px 5px; border-radius: 5px; background: var(--dv-surface2); color: var(--dv-text3); line-height: 1.1; }
.dv-rooms-scroll { display: flex; align-items: center; gap: 7px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 2px 1px; }
.dv-rooms-scroll::-webkit-scrollbar { display: none; }
.dv-chip { flex: none; height: 28px; padding: 0 9px 0 10px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--dv-border); border-radius: 9px; background: transparent; color: var(--dv-text3); font-size: 12px; white-space: nowrap; cursor: pointer; }
.dv-chip:hover { background: var(--dv-hover); color: var(--dv-text2); }
.dv-chip.is-active { background: var(--dv-surface2); border-color: var(--dv-border-strong); color: var(--dv-text); font-weight: 500; }
.dv-chip .dv-chip-id { font-family: var(--dv-mono); font-size: 10px; color: var(--dv-text4); font-weight: 400; }
.dv-chip .dv-chip-remove { width: 16px; height: 16px; margin-right: -4px; display: none; place-items: center; border: none; background: transparent; color: var(--dv-text3); border-radius: 5px; padding: 0; cursor: pointer; }
.dv-chip:hover .dv-chip-remove, .dv-chip:focus-within .dv-chip-remove, .dv-chip.is-active .dv-chip-remove { display: inline-grid; }
.dv-chip .dv-chip-remove:hover { background: var(--dv-rose-soft); color: var(--dv-rose); }
.dv-chip.is-add { border-style: dashed; color: var(--dv-text3); padding: 0 9px; gap: 4px; }
.dv-composer { max-width: 694px; height: 52px; margin: 0 auto; padding: 0 8px 0 18px; display: flex; align-items: center; gap: 10px; border: 1px solid var(--dv-border); border-radius: 22px; background: var(--dv-input); box-shadow: 0 6px 22px rgba(0,0,0,.12); }
.dv-composer:focus-within { border-color: color-mix(in srgb, var(--dv-blue) 70%, var(--dv-border)); box-shadow: 0 6px 22px rgba(0,0,0,.12), 0 0 0 3px color-mix(in srgb, var(--dv-blue) 14%, transparent); }
.dv-input { flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: transparent; color: var(--dv-text); font-size: 13px; }
.dv-input::placeholder { color: var(--dv-text3); }
.dv-send-btn { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; border: none; background: var(--dv-blue); color: #fff; cursor: pointer; box-shadow: 0 2px 8px rgba(77,107,254,.3); }
.dv-send-btn .dv-icon { width: 18px; height: 18px; stroke-width: 2.1; }
.dv-composer-hint { max-width: 694px; margin: 7px auto 0; text-align: center; color: var(--dv-text4); font-size: 10.5px; letter-spacing: .01em; }

/* stage */
.dv-stage { min-width: 0; min-height: 0; padding: 15px 20px 16px 18px; display: flex; flex-direction: column; position: relative; }
.dv-stage-head { flex: none; height: 24px; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 9px; }
.dv-stage-title { display: inline-flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 500; letter-spacing: .08em; color: var(--dv-text2); white-space: nowrap; }
.dv-stage-meta { display: inline-flex; align-items: center; gap: 6px; color: var(--dv-text4); font-family: var(--dv-mono); font-size: 10px; white-space: nowrap; min-width: 0; overflow: hidden; }
.dv-stage-meta .dv-tag { padding: 2px 6px; border-radius: 5px; border: 1px solid var(--dv-border); background: var(--dv-surface2); }
.dv-player-area { flex: none; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
.dv-player-anchor { flex: none; border-radius: 18px; /* the overlay player paints itself over this box */ }
.dv-player-foot { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 4px 0; color: var(--dv-text4); font-size: 10.5px; min-height: 24px; }
.dv-stage.is-audio .dv-player-area { display: none; }
.dv-stage.is-audio .dv-dm-feed { padding-bottom: 94px; }
.dv-stage-placeholder { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 30px; margin-top: 2px; border: 1px dashed var(--dv-border); border-radius: 18px; background: color-mix(in srgb, var(--dv-surface1) 55%, transparent); text-align: center; color: var(--dv-text3); }
.dv-stage-placeholder .dv-ph-icon { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; background: var(--dv-surface2); color: var(--dv-text3); }
.dv-stage-placeholder .dv-ph-title { font-size: 13.5px; color: var(--dv-text); font-weight: 500; }
.dv-stage-placeholder .dv-ph-sub { font-size: 12px; line-height: 1.6; max-width: 250px; color: var(--dv-text3); }

/* player card (always dark: video surface) */
.dv-player-layer { position: fixed; z-index: 900; }
.dv-player-card { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; border-radius: 18px; border: 1px solid rgba(255,255,255,.16); background: #0c0c0e; box-shadow: 0 22px 54px rgba(0,0,0,.42), 0 2px 10px rgba(0,0,0,.32); color: #f5f6f8; font-family: var(--dv-sans, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif); }
[data-ds-dark-theme] .dv-player-card { box-shadow: 0 22px 54px rgba(0,0,0,.5), 0 2px 10px rgba(0,0,0,.35); }
.dv-player-media { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden; background: #000; }
.dv-player-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #000; display: block; }
.dv-player-video.is-picture-off { visibility: hidden; }
.dv-player-hidden-video { position: fixed; left: -20px; top: -20px; width: 2px; height: 2px; opacity: 0; pointer-events: none; }
.dv-player-media::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(0,0,0,.58) 0%, rgba(0,0,0,.14) 24%, transparent 46%, rgba(0,0,0,.18) 100%); z-index: 1; }
.dv-player-card.is-picture-off .dv-player-media::after { display: none; }
.dv-player-top { position: absolute; z-index: 3; top: 11px; left: 11px; right: 11px; display: flex; align-items: center; gap: 8px; min-width: 0; color: #fff; pointer-events: none; }
.dv-live-pill { height: 22px; padding: 0 8px; display: inline-flex; align-items: center; gap: 5px; flex: none; background: #ff4664; border-radius: 6px; color: #fff; font-size: 10px; font-weight: 700; letter-spacing: .08em; box-shadow: 0 2px 12px rgba(255,70,100,.35); }
.dv-live-pill i { width: 4px; height: 4px; border-radius: 50%; background: #fff; }
.dv-player-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 500; text-shadow: 0 1px 6px rgba(0,0,0,.8); }
.dv-player-id { margin-left: auto; flex: none; font-family: var(--dv-mono); font-size: 10px; color: rgba(255,255,255,.66); text-shadow: 0 1px 4px rgba(0,0,0,.8); }
.dv-player-controls { flex: none; height: 48px; padding: 0 6px 0 8px; display: flex; align-items: center; gap: 2px; background: #111113; border-top: 1px solid rgba(255,255,255,.06); }
.dv-ctrl { height: 30px; padding: 0 9px; display: inline-flex; align-items: center; gap: 6px; flex: none; border: none; border-radius: 9px; background: transparent; color: #c3c7ce; font-size: 12px; white-space: nowrap; cursor: pointer; }
.dv-ctrl:hover { background: rgba(255,255,255,.08); color: #fff; }
.dv-ctrl.is-on { background: rgba(255,255,255,.065); color: #f5f6f8; }
.dv-ctrl.is-off { color: #7f8690; }
.dv-ctrl .dv-icon { width: 15px; height: 15px; stroke-width: 1.7; }
.dv-ctrl-spacer { flex: 1; min-width: 2px; }
.dv-quality-wrap { position: relative; flex: none; }
.dv-quality-btn { height: 30px; padding: 0 9px 0 10px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid rgba(255,255,255,.09); border-radius: 9px; background: rgba(255,255,255,.07); color: #f5f6f8; font-size: 11.5px; white-space: nowrap; cursor: pointer; }
.dv-quality-btn:hover, .dv-quality-btn[aria-expanded="true"] { background: rgba(255,255,255,.13); }
.dv-quality-btn .dv-q-code { color: #9298a1; font-family: var(--dv-mono); font-size: 9.5px; }
.dv-quality-btn .dv-icon { width: 13px; height: 13px; color: #9298a1; }
.dv-quality-menu { position: absolute; right: 0; bottom: 38px; z-index: 8; width: 180px; padding: 6px; border: 1px solid rgba(255,255,255,.14); border-radius: 13px; background: #2a2a2d; box-shadow: 0 18px 40px rgba(0,0,0,.5), 0 2px 8px rgba(0,0,0,.3); color: #d6d9de; }
.dv-qm-head { display: flex; align-items: center; justify-content: space-between; padding: 4px 7px 7px; color: #9298a1; font-size: 10.5px; }
.dv-qm-head span { color: #6e747e; font-family: var(--dv-mono); font-size: 9px; }
.dv-qm-item { width: 100%; height: 29px; padding: 0 7px; display: flex; align-items: center; justify-content: space-between; gap: 8px; border: none; border-radius: 8px; background: transparent; color: #d6d9de; font-size: 12px; text-align: left; cursor: pointer; }
.dv-qm-item:hover:not(:disabled) { background: rgba(255,255,255,.08); color: #fff; }
.dv-qm-item.is-selected { background: rgba(77,107,254,.2); color: #f5f6f8; }
.dv-qm-item:disabled { color: #5f656e; cursor: default; }
.dv-qm-item em { margin-left: 5px; color: #8f96a0; font-family: var(--dv-mono); font-size: 9.5px; font-style: normal; }
.dv-qm-item.is-selected em { color: #a9bfff; }
.dv-qm-item .dv-icon { width: 13px; height: 13px; color: #9db9ff; stroke-width: 2.1; }
.dv-qm-none { color: #5f656e; font-size: 10px; }
.dv-qm-sep { height: 1px; margin: 5px 4px; background: rgba(255,255,255,.07); }
.dv-qm-foot { padding: 5px 7px 2px; color: #7e8590; font-size: 10px; }
.dv-resize-grip { width: 25px; height: 30px; display: grid; place-items: center; flex: none; margin-left: 1px; border: none; background: transparent; color: #9298a1; border-radius: 8px; cursor: nwse-resize; }
.dv-resize-grip:hover { background: rgba(255,255,255,.08); color: #fff; }
.dv-resize-handle { position: absolute; z-index: 6; touch-action: none; }
.dv-resize-handle.e { top: 0; right: -4px; width: 9px; height: 100%; cursor: ew-resize; }
.dv-resize-handle.s { left: 0; bottom: -4px; height: 9px; width: 100%; cursor: ns-resize; }
.dv-resize-handle.se { right: -5px; bottom: -5px; width: 18px; height: 18px; cursor: nwse-resize; }
.dv-resizing { user-select: none; }
.dv-media-off { position: absolute; inset: 0; z-index: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; background: #0a0a0c; }
.dv-media-off .dv-off-icon { width: 38px; height: 38px; border-radius: 13px; display: grid; place-items: center; background: rgba(255,255,255,.06); color: #9298a1; }
.dv-media-off .dv-off-title { color: #d8dbe0; font-size: 12.5px; font-weight: 500; }
.dv-media-off .dv-off-sub { color: #747a84; font-size: 11px; }
.dv-media-state { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 44px 20px 10px; text-align: center; background: rgba(10,10,12,.86); color: #d8dbe0; }
.dv-media-state .dv-ms-title { font-size: 12.5px; font-weight: 500; }
.dv-media-state .dv-ms-sub { font-size: 11px; color: #9298a1; line-height: 1.5; }
.dv-media-state .dv-ms-btn { margin-top: 4px; height: 28px; padding: 0 12px; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; background: rgba(255,255,255,.08); color: #fff; font-size: 11.5px; cursor: pointer; }
.dv-autoplay-note { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 4; max-width: calc(100% - 24px); padding: 5px 9px; border-radius: 8px; background: rgba(16,16,18,.86); color: #f5f6f8; font-size: 11px; text-align: center; backdrop-filter: blur(8px); }

/* audio pill */
.dv-audio-layer { position: fixed; z-index: 901; right: 22px; bottom: 22px; width: min(392px, calc(100vw - 32px)); }
.dv-audio-pill { width: 100%; min-height: 66px; padding: 0 9px 0 12px; display: flex; align-items: center; gap: 8px; border: 1px solid rgba(255,255,255,.16); border-radius: 20px; background: rgba(34,34,37,.96); color: #f5f6f8; box-shadow: 0 20px 46px rgba(0,0,0,.46), 0 2px 12px rgba(0,0,0,.3); backdrop-filter: blur(16px); font-family: var(--dv-sans, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif); }
[data-ds-dark-theme] .dv-audio-pill { box-shadow: 0 20px 46px rgba(0,0,0,.55), 0 2px 12px rgba(0,0,0,.35); }
.dv-eq { width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; gap: 2px; flex: none; border-radius: 12px; background: rgba(255,70,100,.15); }
.dv-eq span { width: 3px; border-radius: 4px; background: #ff5b76; display: block; animation: dv-eq 1.15s ease-in-out infinite; }
.dv-eq span:nth-child(1) { height: 8px; animation-delay: -.45s; opacity: .65; }
.dv-eq span:nth-child(2) { height: 16px; animation-delay: -.2s; }
.dv-eq span:nth-child(3) { height: 11px; animation-delay: -.75s; opacity: .85; }
.dv-eq span:nth-child(4) { height: 20px; animation-delay: -.35s; }
.dv-eq span:nth-child(5) { height: 9px; animation-delay: -.6s; opacity: .7; }
.dv-eq.is-paused span { animation-play-state: paused; opacity: .4; }
.dv-audio-info { flex: 1; min-width: 0; }
.dv-audio-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 500; }
.dv-audio-sub { margin-top: 3px; display: flex; align-items: center; gap: 5px; overflow: hidden; white-space: nowrap; color: #9298a1; font-size: 10.5px; }
.dv-audio-sub .dv-mid { color: #636972; }
.dv-audio-show { height: 30px; padding: 0 9px; display: inline-flex; align-items: center; gap: 5px; flex: none; border: 1px solid rgba(255,255,255,.09); border-radius: 9px; background: rgba(255,255,255,.08); color: #f5f6f8; font-size: 11.5px; white-space: nowrap; cursor: pointer; }
.dv-audio-show:hover { background: rgba(255,255,255,.14); }
.dv-audio-btn { width: 29px; height: 30px; display: grid; place-items: center; flex: none; border: none; background: transparent; color: #c3c7ce; border-radius: 8px; cursor: pointer; }
.dv-audio-btn:hover { background: rgba(255,255,255,.09); color: #fff; }
.dv-audio-error { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.dv-audio-error-text { flex: 1; min-width: 0; font-size: 11.5px; color: #f5f6f8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* danmaku */
.dv-danmaku-card { flex: 1 1 auto; min-height: 0; margin-top: 11px; overflow: hidden; display: flex; flex-direction: column; border: 1px solid var(--dv-border); border-radius: 18px; background: var(--dv-surface1); position: relative; }
.dv-dm-head { flex: none; height: 46px; padding: 0 10px 0 15px; display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--dv-border); min-width: 0; }
.dv-dm-title { flex: none; font-size: 13.5px; font-weight: 600; letter-spacing: .01em; }
.dv-dm-count { flex: none; padding: 2px 6px; border-radius: 6px; background: var(--dv-surface2); color: var(--dv-text3); font-family: var(--dv-mono); font-size: 10px; line-height: 1.3; }
.dv-dm-state { display: inline-flex; align-items: center; gap: 5px; flex: none; color: var(--dv-text3); font-size: 11px; margin-left: 1px; white-space: nowrap; }
.dv-dm-state .dv-dot { width: 5px; height: 5px; }
.dv-dm-tools { margin-left: auto; display: flex; align-items: center; gap: 7px; flex: none; }
.dv-follow { display: inline-flex; align-items: center; gap: 6px; color: var(--dv-text3); font-size: 11.5px; white-space: nowrap; cursor: pointer; border: none; background: transparent; padding: 3px 0; }
.dv-switch { width: 26px; height: 15px; border-radius: 999px; position: relative; background: var(--dv-blue); flex: none; transition: background .15s; }
.dv-switch::after { content: ""; position: absolute; top: 2px; left: 13px; width: 11px; height: 11px; border-radius: 50%; background: #fff; transition: left .15s; }
.dv-switch.is-off { background: var(--dv-surface3); }
.dv-switch.is-off::after { left: 2px; background: var(--dv-text3); }
.dv-dm-sep { width: 1px; height: 15px; background: var(--dv-border); }
.dv-dm-iconbtn { width: 25px; height: 25px; display: grid; place-items: center; flex: none; border: none; background: transparent; color: var(--dv-text3); border-radius: 7px; cursor: pointer; }
.dv-dm-iconbtn:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-dm-retry { height: 24px; padding: 0 8px; border: 1px solid var(--dv-border); border-radius: 7px; background: transparent; color: var(--dv-text2); font-size: 11px; cursor: pointer; white-space: nowrap; }
.dv-dm-retry:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-dm-retry-icon { color: var(--dv-rose); }
.dv-dm-retry-icon:hover { color: var(--dv-text); }
.dv-dm-feed { position: relative; flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding: 13px 15px 22px; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; overscroll-behavior: contain; }
.dv-dm-row { display: flex; align-items: flex-start; gap: 8px; min-height: 20px; flex: none; font-size: 12.5px; line-height: 1.5; }
.dv-dm-avatar { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; flex: none; overflow: hidden; color: #fff; font-size: 9px; font-weight: 600; background: linear-gradient(135deg, #667999, #8a6e91); user-select: none; }
.dv-dm-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dv-dm-avatar.c1 { background: linear-gradient(135deg, #4f7a7b, #69758d); }
.dv-dm-avatar.c2 { background: linear-gradient(135deg, #7c6d58, #875a6d); }
.dv-dm-avatar.c3 { background: linear-gradient(135deg, #4d679f, #5a4d8c); }
.dv-dm-avatar.c4 { background: linear-gradient(135deg, #66795d, #896a52); }
.dv-dm-avatar.c5 { background: linear-gradient(135deg, #7a617f, #5b6780); }
.dv-dm-body { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dv-dm-name { color: #99add8; font-size: 12px; }
[data-ds-dark-theme] .dv-dm-name { color: #99add8; }
body:not([data-ds-dark-theme]) .dv-dm-name { color: #53689e; }
.dv-dm-text { color: var(--dv-text2); font-size: 12.5px; }
.dv-dm-enter { display: flex; align-items: center; gap: 6px; min-height: 18px; flex: none; color: var(--dv-text3); font-size: 11.5px; }
.dv-enter-ic { width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--dv-surface2); color: var(--dv-text3); }
.dv-dm-empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 20px; min-height: 120px; color: var(--dv-text3); font-size: 12px; text-align: center; line-height: 1.65; }
.dv-dm-jump { position: sticky; bottom: 2px; align-self: center; margin-top: -30px; z-index: 2; height: 27px; padding: 0 11px; border: 1px solid var(--dv-border-strong); border-radius: 999px; background: var(--dv-surface2); color: var(--dv-text2); font-size: 11.5px; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.18); }
.dv-dm-jump:hover { color: var(--dv-text); background: var(--dv-surface3); }
.dv-dm-footer { flex: none; height: 34px; padding: 0 15px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-top: 1px solid var(--dv-border); color: var(--dv-text4); font-family: var(--dv-mono); font-size: 9.5px; letter-spacing: .02em; }
.dv-dm-footer .dv-foot-live { display: inline-flex; align-items: center; gap: 5px; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dv-dm-footer .dv-dot { width: 4px; height: 4px; }

/* danmaku tools: analysis, export, notices */
.dv-dm-analyze { width: auto; padding: 0 8px; display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; white-space: nowrap; }
.dv-dm-analyze:disabled { opacity: .4; cursor: default; }
.dv-dm-menu-wrap { position: relative; flex: none; }
.dv-dm-menu { position: absolute; z-index: 40; top: calc(100% + 6px); right: 0; width: 154px; padding: 6px; border: 1px solid var(--dv-border-strong); border-radius: 11px; background: var(--dv-surface2); box-shadow: var(--dv-shadow); }
.dv-dm-menu-title { padding: 4px 7px 6px; color: var(--dv-text4); font-size: 10.5px; }
.dv-dm-menu-item { width: 100%; height: 29px; padding: 0 8px; display: flex; align-items: center; border: none; border-radius: 7px; background: transparent; color: var(--dv-text2); font-size: 12px; text-align: left; cursor: pointer; white-space: nowrap; }
.dv-dm-menu-item:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-dm-notice { position: absolute; z-index: 45; left: 50%; bottom: 44px; transform: translateX(-50%); max-width: calc(100% - 20px); padding: 6px 11px; border: 1px solid var(--dv-border-strong); border-radius: 9px; background: var(--dv-surface3); color: var(--dv-text); font-size: 11px; line-height: 1.45; text-align: center; box-shadow: 0 6px 20px rgba(0,0,0,.25); pointer-events: none; }
.dv-danmaku-card.is-compact .dv-dm-head { height: 40px; padding: 0 7px 0 11px; gap: 5px; }
.dv-danmaku-card.is-compact .dv-dm-title { font-size: 12.5px; }
.dv-danmaku-card.is-compact .dv-dm-state { display: none; }
.dv-danmaku-card.is-compact .dv-dm-tools { gap: 4px; }
.dv-danmaku-card.is-compact .dv-dm-sep { display: none; }
.dv-danmaku-card.is-compact .dv-dm-analyze { width: 25px; padding: 0; justify-content: center; }
.dv-danmaku-card.is-compact .dv-dm-feed { padding: 10px 11px 18px; gap: 8px; }
.dv-danmaku-card.is-compact .dv-dm-footer { height: 29px; padding: 0 11px; font-size: 8.5px; }
.dv-danmaku-card.is-compact .dv-dm-notice { bottom: 38px; }

/* discovery and favorites */
.dv-discovery { width: 100%; display: flex; flex-direction: column; gap: 18px; text-align: left; color: var(--dv-text); }
.dv-discovery-head { display: flex; flex-direction: column; gap: 5px; }
.dv-discovery-title { font-size: 18px; line-height: 1.35; font-weight: 600; letter-spacing: -.01em; }
.dv-discovery-sub { color: var(--dv-text3); font-size: 12.5px; line-height: 1.65; }
.dv-search-form { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 6px 0 13px; border: 1px solid var(--dv-border); border-radius: 14px; background: var(--dv-input); }
.dv-search-form:focus-within { border-color: color-mix(in srgb, var(--dv-blue) 70%, var(--dv-border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dv-blue) 12%, transparent); }
.dv-search-ico { flex: none; display: grid; place-items: center; color: var(--dv-text4); }
.dv-search-input { flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: transparent; color: var(--dv-text); font-size: 13px; }
.dv-search-input::placeholder { color: var(--dv-text4); }
.dv-search-clear { width: 26px; height: 26px; flex: none; display: grid; place-items: center; border: none; border-radius: 7px; background: transparent; color: var(--dv-text4); cursor: pointer; }
.dv-search-clear:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-search-btn { height: 32px; padding: 0 13px; flex: none; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 10px; background: var(--dv-blue); color: #fff; font-size: 12.5px; font-weight: 500; white-space: nowrap; cursor: pointer; }
.dv-search-btn:disabled { opacity: .45; cursor: default; }
.dv-search-btn .dv-spinner { width: 12px; height: 12px; border-color: #fff; border-top-color: transparent; }
.dv-discover-section { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.dv-discover-section-head { display: flex; align-items: center; gap: 7px; min-height: 24px; }
.dv-discover-section-title { color: var(--dv-text2); font-size: 12px; font-weight: 600; letter-spacing: .02em; }
.dv-discover-count { padding: 1px 6px; border-radius: 6px; background: var(--dv-surface2); color: var(--dv-text3); font-family: var(--dv-mono); font-size: 10px; line-height: 1.4; }
.dv-discover-refresh { margin-left: auto; width: 25px; height: 25px; flex: none; display: grid; place-items: center; border: none; border-radius: 7px; background: transparent; color: var(--dv-text3); cursor: pointer; }
.dv-discover-refresh:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-discover-refresh:disabled { opacity: .5; cursor: default; }
.dv-cat-grid { display: flex; flex-wrap: wrap; gap: 7px; }
.dv-cat-btn { height: 31px; padding: 0 11px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12px; white-space: nowrap; cursor: pointer; }
.dv-cat-btn:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-cat-btn.is-active { border-color: color-mix(in srgb, var(--dv-blue) 55%, var(--dv-border)); background: var(--dv-blue-soft); color: var(--dv-text); font-weight: 500; }
.dv-cat-caret { display: inline-flex; color: var(--dv-text4); }
.dv-cat-children { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border: 1px solid var(--dv-border); border-radius: 12px; background: color-mix(in srgb, var(--dv-surface1) 65%, transparent); }
.dv-cat-children-label { color: var(--dv-text4); font-size: 10.5px; letter-spacing: .02em; }
.dv-cat-children-row { display: flex; flex-wrap: wrap; gap: 6px; }
.dv-cat-child { height: 27px; padding: 0 9px; border: 1px solid var(--dv-border); border-radius: 8px; background: var(--dv-bg); color: var(--dv-text3); font-size: 11.5px; white-space: nowrap; cursor: pointer; }
.dv-cat-child:hover { color: var(--dv-text); background: var(--dv-hover); }
.dv-cat-child.is-active { border-color: color-mix(in srgb, var(--dv-blue) 55%, var(--dv-border)); background: var(--dv-blue-soft); color: var(--dv-text); font-weight: 500; }
.dv-discover-active { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; min-width: 0; }
.dv-discover-active-head { display: flex; align-items: center; gap: 7px; }
.dv-discover-active-title { color: var(--dv-text2); font-size: 12px; font-weight: 500; }
.dv-discover-rooms { display: flex; flex-direction: column; border: 1px solid var(--dv-border); border-radius: 14px; background: var(--dv-surface1); overflow: hidden; }
.dv-discover-room-row { min-height: 54px; padding: 0 8px 0 0; display: flex; align-items: center; gap: 8px; }
.dv-discover-room-row + .dv-discover-room-row { border-top: 1px solid var(--dv-border); }
.dv-dr-main { flex: 1; min-width: 0; padding: 8px 4px 8px 12px; display: flex; align-items: center; gap: 9px; border: none; border-radius: 10px; background: transparent; color: var(--dv-text); text-align: left; cursor: pointer; }
.dv-dr-main:hover { background: var(--dv-hover); }
.dv-dr-dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--dv-rose); box-shadow: 0 0 0 3px var(--dv-rose-soft); }
.dv-dr-dot.is-off { background: var(--dv-text4); box-shadow: none; }
.dv-dr-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dv-dr-title { font-size: 12.5px; line-height: 1.35; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-dr-sub { color: var(--dv-text3); font-size: 11px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-dr-live { flex: none; padding: 2px 6px; border-radius: 6px; background: var(--dv-rose-soft); color: var(--dv-text2); font-size: 10px; line-height: 1.4; white-space: nowrap; }
.dv-dr-live.is-off { background: var(--dv-surface2); color: var(--dv-text4); }
.dv-dr-star { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border: none; border-radius: 8px; background: transparent; color: var(--dv-text4); cursor: pointer; }
.dv-dr-star:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-dr-star.is-fav, .dv-icon-fav.is-fav, .dv-room-star.is-fav, .dv-sb-iconbtn.is-fav { color: #f7b731; }
.dv-discover-loading, .dv-discover-empty, .dv-discover-error { padding: 12px 13px; display: flex; align-items: center; gap: 8px; border: 1px dashed var(--dv-border); border-radius: 12px; background: color-mix(in srgb, var(--dv-surface1) 55%, transparent); color: var(--dv-text3); font-size: 12px; line-height: 1.55; }
.dv-discover-error { justify-content: space-between; border-style: solid; color: var(--dv-text2); }
.dv-discover-error > span { flex: 1; min-width: 0; }
.dv-discover-hint { color: var(--dv-text4); font-size: 10.8px; line-height: 1.55; }
.dv-discover-more { align-self: center; height: 31px; padding: 0 14px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12px; cursor: pointer; }
.dv-discover-more:hover:not(:disabled) { background: var(--dv-hover); color: var(--dv-text); }
.dv-discover-more:disabled { opacity: .55; cursor: default; }
.dv-favorites-bar { width: 100%; max-width: 694px; margin: 0 auto 9px; min-width: 0; display: flex; align-items: center; gap: 8px; }
.dv-favorites-label { flex: none; display: inline-flex; align-items: center; gap: 5px; color: var(--dv-text3); font-size: 11.5px; white-space: nowrap; }
.dv-favorites-label .dv-icon { color: #f7b731; }
.dv-favorites-scroll { flex: 1 1 auto; min-width: 0; max-width: 100%; display: flex; align-items: center; gap: 7px; overflow-x: auto; overflow-y: hidden; padding: 2px 1px 5px; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-favorites-scroll::-webkit-scrollbar { height: 6px; display: block; }
.dv-favorites-scroll::-webkit-scrollbar-thumb { background: var(--dv-border-strong); border-radius: 999px; }
.dv-favorites-scroll::-webkit-scrollbar-track { background: transparent; }
.dv-favorite-btn { flex: none; height: 28px; padding: 0 9px 0 8px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--dv-border); border-radius: 9px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12px; white-space: nowrap; cursor: pointer; }
.dv-favorite-btn:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-favorite-btn.is-active { border-color: color-mix(in srgb, var(--dv-blue) 55%, var(--dv-border)); background: var(--dv-blue-soft); color: var(--dv-text); }
.dv-favorite-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; }
.dv-favorite-status { color: var(--dv-text4); font-size: 10px; }
.dv-favorite-status.is-live { color: var(--dv-text2); }
.dv-favorites-empty { min-width: 0; color: var(--dv-text4); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-fav-dot { width: 6px; height: 6px; flex: none; display: inline-block; border-radius: 50%; background: var(--dv-text4); }
.dv-fav-dot.is-live { background: var(--dv-rose); box-shadow: 0 0 0 3px var(--dv-rose-soft); }
.dv-fav-dot.is-off { background: var(--dv-text4); }
.dv-fav-dot.is-checking { background: var(--dv-text4); opacity: .45; }

/* right sidebar integration */
.dv-sb-root { width: 100%; height: 100%; min-height: 0; padding: 10px 10px 12px; gap: 8px; }
.dv-sb-top { flex: none; min-height: 32px; display: flex; align-items: center; gap: 7px; min-width: 0; }
.dv-sb-brand { flex: none; display: inline-flex; align-items: center; gap: 6px; color: var(--dv-text); font-size: 13px; font-weight: 600; white-space: nowrap; }
.dv-sb-brand .dv-icon { color: var(--dv-rose); }
.dv-sb-top .dv-pill { height: 21px; padding: 0 7px; gap: 4px; font-size: 10.5px; }
.dv-sb-top-spacer { flex: 1; min-width: 0; }
.dv-sb-iconbtn { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border: none; border-radius: 8px; background: transparent; color: var(--dv-text3); cursor: pointer; }
.dv-sb-iconbtn:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-sb-open { flex: none; height: 29px; padding: 0 8px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--dv-border); border-radius: 9px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 11px; white-space: nowrap; cursor: pointer; }
.dv-sb-open:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-sb-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-sb-body.has-stream { overflow: hidden; }
.dv-sb-fav-row { flex: none; min-width: 0; margin-bottom: 7px; display: flex; align-items: center; gap: 7px; }
.dv-sb-fav-row-label { flex: none; display: inline-flex; align-items: center; gap: 4px; color: var(--dv-text3); font-size: 10.5px; white-space: nowrap; }
.dv-sb-fav-row-label .dv-icon { color: #f7b731; }
.dv-sb-fav-strip { flex: none; min-height: 28px; margin-bottom: 7px; display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none; }
.dv-sb-fav-row .dv-sb-fav-strip { flex: 1; min-width: 0; margin-bottom: 0; }
.dv-sb-fav-row .dv-sb-no-fav { flex: 1; min-width: 0; padding: 0; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-sb-fav-strip::-webkit-scrollbar { display: none; }
.dv-sb-fav-chip { flex: none; height: 26px; max-width: 140px; padding: 0 8px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--dv-border); border-radius: 8px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 11px; white-space: nowrap; cursor: pointer; }
.dv-sb-fav-chip > span:last-child { overflow: hidden; text-overflow: ellipsis; }
.dv-sb-fav-chip:hover { background: var(--dv-hover); }
.dv-sb-fav-chip.is-active { border-color: color-mix(in srgb, var(--dv-blue) 55%, var(--dv-border)); background: var(--dv-blue-soft); color: var(--dv-text); }
.dv-sidebar-player-anchor { flex: none; margin: 0 auto 9px; max-width: 100%; border-radius: 16px; }
.dv-sb-root .dv-danmaku-card { flex: 1 1 auto; min-height: 0; margin-top: 0; border-radius: 14px; }
.dv-sb-root .dv-dm-feed { padding: 10px 11px 18px; gap: 8px; }
.dv-sb-empty { flex: none; padding: 26px 8px 8px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.dv-sb-empty-icon { width: 48px; height: 48px; display: grid; place-items: center; border: 1px solid var(--dv-border); border-radius: 15px; background: var(--dv-surface1); color: var(--dv-text3); }
.dv-sb-empty-title { margin-top: 4px; color: var(--dv-text); font-size: 14px; font-weight: 600; }
.dv-sb-empty-sub { max-width: 240px; color: var(--dv-text3); font-size: 11.5px; line-height: 1.6; }
.dv-sb-empty-hint { max-width: 240px; color: var(--dv-text4); font-size: 10.8px; line-height: 1.6; }
.dv-sb-workspace-btn { height: 32px; margin-top: 4px; padding: 0 11px; display: inline-flex; align-items: center; gap: 5px; border: none; border-radius: 10px; background: var(--dv-blue); color: #fff; font-size: 11.5px; cursor: pointer; }
.dv-sb-workspace-btn:hover { opacity: .9; }
.dv-sb-fav-section { width: 100%; flex: none; margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--dv-border); display: flex; flex-direction: column; gap: 8px; text-align: left; }
.dv-sb-fav-title { display: flex; align-items: center; gap: 5px; color: var(--dv-text3); font-size: 11px; }
.dv-sb-fav-title .dv-icon { color: #f7b731; }
.dv-sb-fav-list { width: 100%; display: flex; flex-direction: column; gap: 4px; }
.dv-sb-fav-btn { width: 100%; min-height: 42px; padding: 6px 8px; display: flex; align-items: center; gap: 8px; border: none; border-radius: 10px; background: transparent; color: var(--dv-text); text-align: left; cursor: pointer; }
.dv-sb-fav-btn:hover { background: var(--dv-hover); }
.dv-sb-fav-btn.is-active { background: var(--dv-blue-soft); }
.dv-sb-fav-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dv-sb-fav-name { font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-sb-fav-id { color: var(--dv-text4); font-family: var(--dv-mono); font-size: 9.5px; }
.dv-sb-fav-status { flex: none; color: var(--dv-text4); font-size: 10px; white-space: nowrap; }
.dv-sb-fav-status.is-live { color: var(--dv-text2); }
.dv-sb-no-fav { padding: 6px 2px; color: var(--dv-text4); font-size: 11.5px; text-align: center; }
.dv-sb-audio-card { flex: none; margin-bottom: 9px; padding: 10px; display: flex; flex-direction: column; gap: 9px; border: 1px solid var(--dv-border); border-radius: 14px; background: var(--dv-surface1); }
.dv-sb-audio-head { display: flex; align-items: center; gap: 9px; min-width: 0; }
.dv-sb-audio-icon { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: 11px; background: var(--dv-blue-soft); color: var(--dv-blue); }
.dv-sb-audio-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dv-sb-audio-title { color: var(--dv-text); font-size: 12px; font-weight: 500; }
.dv-sb-audio-sub { color: var(--dv-text3); font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-sb-audio-actions { display: flex; align-items: center; gap: 6px; }
.dv-sb-primary { flex: 1; height: 29px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 9px; background: var(--dv-blue); color: #fff; font-size: 11px; white-space: nowrap; cursor: pointer; }
.dv-sb-primary:hover { opacity: .9; }
.dv-discover-modal { width: min(760px, calc(100vw - 40px)); }
.dv-discover-modal .dv-discovery-head { display: none; }
.dv-discover-modal .dv-discovery { gap: 16px; }

/* player compact mode (right sidebar) */
.dv-player-card.is-compact { border-radius: 16px; }
.dv-player-card.is-compact .dv-player-controls { height: 42px; padding: 0 4px; gap: 1px; }
.dv-player-card.is-compact .dv-ctrl { padding: 0 7px; gap: 4px; }
.dv-player-card.is-compact .dv-ctrl-label { display: none; }
.dv-player-card.is-compact .dv-player-top { top: 8px; left: 9px; right: 9px; gap: 6px; }
.dv-player-card.is-compact .dv-player-title { font-size: 11.5px; }
.dv-player-card.is-compact .dv-player-id { font-size: 9px; }
.dv-player-card.is-compact .dv-live-pill { height: 19px; padding: 0 6px; font-size: 9px; }
.dv-player-card.is-compact .dv-media-state { gap: 4px; padding: 34px 12px 6px; }
.dv-player-card.is-compact .dv-media-state .dv-ms-title { font-size: 11.5px; }
.dv-player-card.is-compact .dv-media-state .dv-ms-sub { font-size: 10px; }
.dv-player-card.is-compact .dv-media-off .dv-off-title { font-size: 11.5px; }
.dv-player-card.is-compact .dv-media-off .dv-off-sub { font-size: 10px; }
.dv-player-card.is-compact .dv-autoplay-note { bottom: 6px; padding: 4px 8px; font-size: 10px; }

/* empty / hero */
.dv-empty { flex: 1; min-height: 0; display: flex; align-items: stretch; justify-content: center; padding: 20px 36px 24px; overflow: hidden; }
.dv-empty-inner { width: 100%; max-width: 800px; height: 100%; min-height: 0; margin: 0 auto; display: flex; flex-direction: column; align-items: center; text-align: center; }
.dv-empty-inner > * { flex: none; }
.dv-empty-inner > .dv-favorites-bar { margin-top: 22px; }
.dv-discovery-hero { width: 100%; margin-top: 26px; padding: 20px; border: 1px solid var(--dv-border); border-radius: 20px; background: color-mix(in srgb, var(--dv-surface1) 60%, transparent); text-align: left; }
.dv-empty-inner > .dv-discovery-hero { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.dv-empty .dv-discovery { flex: 1 1 auto; min-height: 0; }
.dv-empty .dv-discovery > .dv-discover-section:last-child { flex: 1 1 auto; min-height: 0; }
.dv-empty .dv-discover-active { flex: 1 1 auto; min-height: 0; }
.dv-empty .dv-discover-active > .dv-discover-rooms { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-hero-mark { width: 62px; height: 62px; display: grid; place-items: center; border-radius: 20px; background: linear-gradient(145deg, color-mix(in srgb, var(--dv-blue) 12%, var(--dv-surface1)) 0%, var(--dv-surface1) 55%, color-mix(in srgb, var(--dv-rose) 11%, var(--dv-surface1)) 100%); border: 1px solid var(--dv-border); box-shadow: 0 10px 28px rgba(0,0,0,.1), inset 0 1px 0 rgba(255,255,255,.3); color: var(--dv-text); }
[data-ds-dark-theme] .dv-hero-mark { box-shadow: 0 10px 28px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.06); }
.dv-hero-title { margin: 20px 0 0; font-size: 30px; line-height: 1.35; font-weight: 600; letter-spacing: -.035em; color: var(--dv-text); }
.dv-hero-sub { margin: 11px 0 0; max-width: 540px; color: var(--dv-text3); font-size: 14px; line-height: 1.82; }
.dv-hero-composer { width: 664px; max-width: 100%; margin-top: 28px; }
.dv-hero-composer .dv-composer { max-width: none; height: 56px; border-radius: 24px; padding: 0 10px 0 20px; background: var(--dv-input); }
.dv-hero-hint { margin-top: 10px; color: var(--dv-text4); font-size: 11px; }
.dv-hero-features { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 26px; flex-wrap: wrap; }
.dv-hf { height: 28px; padding: 0 10px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--dv-border); border-radius: 9px; background: color-mix(in srgb, var(--dv-surface1) 60%, transparent); color: var(--dv-text3); font-size: 11.5px; white-space: nowrap; }
.dv-hf .dv-icon { color: var(--dv-blue); }

/* settings content */
.dv-settings-page { display: flex; flex-direction: column; gap: 18px; width: 100%; color: var(--dv-text); font-family: var(--dv-sans); }
.dv-set-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.dv-set-page-title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 500; letter-spacing: -.1px; }
.dv-set-page-desc { margin: 5px 0 0; color: var(--dv-text3); font-size: 12.5px; line-height: 1.65; max-width: 510px; }
.dv-set-open { flex: none; height: 32px; padding: 0 11px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12px; cursor: pointer; white-space: nowrap; }
.dv-set-open:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-set-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dv-set-section-title { margin: 0; display: flex; align-items: baseline; gap: 8px; font-size: 13px; line-height: 20px; font-weight: 600; color: var(--dv-text); }
.dv-set-section-title .dv-sub { color: var(--dv-text4); font-size: 11.5px; font-weight: 400; }
.dv-entry-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dv-choice { position: relative; min-height: 82px; padding: 11px 11px 9px 12px; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; border: 1px solid var(--dv-border); border-radius: 14px; background: var(--dv-surface1); color: inherit; text-align: left; cursor: pointer; font: inherit; }
.dv-choice:hover { background: var(--dv-hover); }
.dv-choice.is-selected { border-color: var(--dv-blue); background: var(--dv-blue-soft); box-shadow: inset 0 0 0 .5px color-mix(in srgb, var(--dv-blue) 35%, transparent); }
.dv-choice .dv-ec-title { display: flex; align-items: center; gap: 6px; padding-right: 18px; font-size: 13px; font-weight: 500; line-height: 20px; white-space: nowrap; }
.dv-choice .dv-ec-desc { color: var(--dv-text3); font-size: 11px; line-height: 1.55; }
.dv-choice .dv-radio { position: absolute; top: 13px; right: 11px; width: 13px; height: 13px; border-radius: 50%; border: 1px solid var(--dv-border-strong); background: var(--dv-surface1); }
.dv-choice.is-selected .dv-radio { border: 3.5px solid var(--dv-blue); background: var(--dv-surface1); }
.dv-ec-default { padding: 1px 5px; border-radius: 4px; background: var(--dv-blue-soft); color: var(--dv-blue); font-size: 9.5px; line-height: 1.35; font-weight: 500; }
.dv-set-hint { margin: -1px 0 0; color: var(--dv-text4); font-size: 11px; line-height: 1.55; }
.dv-set-card { padding: 0 14px; border: 1px solid var(--dv-border); border-radius: 16px; background: var(--dv-surface1); }
.dv-set-row { min-height: 48px; display: flex; align-items: center; gap: 16px; padding: 6px 0; }
.dv-set-row + .dv-set-row { border-top: 1px solid var(--dv-border); }
.dv-set-row-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dv-set-row-label { font-size: 13px; line-height: 19px; font-weight: 500; color: var(--dv-text); }
.dv-set-row-sub { font-size: 10.8px; line-height: 1.5; color: var(--dv-text3); }
.dv-set-select { height: 32px; min-width: 142px; padding: 0 9px 0 11px; display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; border: 1px solid var(--dv-border); border-radius: 9px; background: var(--dv-surface1); color: var(--dv-text); font-size: 12.5px; white-space: nowrap; cursor: pointer; }
.dv-set-select:hover { background: var(--dv-hover); }
.dv-set-select .dv-icon { color: var(--dv-text3); }
.dv-set-select option { background: var(--dv-surface2); color: var(--dv-text); }
.dv-set-switch { position: relative; width: 34px; height: 20px; flex: none; border-radius: 999px; border: none; background: var(--dv-surface3); cursor: pointer; padding: 0; }
.dv-set-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--dv-surface1); box-shadow: 0 1px 2px rgba(0,0,0,.16); transition: left .15s; }
.dv-set-switch.is-on { background: var(--dv-blue); }
.dv-set-switch.is-on::after { left: 16px; background: #fff; }
.dv-room-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dv-room-head-left { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.dv-room-count { color: var(--dv-text4); font-family: var(--dv-mono); font-size: 10.5px; font-weight: 400; }
.dv-add-room-btn { height: 27px; padding: 0 9px; display: inline-flex; align-items: center; gap: 4px; flex: none; border: none; border-radius: 8px; background: var(--dv-surface2); color: var(--dv-text2); font-size: 11.5px; font-weight: 500; white-space: nowrap; cursor: pointer; }
.dv-add-room-btn:hover { background: var(--dv-surface3); color: var(--dv-text); }
.dv-room-list { padding: 0 14px; border: 1px solid var(--dv-border); border-radius: 16px; background: var(--dv-surface1); }
.dv-room-item { min-height: 49px; display: flex; align-items: center; gap: 10px; padding: 5px 0; }
.dv-room-item + .dv-room-item { border-top: 1px solid var(--dv-border); }
.dv-room-ico { width: 30px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 9px; background: var(--dv-surface2); color: var(--dv-text3); }
.dv-room-ico.is-live { background: var(--dv-rose-soft); color: var(--dv-rose); }
.dv-room-main { width: 154px; flex: none; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dv-room-name { color: var(--dv-text); font-size: 12.5px; line-height: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dv-room-id { color: var(--dv-text4); font-family: var(--dv-mono); font-size: 10px; line-height: 14px; }
.dv-room-meta { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dv-text3); font-size: 11px; }
.dv-room-meta .dv-live-text { color: var(--dv-green); }
.dv-room-open { height: 27px; padding: 0 10px; flex: none; display: inline-flex; align-items: center; border: 1px solid var(--dv-border); border-radius: 8px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 11.5px; white-space: nowrap; cursor: pointer; }
.dv-room-open:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-room-trash { width: 25px; height: 27px; flex: none; display: grid; place-items: center; border: none; background: transparent; color: var(--dv-text4); border-radius: 7px; cursor: pointer; }
.dv-room-trash:hover { background: var(--dv-rose-soft); color: var(--dv-rose); }
.dv-room-star { width: 25px; height: 27px; flex: none; display: grid; place-items: center; border: none; background: transparent; color: var(--dv-text4); border-radius: 7px; cursor: pointer; }
.dv-room-star:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-room-status { flex: none; display: inline-flex; align-items: center; gap: 5px; color: var(--dv-text4); font-size: 10.5px; white-space: nowrap; }
.dv-room-status.is-live { color: var(--dv-green); }
.dv-room-add-row { display: flex; align-items: center; gap: 8px; padding: 8px 0 10px; border-top: 1px solid var(--dv-border); }
.dv-room-add-row .dv-input { height: 33px; flex: 1; min-width: 0; padding: 0 11px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-bg); color: var(--dv-text); font-size: 12px; }
.dv-room-add-row .dv-input:focus-visible { outline: 2px solid var(--dv-blue); outline-offset: 1px; }
.dv-room-add-row .dv-input::placeholder { color: var(--dv-text4); }
.dv-room-save { height: 33px; padding: 0 12px; flex: none; border: none; border-radius: 10px; background: var(--dv-text); color: var(--dv-bg); font-size: 12px; font-weight: 500; white-space: nowrap; cursor: pointer; }
.dv-room-save:hover { opacity: .86; }
.dv-set-note { padding: 8px 11px; border-radius: 10px; background: var(--dv-surface1); border: 1px solid var(--dv-border); color: var(--dv-text3); font-size: 11.5px; line-height: 1.6; }
.dv-set-note.is-ok { color: var(--dv-green); }
.dv-set-note.is-error { color: var(--dv-rose); }

/* settings section wrapper + workspace sheet */
.dv-settings-section { min-height: 100%; padding: 18px 24px 30px; display: flex; flex-direction: column; gap: 12px; background: var(--dv-bg); color: var(--dv-text); font-family: var(--dv-sans); }
.dv-settings-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--dv-text3); font-size: 11.5px; }
.dv-settings-section-head .dv-auto { display: inline-flex; align-items: center; gap: 5px; }
.dv-settings-section-head .dv-auto .dv-icon { color: var(--dv-green); }
.dv-settings-section-inner { width: 100%; max-width: 700px; margin: 0 auto; }
.dv-sheet-layer { position: fixed; inset: 0; z-index: 1100; display: flex; align-items: center; justify-content: center; padding: 28px; }
.dv-sheet-scrim { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1, rgba(0,0,0,.5)); backdrop-filter: blur(2px); }
.dv-sheet-modal { position: relative; z-index: 1; width: min(710px, calc(100vw - 40px)); max-height: min(820px, calc(100vh - 56px)); display: flex; flex-direction: column; border: 1px solid var(--dv-border); border-radius: 24px; background: var(--dv-bg); box-shadow: var(--dv-shadow); overflow: hidden; }
.dv-sheet-head { flex: none; height: 54px; padding: 0 14px 0 24px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--dv-border); }
.dv-sheet-title { font-size: 14px; font-weight: 500; }
.dv-sheet-close { width: 32px; height: 32px; display: grid; place-items: center; border: none; background: transparent; color: var(--dv-text3); border-radius: 9px; cursor: pointer; }
.dv-sheet-close:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-sheet-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 24px 24px; }

/* account / follow / reply */
.dv-account-btn { position: relative; }
.dv-account-thumb { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; display: block; }
.dv-account-online { position: absolute; right: 4px; bottom: 4px; width: 7px; height: 7px; border-radius: 50%; background: var(--dv-green); box-shadow: 0 0 0 2px var(--dv-surface1); }
.dv-follow-btn.is-following { color: var(--dv-blue); border-color: color-mix(in srgb, var(--dv-blue) 45%, var(--dv-border)); background: var(--dv-blue-soft); }
.dv-follow-btn .dv-spinner { width: 12px; height: 12px; }
.dv-account-modal { width: min(560px, calc(100vw - 40px)); }
.dv-account-intro { margin: 2px 0 8px; color: var(--dv-text2); font-size: 13px; line-height: 1.65; }
.dv-account-risk { display: flex; gap: 6px; margin: 0 0 14px; color: var(--dv-text4); font-size: 11.5px; line-height: 1.6; }
.dv-account-risk .dv-icon { margin-top: 2px; }
.dv-account-error { margin: 0 0 10px; padding: 8px 10px; border: 1px solid color-mix(in srgb, var(--dv-rose) 40%, var(--dv-border)); border-radius: 10px; background: var(--dv-rose-soft); color: var(--dv-text2); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.dv-account-modal .dv-btn { height: 34px; padding: 0 14px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.dv-account-modal .dv-btn:hover:not(:disabled) { background: var(--dv-hover); color: var(--dv-text); }
.dv-account-modal .dv-btn.primary { background: var(--dv-blue); border-color: var(--dv-blue); color: #fff; }
.dv-account-modal .dv-btn.primary:hover:not(:disabled) { background: var(--dv-blue); color: #fff; filter: brightness(1.08); }
.dv-account-modal .dv-btn .dv-spinner { width: 12px; height: 12px; }
.dv-account-login { width: 100%; }
.dv-account-qr-wrap { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px; border: 1px solid var(--dv-border); border-radius: 16px; background: var(--dv-surface1); }
.dv-account-qr { width: 200px; height: 200px; padding: 8px; border-radius: 12px; background: #fff; object-fit: contain; image-rendering: pixelated; }
.dv-account-qr-loading { width: 200px; height: 200px; display: grid; place-items: center; border-radius: 12px; background: var(--dv-surface2); }
.dv-account-qr-label { color: var(--dv-text2); font-size: 12.5px; text-align: center; }
.dv-account-mfa { width: 100%; max-width: 320px; display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
.dv-account-sms-input { height: 36px; padding: 0 11px; border: 1px solid var(--dv-border); border-radius: 10px; background: var(--dv-input); color: var(--dv-text); font-size: 13px; }
.dv-account-sms-input:focus-visible { outline: 2px solid var(--dv-blue); outline-offset: 1px; }
.dv-account-mfa-actions { display: flex; gap: 8px; justify-content: center; }
.dv-account-profile { display: flex; align-items: center; gap: 12px; padding: 4px 0 16px; border-bottom: 1px solid var(--dv-border); }
.dv-account-avatar { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; flex: none; }
.dv-account-avatar-fallback { display: grid; place-items: center; background: var(--dv-surface3); color: var(--dv-text3); font-size: 15px; font-weight: 600; }
.dv-account-profile-main { flex: 1; min-width: 0; }
.dv-account-name { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-account-uid { color: var(--dv-text4); font-size: 11px; margin-top: 2px; }
.dv-account-section { padding-top: 16px; }
.dv-account-section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; color: var(--dv-text2); font-size: 12.5px; font-weight: 500; }
.dv-account-refresh { display: inline-flex; align-items: center; gap: 5px; border: none; background: transparent; color: var(--dv-text3); font-size: 11.5px; cursor: pointer; padding: 4px 6px; border-radius: 7px; }
.dv-account-refresh:hover:not(:disabled) { background: var(--dv-hover); color: var(--dv-text); }
.dv-account-refresh .dv-spinner { width: 11px; height: 11px; }
.dv-account-empty { padding: 12px; border: 1px dashed var(--dv-border); border-radius: 12px; color: var(--dv-text4); font-size: 12px; text-align: center; display: flex; align-items: center; justify-content: center; gap: 7px; }
.dv-account-live-list { display: flex; flex-direction: column; gap: 6px; height: 230px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-account-live { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 1px solid var(--dv-border); border-radius: 12px; background: var(--dv-surface1); color: var(--dv-text); text-align: left; cursor: pointer; }
.dv-account-live:hover { background: var(--dv-hover); }
.dv-account-live-avatar { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; flex: none; font-size: 13px; }
.dv-account-live-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dv-account-live-name { font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-account-live-title { color: var(--dv-text4); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-account-user-list { display: flex; flex-wrap: wrap; gap: 6px; height: 300px; overflow-y: auto; align-content: flex-start; padding-right: 2px; scrollbar-width: thin; scrollbar-color: var(--dv-border-strong) transparent; }
.dv-account-user { display: inline-flex; align-items: center; gap: 5px; max-width: 180px; padding: 4px 9px 4px 4px; border: 1px solid var(--dv-border); border-radius: 999px; background: var(--dv-surface1); }
.dv-account-user-avatar { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; flex: none; font-size: 10px; }
.dv-account-user-name { font-size: 11.5px; color: var(--dv-text2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-favorite-followed { padding: 1px 5px; border-radius: 5px; background: var(--dv-blue-soft); color: var(--dv-text2); font-size: 9.5px; }
.dv-dm-ai { flex: none; width: 22px; height: 22px; margin-top: -1px; display: grid; place-items: center; border: none; border-radius: 6px; background: transparent; color: var(--dv-text4); cursor: pointer; opacity: .5; }
.dv-dm-ai:hover, .dv-dm-ai:focus-visible, .dv-dm-ai.is-busy { opacity: 1; background: var(--dv-blue-soft); color: var(--dv-deep-hi); }
.dv-dm-ai:disabled { cursor: default; }
.dv-dm-ai .dv-spinner { width: 11px; height: 11px; }
.dv-reply-bar { flex: none; position: relative; padding: 8px 12px; border-top: 1px solid var(--dv-border); background: var(--dv-surface1); }
.dv-reply-row { display: flex; align-items: center; gap: 6px; height: 36px; padding: 0 5px 0 6px; border: 1px solid var(--dv-border); border-radius: 12px; background: var(--dv-input); }
.dv-reply-row:focus-within { border-color: color-mix(in srgb, var(--dv-blue) 55%, var(--dv-border)); }
.dv-reply-at, .dv-reply-send { width: 27px; height: 27px; display: grid; place-items: center; flex: none; border: none; border-radius: 8px; background: transparent; color: var(--dv-text3); cursor: pointer; }
.dv-reply-at:hover, .dv-reply-at.is-open { background: var(--dv-blue-soft); color: var(--dv-deep-hi); }
.dv-reply-send { background: var(--dv-blue); color: #fff; }
.dv-reply-send:disabled { opacity: .35; cursor: default; }
.dv-reply-send .dv-spinner { width: 12px; height: 12px; }
.dv-reply-input { flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: transparent; color: var(--dv-text); font-size: 12.5px; }
.dv-reply-input::placeholder { color: var(--dv-text4); }
.dv-reply-msg { margin-bottom: 6px; padding: 5px 8px; border-radius: 8px; background: var(--dv-surface2); color: var(--dv-text2); font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
.dv-reply-msg.is-error { background: var(--dv-rose-soft); color: var(--dv-text2); }
.dv-reply-mentions { position: absolute; left: 12px; right: 12px; bottom: calc(100% - 4px); z-index: 10; max-height: 180px; overflow-y: auto; display: flex; flex-wrap: wrap; gap: 6px; padding: 9px; border: 1px solid var(--dv-border-strong); border-radius: 12px; background: var(--dv-surface2); box-shadow: var(--dv-shadow); }
.dv-reply-mention { height: 26px; padding: 0 9px; border: 1px solid var(--dv-border); border-radius: 8px; background: var(--dv-surface1); color: var(--dv-text2); font-size: 11.5px; cursor: pointer; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-reply-mention:hover { background: var(--dv-hover); color: var(--dv-text); }
.dv-reply-mention-empty { color: var(--dv-text4); font-size: 11.5px; padding: 3px 2px; }
.dv-danmaku-card.is-compact .dv-reply-bar { padding: 7px 9px; }
.dv-danmaku-card.is-compact .dv-reply-input { font-size: 12px; }
.dv-dm-notice { bottom: 94px; }
.dv-danmaku-card.is-compact .dv-dm-notice { bottom: 90px; }

/* AI reply suggestion flow in the transcript */
.dv-reply-flow-question { display: flex; flex-direction: column; gap: 2px; align-items: flex-end; }
.dv-reply-flow-who { color: var(--dv-text3); font-size: 10.5px; line-height: 1.4; }
.dv-reply-flow-text { font-size: 13.5px; line-height: 1.6; }
.dv-reply-flow-answer { white-space: pre-wrap; }

/* responsive */
@media (max-width: 1160px) {
  .dv-body { grid-template-columns: minmax(0, 1fr) minmax(360px, 410px); }
  .dv-transcript-scroll { padding-left: 28px; padding-right: 24px; }
  .dv-composer-dock { padding-left: 26px; padding-right: 22px; }
  .dv-entry-grid { grid-template-columns: 1fr; }
  .dv-choice { min-height: 64px; }
}
@media (min-width: 901px) and (max-width: 1160px) {
  .dv-dm-state { display: none; }
  .dv-dm-tools .dv-follow > span:first-child { display: none; }
  .dv-dm-analyze { width: 25px; padding: 0; justify-content: center; }
  .dv-dm-analyze > span { display: none; }
}
@media (max-width: 900px) {
  .dv-body { grid-template-columns: minmax(0, 1fr); overflow-y: auto; }
  .dv-transcript-col { min-height: 380px; }
  .dv-transcript-scroll { overflow-y: visible; }
  .dv-stage { min-height: 420px; border-top: 1px solid var(--dv-border); }
  .dv-player-anchor { margin: 0 auto; }
  .dv-hero-title { font-size: 24px; }
  .dv-room-main { width: 120px; }
  .dv-room-meta { display: none; }
  .dv-settings-section { padding: 14px; }
  .dv-empty { padding: 20px 16px 44px; }
  .dv-discovery-hero { padding: 16px; border-radius: 16px; }
  .dv-search-form { height: 42px; }
}
@media (max-height: 760px) {
  .dv-empty { padding-bottom: 30px; align-items: flex-start; overflow-y: auto; }
  .dv-empty-inner { height: auto; padding-top: 24px; }
  .dv-empty-inner > .dv-discovery-hero { flex: none; }
  .dv-empty .dv-discovery > .dv-discover-section:last-child,
  .dv-empty .dv-discover-active { flex: none; }
  .dv-empty .dv-discover-active > .dv-discover-rooms { flex: none; overflow-y: visible; }
}
@media (hover: none) {
  .dv-chip .dv-chip-remove { display: inline-grid; }
}
@media (prefers-reduced-motion: reduce) {
  .dv-spinner, .dv-thinking-shimmer, .dv-eq span { animation: none; }
  .dv-thinking-shimmer { color: var(--dv-deep); background: none; -webkit-text-fill-color: currentColor; }
  .dv-eq span { height: 10px !important; opacity: .7 !important; }
  .dv-switch::after, .dv-set-switch::after { transition: none; }
}
@keyframes dv-spin { to { transform: rotate(360deg); } }
@keyframes dv-shimmer { 0% { background-position: 130% 0; } 100% { background-position: -90% 0; } }
@keyframes dv-eq { 0%,100% { transform: scaleY(.55); } 50% { transform: scaleY(1.05); } }
`;
