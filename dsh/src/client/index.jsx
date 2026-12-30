import { React, setReact } from './react.js';
import { getCopy, normalizeLang } from './copy.js';
import { Icon } from './icons.jsx';
import { createStore } from './store.js';
import { DyLivingWorkspace } from './workspace.jsx';
import { DyLivingSettings } from './settings.jsx';
import { PlayerHost } from './player.jsx';
import { DyLivingSidebar } from './sidebar.jsx';

const RIGHT_TAB_ID = 'dsh-dy-living:right';
const RIGHT_TAB_KIND = 'dsh-dy-living';

function navIconSize(props) {
  if (typeof props === 'number') return props;
  return typeof props?.size === 'number' ? props.size : 18;
}

function LivePanelIcon(props = {}) {
  return <Icon name="live" size={navIconSize(props)} style={{ display: 'block' }} />;
}

function SettingsIcon(props = {}) {
  return <Icon name="live" size={navIconSize(props)} style={{ display: 'block' }} />;
}

function localeIdOf(service) {
  try {
    const snapshot = service?.getSnapshot?.();
    if (typeof snapshot === 'string') return snapshot;
    if (snapshot && typeof snapshot === 'object') {
      for (const key of ['locale', 'language', 'lang', 'current', 'id']) {
        if (typeof snapshot[key] === 'string' && snapshot[key]) return snapshot[key];
      }
    }
  } catch {
    /* locale is optional for the client; fall back to the store default */
  }
  return '';
}

window.__ModuleLoader__.load({
  id: 'dsh-dy-living',
  factory(require) {
    setReact(require('react'));
    const inject = ['slots', 'locale'];

    function apply(ctx) {
      const store = createStore();
      store.initAccount();
      const softGet = (name) => {
        try {
          const value = ctx.get?.(name);
          if (value !== undefined) return value;
        } catch {
          /* fall through to a direct property read */
        }
        try {
          return ctx[name];
        } catch {
          return undefined;
        }
      };

      const locale = ctx.locale ?? softGet('locale');
      const applyLocale = () => {
        const id = localeIdOf(locale);
        if (id) store.setLang(normalizeLang(id));
      };
      applyLocale();
      ctx.effect(() => {
        if (!locale || typeof locale.subscribe !== 'function') return undefined;
        const off = locale.subscribe(() => applyLocale());
        applyLocale();
        return () => {
          if (typeof off === 'function') off();
        };
      }, 'dsh-dy-living: locale');
      ctx.effect(() => () => store.dispose(), 'dsh-dy-living: store');

      const selectWorkspacePanel = () => {
        try {
          const layout = softGet('layout');
          layout?.selectPanel?.('dyliving');
        } catch {
          /* layout service is optional; the button simply has no effect if absent */
        }
      };
      store.setOpenWorkspaceAction(selectWorkspacePanel);

      const selectConversationPanel = () => {
        try {
          softGet('layout')?.selectPanel?.(null);
        } catch {
          /* layout service is optional */
        }
      };

      function openRightSidebarNow() {
        const right = softGet('sidebarRight');
        if (!right || typeof right.openTab !== 'function') return false;
        const commit = () => {
          const mounted = right.mounted;
          if (mounted && typeof mounted.getSnapshot === 'function') {
            const value = mounted.getSnapshot();
            if (value === undefined || value === null || value === '') return false;
          }
          try {
            right.openTab(RIGHT_TAB_KIND, { openMode: 'foreground' });
            return true;
          } catch {
            return false;
          }
        };
        if (commit()) return true;
        selectConversationPanel();
        let done = false;
        let off = null;
        let interval = null;
        let timeout = null;
        const cleanup = () => {
          if (interval) clearInterval(interval);
          if (timeout) clearTimeout(timeout);
          interval = null;
          timeout = null;
          if (off) {
            try { off(); } catch { /* ignore */ }
            off = null;
          }
        };
        const finish = () => {
          done = true;
          cleanup();
        };
        const attempt = () => {
          if (done) return;
          if (commit()) finish();
        };
        interval = setInterval(attempt, 120);
        timeout = setTimeout(finish, 3600);
        try {
          const mounted = right.mounted;
          if (mounted && typeof mounted.subscribe === 'function') off = mounted.subscribe(attempt);
        } catch {
          /* polling still covers mount changes */
        }
        setTimeout(attempt, 0);
        return true;
      }

      const openWorkspaceFor = (slotProps) => () => {
        try {
          slotProps?.backToConversation?.();
        } catch {
          /* ignore */
        }
        try {
          slotProps?.close?.();
        } catch {
          /* ignore */
        }
        selectWorkspacePanel();
        // Some shells close the settings view on the next tick; make sure the
        // workspace panel wins after that transition.
        setTimeout(selectWorkspacePanel, 0);
      };

      // Always-present main panel and persistent player overlay.
      ctx.slots.inject('main', () => ctx.slots.register(
        { name: 'main', key: 'dyliving' },
        () => <DyLivingWorkspace store={store} />,
      ));
      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'dyliving-player', order: 50 },
        () => <PlayerHost store={store} />,
      ));

      // ── Right sidebar tab: watch live and danmaku while chatting ─────────
      ctx.inject(['sidebarRightTabs'], (sctx) => {
        const tabs = sctx.sidebarRightTabs ?? softGet('sidebarRightTabs');
        if (!tabs || typeof tabs.register !== 'function') return;
        sctx.effect(() => {
          const disposeType = tabs.register({
            id: RIGHT_TAB_ID,
            kind: RIGHT_TAB_KIND,
            priority: 'extension',
            keepMounted: true,
            title: () => getCopy(store.getState().lang).rightSidebarTitle,
            guide: [{
              id: 'dyliving',
              order: 46,
              title: () => getCopy(store.getState().lang).rightSidebarTitle,
              description: () => getCopy(store.getState().lang).rightSidebarGuide,
              icon: LivePanelIcon,
            }],
          });
          const SidebarBody = (slotProps) => (
            <DyLivingSidebar store={store} slotProps={slotProps} openWorkspace={selectWorkspacePanel} />
          );
          const disposeBody = ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: RIGHT_TAB_ID,
          }, SidebarBody));
          if (softGet('sidebarRight')) store.setOpenRightSidebarAction(openRightSidebarNow);
          return () => {
            try {
              if (typeof disposeBody === 'function') disposeBody();
            } catch { /* ignore */ }
            try {
              if (typeof disposeType === 'function') disposeType();
            } catch { /* ignore */ }
            store.setOpenRightSidebarAction(null);
          };
        }, 'dsh-dy-living: right sidebar');
      });

      // ── Sidebar entry: on/off follows prefs.entryPlacement ───────────────
      let sidebarSeatReady = false;
      let sidebarEntryDispose = null;
      let sidebarEntryLang = '';
      const syncSidebarEntry = () => {
        if (!sidebarSeatReady) return;
        const snapshot = store.getState();
        const enabled = snapshot.prefs.entryPlacement === 'sidebar' || snapshot.prefs.entryPlacement === 'both';
        if (!enabled) {
          if (sidebarEntryDispose) {
            try { sidebarEntryDispose(); } catch { /* ignore */ }
            sidebarEntryDispose = null;
            sidebarEntryLang = '';
          }
          return;
        }
        if (sidebarEntryDispose && sidebarEntryLang !== snapshot.lang) {
          try { sidebarEntryDispose(); } catch { /* ignore */ }
          sidebarEntryDispose = null;
        }
        if (!sidebarEntryDispose) {
          sidebarEntryDispose = ctx.slots.register({
              name: 'sidebar.panellist',
              id: 'dyliving',
              // Keep dyLiving as the last panel row, directly above "More".
              order: 9999,
              label: () => getCopy(store.getState().lang).navLabel,
          }, LivePanelIcon);
          sidebarEntryLang = snapshot.lang;
        }
      };
      ctx.slots.inject('sidebar.panellist', () => {
        sidebarSeatReady = true;
        syncSidebarEntry();
        return () => {
          sidebarSeatReady = false;
          if (sidebarEntryDispose) {
            try { sidebarEntryDispose(); } catch { /* ignore */ }
            sidebarEntryDispose = null;
            sidebarEntryLang = '';
          }
        };
      });

      // ── Settings section: on/off follows prefs.entryPlacement ────────────
      let settingsSeatReady = false;
      let settingsSectionDispose = null;
      let settingsSectionLang = '';
      const SettingsSectionHost = (slotProps) => (
        <DyLivingSettings store={store} openWorkspace={openWorkspaceFor(slotProps)} />
      );
      const syncSettingsSection = () => {
        if (!settingsSeatReady) return;
        const snapshot = store.getState();
        const enabled = snapshot.prefs.entryPlacement === 'settings' || snapshot.prefs.entryPlacement === 'both';
        if (!enabled) {
          if (settingsSectionDispose) {
            try { settingsSectionDispose(); } catch { /* ignore */ }
            settingsSectionDispose = null;
            settingsSectionLang = '';
          }
          return;
        }
        if (settingsSectionDispose && settingsSectionLang !== snapshot.lang) {
          try { settingsSectionDispose(); } catch { /* ignore */ }
          settingsSectionDispose = null;
        }
        if (!settingsSectionDispose) {
          settingsSectionDispose = ctx.slots.register({
            name: 'settings.section',
            id: 'dyliving',
            order: 27,
            label: () => getCopy(store.getState().lang).settingsNav,
          }, SettingsSectionHost);
          settingsSectionLang = snapshot.lang;
        }
      };
      ctx.slots.inject('settings.section', () => {
        settingsSeatReady = true;
        syncSettingsSection();
        return () => {
          settingsSeatReady = false;
          if (settingsSectionDispose) {
            try { settingsSectionDispose(); } catch { /* ignore */ }
            settingsSectionDispose = null;
            settingsSectionLang = '';
          }
        };
      });
      // The nav glyph is harmless without a matching settings row; the shell
      // only renders it for a section id that exists.
      ctx.slots.inject('settings.section.icon', () => ctx.slots.register(
        { name: 'settings.section.icon', id: 'dyliving' },
        SettingsIcon,
      ));

      ctx.effect(() => {
        const off = store.subscribe(() => {
          syncSidebarEntry();
          syncSettingsSection();
        });
        return () => {
          if (typeof off === 'function') off();
        };
      }, 'dsh-dy-living: entry placement');
    }

    return { inject, apply };
  },
});
