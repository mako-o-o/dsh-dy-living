import { React } from './react.js';
import { Icon } from './icons.jsx';
import { formatTemplate } from './copy.js';
import { formatViewerCount } from './helpers.js';

function findCategory(nodes, id) {
  for (const node of nodes || []) {
    if (node.id === id) return node;
    const child = findCategory(node.children || [], id);
    if (child) return child;
  }
  return null;
}

export function roomStatusInfo(roomId, state, c, fallback = null) {
  const stored = state.roomStatus[roomId];
  if (stored && !stored.error && typeof stored.online === 'boolean') {
    return {
      known: true,
      online: stored.online,
      label: stored.online ? c.favoriteLive : c.favoriteOffline,
    };
  }
  if (fallback && typeof fallback.online === 'boolean') {
    return {
      known: true,
      online: fallback.online,
      label: fallback.online ? c.favoriteLive : c.favoriteOffline,
    };
  }
  return { known: false, online: false, label: c.favoriteChecking };
}

export function favoriteItems(state) {
  const items = [];
  const seen = new Set();
  const followedIds = new Set((state.account?.followingLive || []).map((room) => room.roomId));
  for (const room of state.rooms.filter((item) => item.favorite)) {
    if (!room?.roomId || seen.has(room.roomId)) continue;
    seen.add(room.roomId);
    items.push({ ...room, followed: followedIds.has(room.roomId) || Boolean(room.owner?.secUid && state.account?.followingUsers?.some((user) => user.secUid === room.owner.secUid)) });
  }
  for (const room of state.account?.followingLive || []) {
    if (!room?.roomId || seen.has(room.roomId)) continue;
    seen.add(room.roomId);
    items.push({
      roomId: room.roomId,
      title: room.title || '',
      nickname: room.nickname || '',
      favorite: false,
      followed: true,
      live: true,
      status: room.status ?? 2,
      viewerCount: room.viewerCount ?? null,
      owner: {
        uid: room.uid || '',
        secUid: room.secUid || '',
        nickname: room.nickname || '',
        avatar: room.avatar || '',
      },
    });
  }
  return items;
}

export function FavoritesBar({ store, state, c }) {
  const { useEffect, useRef } = React;
  const favorites = favoriteItems(state);
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        el.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [favorites.length]);

  return (
    <div className={`dv-favorites-bar${favorites.length === 0 ? ' is-empty' : ''}`}>
      <span className="dv-favorites-label">
        <Icon name="starFilled" size={12} />
        {c.favoritesLabel}
      </span>
      {favorites.length === 0 ? (
        <span className="dv-favorites-empty">{c.favoritesEmpty}</span>
      ) : (
        <div className="dv-favorites-scroll" ref={scrollRef}>
          {favorites.map((room) => {
            const info = roomStatusInfo(room.roomId, state, c, room.followed ? { online: true } : null);
            const name = room.nickname || room.title || `${c.roomIdFallback} ${room.roomId}`;
            const active = room.roomId === state.activeRoomId;
            const aria = formatTemplate(c.favoriteStatusAria, { name, status: info.label });
            return (
              <button
                key={room.roomId}
                type="button"
                className={`dv-favorite-btn${active ? ' is-active' : ''}`}
                title={aria}
                aria-label={aria}
                onClick={() => store.openRoom(room.roomId, room)}
              >
                <span className={`dv-fav-dot${info.online ? ' is-live' : (info.known ? ' is-off' : ' is-checking')}`} />
                <span className="dv-favorite-name">{name}</span>
                {room.followed ? <span className="dv-favorite-followed">{c.favoritesFollowed}</span> : null}
                <span className={`dv-favorite-status${info.online ? ' is-live' : ''}`}>{info.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DiscoveryPanel({ store, state, c, onPicked }) {
  const { useEffect, useState } = React;
  const [input, setInput] = useState(state.discovery.search.query || '');
  const [activePath, setActivePath] = useState('');
  const [expandedPath, setExpandedPath] = useState('');
  const discovery = state.discovery;
  const search = discovery.search;
  const categories = discovery.categories || [];

  useEffect(() => {
    store.loadCategories();
  }, [store]);

  useEffect(() => {
    if (activePath || categories.length === 0) return;
    const first = categories[0];
    setActivePath(first.id);
    if (first.children && first.children.length > 0) setExpandedPath(first.id);
    store.loadCategoryRooms(first.id);
  }, [categories, activePath, store]);

  useEffect(() => {
    if (search.status === 'idle' && !search.query) setInput('');
  }, [search.status, search.query]);

  const submitSearch = (event) => {
    event.preventDefault();
    const value = input.trim();
    if (!value || search.status === 'loading') return;
    store.searchRooms(value);
  };

  const chooseCategory = (node) => {
    const open = expandedPath === node.id;
    setActivePath(node.id);
    setExpandedPath(node.children && node.children.length > 0 && !open ? node.id : '');
    store.loadCategoryRooms(node.id);
  };

  const roomRow = (room) => {
    const id = String(room?.roomId || '');
    const liveTitle = typeof room.title === 'string' ? room.title.trim() : '';
    const name = (typeof room.nickname === 'string' && room.nickname.trim()) || liveTitle || `${c.roomIdFallback} ${id}`;
    const favorite = state.rooms.some((item) => item.roomId === id && item.favorite);
    const viewers = Number(room.viewerCount) || 0;
    const subParts = [];
    if (liveTitle && liveTitle !== name) subParts.push(liveTitle);
    if (viewers > 0) {
      subParts.push(formatTemplate(c.discoverViewers, {
        count: formatViewerCount(viewers, state.lang),
      }));
    }
    const offline = room.online === false;
    return (
      <div key={id || `${name}-${room.roomId}`} className="dv-discover-room-row">
        <button
          type="button"
          className="dv-dr-main"
          title={[name, liveTitle && liveTitle !== name ? liveTitle : '', id].filter(Boolean).join(' · ')}
          onClick={() => {
            store.openDiscoveredRoom(room);
            onPicked?.();
          }}
        >
          <span className={`dv-dr-dot${offline ? ' is-off' : ''}`} />
          <span className="dv-dr-text">
            <span className="dv-dr-title">{name}</span>
            <span className="dv-dr-sub">{subParts.join(' · ') || `${c.roomIdFallback} ${id}`}</span>
          </span>
          <span className={`dv-dr-live${offline ? ' is-off' : ''}`}>
            {offline ? c.discoverOffline : c.discoverLive}
          </span>
        </button>
        <button
          type="button"
          className={`dv-dr-star${favorite ? ' is-fav' : ''}`}
          aria-pressed={favorite}
          aria-label={favorite ? c.favoriteRemove : c.favoriteAdd}
          title={favorite ? c.favoriteRemove : c.favoriteAdd}
          onClick={() => store.toggleFavoriteWithData(id, room)}
        >
          <Icon name={favorite ? 'starFilled' : 'star'} size={15} />
        </button>
      </div>
    );
  };

  const activeNode = findCategory(categories, activePath);
  const expandedNode = findCategory(categories, expandedPath);
  const activeRooms = discovery.categoryRooms[activePath];
  const activeLoading = !activeRooms || activeRooms.status === 'loading';
  const activeError = activeRooms && activeRooms.status === 'error';

  return (
    <div className="dv-discovery">
      <div className="dv-discovery-head">
        <div className="dv-discovery-title">{c.discoverTitle}</div>
        <div className="dv-discovery-sub">{c.discoverSubtitle}</div>
      </div>

      <form className="dv-search-form" onSubmit={submitSearch} role="search">
        <span className="dv-search-ico"><Icon name="search" size={15} /></span>
        <input
          className="dv-search-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={c.discoverSearchPlaceholder}
          aria-label={c.discoverSearchPlaceholder}
          autoComplete="off"
          spellCheck="false"
        />
        {search.query ? (
          <button
            type="button"
            className="dv-search-clear"
            aria-label={c.close}
            title={c.close}
            onClick={() => {
              setInput('');
              store.clearSearch();
            }}
          >
            <Icon name="close" size={13} />
          </button>
        ) : null}
        <button
          type="submit"
          className="dv-search-btn"
          disabled={!input.trim() || search.status === 'loading'}
        >
          {search.status === 'loading'
            ? <span className="dv-spinner" />
            : <Icon name="search" size={14} />}
          {c.discoverSearchButton}
        </button>
      </form>

      {search.status !== 'idle' ? (
        <section className="dv-discover-section" aria-label={c.discoverSearchResults}>
          <div className="dv-discover-section-head">
            <span className="dv-discover-section-title">{c.discoverSearchResults}</span>
            {search.status === 'ready' ? <span className="dv-discover-count">{search.results.length}</span> : null}
          </div>
          {search.status === 'loading' ? (
            <div className="dv-discover-loading">
              <span className="dv-spinner" />
              {c.discoverSearching}
            </div>
          ) : null}
          {search.status === 'error' ? (
            <div className="dv-discover-error">
              <span>{search.error || c.discoverSearchEmpty}</span>
              <button type="button" className="dv-dm-retry" onClick={() => store.searchRooms(search.query)}>
                {c.discoverRetry}
              </button>
            </div>
          ) : null}
          {search.status === 'ready' && search.results.length === 0 ? (
            <div className="dv-discover-empty">{c.discoverSearchEmpty}</div>
          ) : null}
          {search.status === 'ready' && search.results.length > 0 ? (
            <div className="dv-discover-rooms">{search.results.map(roomRow)}</div>
          ) : null}
          {search.status === 'ready' ? (
            <div className="dv-discover-hint">{c.discoverSearchHint}</div>
          ) : null}
        </section>
      ) : null}

      <section className="dv-discover-section" aria-label={c.discoverCategories}>
        <div className="dv-discover-section-head">
          <span className="dv-discover-section-title">{c.discoverCategories}</span>
          <button
            type="button"
            className="dv-discover-refresh"
            aria-label={c.discoverRefresh}
            title={c.discoverRefresh}
            disabled={discovery.categoriesStatus === 'loading'}
            onClick={() => store.loadCategories(true)}
          >
            <Icon name="refresh" size={13} />
          </button>
        </div>

        {discovery.categoriesStatus === 'loading' && categories.length === 0 ? (
          <div className="dv-discover-loading">
            <span className="dv-spinner" />
            {c.discoverCategoriesLoading}
          </div>
        ) : null}
        {discovery.categoriesStatus === 'error' && categories.length === 0 ? (
          <div className="dv-discover-error">
            <span>{discovery.categoriesError || c.discoverNoCategories}</span>
            <button type="button" className="dv-dm-retry" onClick={() => store.loadCategories(true)}>
              {c.discoverRetry}
            </button>
          </div>
        ) : null}
        {discovery.categoriesStatus === 'ready' && categories.length === 0 ? (
          <div className="dv-discover-empty">{c.discoverNoCategories}</div>
        ) : null}

        {categories.length > 0 ? (
          <>
            <div className="dv-cat-grid">
              {categories.map((node) => {
                const active = activePath === node.id;
                const open = expandedPath === node.id;
                const hasChildren = Array.isArray(node.children) && node.children.length > 0;
                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`dv-cat-btn${active ? ' is-active' : ''}${open ? ' is-open' : ''}`}
                    aria-expanded={hasChildren ? open : undefined}
                    onClick={() => chooseCategory(node)}
                  >
                    <span>{node.title}</span>
                    {hasChildren ? (
                      <span className="dv-cat-caret"><Icon name={open ? 'chevronUp' : 'chevronDown'} size={12} /></span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {expandedNode && expandedNode.children && expandedNode.children.length > 0 ? (
              <div className="dv-cat-children">
                <span className="dv-cat-children-label">{c.discoverSubcategories}</span>
                <div className="dv-cat-children-row">
                  {expandedNode.children.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      className={`dv-cat-child${activePath === child.id ? ' is-active' : ''}`}
                      onClick={() => {
                        setActivePath(child.id);
                        store.loadCategoryRooms(child.id);
                      }}
                    >
                      {child.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {activeNode ? (
              <div className="dv-discover-active">
                <div className="dv-discover-active-head">
                  <span className="dv-discover-active-title">{activeNode.title}</span>
                  {activeRooms && activeRooms.rooms && activeRooms.rooms.length > 0
                    ? <span className="dv-discover-count">{activeRooms.rooms.length}</span>
                    : null}
                </div>

                {activeLoading ? (
                  <div className="dv-discover-loading">
                    <span className="dv-spinner" />
                    {c.discoverCategoryRoomsLoading}
                  </div>
                ) : null}
                {activeError && !(activeRooms.rooms && activeRooms.rooms.length > 0) ? (
                  <div className="dv-discover-error">
                    <span>{activeRooms.error || c.discoverCategoryEmpty}</span>
                    <button
                      type="button"
                      className="dv-dm-retry"
                      onClick={() => store.loadCategoryRooms(activePath, { force: true })}
                    >
                      {c.discoverRetry}
                    </button>
                  </div>
                ) : null}
                {activeRooms && activeRooms.status === 'ready' && activeRooms.rooms.length === 0 ? (
                  <div className="dv-discover-empty">{c.discoverCategoryEmpty}</div>
                ) : null}
                {activeRooms && activeRooms.rooms.length > 0 ? (
                  <div className="dv-discover-rooms">
                    {activeRooms.rooms.map(roomRow)}
                  </div>
                ) : null}
                {activeError && activeRooms.rooms && activeRooms.rooms.length > 0 ? (
                  <div className="dv-discover-error">
                    <span>{activeRooms.error || c.discoverCategoryEmpty}</span>
                    <button
                      type="button"
                      className="dv-dm-retry"
                      onClick={() => store.loadCategoryRooms(activePath, { append: true })}
                    >
                      {c.discoverRetry}
                    </button>
                  </div>
                ) : null}
                {activeRooms && activeRooms.hasMore && activeRooms.rooms && activeRooms.rooms.length > 0 ? (
                  <button
                    type="button"
                    className="dv-discover-more"
                    disabled={activeRooms.loadingMore}
                    onClick={() => store.loadCategoryRooms(activePath, { append: true })}
                  >
                    {activeRooms.loadingMore ? c.discoverLoadingMore : c.discoverMore}
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    </div>
  );
}
