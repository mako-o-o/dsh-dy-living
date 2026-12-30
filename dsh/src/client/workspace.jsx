import { React } from './react.js';
import { Icon } from './icons.jsx';
import { formatTemplate, getCopy } from './copy.js';
import {
  formatElapsed,
  formatWhen,
  hashColorIndex,
  protocolLabel,
} from './helpers.js';
import { PluginStyles, useStoreState, useTick, Whale } from './common.jsx';
import { SettingsContent } from './settings.jsx';
import { DiscoveryPanel, FavoritesBar, roomStatusInfo } from './discovery.jsx';

const STEP_ICONS = {
  read: 'stream',
  extract: 'bars',
  quality: 'sliders',
  danmaku: 'chat',
  playMode: 'minimize',
  picture: 'screen',
  resize: 'grip',
  stop: 'stop',
};

const DM_STATUS = {
  idle: { labelKey: 'offline', dot: '' },
  connecting: { labelKey: 'dmConnecting', dot: 'blue' },
  reconnecting: { labelKey: 'dmReconnecting', dot: 'blue' },
  connected: { labelKey: 'dmRealtime', dot: 'green' },
  ended: { labelKey: 'dmEnded', dot: '' },
  error: { labelKey: 'dmError', dot: '' },
};

function formatDuration(ms) {
  if (!Number.isFinite(Number(ms)) || Number(ms) < 0) return '';
  const seconds = Number(ms) / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
}

function roomTitle(room, c) {
  const nickname = typeof room?.nickname === 'string' ? room.nickname.trim() : '';
  const title = typeof room?.title === 'string' ? room.title.trim() : '';
  return nickname || title || `${c.roomIdFallback} ${room?.roomId || ''}`.trim();
}

function ComposerForm({ store, c, value, setValue, inputRef, autoFocus = false }) {
  const submit = (event) => {
    event.preventDefault();
    const text = value.trim();
    if (!text) {
      inputRef.current?.focus();
      return;
    }
    setValue('');
    store.submitInput(text);
  };
  return (
    <form className="dv-composer" onSubmit={submit}>
      <input
        ref={inputRef}
        className="dv-input"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={c.composerPlaceholder}
        aria-label={c.composerPlaceholder}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck="false"
        enterKeyHint="go"
      />
      <button type="submit" className="dv-send-btn" aria-label={c.send} title={c.send}>
        <Icon name="arrowUp" size={18} />
      </button>
    </form>
  );
}

function CopyButton({ text, c }) {
  const { useState, useEffect, useRef } = React;
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(text ?? ''));
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1300);
    } catch {
      /* clipboard may be denied; keep the button quiet */
    }
  };
  return (
    <button
      type="button"
      className="dv-msg-action"
      onClick={copy}
      aria-label={c.copy}
      title={c.copy}
    >
      <Icon name={copied ? 'check' : 'copy'} size={13} />
    </button>
  );
}

function TurnView({ turn, store, c }) {
  const { useState } = React;
  const p = c.process;
  const detail = turn.thinking?.detail || '';
  const preview = turn.thinking?.preview || '';
  const [expanded, setExpanded] = useState(Boolean(detail));
  const showThinking = Boolean(preview || detail);
  const running = turn.status === 'running';

  return (
    <div className="dv-turn">
      {turn.prompt ? <div className="dv-user-msg">{turn.prompt}</div> : null}

      {showThinking || turn.steps.length > 0 ? (
        <div className="dv-process">
          {showThinking ? (
            <>
            <div className="dv-proc-row is-thinking">
              <span className="dv-proc-lead"><Icon name="think" size={14} /></span>
              {detail ? (
                <button
                  type="button"
                  className="dv-think-toggle"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((open) => !open)}
                >
                  <span className="dv-think-line">
                    <span className="dv-think-label">{c.think}</span>
                    <span className={`dv-think-preview${running ? ' dv-thinking-shimmer' : ''}`}>{preview || detail}</span>
                  </span>
                  <span className="dv-think-chevron">
                    <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={13} />
                  </span>
                </button>
              ) : (
                <div className="dv-think-toggle">
                  <span className="dv-think-line">
                    <span className="dv-think-label">{c.think}</span>
                    <span className={`dv-think-preview${running ? ' dv-thinking-shimmer' : ''}`}>{preview}</span>
                  </span>
                </div>
              )}
            </div>
            {expanded && detail ? <div className="dv-think-body">{detail}</div> : null}
            </>
          ) : null}
          {turn.steps.map((step) => {
            const isError = step.state === 'error';
            const isDone = step.state === 'done';
            const isRunning = step.state === 'running';
            const duration = isDone ? formatDuration(step.durationMs) : '';
            return (
              <div key={step.id} className="dv-proc-row">
                <span className="dv-proc-lead"><Icon name={STEP_ICONS[step.kind] || 'stream'} size={14} /></span>
                <span className="dv-proc-title">{step.title}</span>
                {step.detail ? <span className="dv-proc-detail" title={step.detail}>{step.detail}</span> : null}
                <span className={`dv-proc-status${isError ? ' is-error' : ''}`}>
                  {isRunning ? <span className="dv-spinner" /> : null}
                  {isError ? <span>{c.failed}</span> : null}
                  {isDone ? (
                    <>
                      <span className="dv-check-mini"><Icon name="check" size={9} /></span>
                      {duration ? <span>{duration}</span> : null}
                    </>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {turn.reply ? (
        <>
          <div className={`dv-assistant${turn.replyTone === 'error' ? ' is-error' : ''}`}>{turn.reply}</div>
          <div className="dv-msg-actions">
            <CopyButton text={turn.reply} c={c} />
            {turn.retryable && turn.retry ? (
              <button
                type="button"
                className="dv-msg-action is-retry"
                onClick={() => store.retryFailed(turn.retry)}
              >
                <Icon name="retry" size={13} />
                {c.retry}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function AnalysisTurn({ store, state, c }) {
  const { useState, useEffect } = React;
  const a = state.analysis;
  const running = a?.status === 'running';
  const now = useTick(running, 500);
  const [promptOpen, setPromptOpen] = useState(false);
  const startedAt = a?.startedAt || 0;

  useEffect(() => {
    setPromptOpen(false);
  }, [startedAt]);

  if (!a) return null;

  const elapsed = formatElapsed(a.startedAt, running ? now : (a.finishedAt || now));
  const modelDetail = [a.provider, a.model].filter(Boolean).join(' · ');
  const room = (state.rooms || []).find((item) => item.roomId === a.roomId) || null;
  const roomName = state.roomData?.nickname || state.roomData?.title || room?.nickname || room?.title || '';
  const roomLabel = roomName
    ? `${roomName}${a.roomId ? ` · ${a.roomId}` : ''}`
    : (a.roomId ? `#${a.roomId}` : '');

  let statusNode = <span>{c.analysisStopped}</span>;
  if (running) {
    statusNode = (
      <>
        <span className="dv-spinner" />
        <span>{elapsed}</span>
      </>
    );
  } else if (a.status === 'done') {
    statusNode = (
      <>
        <span className="dv-check-mini"><Icon name="check" size={9} /></span>
        <span>{elapsed}</span>
      </>
    );
  } else if (a.status === 'error') {
    statusNode = <span>{c.analysisFailed}</span>;
  }

  return (
    <div className="dv-turn dv-analysis" data-status={a.status}>
      <div className="dv-analysis-head">
        <span className="dv-analysis-badge">
          <Icon name="sparkles" size={13} />
          {c.analysisTitle}
        </span>
        {roomLabel ? <span className="dv-analysis-room" title={roomLabel}>{roomLabel}</span> : null}
      </div>

      <div className="dv-analysis-input">
        <div className="dv-analysis-input-head">
          <span className="dv-analysis-input-label">
            <Icon name="chat" size={12} />
            {c.analysisInput}
          </span>
          <span className="dv-analysis-input-summary">
            {formatTemplate(c.analysisSample, { count: a.sampleCount })}
            <span className="dv-analysis-sep">·</span>
            {formatTemplate(c.analysisPromptChars, { count: a.promptChars })}
          </span>
          <button
            type="button"
            className="dv-analysis-prompt-toggle"
            aria-expanded={promptOpen}
            aria-label={promptOpen ? c.analysisHidePrompt : c.analysisShowPrompt}
            title={promptOpen ? c.analysisHidePrompt : c.analysisShowPrompt}
            onClick={() => setPromptOpen((open) => !open)}
          >
            {promptOpen ? c.analysisHidePrompt : c.analysisShowPrompt}
            <Icon name={promptOpen ? 'chevronUp' : 'chevronDown'} size={12} />
          </button>
        </div>
        {promptOpen ? (
          <div className="dv-analysis-prompt-wrap">
            <div className="dv-analysis-prompt-bar">
              <span>{c.analysisPromptLabel}</span>
              <CopyButton text={a.prompt} c={c} />
            </div>
            <pre className="dv-analysis-prompt">{a.prompt}</pre>
          </div>
        ) : null}
      </div>

      <div className="dv-process">
        <div className="dv-proc-row">
          <span className="dv-proc-lead"><Icon name="sparkles" size={14} /></span>
          <span className="dv-proc-title">{c.analysisProcessTitle}</span>
          {modelDetail ? <span className="dv-proc-detail" title={modelDetail}>{modelDetail}</span> : null}
          <span className={`dv-proc-status${a.status === 'error' ? ' is-error' : ''}`}>
            {statusNode}
          </span>
        </div>
      </div>

      {a.answer ? (
        <div className="dv-assistant dv-analysis-answer">{a.answer}</div>
      ) : running ? (
        <div className="dv-analysis-waiting">{c.analysisWaiting}</div>
      ) : null}

      {a.status === 'error' ? (
        <div className="dv-analysis-error" role="alert">
          {formatTemplate(c.analysisErrorPrefix, { message: a.error || c.dmError })}
        </div>
      ) : null}
      {a.status === 'stopped' ? (
        <div className="dv-analysis-note">{c.analysisStoppedHint}</div>
      ) : null}
      {a.status === 'done' && !a.answer ? (
        <div className="dv-analysis-note">{c.analysisEmptyReply}</div>
      ) : null}
      {a.truncated ? (
        <div className="dv-analysis-note">{c.analysisTruncated}</div>
      ) : null}

      <div className="dv-msg-actions">
        {a.answer ? <CopyButton text={a.answer} c={c} /> : null}
        {running ? (
          <button
            type="button"
            className="dv-msg-action is-retry"
            onClick={() => store.stopAnalysis()}
          >
            <Icon name="stop" size={13} />
            {c.analysisStop}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="dv-msg-action is-retry"
              onClick={() => { void store.startAnalysis(); }}
            >
              <Icon name="retry" size={13} />
              {c.analysisRetry}
            </button>
            <button
              type="button"
              className="dv-msg-action is-retry"
              onClick={() => store.clearAnalysis()}
            >
              <Icon name="close" size={13} />
              {c.analysisClear}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function DanmakuAvatar({ message }) {
  const { useState } = React;
  const [failed, setFailed] = useState(false);
  const name = message.user?.name || '?';
  const avatar = message.user?.avatar || '';
  const initial = Array.from(name.trim())[0] || '?';
  return (
    <span className={`dv-dm-avatar c${hashColorIndex(name)}`} aria-hidden="true">
      {avatar && !failed ? (
        <img
          src={avatar}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : initial}
    </span>
  );
}

function formatExportTime(ts) {
  const date = new Date(Number(ts) || Date.now());
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatExportDate(ts) {
  const date = new Date(Number(ts) || Date.now());
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function DanmakuPanel({ store, state, c, compact = false }) {
  const { useEffect, useRef, useState } = React;
  const feedRef = useRef(null);
  const menuRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const replyInputRef = useRef(null);
  const lastReplyFocusRef = useRef(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [mentionOpen, setMentionOpen] = useState(false);
  const dm = state.danmaku;
  const reply = state.reply;
  const status = dm.status;
  const paused = dm.paused;
  const following = state.prefs.followLatest;
  const meta = DM_STATUS[status] || DM_STATUS.idle;

  const source = paused ? (dm.frozen || []) : dm.messages;
  const chatItems = source.filter((message) => message.type === 'chat').slice(-50);
  const chatIds = new Set(chatItems.map((message) => message.id));
  let lastEnter = null;
  for (let i = source.length - 1; i >= 0; i -= 1) {
    if (source[i].type === 'enter') {
      lastEnter = source[i];
      break;
    }
  }
  const visible = source.filter((message) => (
    (message.type === 'chat' && chatIds.has(message.id)) || message === lastEnter
  ));
  const exportMessages = dm.messages.filter((message) => message.type === 'chat');
  const analyzing = state.analysis?.status === 'running';
  const mentionNames = [];
  for (let i = chatItems.length - 1; i >= 0; i -= 1) {
    const name = String(chatItems[i].user?.name || '').trim();
    if (name && !mentionNames.includes(name)) mentionNames.push(name);
    if (mentionNames.length >= 8) break;
  }

  useEffect(() => {
    if (!following || paused) return;
    const feed = feedRef.current;
    if (!feed) return;
    feed.scrollTop = feed.scrollHeight;
  }, [visible.length, dm.total, following, paused, status]);

  useEffect(() => {
    if (!reply.focusAt || reply.focusAt === lastReplyFocusRef.current) return;
    lastReplyFocusRef.current = reply.focusAt;
    replyInputRef.current?.focus();
  }, [reply.focusAt]);

  useEffect(() => () => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
  }, []);

  useEffect(() => {
    if (!exportOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setExportOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [exportOpen]);

  const showNotice = (text) => {
    setNotice(text);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 2800);
  };

  const exportDanmaku = (format) => {
    setExportOpen(false);
    if (exportMessages.length === 0) {
      showNotice(c.dmExportEmpty);
      return;
    }
    try {
      const roomId = state.activeRoomId || 'room';
      const title = state.roomData?.title || state.rooms.find((room) => room.roomId === roomId)?.title || '';
      const nickname = state.roomData?.nickname || state.rooms.find((room) => room.roomId === roomId)?.nickname || '';
      const stamp = formatExportDate(Date.now());
      const base = `dyliving-${roomId}-danmaku-${stamp}`;
      if (format === 'txt') {
        const lines = [
          'dyLiving 弹幕导出',
          `直播间：${title || roomId}`,
          `房间号：${roomId}`,
          `导出时间：${new Date().toLocaleString()}`,
          `已收到：${dm.total} 条，本次导出：${exportMessages.length} 条`,
          '',
          ...exportMessages.map((message) => `[${formatExportTime(message.ts)}] ${message.user?.name || ''}：${message.content || ''}`),
        ];
        downloadText(lines.join('\r\n'), `${base}.txt`, 'text/plain;charset=utf-8');
      } else if (format === 'csv') {
        const rows = [
          ['时间', '用户', '内容', '类型'],
          ...exportMessages.map((message) => [
            new Date(Number(message.ts) || Date.now()).toLocaleString(),
            message.user?.name || '',
            message.content || '',
            message.type,
          ]),
        ];
        const csv = '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
        downloadText(csv, `${base}.csv`, 'text/csv;charset=utf-8');
      } else {
        const json = JSON.stringify({
          roomId,
          title,
          nickname,
          exportedAt: new Date().toISOString(),
          totalReceived: dm.total,
          exportedCount: exportMessages.length,
          truncated: exportMessages.length < dm.total,
          messages: exportMessages.map((message) => ({
            time: new Date(Number(message.ts) || Date.now()).toISOString(),
            user: message.user?.name || '',
            content: message.content || '',
            type: message.type,
          })),
        }, null, 2);
        downloadText(json, `${base}.json`, 'application/json;charset=utf-8');
      }
      showNotice(formatTemplate(c.dmExportDone, { count: exportMessages.length }));
    } catch {
      showNotice(c.dmExportError);
    }
  };

  const analyzeDanmaku = () => {
    if (analyzing) return;
    if (exportMessages.length === 0) {
      showNotice(c.dmAnalyzeEmpty);
      return;
    }
    // The analysis runs inside the plugin: Host calls DSH's default model and
    // streams the answer back, without creating or touching any conversation.
    void store.startAnalysis();
  };

  const handleScroll = () => {
    const feed = feedRef.current;
    if (!feed || paused) return;
    const gap = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    if (following) {
      if (gap > 28) store.setFollowLatest(false);
    } else if (gap <= 4 && dm.total > 0) {
      store.setFollowLatest(true);
    }
  };

  let emptyText = c.dmEmptyIdle;
  if (paused && dm.messages.length > 0) emptyText = c.dmPausedHint;
  else if (status === 'connected') emptyText = c.dmEmptyConnected;
  else if (status === 'connecting' || status === 'reconnecting') emptyText = c.dmEmptyConnecting;
  else if (status === 'error') emptyText = c.dmEmptyError;
  else if (status === 'ended') emptyText = c.dmEmptyEnded;

  let footerLeft = c.dmFooterOffline;
  if (status === 'connected') {
    footerLeft = (
      <span className="dv-foot-live">
        <span className="dv-dot green" />
        {c.dmFooterLive}
      </span>
    );
  } else if (status === 'connecting') {
    footerLeft = c.dmConnecting;
  } else if (status === 'reconnecting') {
    footerLeft = c.dmFooterReconnecting;
  }
  let footerRight = '';
  if (paused) footerRight = c.dmPausedHint;
  else if (status === 'connected' || dm.total > 0) footerRight = formatTemplate(c.dmFooterMessages, { count: dm.total });

  return (
    <section className={`dv-danmaku-card${compact ? ' is-compact' : ''}`} aria-label={c.dmTitle}>
      <div className="dv-dm-head">
        <span className="dv-dm-title">{c.dmTitle}</span>
        <span className="dv-dm-count">{dm.total}</span>
        <span className="dv-dm-state">
          <span className={`dv-dot${meta.dot ? ` ${meta.dot}` : ''}`} />
          {c[meta.labelKey]}
        </span>
        <div className="dv-dm-tools">
          <button
            type="button"
            className="dv-follow"
            role="switch"
            aria-checked={following}
            aria-label={c.dmFollow}
            title={c.dmFollow}
            onClick={() => store.setFollowLatest(!following)}
          >
            {compact ? null : <span>{c.dmFollow}</span>}
            <span className={`dv-switch${following ? '' : ' is-off'}`} />
          </button>
          <span className="dv-dm-sep" />
          <button
            type="button"
            className="dv-dm-iconbtn dv-dm-analyze"
            aria-label={analyzing ? c.dmAnalyzeRunning : c.dmAnalyzeAria}
            title={analyzing ? c.dmAnalyzeRunning : c.dmAnalyzeAria}
            disabled={analyzing || exportMessages.length === 0}
            onClick={analyzeDanmaku}
          >
            {analyzing ? <span className="dv-spinner" /> : <Icon name="sparkles" size={14} />}
            {compact ? null : <span>{analyzing ? c.dmAnalyzeRunning : c.dmAnalyze}</span>}
          </button>
          <div className="dv-dm-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="dv-dm-iconbtn"
              aria-label={c.dmExport}
              title={c.dmExport}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((open) => !open)}
            >
              <Icon name="download" size={14} />
            </button>
            {exportOpen ? (
              <div className="dv-dm-menu" role="menu" aria-label={c.dmExportMenuTitle}>
                <div className="dv-dm-menu-title">{c.dmExportMenuTitle}</div>
                <button type="button" role="menuitem" className="dv-dm-menu-item" onClick={() => exportDanmaku('txt')}>{c.dmExportTxt}</button>
                <button type="button" role="menuitem" className="dv-dm-menu-item" onClick={() => exportDanmaku('csv')}>{c.dmExportCsv}</button>
                <button type="button" role="menuitem" className="dv-dm-menu-item" onClick={() => exportDanmaku('json')}>{c.dmExportJson}</button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="dv-dm-iconbtn"
            aria-label={paused ? c.dmResume : c.dmPause}
            title={paused ? c.dmResume : c.dmPause}
            onClick={() => store.setDanmakuPaused(!paused)}
          >
            <Icon name={paused ? 'play' : 'pause'} size={14} />
          </button>
          {status === 'error' ? (
            <button
              type="button"
              className="dv-dm-iconbtn dv-dm-retry-icon"
              aria-label={c.dmRetry}
              title={c.dmRetry}
              onClick={() => store.retryDanmaku()}
            >
              <Icon name="retry" size={14} />
            </button>
          ) : null}
        </div>
      </div>
      <div className="dv-dm-feed" ref={feedRef} onScroll={handleScroll} role="log" aria-label={c.dmTitle}>
        {visible.length === 0 ? (
          <div className="dv-dm-empty">{emptyText}</div>
        ) : visible.map((message) => {
          if (message.type === 'enter') {
            return (
              <div key={message.id} className="dv-dm-enter">
                <span className="dv-enter-ic"><Icon name="enter" size={10} /></span>
                <span>{message.user?.name || ''} {message.content || ''}</span>
              </div>
            );
          }
          return (
            <div key={message.id} className="dv-dm-row">
              <DanmakuAvatar message={message} />
              <div className="dv-dm-body">
                <span className="dv-dm-name">{message.user?.name || ''}</span>
                {' '}
                <span className="dv-dm-text">{message.content || ''}</span>
              </div>
              <button
                type="button"
                className={`dv-dm-ai${reply.busyId === message.id ? ' is-busy' : ''}`}
                aria-label={reply.busyId === message.id ? c.replyAiRunning : c.replyAi}
                title={reply.busyId === message.id ? c.replyAiRunning : c.replyAi}
                disabled={Boolean(reply.busyId)}
                onClick={() => void store.suggestReply(message)}
              >
                {reply.busyId === message.id
                  ? <span className="dv-spinner" />
                  : <Icon name="sparkles" size={12} />}
              </button>
            </div>
          );
        })}
        {!following && !paused && visible.length > 0 ? (
          <button
            type="button"
            className="dv-dm-jump"
            onClick={() => store.setFollowLatest(true)}
          >
            {c.dmBackToLatest}
          </button>
        ) : null}
      </div>
      <div className="dv-reply-bar">
        {reply.error || reply.notice ? (
          <div className={`dv-reply-msg${reply.error ? ' is-error' : ''}`} role="status">
            {reply.error || reply.notice}
          </div>
        ) : null}
        {mentionOpen ? (
          <div className="dv-reply-mentions" role="menu" aria-label={c.replyMentionTitle}>
            {mentionNames.length === 0 ? (
              <span className="dv-reply-mention-empty">{c.replyMentionEmpty}</span>
            ) : mentionNames.map((name) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                className="dv-reply-mention"
                onClick={() => {
                  store.appendReplyMention(name);
                  setMentionOpen(false);
                }}
              >
                @{name}
              </button>
            ))}
          </div>
        ) : null}
        <div className="dv-reply-row">
          <button
            type="button"
            className={`dv-reply-at${mentionOpen ? ' is-open' : ''}`}
            aria-label={c.replyMentionAria}
            title={c.replyMentionAria}
            aria-haspopup="menu"
            aria-expanded={mentionOpen}
            onClick={() => setMentionOpen((open) => !open)}
          >
            <Icon name="at" size={14} />
          </button>
          <input
            ref={replyInputRef}
            className="dv-reply-input"
            value={reply.draft}
            onChange={(event) => store.setReplyDraft(event.target.value)}
            placeholder={!state.account.user
              ? c.replyNeedLogin
              : (state.danmaku.status === 'connected' ? c.replyPlaceholder : c.replyNeedDanmaku)}
            aria-label={c.replyInputAria}
            autoComplete="off"
            enterKeyHint="send"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent?.isComposing) {
                event.preventDefault();
                if (!reply.sending) void store.sendReply();
              }
            }}
          />
          <button
            type="button"
            className="dv-reply-send"
            aria-label={c.replySend}
            title={c.replySend}
            disabled={reply.sending || !reply.draft.trim()}
            onClick={() => void store.sendReply()}
          >
            {reply.sending ? <span className="dv-spinner" /> : <Icon name="arrowUp" size={14} />}
          </button>
        </div>
      </div>
      {notice ? <div className="dv-dm-notice" role="status">{notice}</div> : null}
      <div className="dv-dm-footer">
        <span>{footerLeft}</span>
        <span>{footerRight}</span>
      </div>
    </section>
  );
}

function ReplyFlowView({ flow, c }) {
  const running = flow.status === 'running';
  const failed = flow.status === 'error';
  const modelDetail = [flow.provider, flow.model].filter(Boolean).join(' · ');
  let statusNode = (
    <>
      <span className="dv-check-mini"><Icon name="check" size={9} /></span>
      <span>{c.replyFlowDone}</span>
    </>
  );
  if (running) {
    statusNode = (
      <>
        <span className="dv-spinner" />
        <span>{c.replyFlowRunning}</span>
      </>
    );
  } else if (failed) {
    statusNode = <span>{c.replyFlowFailed}</span>;
  }
  return (
    <div className="dv-turn dv-reply-flow" data-status={flow.status}>
      <div className="dv-user-msg dv-reply-flow-question">
        <span className="dv-reply-flow-who">{flow.userName || c.replyFlowViewer}</span>
        <span className="dv-reply-flow-text">{flow.question}</span>
      </div>
      <div className="dv-process">
        <div className="dv-proc-row">
          <span className="dv-proc-lead"><Icon name="sparkles" size={14} /></span>
          <span className="dv-proc-title">{c.replyFlowBadge}</span>
          {modelDetail ? <span className="dv-proc-detail" title={modelDetail}>{modelDetail}</span> : null}
          <span className={`dv-proc-status${failed ? ' is-error' : ''}`}>{statusNode}</span>
        </div>
      </div>
      {flow.answer ? <div className="dv-assistant dv-reply-flow-answer">{flow.answer}</div> : null}
      {failed ? (
        <div className="dv-analysis-error" role="alert">{flow.error || c.replySuggestFailed}</div>
      ) : null}
      {flow.sendError ? (
        <div className="dv-analysis-error" role="alert">{flow.sendError}</div>
      ) : null}
      {flow.answer ? (
        <>
          {!failed && !running ? (
            <div className="dv-analysis-note">{flow.sent ? c.replyFlowSent : c.replyFlowFilled}</div>
          ) : null}
          <div className="dv-msg-actions">
            <CopyButton text={flow.answer} c={c} />
          </div>
        </>
      ) : null}
    </div>
  );
}

function AccountModal({ store, state, c, onClose }) {
  const { useEffect, useState } = React;
  // The QR flow is kept in the code but its entry is hidden. The default
  // login path is the dedicated browser window that saves the full cookie jar.
  const SHOW_QR_LOGIN = false;
  const account = state.account;
  const qr = account.qr;
  const browser = account.browserLogin || { status: 'idle', error: '', openedAt: 0 };
  const browserBusy = browser.status === 'opening' || browser.status === 'waiting' || browser.status === 'confirming';
  const user = account.user;
  const loggedIn = account.status === 'loggedIn' && Boolean(user);
  const [smsCode, setSmsCode] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    if (qr?.state !== 'mfa') setSmsCode('');
  }, [qr?.state]);

  const sendSms = async () => {
    if (smsBusy) return;
    setSmsBusy(true);
    try {
      await store.sendQrSms();
    } finally {
      setSmsBusy(false);
    }
  };

  const verifySms = async () => {
    if (verifyBusy || !smsCode.trim()) return;
    setVerifyBusy(true);
    try {
      await store.verifyQrSms(smsCode.trim());
    } finally {
      setVerifyBusy(false);
    }
  };

  const logout = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await store.logoutAccount();
    } finally {
      setLogoutBusy(false);
    }
  };

  let qrLabel = '';
  if (qr) {
    if (qr.state === 'loading') qrLabel = c.accountQrLoading;
    else if (qr.state === 'waiting' || qr.state === 'new') qrLabel = c.accountQrWaiting;
    else if (qr.state === 'scanned') qrLabel = c.accountQrScanned;
    else if (qr.state === 'confirmed') qrLabel = c.accountQrConfirmed;
    else if (qr.state === 'expired') qrLabel = c.accountQrExpired;
    else if (qr.state === 'mfa') qrLabel = c.accountQrMfa;
    else qrLabel = c.accountQrError;
  }
  const qrError = qr?.error || (qr?.state === 'error' ? c.accountQrError : '');

  return (
    <div className="dv-sheet-layer">
      <div className="dv-sheet-scrim" onClick={onClose} />
      <div className="dv-sheet-modal dv-account-modal" role="dialog" aria-modal="true" aria-label={c.accountTitle}>
        <div className="dv-sheet-head">
          <span className="dv-sheet-title">{c.accountTitle}</span>
          <button
            type="button"
            className="dv-sheet-close"
            aria-label={c.close}
            title={c.close}
            onClick={onClose}
          >
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="dv-sheet-scroll">
          {account.error ? <div className="dv-account-error">{account.error}</div> : null}
          {loggedIn ? (
            <>
              <div className="dv-account-profile">
                {user.avatar ? (
                  <img className="dv-account-avatar" src={user.avatar} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span className="dv-account-avatar dv-account-avatar-fallback"><Icon name="user" size={20} /></span>
                )}
                <div className="dv-account-profile-main">
                  <div className="dv-account-name">{user.nickname || c.accountLoggedIn}</div>
                  <div className="dv-account-uid">{c.accountUserId} {user.uid}</div>
                </div>
                <button
                  type="button"
                  className="dv-btn subtle"
                  disabled={logoutBusy}
                  onClick={logout}
                >
                  {logoutBusy ? <span className="dv-spinner" /> : c.accountLogout}
                </button>
              </div>

              <div className="dv-account-section">
                <div className="dv-account-section-head">
                  <span>{c.accountFollowingLive}</span>
                  <button
                    type="button"
                    className="dv-account-refresh"
                    disabled={account.followingStatus === 'loading'}
                    onClick={() => void store.refreshFollowing()}
                  >
                    {account.followingStatus === 'loading'
                      ? <span className="dv-spinner" />
                      : <Icon name="refresh" size={13} />}
                    {c.accountFollowingRefresh}
                  </button>
                </div>
                {account.followingError ? <div className="dv-account-error">{account.followingError}</div> : null}
                {account.followingStatus === 'loading' && account.followingLive.length === 0 ? (
                  <div className="dv-account-empty">{c.accountFollowingLoading}</div>
                ) : account.followingLive.length === 0 ? (
                  <div className="dv-account-empty">{c.accountFollowingEmpty}</div>
                ) : (
                  <div className="dv-account-live-list">
                    {account.followingLive.map((room) => {
                      const meta = {
                        roomId: room.roomId,
                        title: room.title || '',
                        nickname: room.nickname || '',
                        owner: {
                          uid: room.uid || '',
                          secUid: room.secUid || '',
                          nickname: room.nickname || '',
                          avatar: room.avatar || '',
                        },
                      };
                      return (
                        <button
                          key={room.roomId}
                          type="button"
                          className="dv-account-live"
                          title={`${c.accountFollowingOpen} · ${room.title || room.roomId}`}
                          onClick={() => {
                            store.openRoom(room.roomId, meta);
                            onClose();
                          }}
                        >
                          {room.avatar ? (
                            <img className="dv-account-live-avatar" src={room.avatar} alt="" referrerPolicy="no-referrer" />
                          ) : (
                            <span className="dv-account-live-avatar dv-account-avatar-fallback">
                              {(room.nickname || room.title || '?').slice(0, 1)}
                            </span>
                          )}
                          <span className="dv-account-live-main">
                            <span className="dv-account-live-name">{room.nickname || room.title || `${c.roomIdFallback} ${room.roomId}`}</span>
                            <span className="dv-account-live-title">{room.title || room.roomId}</span>
                          </span>
                          <span className="dv-pill"><span className="dv-dot rose" />{c.live}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="dv-account-section">
                <div className="dv-account-section-head">
                  <span>{c.accountFollowingUsers} · {account.followingUsers.length}</span>
                </div>
                {account.followingUsers.length === 0 ? (
                  <div className="dv-account-empty">{c.accountFollowingNoUsers}</div>
                ) : (
                  <div className="dv-account-user-list">
                    {account.followingUsers.map((item) => (
                      <span key={item.secUid || item.uid} className="dv-account-user" title={item.nickname || item.uniqueId || item.uid}>
                        {item.avatar ? (
                          <img className="dv-account-user-avatar" src={item.avatar} alt="" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="dv-account-user-avatar dv-account-avatar-fallback">
                            {(item.nickname || '?').slice(0, 1)}
                          </span>
                        )}
                        <span className="dv-account-user-name">{item.nickname || item.uniqueId || item.uid}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="dv-account-intro">{c.accountIntro}</p>
              <p className="dv-account-risk"><Icon name="think" size={14} />{c.accountRisk}</p>
              {account.status === 'loading' ? (
                <div className="dv-account-empty"><span className="dv-spinner" /> {c.accountChecking}</div>
              ) : SHOW_QR_LOGIN ? (
                !qr ? (
                <button
                  type="button"
                  className="dv-btn primary dv-account-login"
                  onClick={() => void store.startQrLogin()}
                >
                  <Icon name="qrcode" size={16} />
                  {c.accountLogin}
                </button>
                ) : (
                <div className="dv-account-qr-wrap">
                  {qr.dataUrl ? (
                    <img className="dv-account-qr" src={qr.dataUrl} alt={c.accountLogin} />
                  ) : (
                    <div className="dv-account-qr-loading"><span className="dv-spinner" /></div>
                  )}
                  <div className="dv-account-qr-label">{qrLabel}</div>
                  {qrError ? <div className="dv-account-error">{qrError}</div> : null}
                  {qr.state === 'mfa' ? (
                    <div className="dv-account-mfa">
                      <input
                        className="dv-input dv-account-sms-input"
                        value={smsCode}
                        onChange={(event) => setSmsCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder={c.accountSmsPlaceholder}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                      />
                      <div className="dv-account-mfa-actions">
                        <button
                          type="button"
                          className="dv-btn subtle"
                          disabled={smsBusy}
                          onClick={sendSms}
                        >
                          {smsBusy ? <span className="dv-spinner" /> : c.accountSmsSend}
                        </button>
                        <button
                          type="button"
                          className="dv-btn primary"
                          disabled={verifyBusy || !smsCode.trim()}
                          onClick={verifySms}
                        >
                          {verifyBusy ? <span className="dv-spinner" /> : c.accountSmsVerify}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {qr.state !== 'loading' ? (
                    <button
                      type="button"
                      className="dv-btn subtle"
                      onClick={() => void store.startQrLogin()}
                    >
                      <Icon name="refresh" size={13} />
                      {c.accountRefreshQr}
                    </button>
                  ) : null}
                </div>
                )
              ) : (
                <div className="dv-account-browser-wrap">
                  {browserBusy ? (
                    <>
                      <div className="dv-account-qr-loading"><span className="dv-spinner" /></div>
                      <div className="dv-account-qr-label">
                        {browser.status === 'opening' ? c.accountBrowserOpening : c.accountBrowserWaiting}
                      </div>
                      {browser.error ? <div className="dv-account-error">{browser.error}</div> : null}
                      <button
                        type="button"
                        className="dv-btn subtle"
                        onClick={() => void store.cancelBrowserLogin()}
                      >
                        {c.accountBrowserCancel}
                      </button>
                    </>
                  ) : (
                    <>
                      {browser.status === 'closed' ? <div className="dv-account-error">{c.accountBrowserClosed}</div> : null}
                      {browser.status === 'error' && browser.error ? <div className="dv-account-error">{browser.error}</div> : null}
                      <button
                        type="button"
                        className="dv-btn primary dv-account-login"
                        onClick={() => void store.startBrowserLogin()}
                      >
                        <Icon name="external" size={16} />
                        {c.accountBrowserLogin}
                      </button>
                      <p className="dv-account-browser-hint">{c.accountBrowserHint}</p>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Topbar({
  store,
  state,
  c,
  showHome,
  roomMenuOpen,
  setRoomMenuOpen,
  roomMenuRef,
  onOpenSettings,
  onOpenDiscovery,
  onOpenAccount,
}) {
  const request = state.playback.request;
  const status = state.playback.status;
  const surface = state.playback.surface;
  const activeRoom = state.rooms.find((room) => room.roomId === state.activeRoomId) || null;
  const activeFavorite = Boolean(activeRoom && activeRoom.favorite);
  const owner = state.roomData?.owner || activeRoom?.owner || null;
  const following = Boolean(owner?.secUid && store.isFollowing(owner.secUid));
  const selectorTitle = state.roomData?.nickname
    || activeRoom?.nickname
    || state.roomData?.title
    || activeRoom?.title
    || (state.activeRoomId ? `${c.roomIdFallback} ${state.activeRoomId}` : c.pickRoom);

  let pill = null;
  if (request) {
    if (surface === 'audio') {
      pill = <span className="dv-pill blue"><Icon name="volume" size={12} />{c.audioOnly}</span>;
    } else if (status === 'playing' || status === 'buffering') {
      pill = <span className="dv-pill"><span className="dv-dot rose" />{c.live}</span>;
    } else if (status === 'loading') {
      pill = <span className="dv-pill gray"><span className="dv-dot blue" />{c.connecting}</span>;
    } else {
      pill = <span className="dv-pill gray"><span className="dv-dot" />{c.offline}</span>;
    }
  } else if (state.activeRoomId) {
    pill = <span className="dv-pill gray"><span className="dv-dot" />{c.offline}</span>;
  }

  const selectRoom = (roomId) => {
    setRoomMenuOpen(false);
    store.openRoom(roomId);
  };

  return (
    <header className="dv-topbar">
      <div className="dv-topbar-left">
        <span className="dv-brand"><Icon name="live" size={17} />{c.brand}</span>
        <span className="dv-topbar-sep">/</span>
        <span className="dv-topbar-sub">{c.workspaceName}</span>
        {pill}
        {showHome ? (
          <button
            type="button"
            className="dv-topbar-home"
            aria-label={c.backToWorkspaceAria}
            title={c.backToWorkspaceAria}
            onClick={() => store.returnToWorkspace()}
          >
            <Icon name="chevronLeft" size={13} />
            {c.backToWorkspace}
          </button>
        ) : null}
      </div>
      <div className="dv-topbar-right" ref={roomMenuRef}>
        {state.rooms.length > 0 || state.activeRoomId ? (
          <button
            type="button"
            className="dv-room-select"
            aria-label={c.roomSelectorAria}
            aria-haspopup="menu"
            aria-expanded={roomMenuOpen}
            title={c.roomSwitchAria}
            onClick={() => setRoomMenuOpen((open) => !open)}
          >
            <b>{selectorTitle}</b>
            {state.activeRoomId ? <span className="dv-rid">{state.activeRoomId}</span> : null}
            <Icon name="chevronDown" size={13} />
          </button>
        ) : null}
        {state.activeRoomId ? (
          <button
            type="button"
            className={`dv-icon-box dv-icon-fav${activeFavorite ? ' is-fav' : ''}`}
            aria-label={activeFavorite ? c.favoriteRemove : c.favoriteAdd}
            title={activeFavorite ? c.favoriteRemove : c.favoriteAdd}
            aria-pressed={activeFavorite}
            onClick={() => store.toggleFavorite(state.activeRoomId)}
          >
            <Icon name={activeFavorite ? 'starFilled' : 'star'} size={16} />
          </button>
        ) : null}
        {state.activeRoomId && owner?.secUid ? (
          <button
            type="button"
            className={`dv-icon-box dv-follow-btn${following ? ' is-following' : ''}`}
            aria-label={following ? c.followRemove : c.followAdd}
            title={following ? c.followRemove : c.followAdd}
            aria-pressed={following}
            disabled={state.account.followBusy}
            onClick={() => {
              if (!state.account.user) onOpenAccount();
              else void store.toggleFollow(state.activeRoomId);
            }}
          >
            {state.account.followBusy
              ? <span className="dv-spinner" />
              : <Icon name={following ? 'check' : 'plus'} size={16} />}
          </button>
        ) : null}
        <button
          type="button"
          className="dv-icon-box"
          aria-label={c.discoverTitle}
          title={c.discoverTitle}
          onClick={onOpenDiscovery}
        >
          <Icon name="search" size={16} />
        </button>
        {state.rightSidebarAvailable ? (
          <button
            type="button"
            className={`dv-icon-box${state.sidebarVisible ? ' is-active' : ''}`}
            aria-label={c.openInSidebar}
            title={c.openInSidebar}
            onClick={() => store.openRightSidebar()}
          >
            <Icon name="sidebarRight" size={16} />
          </button>
        ) : null}
        <button
          type="button"
          className={`dv-icon-box dv-account-btn${state.account.user ? ' is-logged-in' : ''}`}
          aria-label={c.accountAria}
          title={state.account.user ? `${c.accountTitle} · ${state.account.user.nickname || ''}` : c.accountTitle}
          onClick={onOpenAccount}
        >
          {state.account.user?.avatar
            ? <img className="dv-account-thumb" src={state.account.user.avatar} alt="" referrerPolicy="no-referrer" />
            : <Icon name="user" size={16} />}
          {state.account.user ? <span className="dv-account-online" /> : null}
        </button>
        <button
          type="button"
          className="dv-icon-box"
          aria-label={c.settingsWorkspaceGear}
          title={c.settingsWorkspaceGear}
          onClick={onOpenSettings}
        >
          <Icon name="gear" size={16} />
        </button>
        {roomMenuOpen ? (
          <div className="dv-room-menu" role="menu" aria-label={c.savedRoomsTitle}>
            <div className="dv-room-menu-title">{state.rooms.length > 0 ? c.savedRoomsTitle : c.bucketEmpty}</div>
            {state.rooms.map((room) => {
              const active = room.roomId === state.activeRoomId;
              const title = roomTitle(room, c);
              const liveTitle = typeof room.title === 'string' ? room.title.trim() : '';
              const detail = [liveTitle && liveTitle !== title ? liveTitle : '', room.roomId].filter(Boolean).join(' · ');
              const favorite = Boolean(room.favorite);
              const statusInfo = roomStatusInfo(room.roomId, state, c);
              return (
                <div key={room.roomId} className="dv-room-menu-row" role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`dv-room-menu-item${active ? ' is-active' : ''}`}
                    onClick={() => selectRoom(room.roomId)}
                  >
                    <span
                      className={`dv-dot${statusInfo.online ? ' rose' : ''}`}
                      title={statusInfo.label}
                    />
                    <span className="dv-rm-main">
                      <span className="dv-rm-title">{title}</span>
                      <span className="dv-rm-id">{detail}</span>
                    </span>
                    {active ? <Icon name="check" size={13} /> : null}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={favorite}
                    aria-label={favorite ? c.favoriteRemove : c.favoriteAdd}
                    title={favorite ? c.favoriteRemove : c.favoriteAdd}
                    className={`dv-room-menu-star${favorite ? ' is-fav' : ''}`}
                    onClick={() => store.toggleFavorite(room.roomId)}
                  >
                    <Icon name={favorite ? 'starFilled' : 'star'} size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function DyLivingWorkspace({ store }) {
  const { useState, useEffect, useRef } = React;
  const state = useStoreState(store);
  const c = getCopy(state.lang);
  const p = c.process;
  const [input, setInput] = useState('');
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const roomMenuRef = useRef(null);
  const inputRef = useRef(null);
  const transcriptRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const lastAnalysisStartRef = useRef(0);

  useEffect(() => {
    store.setWorkspaceMounted(true);
    store.initAccount();
    return () => store.setWorkspaceMounted(false);
  }, [store]);

  useEffect(() => {
    const scroll = transcriptRef.current;
    if (!scroll) return;
    const startedAt = state.analysis?.startedAt || 0;
    if (startedAt && startedAt !== lastAnalysisStartRef.current) {
      lastAnalysisStartRef.current = startedAt;
      stickToBottomRef.current = true;
    }
    if (stickToBottomRef.current) scroll.scrollTop = scroll.scrollHeight;
  }, [state.turns, state.replyFlows, state.analysis?.answer, state.analysis?.status, state.analysis?.startedAt]);

  const handleTranscriptScroll = () => {
    const scroll = transcriptRef.current;
    if (!scroll) return;
    stickToBottomRef.current = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 64;
  };

  useEffect(() => {
    if (!roomMenuOpen && !settingsOpen && !discoveryOpen && !accountOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (accountOpen) closeAccount();
      else if (discoveryOpen) setDiscoveryOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
      else setRoomMenuOpen(false);
    };
    const onPointerDown = (event) => {
      if (roomMenuOpen && roomMenuRef.current && !roomMenuRef.current.contains(event.target)) {
        setRoomMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [roomMenuOpen, settingsOpen, discoveryOpen, accountOpen]);

  const request = state.playback.request;
  const playback = state.playback;
  const surface = playback.surface;
  const isAudio = Boolean(request) && surface === 'audio';
  const connecting = state.turns.some((turn) => turn.status === 'running' && turn.kind === 'connect');
  const connectFailed = !request && Boolean(state.activeRoomId) && state.turns.some((turn) => (
    turn.kind === 'connect' && turn.status === 'done' && turn.replyTone === 'error'
  ));
  const showEmpty = state.turns.length === 0 && !state.activeRoomId && !request;
  const stageWidth = Math.max(436, state.prefs.playerSize.width + 42);
  const running = Boolean(request) && ['loading', 'playing', 'buffering'].includes(playback.status);
  const now = useTick(running, 500);
  const focusComposer = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView?.({ block: 'nearest' });
  };
  const openSettings = () => {
    setRoomMenuOpen(false);
    setDiscoveryOpen(false);
    setAccountOpen(false);
    setSettingsOpen(true);
  };
  const closeSettings = () => setSettingsOpen(false);
  const openDiscovery = () => {
    setRoomMenuOpen(false);
    setSettingsOpen(false);
    setAccountOpen(false);
    setDiscoveryOpen(true);
  };
  const closeDiscovery = () => setDiscoveryOpen(false);
  const openAccount = () => {
    setRoomMenuOpen(false);
    setSettingsOpen(false);
    setDiscoveryOpen(false);
    setAccountOpen(true);
  };
  const closeAccount = () => {
    store.cancelQrLogin();
    const browserStatus = state.account.browserLogin?.status;
    if (browserStatus === 'opening' || browserStatus === 'waiting' || browserStatus === 'confirming') {
      void store.cancelBrowserLogin();
    }
    setAccountOpen(false);
  };

  const runningLabel = playback.status === 'loading'
    ? p.runningConnecting
    : (surface === 'audio' ? p.runningListening : p.runningWatching);
  const stageDot = !request ? '' : (playback.status === 'playing' || playback.status === 'buffering' ? 'rose' : (playback.status === 'loading' ? 'blue' : ''));

  return (
    <div className="dv-root" style={{ '--dv-stage-w': `${stageWidth}px` }}>
      <PluginStyles />
      <Topbar
        store={store}
        state={state}
        c={c}
        showHome={!showEmpty}
        roomMenuOpen={roomMenuOpen}
        setRoomMenuOpen={setRoomMenuOpen}
        roomMenuRef={roomMenuRef}
        onOpenSettings={openSettings}
        onOpenDiscovery={openDiscovery}
        onOpenAccount={openAccount}
      />

      {showEmpty ? (
        <div className="dv-empty">
          <div className="dv-empty-inner">
            <div className="dv-hero-mark"><Icon name="live" size={31} /></div>
            <h1 className="dv-hero-title">{c.emptyTitle}</h1>
            <p className="dv-hero-sub">{c.emptySub1}<br />{c.emptySub2}</p>
            <div className="dv-hero-composer">
              <ComposerForm
                store={store}
                c={c}
                value={input}
                setValue={setInput}
                inputRef={inputRef}
                autoFocus
              />
            </div>
            <div className="dv-hero-hint">{c.emptyHint}</div>
            <div className="dv-hero-features">
              {c.features.map((feature) => (
                <span key={feature} className="dv-hf"><Icon name="check" size={12} />{feature}</span>
              ))}
            </div>
            <FavoritesBar store={store} state={state} c={c} />
            <div className="dv-discovery-hero">
              <DiscoveryPanel store={store} state={state} c={c} />
            </div>
          </div>
        </div>
      ) : (
        <div className="dv-body">
          <section className="dv-transcript-col" aria-label={c.workspaceName}>
            <div className="dv-transcript-scroll" ref={transcriptRef} onScroll={handleTranscriptScroll}>
              <div className="dv-thread">
                {state.turns.map((turn, index) => (
                  <React.Fragment key={turn.id}>
                    <TurnView turn={turn} store={store} c={c} />
                    {index < state.turns.length - 1 ? <div className="dv-turn-gap" /> : null}
                  </React.Fragment>
                ))}
                {state.replyFlows.map((flow, index) => (
                  <React.Fragment key={flow.id}>
                    {state.turns.length > 0 || index > 0 ? <div className="dv-turn-gap" /> : null}
                    <ReplyFlowView flow={flow} c={c} />
                  </React.Fragment>
                ))}
                {state.analysis ? <AnalysisTurn store={store} state={state} c={c} /> : null}
                {running && state.sessionStartedAt ? (
                  <div className="dv-running-wrap">
                    <div className="dv-running-divider" />
                    <div className="dv-running-row" role="status" aria-live="off">
                      <Whale size={15} />
                      <span>{p.runningTime(runningLabel, formatElapsed(state.sessionStartedAt, now))}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="dv-composer-dock">
              <FavoritesBar store={store} state={state} c={c} />
              <div className="dv-rooms-bar">
                <span className="dv-rooms-label">
                  {c.roomsLabel}
                  <span className="dv-rooms-count">{state.rooms.length}</span>
                </span>
                <div className="dv-rooms-scroll">
                  {state.rooms.map((room) => {
                    const active = room.roomId === state.activeRoomId;
                    const title = roomTitle(room, c);
                    const liveTitle = typeof room.title === 'string' ? room.title.trim() : '';
                    const tip = [title, liveTitle && liveTitle !== title ? liveTitle : '', room.roomId].filter(Boolean).join(' · ');
                    return (
                      <span
                        key={room.roomId}
                        className={`dv-chip${active ? ' is-active' : ''}`}
                        role="button"
                        tabIndex={0}
                        title={tip}
                        onClick={() => store.openRoom(room.roomId)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            store.openRoom(room.roomId);
                          }
                        }}
                      >
                        {active ? <span className="dv-dot rose" /> : null}
                        <span>{title}</span>
                        <button
                          type="button"
                          className="dv-chip-remove"
                          aria-label={active ? `${c.closeLiveAria} ${title}` : `${c.removeRoomAria} ${title}`}
                          title={active ? c.closeLiveAria : c.removeRoomAria}
                          onClick={(event) => {
                            event.stopPropagation();
                            // The close button on the active chip stops the live
                            // stream only. Removing a saved room (and its
                            // favorite) is an explicit destructive action owned
                            // by the settings trash button.
                            if (active) store.stopPlayback();
                            else store.removeSavedRoom(room.roomId);
                          }}
                        >
                          <Icon name="close" size={10} />
                        </button>
                      </span>
                    );
                  })}
                  <button type="button" className="dv-chip is-add" onClick={focusComposer}>
                    <Icon name="plus" size={12} />
                    {c.addRoom}
                  </button>
                </div>
              </div>
              <ComposerForm
                store={store}
                c={c}
                value={input}
                setValue={setInput}
                inputRef={inputRef}
              />
              <div className="dv-composer-hint">{c.composerHint}</div>
            </div>
          </section>

          <aside className={`dv-stage${isAudio ? ' is-audio' : ''}`} aria-label={c.stageTitle}>
            <div className="dv-stage-head">
              <span className="dv-stage-title">
                <span className={`dv-dot${stageDot ? ` ${stageDot}` : ''}`} />
                {c.stageTitle}
              </span>
              <span className="dv-stage-meta">
                {request ? (
                  isAudio ? (
                    <span className="dv-tag">{c.stageAudio}</span>
                  ) : !playback.pictureOn ? (
                    <span className="dv-tag">{c.stagePictureOff}</span>
                  ) : (
                    <>
                      <span className="dv-tag">{protocolLabel(request.protocol)}</span>
                      <span>·</span>
                      <span>{c.lowLatency}</span>
                    </>
                  )
                ) : null}
              </span>
            </div>

            {request && !isAudio ? (
              <div className="dv-player-area">
                <div
                  id="dv-player-anchor"
                  className="dv-player-anchor"
                  style={{
                    width: `${state.prefs.playerSize.width}px`,
                    height: `${state.prefs.playerSize.height}px`,
                  }}
                />
                <div className="dv-player-foot">
                  <span><Icon name="grip" size={12} /> {c.resizeHint}</span>
                  <span>{c.sizeRemembered}</span>
                </div>
              </div>
            ) : null}

            {request ? (
              <DanmakuPanel store={store} state={state} c={c} />
            ) : (
              <div className="dv-stage-placeholder">
                <span className="dv-ph-icon">
                  {connecting ? <span className="dv-spinner" /> : <Icon name={connectFailed ? 'screenOff' : 'live'} size={22} />}
                </span>
                <span className="dv-ph-title">
                  {connecting ? c.stageConnecting : (connectFailed ? c.mediaErrorTitle : c.stageIdle)}
                </span>
                <span className="dv-ph-sub">
                  {connecting ? c.mediaLoadingSub : (connectFailed ? c.mediaErrorSub : c.stageIdleSub)}
                </span>
                {connectFailed ? (
                  <button type="button" className="dv-dm-retry" onClick={() => store.retryActive()}>{c.mediaRetry}</button>
                ) : null}
              </div>
            )}
          </aside>
        </div>
      )}

      {settingsOpen ? (
        <div className="dv-sheet-layer">
          <div className="dv-sheet-scrim" onClick={closeSettings} />
          <div className="dv-sheet-modal" role="dialog" aria-modal="true" aria-label={c.settingsSheetTitle}>
            <div className="dv-sheet-head">
              <span className="dv-sheet-title">{c.settingsSheetTitle}</span>
              <button
                type="button"
                className="dv-sheet-close"
                aria-label={c.close}
                title={c.close}
                onClick={closeSettings}
              >
                <Icon name="close" size={17} />
              </button>
            </div>
            <div className="dv-sheet-scroll">
              <SettingsContent store={store} variant="sheet" onClose={closeSettings} />
            </div>
          </div>
        </div>
      ) : null}

      {discoveryOpen ? (
        <div className="dv-sheet-layer">
          <div className="dv-sheet-scrim" onClick={closeDiscovery} />
          <div className="dv-sheet-modal dv-discover-modal" role="dialog" aria-modal="true" aria-label={c.discoverTitle}>
            <div className="dv-sheet-head">
              <span className="dv-sheet-title">{c.discoverTitle}</span>
              <button
                type="button"
                className="dv-sheet-close"
                aria-label={c.close}
                title={c.close}
                onClick={closeDiscovery}
              >
                <Icon name="close" size={17} />
              </button>
            </div>
            <div className="dv-sheet-scroll">
              <DiscoveryPanel store={store} state={state} c={c} onPicked={closeDiscovery} />
            </div>
          </div>
        </div>
      ) : null}

      {accountOpen ? (
        <AccountModal store={store} state={state} c={c} onClose={closeAccount} />
      ) : null}
    </div>
  );
}
