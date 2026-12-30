import { React } from './react.js';
import { Icon } from './icons.jsx';
import { formatTemplate, getCopy } from './copy.js';
import { PluginStyles, useStoreState } from './common.jsx';
import { DanmakuPanel } from './workspace.jsx';
import { favoriteItems, roomStatusInfo } from './discovery.jsx';

function SidebarFavorites({ store, state, c, horizontal }) {
  const favorites = favoriteItems(state);
  if (favorites.length === 0) {
    return <div className="dv-sb-no-fav">{c.sidebarNoFavorites}</div>;
  }
  if (horizontal) {
    return (
      <div className="dv-sb-fav-strip" aria-label={c.sidebarFavorites}>
        {favorites.map((room) => {
          const info = roomStatusInfo(room.roomId, state, c, room.followed ? { online: true } : null);
          const name = room.nickname || room.title || `${c.roomIdFallback} ${room.roomId}`;
          const active = room.roomId === state.activeRoomId;
          const aria = formatTemplate(c.favoriteStatusAria, { name, status: info.label });
          return (
            <button
              key={room.roomId}
              type="button"
              className={`dv-sb-fav-chip${active ? ' is-active' : ''}`}
              title={aria}
              aria-label={aria}
              onClick={() => store.openRoom(room.roomId, room)}
            >
              <span className={`dv-fav-dot${info.online ? ' is-live' : (info.known ? ' is-off' : ' is-checking')}`} />
              <span>{name}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="dv-sb-fav-list">
      {favorites.map((room) => {
        const info = roomStatusInfo(room.roomId, state, c, room.followed ? { online: true } : null);
        const name = room.nickname || room.title || `${c.roomIdFallback} ${room.roomId}`;
        const active = room.roomId === state.activeRoomId;
        const aria = formatTemplate(c.favoriteStatusAria, { name, status: info.label });
        return (
          <button
            key={room.roomId}
            type="button"
            className={`dv-sb-fav-btn${active ? ' is-active' : ''}`}
            title={aria}
            aria-label={aria}
            onClick={() => store.openRoom(room.roomId, room)}
          >
            <span className={`dv-fav-dot${info.online ? ' is-live' : (info.known ? ' is-off' : ' is-checking')}`} />
            <span className="dv-sb-fav-main">
              <span className="dv-sb-fav-name">{name}</span>
              <span className="dv-sb-fav-id">{room.roomId}</span>
            </span>
            <span className={`dv-sb-fav-status${info.online ? ' is-live' : ''}`}>{info.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function DyLivingSidebar({ store, slotProps, openWorkspace }) {
  const { useEffect, useRef, useState } = React;
  const state = useStoreState(store);
  const c = getCopy(state.lang);
  const useTabInfo = slotProps?.useTabInfo;
  const info = typeof useTabInfo === 'function' ? useTabInfo() : null;
  const visible = info?.tab?.visible !== false;
  const [instanceId] = useState(() => `sb-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`);
  const [width, setWidth] = useState(320);
  const rootRef = useRef(null);

  useEffect(() => {
    store.reportSidebarVisible(instanceId, visible);
    return () => store.reportSidebarVisible(instanceId, false);
  }, [store, instanceId, visible]);

  useEffect(() => {
    if (visible) void store.refreshRoomStatuses();
  }, [visible, store]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return undefined;
    const measure = () => {
      const next = Math.round(element.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const request = state.playback.request;
  const playback = state.playback;
  const surface = playback.surface;
  const isAudio = Boolean(request) && surface === 'audio';
  const activeRoom = state.rooms.find((room) => room.roomId === state.activeRoomId) || null;
  const activeFavorite = Boolean(activeRoom && activeRoom.favorite);
  const title = state.roomData?.nickname
    || activeRoom?.nickname
    || state.roomData?.title
    || request?.title
    || (state.activeRoomId ? `${c.roomIdFallback} ${state.activeRoomId}` : '');
  const playerWidth = Math.max(224, Math.min(720, width - 20));
  const playerHeight = Math.round(Math.max(176, Math.min(420, playerWidth * 0.62)));

  let pill = null;
  if (request) {
    if (isAudio) {
      pill = <span className="dv-pill blue"><Icon name="volume" size={12} />{c.audioOnly}</span>;
    } else if (playback.status === 'playing' || playback.status === 'buffering') {
      pill = <span className="dv-pill"><span className="dv-dot rose" />{c.live}</span>;
    } else if (playback.status === 'loading') {
      pill = <span className="dv-pill gray"><span className="dv-dot blue" />{c.connecting}</span>;
    } else {
      pill = <span className="dv-pill gray"><span className="dv-dot" />{c.offline}</span>;
    }
  }

  return (
    <div ref={rootRef} className="dv-root dv-sb-root">
      <PluginStyles />
      <header className="dv-sb-top">
        <span className="dv-sb-brand"><Icon name="live" size={16} />{c.brand}</span>
        {pill}
        <span className="dv-sb-top-spacer" />
        {state.activeRoomId ? (
          <button
            type="button"
            className={`dv-sb-iconbtn${activeFavorite ? ' is-fav' : ''}`}
            aria-label={activeFavorite ? c.favoriteRemove : c.favoriteAdd}
            title={activeFavorite ? c.favoriteRemove : c.favoriteAdd}
            aria-pressed={activeFavorite}
            onClick={() => store.toggleFavorite(state.activeRoomId)}
          >
            <Icon name={activeFavorite ? 'starFilled' : 'star'} size={16} />
          </button>
        ) : null}
        <button
          type="button"
          className="dv-sb-open"
          aria-label={c.openWorkspace}
          title={c.openWorkspace}
          onClick={openWorkspace}
        >
          <Icon name="external" size={14} />
          {width >= 336 ? <span>{c.openWorkspace}</span> : null}
        </button>
      </header>

      <div className={`dv-sb-body${request ? ' has-stream' : ''}`}>
        {request ? (
          <>
            <div className="dv-sb-fav-row">
              <span className="dv-sb-fav-row-label">
                <Icon name="starFilled" size={11} />
                {c.favoritesLabel}
              </span>
              <SidebarFavorites store={store} state={state} c={c} horizontal />
            </div>
            {!isAudio && visible ? (
              <div
                id="dv-sidebar-player-anchor"
                className="dv-sidebar-player-anchor"
                style={{ width: `${playerWidth}px`, height: `${playerHeight}px` }}
              />
            ) : null}
            {isAudio ? (
              <div className="dv-sb-audio-card">
                <div className="dv-sb-audio-head">
                  <span className="dv-sb-audio-icon"><Icon name="volume" size={17} /></span>
                  <div className="dv-sb-audio-text">
                    <span className="dv-sb-audio-title">{c.sidebarAudioOnlyTitle}</span>
                    <span className="dv-sb-audio-sub">{title}</span>
                  </div>
                </div>
                <div className="dv-sb-audio-actions">
                  <button type="button" className="dv-sb-primary" onClick={() => store.showPlayer()}>
                    <Icon name="image" size={14} />
                    {c.playerShowPicture}
                  </button>
                  <button
                    type="button"
                    className="dv-sb-iconbtn"
                    aria-label={playback.muted ? c.playerSoundOffAria : c.playerSoundOnAria}
                    title={playback.muted ? c.playerSoundOffAria : c.playerSoundOnAria}
                    onClick={() => store.toggleMute()}
                  >
                    <Icon name={playback.muted ? 'volumeOff' : 'volume'} size={15} />
                  </button>
                  <button
                    type="button"
                    className="dv-sb-iconbtn"
                    aria-label={c.playerStopAria}
                    title={c.playerStopAria}
                    onClick={() => store.stopPlayback()}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              </div>
            ) : null}
            <DanmakuPanel store={store} state={state} c={c} compact />
          </>
        ) : (
          <div className="dv-sb-empty">
            <div className="dv-sb-empty-icon"><Icon name="live" size={28} /></div>
            <div className="dv-sb-empty-title">{c.sidebarEmptyTitle}</div>
            <div className="dv-sb-empty-sub">{c.sidebarEmptySub}</div>
            <div className="dv-sb-empty-hint">{c.sidebarEmptyHint}</div>
            <button
              type="button"
              className="dv-sb-workspace-btn"
              onClick={openWorkspace}
            >
              <Icon name="external" size={14} />
              {c.openWorkspace}
            </button>
            <div className="dv-sb-fav-section">
              <div className="dv-sb-fav-title">
                <Icon name="starFilled" size={12} />
                {c.sidebarFavorites}
              </div>
              <SidebarFavorites store={store} state={state} c={c} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
