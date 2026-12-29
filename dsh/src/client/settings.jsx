import { React } from './react.js';
import { Icon } from './icons.jsx';
import { formatTemplate, getCopy, qualityName } from './copy.js';
import { formatWhen } from './helpers.js';
import { PluginStyles, useStoreState } from './common.jsx';
import { roomStatusInfo } from './discovery.jsx';

const ENTRY_OPTIONS = [
  { id: 'sidebar', titleKey: 'entrySidebar', descKey: 'entrySidebarDesc', icon: 'menu', isDefault: true },
  { id: 'settings', titleKey: 'entrySettings', descKey: 'entrySettingsDesc', icon: 'gear' },
  { id: 'both', titleKey: 'entryBoth', descKey: 'entryBothDesc', icon: 'both' },
];

const DEFAULT_QUALITY_IDS = ['origin', 'uhd', 'hd', 'sd', 'ld'];

const PREF_TOGGLES = [
  { key: 'continueOffPanel', labelKey: 'continueOffPanel', hintKey: 'continueOffPanelHint' },
  { key: 'startAudioOnly', labelKey: 'startAudioOnly', hintKey: 'startAudioOnlyHint' },
  { key: 'followLatest', labelKey: 'followLatest', hintKey: 'followLatestHint' },
];

/**
 * Shared settings content: rendered inside the workspace sheet and inside the
 * DSH Settings section. `variant` only changes the header action.
 */
export function SettingsContent({ store, variant = 'section', onClose, openWorkspace }) {
  const { useState, useRef, useEffect } = React;
  const state = useStoreState(store);
  const c = getCopy(state.lang);
  const prefs = state.prefs;
  const rooms = state.rooms;
  const [roomInput, setRoomInput] = useState('');
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const addInputRef = useRef(null);

  useEffect(() => {
    void store.refreshRoomStatuses();
  }, [store]);

  const focusAdd = () => {
    addInputRef.current?.focus();
    addInputRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;
    const value = roomInput.trim();
    if (!value) {
      addInputRef.current?.focus();
      return;
    }
    setSaving(true);
    setNotice(null);
    const result = await store.saveRoomFromInput(value);
    setSaving(false);
    if (result?.ok) {
      setRoomInput('');
      setNotice({ tone: 'ok', text: formatTemplate(c.savedRoomOk, { roomId: result.roomId }) });
    } else if (result?.message) {
      setNotice({ tone: 'error', text: formatTemplate(c.savedRoomFailed, { message: result.message }) });
    }
  };

  const openRoom = (roomId) => {
    store.openRoom(roomId);
    if (typeof onClose === 'function') onClose();
    else if (typeof openWorkspace === 'function') openWorkspace();
  };

  return (
    <div className="dv-settings-page">
      <div className="dv-set-head">
        <div>
          <h2 className="dv-set-page-title">{c.settingsTitle}</h2>
          <p className="dv-set-page-desc">{c.settingsDesc}</p>
        </div>
        {variant === 'section' && typeof openWorkspace === 'function' ? (
          <button type="button" className="dv-set-open" onClick={openWorkspace}>
            <Icon name="external" size={14} />
            {c.openWorkspace}
          </button>
        ) : null}
      </div>

      <section className="dv-set-section" aria-labelledby="dv-entry-title">
        <h3 className="dv-set-section-title" id="dv-entry-title">
          {c.entryTitle}
          <span className="dv-sub">{c.entryImmediate}</span>
        </h3>
        <div className="dv-entry-grid" role="radiogroup" aria-label={c.entryTitle}>
          {ENTRY_OPTIONS.map((option) => {
            const selected = prefs.entryPlacement === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`dv-choice${selected ? ' is-selected' : ''}`}
                onClick={() => store.updatePrefs({ entryPlacement: option.id })}
              >
                <span className="dv-ec-title">
                  <Icon name={option.icon} size={14} />
                  {c[option.titleKey]}
                  {option.isDefault ? <span className="dv-ec-default">{c.entryDefault}</span> : null}
                </span>
                <span className="dv-ec-desc">{c[option.descKey]}</span>
                <span className="dv-radio" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <p className="dv-set-hint">{c.entryHint}</p>
        {prefs.entryPlacement === 'sidebar' ? <div className="dv-set-note">{c.entrySidebarOnlyNote}</div> : null}
      </section>

      <section className="dv-set-section" aria-labelledby="dv-defaults-title">
        <h3 className="dv-set-section-title" id="dv-defaults-title">{c.defaultsTitle}</h3>
        <div className="dv-set-card">
          <div className="dv-set-row">
            <div className="dv-set-row-text">
              <span className="dv-set-row-label">{c.defaultQuality}</span>
              <span className="dv-set-row-sub">{c.defaultQualityHint}</span>
            </div>
            <select
              className="dv-set-select"
              aria-label={c.defaultQuality}
              value={DEFAULT_QUALITY_IDS.includes(prefs.defaultQuality) ? prefs.defaultQuality : 'origin'}
              onChange={(event) => store.updatePrefs({ defaultQuality: event.target.value })}
            >
              {DEFAULT_QUALITY_IDS.map((id) => (
                <option key={id} value={id}>{qualityName(id, state.lang)}</option>
              ))}
            </select>
          </div>
          {PREF_TOGGLES.map((item) => {
            const checked = Boolean(prefs[item.key]);
            return (
              <div className="dv-set-row" key={item.key}>
                <div className="dv-set-row-text">
                  <span className="dv-set-row-label">{c[item.labelKey]}</span>
                  <span className="dv-set-row-sub">{c[item.hintKey]}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={c[item.labelKey]}
                  className={`dv-set-switch${checked ? ' is-on' : ''}`}
                  onClick={() => store.updatePrefs({ [item.key]: !checked })}
                />
              </div>
            );
          })}
        </div>
      </section>

      <section className="dv-set-section" aria-labelledby="dv-rooms-title">
        <div className="dv-room-head">
          <div className="dv-room-head-left">
            <h3 className="dv-set-section-title" id="dv-rooms-title">{c.savedRoomsTitle}</h3>
            <span className="dv-room-count">{formatTemplate(c.roomCount, { count: rooms.length })}</span>
          </div>
          <button type="button" className="dv-add-room-btn" onClick={focusAdd}>
            <Icon name="plus" size={12} />
            {c.addRoomButton}
          </button>
        </div>
        <div className="dv-room-list">
          {rooms.length === 0 ? (
            <div className="dv-dm-empty" style={{ minHeight: '64px', padding: '14px 8px' }}>{c.bucketEmpty}</div>
          ) : rooms.map((room) => {
            const active = state.activeRoomId === room.roomId && Boolean(state.playback.request);
            const nickname = typeof room.nickname === 'string' ? room.nickname.trim() : '';
            const liveTitle = typeof room.title === 'string' ? room.title.trim() : '';
            const title = nickname || liveTitle || `${c.roomIdFallback} ${room.roomId}`;
            const roomTip = [title, liveTitle && liveTitle !== title ? liveTitle : '', room.roomId].filter(Boolean).join(' · ');
            const qualityLabel = qualityName(room.lastQuality || prefs.defaultQuality, state.lang);
            const statusInfo = roomStatusInfo(room.roomId, state, c);
            const favorite = Boolean(room.favorite);
            return (
              <div className="dv-room-item" key={room.roomId}>
                <span className={`dv-room-ico${active ? ' is-live' : ''}`}>
                  <Icon name="live" size={15} />
                </span>
                <div className="dv-room-main">
                  <span className="dv-room-name" title={roomTip}>{title}</span>
                  <span className="dv-room-id">{room.roomId}</span>
                </div>
                {favorite ? (
                  <span className={`dv-room-status${statusInfo.online ? ' is-live' : ''}`}>
                    <span className={`dv-fav-dot${statusInfo.online ? ' is-live' : (statusInfo.known ? ' is-off' : ' is-checking')}`} />
                    {statusInfo.label}
                  </span>
                ) : null}
                <span className="dv-room-meta">
                  {active ? (
                    <>
                      <span className="dv-live-text">{c.roomLive}</span>
                      {' · '}
                    </>
                  ) : null}
                  {room.lastPlayedAt
                    ? formatTemplate(c.roomLastPlayed, {
                      quality: qualityLabel,
                      time: formatWhen(room.lastPlayedAt, state.lang),
                    })
                    : c.roomNeverPlayed}
                </span>
                <button
                  type="button"
                  className={`dv-room-star${favorite ? ' is-fav' : ''}`}
                  aria-label={favorite ? c.favoriteRemove : c.favoriteAdd}
                  title={favorite ? c.favoriteRemove : c.favoriteAdd}
                  aria-pressed={favorite}
                  onClick={() => store.toggleFavorite(room.roomId)}
                >
                  <Icon name={favorite ? 'starFilled' : 'star'} size={14} />
                </button>
                <button type="button" className="dv-room-open" onClick={() => openRoom(room.roomId)}>
                  {c.roomOpen}
                </button>
                <button
                  type="button"
                  className="dv-room-trash"
                  aria-label={`${c.delete} ${title}`}
                  title={c.delete}
                  onClick={() => store.removeSavedRoom(room.roomId)}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            );
          })}
          <form className="dv-room-add-row" onSubmit={handleSave}>
            <input
              ref={addInputRef}
              className="dv-input"
              value={roomInput}
              onChange={(event) => {
                setRoomInput(event.target.value);
                if (notice) setNotice(null);
              }}
              placeholder={c.settingsAddPlaceholder}
              aria-label={c.settingsAddPlaceholder}
              disabled={saving}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck="false"
            />
            <button type="submit" className="dv-room-save" disabled={saving || !roomInput.trim()}>
              {saving ? c.saving : c.saveRoom}
            </button>
          </form>
        </div>
        {notice ? (
          <div
            className={`dv-set-note${notice.tone === 'ok' ? ' is-ok' : (notice.tone === 'error' ? ' is-error' : '')}`}
            role="status"
            aria-live="polite"
          >
            {notice.text}
          </div>
        ) : null}
      </section>
    </div>
  );
}

/**
 * Wrapper rendered by the DSH Settings section slot. The shell owns the outer
 * settings chrome, so this only adds our own content and surface.
 */
export function DyLivingSettings({ store, openWorkspace }) {
  const state = useStoreState(store);
  const c = getCopy(state.lang);
  return (
    <div className="dv-settings-section">
      <PluginStyles />
      <div className="dv-settings-section-head">
        <span className="dv-auto"><Icon name="check" size={12} />{c.autoSave}</span>
      </div>
      <div className="dv-settings-section-inner">
        <SettingsContent store={store} variant="section" openWorkspace={openWorkspace} />
      </div>
    </div>
  );
}
