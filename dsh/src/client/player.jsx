import flvjs from 'flv.js';
import Hls from 'hls.js';
import { React } from './react.js';
import { Icon } from './icons.jsx';
import { getCopy, qualityShort } from './copy.js';
import { clampSize } from './helpers.js';
import { PluginStyles, useStoreState } from './common.jsx';

function limitForWindow(width, height) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1600;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 1000;
  const maxW = Math.min(820, Math.max(320, vw - 400));
  const maxH = Math.min(760, Math.max(220, vh - 140));
  return clampSize(Math.min(width, maxW), Math.min(height, maxH));
}

/**
 * Persistent player host mounted in shell.overlay. Video always stays in the
 * same tree position; "audio only" just moves the layer off-screen so audio
 * never gets interrupted by a remount.
 */
export function PlayerHost({ store }) {
  const { useState, useEffect, useLayoutEffect, useRef } = React;
  const state = useStoreState(store);
  const c = getCopy(state.lang);
  const playback = state.playback;
  const request = playback.request;
  const surface = playback.surface;
  const loadId = request?.loadId;
  const mediaUrl = request?.url;
  const protocol = request?.protocol;
  const videoRef = useRef(null);
  const qualityWrapRef = useRef(null);
  const keyCommitTimer = useRef(null);
  const pointerCleanupRef = useRef(null);
  const [rect, setRect] = useState(null);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const isAudio = surface === 'audio';
  const dockActive = Boolean(request) && !isAudio;
  const compact = dockActive && !state.workspaceMounted && state.sidebarVisible;

  // Follow the workspace's player anchor on every frame so DSH sidebar/rightbar
  // changes keep the overlay pinned to the reserved box.
  useLayoutEffect(() => {
    if (!dockActive) {
      setRect(null);
      return undefined;
    }
    let raf = 0;
    let lastKey = '';
    const tick = () => {
      if (typeof document !== 'undefined') {
        const anchorId = state.workspaceMounted
          ? 'dv-player-anchor'
          : (state.sidebarVisible ? 'dv-sidebar-player-anchor' : '');
        const anchor = anchorId ? document.getElementById(anchorId) : null;
        if (anchor) {
          const box = anchor.getBoundingClientRect();
          const key = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)}`;
          if (key !== lastKey) {
            lastKey = key;
            setRect({ left: box.left, top: box.top, width: box.width, height: box.height });
          }
        } else if (lastKey !== '') {
          lastKey = '';
          setRect(null);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    dockActive,
    loadId,
    surface,
    state.workspaceMounted,
    state.sidebarVisible,
    state.prefs.playerSize.width,
    state.prefs.playerSize.height,
  ]);

  // Close transient menus when switching surface or room.
  useEffect(() => {
    setQualityOpen(false);
  }, [surface, loadId]);

  useEffect(() => {
    if (!qualityOpen) return undefined;
    const closeOnOutside = (event) => {
      if (qualityWrapRef.current && !qualityWrapRef.current.contains(event.target)) setQualityOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside, true);
    return () => document.removeEventListener('pointerdown', closeOnOutside, true);
  }, [qualityOpen]);

  // Load / destroy the live engine only when the source request changes.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !request) return undefined;
    const current = request;
    let destroyed = false;
    let flv = null;
    let hls = null;
    let canPlayHandler = null;
    let hasPlayed = false;

    const reportError = (message) => {
      if (destroyed) return;
      const snapshot = store.getState();
      if (snapshot.playback.request?.loadId !== current.loadId) return;
      store.playerError(current.loadId, message || getCopy(snapshot.lang).mediaErrorTitle);
    };

    const onPlaying = () => {
      hasPlayed = true;
      if (!destroyed) store.playerPlaying(current.loadId);
    };
    const onWaiting = () => {
      if (!destroyed && hasPlayed) store.playerBuffering(current.loadId);
    };
    const onError = () => {
      if (destroyed) return;
      if (video.error) reportError(video.error.message || c.mediaErrorTitle);
    };
    const onEnded = () => {
      if (!destroyed) store.playerEnded(current.loadId);
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', onError);
    video.addEventListener('ended', onEnded);
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      /* ignore */
    }
    try {
      video.muted = store.getState().playback.muted;
    } catch {
      /* ignore */
    }

    const tryPlay = async () => {
      if (destroyed) return;
      try {
        await video.play();
      } catch (error) {
        if (destroyed) return;
        if (error?.name === 'NotAllowedError') {
          try {
            video.muted = true;
            store.reportAutoplayMuted(current.loadId);
            await video.play();
          } catch (second) {
            if (!destroyed && second?.name !== 'AbortError') {
              /* Some browsers still block playback until a user gesture. */
            }
          }
        }
      }
    };

    if (current.protocol === 'flv') {
      if (!flvjs.isSupported()) {
        reportError('当前环境不支持 FLV 播放');
      } else {
        try {
          flv = flvjs.createPlayer({
            type: 'flv',
            isLive: true,
            url: current.url,
            cors: true,
            hasAudio: true,
            hasVideo: true,
          }, {
            enableWorker: false,
            enableStashBuffer: true,
            stashInitialSize: 384,
            lazyLoad: false,
          });
          flv.on(flvjs.Events.ERROR, (errType, errDetail) => {
            reportError(`${errType || 'FLV'}/${errDetail || 'error'}`);
          });
          flv.attachMediaElement(video);
          flv.load();
          canPlayHandler = () => {
            if (!destroyed) void tryPlay();
          };
          video.addEventListener('canplay', canPlayHandler, { once: true });
        } catch (error) {
          reportError(error?.message || c.mediaErrorTitle);
        }
      }
    } else if (current.protocol === 'hls') {
      if (Hls.isSupported()) {
        try {
          hls = new Hls({
            enableWorker: false,
            lowLatencyMode: true,
            backBufferLength: 30,
            // Douyin's HLS live playlist keeps media-sequence at 0 and rotates
            // segment URLs on every refresh. hls.js would otherwise reject the
            // refreshed level with networkError/levelParsingError.
            ignorePlaylistParsingErrors: true,
          });
          canPlayHandler = () => {
            if (!destroyed) void tryPlay();
          };
          video.addEventListener('canplay', canPlayHandler, { once: true });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (!destroyed) void tryPlay();
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (destroyed) return;
            if (data?.fatal) reportError(`${data.type || 'HLS'}/${data.details || 'error'}`);
          });
          hls.loadSource(current.url);
          hls.attachMedia(video);
        } catch (error) {
          reportError(error?.message || c.mediaErrorTitle);
        }
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = current.url;
        void tryPlay();
      } else {
        reportError('当前环境不支持 HLS 播放');
      }
    } else {
      video.src = current.url;
      void tryPlay();
    }

    return () => {
      destroyed = true;
      if (canPlayHandler) video.removeEventListener('canplay', canPlayHandler);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onEnded);
      try {
        video.pause();
      } catch {
        /* ignore */
      }
      if (flv) {
        try { flv.unload(); } catch { /* ignore */ }
        try { flv.detachMediaElement(); } catch { /* ignore */ }
        try { flv.destroy(); } catch { /* ignore */ }
      }
      if (hls) {
        try { hls.destroy(); } catch { /* ignore */ }
      }
      try {
        video.removeAttribute('src');
        video.load();
      } catch {
        /* ignore */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadId, mediaUrl, protocol]);

  // Keep the element's muted state in step with the store (including autoplay fallback).
  useEffect(() => {
    if (videoRef.current) {
      try {
        videoRef.current.muted = playback.muted;
      } catch {
        /* ignore */
      }
    }
  }, [playback.muted, loadId]);

  useEffect(() => () => {
    if (keyCommitTimer.current) clearTimeout(keyCommitTimer.current);
    pointerCleanupRef.current?.();
    document.body?.classList?.remove('dv-resizing');
  }, []);

  if (!request) return null;

  const title = state.roomData?.title || request.title || `${c.roomIdFallback} ${request.roomId}`;
  const qualities = state.roomData?.qualities || [];
  const currentQualityId = state.roomData?.currentQualityId || request.qualityId;
  const status = playback.status;
  const error = playback.error;
  const loading = status === 'loading';
  const qualityText = qualityShort(
    qualities.find((quality) => quality.id === currentQualityId)
    || { label: request.qualityLabel || '', code: '' },
  );

  const layerStyle = !isAudio && rect
    ? { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` }
    : { left: '-9999px', top: '0px', width: '400px', height: '284px', opacity: 0, pointerEvents: 'none' };

  const startResize = (mode, event) => {
    if (event?.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (!request || isAudio) return;
    const startSize = { ...store.getState().prefs.playerSize };
    const startX = event.clientX ?? 0;
    const startY = event.clientY ?? 0;
    const onMove = (moveEvent) => {
      let width = startSize.width;
      let height = startSize.height;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (mode === 'e' || mode === 'se') width = startSize.width + dx;
      if (mode === 's' || mode === 'se') height = startSize.height + dy;
      const limited = limitForWindow(width, height);
      store.setPlayerSize(limited.width, limited.height);
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('dv-resizing');
      pointerCleanupRef.current = null;
      setDragging(false);
      store.commitResize();
    };
    document.body.classList.add('dv-resizing');
    pointerCleanupRef.current = finish;
    setDragging(true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const onGripKeyDown = (event) => {
    if (event.key === 'Home') {
      event.preventDefault();
      store.resetPlayerSize();
      return;
    }
    const step = event.shiftKey ? 40 : 16;
    let dw = 0;
    let dh = 0;
    if (event.key === 'ArrowLeft') dw = -step;
    else if (event.key === 'ArrowRight') dw = step;
    else if (event.key === 'ArrowUp') dh = -step;
    else if (event.key === 'ArrowDown') dh = step;
    else return;
    event.preventDefault();
    const size = store.getState().prefs.playerSize;
    const limited = limitForWindow(size.width + dw, size.height + dh);
    store.setPlayerSize(limited.width, limited.height);
    if (keyCommitTimer.current) clearTimeout(keyCommitTimer.current);
    keyCommitTimer.current = setTimeout(() => {
      keyCommitTimer.current = null;
      store.commitResize();
    }, 650);
  };

  const muteAria = playback.muted ? c.playerSoundOffAria : c.playerSoundOnAria;
  const pictureAria = playback.pictureOn ? c.playerPictureOnAria : c.playerPictureOffAria;
  const audioSubParts = (
    <>
      <span>{c.audioOnly}</span><span className="dv-mid">·</span><span>{request.qualityLabel}</span>
      {playback.muted || loading ? (
        <><span className="dv-mid">·</span><span>{playback.muted ? c.muted : c.audioLoading}</span></>
      ) : null}
    </>
  );

  return (
    <>
      <PluginStyles />
      <div
        className={`dv-overlay-root dv-player-layer${dragging ? ' is-dragging' : ''}${compact ? ' is-compact' : ''}`}
        style={layerStyle}
        data-anchor={compact ? 'sidebar' : 'workspace'}
        aria-hidden={isAudio || undefined}
        inert={isAudio ? '' : undefined}
      >
        <div className={`dv-player-card${playback.pictureOn ? '' : ' is-picture-off'}${compact ? ' is-compact' : ''}`}>
          <div className="dv-player-media">
            <video
              ref={videoRef}
              className={`dv-player-video${playback.pictureOn ? '' : ' is-picture-off'}`}
              playsInline
              preload="auto"
            />
            {!playback.pictureOn && status !== 'error' ? (
              <div className="dv-media-off">
                <span className="dv-off-icon"><Icon name="screenOff" size={20} /></span>
                <span className="dv-off-title">{c.mediaOffTitle}</span>
                <span className="dv-off-sub">{c.mediaOffSub}</span>
              </div>
            ) : null}
            {loading ? (
              <div className="dv-media-state">
                <span className="dv-spinner" />
                <span className="dv-ms-title">{c.mediaLoading}</span>
                <span className="dv-ms-sub">{c.mediaLoadingSub}</span>
              </div>
            ) : null}
            {status === 'error' ? (
              <div className="dv-media-state">
                <span className="dv-ms-title">{c.mediaErrorTitle}</span>
                <span className="dv-ms-sub">{error || c.mediaErrorSub}</span>
                <button type="button" className="dv-ms-btn" onClick={() => store.retryActive()}>{c.mediaRetry}</button>
              </div>
            ) : null}
            <div className="dv-player-top">
              <span className="dv-live-pill"><i />LIVE</span>
              <span className="dv-player-title">{title}</span>
              <span className="dv-player-id">{request.roomId}</span>
            </div>
            {playback.autoplayMuted && playback.muted && !isAudio ? (
              <div className="dv-autoplay-note">{c.autoplayMuted}</div>
            ) : null}
          </div>
          <div className="dv-player-controls">
            <button
              type="button"
              className={`dv-ctrl ${playback.muted ? 'is-off' : 'is-on'}`}
              onClick={() => store.toggleMute()}
              aria-label={muteAria}
              title={muteAria}
              tabIndex={isAudio ? -1 : undefined}
            >
              <Icon name={playback.muted ? 'volumeOff' : 'volume'} size={15} />
              <span className="dv-ctrl-label">{c.playerSound}</span>
            </button>
            <button
              type="button"
              className={`dv-ctrl ${playback.pictureOn ? 'is-on' : 'is-off'}`}
              onClick={() => store.togglePicture()}
              aria-label={pictureAria}
              title={pictureAria}
              tabIndex={isAudio ? -1 : undefined}
            >
              <Icon name={playback.pictureOn ? 'screen' : 'screenOff'} size={15} />
              <span className="dv-ctrl-label">{c.playerPicture}</span>
            </button>
            <button
              type="button"
              className="dv-ctrl"
              onClick={() => store.hidePlayer()}
              aria-label={c.playerHideAria}
              title={c.playerHideAria}
              tabIndex={isAudio ? -1 : undefined}
            >
              <Icon name="minimize" size={15} />
              <span className="dv-ctrl-label">{c.playerHide}</span>
            </button>
            <div className="dv-ctrl-spacer" />
            {!compact ? (
            <div className="dv-quality-wrap" ref={qualityWrapRef}>
              <button
                type="button"
                className="dv-quality-btn"
                aria-haspopup="menu"
                aria-expanded={qualityOpen}
                aria-label={c.qualityAria}
                onClick={() => setQualityOpen((open) => !open)}
                tabIndex={isAudio ? -1 : undefined}
              >
                <span className="dv-q-text">{qualityText}</span>
                <Icon name="chevronDown" size={13} />
              </button>
              {qualityOpen && !isAudio ? (
                <div className="dv-quality-menu" role="menu" aria-label={c.qualityMenuTitle}>
                  <div className="dv-qm-head">{c.qualityMenuTitle}<span>{c.qualityPreferred}</span></div>
                  {qualities.map((quality) => {
                    const available = Boolean(quality.protocols && (quality.protocols.flv || quality.protocols.hls));
                    const selected = quality.id === currentQualityId;
                    const code = quality.code ? ` ${quality.code}` : '';
                    return (
                      <button
                        key={quality.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        className={`dv-qm-item${selected ? ' is-selected' : ''}`}
                        disabled={!available}
                        onClick={() => {
                          setQualityOpen(false);
                          if (!selected) store.switchQuality(quality.id);
                        }}
                      >
                        <span>{quality.label}{quality.code ? <em>{code.trim()}</em> : null}</span>
                        {selected ? <Icon name="check" size={13} /> : (!available ? <span className="dv-qm-none">{c.qualityUnavailable}</span> : null)}
                      </button>
                    );
                  })}
                  <div className="dv-qm-sep" />
                  <div className="dv-qm-foot">{c.qualityFooter}</div>
                </div>
              ) : null}
            </div>
            ) : null}
            {!compact ? (
            <button
              type="button"
              className="dv-resize-grip"
              aria-label={c.resizeAria}
              title={c.resizeHint}
              style={{ touchAction: 'none' }}
              tabIndex={isAudio || status === 'error' ? -1 : undefined}
              onPointerDown={(event) => startResize('se', event)}
              onKeyDown={onGripKeyDown}
              onDoubleClick={() => store.resetPlayerSize()}
            >
              <Icon name="grip" size={17} />
            </button>
            ) : null}
          </div>
        </div>
        {!isAudio && !compact && status !== 'error' ? (
          <>
            <div className="dv-resize-handle e" onPointerDown={(event) => startResize('e', event)} aria-hidden="true" />
            <div className="dv-resize-handle s" onPointerDown={(event) => startResize('s', event)} aria-hidden="true" />
          </>
        ) : null}
      </div>

      {isAudio && !state.sidebarVisible ? (
        <div className="dv-overlay-root dv-audio-layer">
          <div className="dv-audio-pill" role="group" aria-label={title}>
            <div className={`dv-eq${playback.muted || loading || status === 'error' ? ' is-paused' : ''}`} aria-hidden="true">
              <span /><span /><span /><span /><span />
            </div>
            {status === 'error' ? (
              <>
                <div className="dv-audio-info">
                  <div className="dv-audio-title">{title}</div>
                  <div className="dv-audio-sub"><span>{c.mediaErrorTitle}</span></div>
                </div>
                <button type="button" className="dv-audio-show" onClick={() => store.showPlayer()} aria-label={c.playerShowAria} title={c.playerShowAria}>
                  <Icon name="image" size={14} />
                </button>
                <button type="button" className="dv-audio-show" onClick={() => store.retryActive()}>{c.mediaRetry}</button>
                <button type="button" className="dv-audio-btn" onClick={() => store.stopPlayback()} aria-label={c.playerStopAria} title={c.playerStopAria}>
                  <Icon name="close" size={16} />
                </button>
              </>
            ) : (
              <>
                <div className="dv-audio-info">
                  <div className="dv-audio-title">{title}</div>
                  <div className="dv-audio-sub">{audioSubParts}</div>
                </div>
                <button type="button" className="dv-audio-show" onClick={() => store.showPlayer()} aria-label={c.playerShowAria} title={c.playerShowAria}>
                  <Icon name="image" size={14} />
                  {c.playerShowPicture}
                </button>
                <button type="button" className="dv-audio-btn" onClick={() => store.toggleMute()} aria-label={muteAria} title={muteAria}>
                  <Icon name={playback.muted ? 'volumeOff' : 'volume'} size={16} />
                </button>
                <button type="button" className="dv-audio-btn" onClick={() => store.stopPlayback()} aria-label={c.playerStopAria} title={c.playerStopAria}>
                  <Icon name="close" size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
