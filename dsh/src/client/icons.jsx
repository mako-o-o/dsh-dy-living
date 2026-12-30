import { React } from './react.js';

/** Inline 24×24 line icons; colour follows currentColor except the live dot. */
export function Icon({ name, size = 16, className, ...rest }) {
  const base = {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: 'false',
    className,
    ...rest,
  };
  switch (name) {
    case 'live':
      return (
        <svg {...base}>
          <rect x="3" y="4.6" width="18" height="14.4" rx="4.1" />
          <path d="M10 8.8l5.1 3.2-5.1 3.2z" fill="currentColor" stroke="none" />
          <circle cx="17.2" cy="8.2" r="1.45" fill="#ff4664" stroke="none" />
        </svg>
      );
    case 'plus':
      return <svg {...base}><path d="M12 5v14M5 12h14" /></svg>;
    case 'close':
      return <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    case 'check':
      return <svg {...base}><path d="M5 12.6l4.5 4.4L19 7.5" /></svg>;
    case 'chevronDown':
      return <svg {...base}><path d="M6 9l6 6 6-6" /></svg>;
    case 'chevronUp':
      return <svg {...base}><path d="M6 15l6-6 6 6" /></svg>;
    case 'chevronRight':
      return <svg {...base}><path d="M9 6l6 6-6 6" /></svg>;
    case 'chevronLeft':
      return <svg {...base}><path d="M15 6l-6 6 6 6" /></svg>;
    case 'gear':
      return (
        <svg {...base}>
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'copy':
      return (
        <svg {...base}>
          <rect x="8" y="8" width="11" height="12" rx="2.4" />
          <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
        </svg>
      );
    case 'retry':
      return <svg {...base}><path d="M20 7v5h-5" /><path d="M19 12a7.5 7.5 0 1 0-1.7 5.1" /></svg>;
    case 'refresh':
      return <svg {...base}><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4.5v5h-5" /></svg>;
    case 'think':
      return (
        <svg {...base}>
          <path d="M9.2 18h5.6M10.2 21h3.6M8.7 14.7a6 6 0 1 1 6.6 0c-.8.7-1.3 1.4-1.3 2.3h-4c0-.9-.5-1.6-1.3-2.3z" />
          <path d="M12 8.2v2.3" />
        </svg>
      );
    case 'stream':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="2.1" />
          <path d="M7.9 7.9a5.8 5.8 0 0 0 0 8.2M16.1 7.9a5.8 5.8 0 0 1 0 8.2M5 5a9.8 9.8 0 0 0 0 14M19 5a9.8 9.8 0 0 1 0 14" />
        </svg>
      );
    case 'bars':
      return <svg {...base}><path d="M5 19v-5M10 19V9M15 19v-8M20 19V5" /><path d="M3 19h18" /></svg>;
    case 'sliders':
      return (
        <svg {...base}>
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10M4 12h3M11 12h9" />
          <circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /><circle cx="9" cy="12" r="2" />
        </svg>
      );
    case 'chat':
      return <svg {...base}><path d="M20 11.5a7.5 7.5 0 0 1-11.1 6.6L4 20l1.7-4.4A7.5 7.5 0 1 1 20 11.5z" /></svg>;
    case 'volume':
      return (
        <svg {...base}>
          <path d="M4 9.5h3L11 6v12l-4-3.5H4z" />
          <path d="M15 9a4.2 4.2 0 0 1 0 6M17.7 6.5a8 8 0 0 1 0 11" />
        </svg>
      );
    case 'volumeOff':
      return (
        <svg {...base}>
          <path d="M4 9.5h3L11 6v12l-4-3.5H4z" />
          <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
        </svg>
      );
    case 'screen':
      return (
        <svg {...base}>
          <rect x="3" y="4.8" width="18" height="14.2" rx="2.6" />
          <path d="M8.3 20.5h7.4M12 19v1.5" />
        </svg>
      );
    case 'screenOff':
      return (
        <svg {...base}>
          <rect x="3" y="4.8" width="18" height="14.2" rx="2.6" />
          <path d="M4 4l16 16" />
        </svg>
      );
    case 'minimize':
      return <svg {...base}><path d="M7 12.8l5 5 5-5M7 5.6l5 5 5-5" /></svg>;
    case 'arrowUp':
      return <svg {...base}><path d="M12 19V5M6 11l6-6 6 6" /></svg>;
    case 'grip':
      return <svg {...base}><path d="M8 20L20 8M13 20l7-7M18 20l2-2" /></svg>;
    case 'enter':
      return <svg {...base}><path d="M5 12h11M12.5 7.5L17 12l-4.5 4.5" /></svg>;
    case 'pause':
      return <svg {...base}><path d="M9 6.5v11M15 6.5v11" /></svg>;
    case 'play':
      return <svg {...base}><path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" stroke="none" /></svg>;
    case 'stop':
      return <svg {...base}><rect x="7" y="7" width="10" height="10" rx="2.2" /></svg>;
    case 'image':
      return (
        <svg {...base}>
          <rect x="3" y="5" width="18" height="14" rx="2.8" />
          <circle cx="8.4" cy="10" r="1.35" />
          <path d="M4.3 17l5-4 3.7 2.8 3-2 4 3" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...base}>
          <path d="M4 7h16M9 7V5.2A1.7 1.7 0 0 1 10.7 3.5h2.6A1.7 1.7 0 0 1 15 5.2V7M6.5 7l1 11.8a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8L17.5 7M10 11v5M14 11v5" />
        </svg>
      );
    case 'external':
      return <svg {...base}><path d="M14 4.5h5.5V10M19.3 4.7L10.8 13.2M11 7.5H7.2a2 2 0 0 0-2 2v7.3a2 2 0 0 0 2 2h7.3a2 2 0 0 0 2-2V13" /></svg>;
    case 'search':
      return <svg {...base}><circle cx="10.8" cy="10.8" r="6.4" /><path d="M15.6 15.6l4.4 4.4" /></svg>;
    case 'star':
      return <svg {...base}><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
    case 'starFilled':
      return <svg {...base}><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor" stroke="none" /></svg>;
    case 'sidebarRight':
      return (
        <svg {...base}>
          <rect x="3.5" y="4.2" width="17" height="15.6" rx="3" />
          <path d="M14.8 4.2v15.6" />
          <path d="M17.3 8.4h1.3M17.3 12h1.3M17.3 15.6h1.3" />
        </svg>
      );
    case 'download':
      return <svg {...base}><path d="M12 4v10.5M7.8 10.5L12 14.7l4.2-4.2M4.5 16.5v1.3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1.3" /></svg>;
    case 'sparkles':
      return (
        <svg {...base}>
          <path d="M11 3.5l1.55 4.2 4.2 1.55-4.2 1.55L11 15l-1.55-4.2-4.2-1.55 4.2-1.55z" />
          <path d="M18 13.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM5.5 16l.55 1.45 1.45.55-1.45.55L5.5 20l-.55-1.45L3.5 18l1.45-.55z" />
        </svg>
      );
    case 'menu':
      return <svg {...base}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
    case 'both':
      return (
        <svg {...base}>
          <rect x="3.5" y="4" width="7.5" height="16" rx="2" />
          <rect x="14" y="4" width="6.5" height="7" rx="2" />
          <rect x="14" y="14" width="6.5" height="6" rx="2" />
        </svg>
      );
    case 'user':
      return (
        <svg {...base}>
          <circle cx="12" cy="8.2" r="3.7" />
          <path d="M4.8 20c.7-3.4 3.4-5.4 7.2-5.4s6.5 2 7.2 5.4" />
        </svg>
      );
    case 'qrcode':
      return (
        <svg {...base}>
          <rect x="4" y="4" width="6.2" height="6.2" rx="1.2" />
          <rect x="13.8" y="4" width="6.2" height="6.2" rx="1.2" />
          <rect x="4" y="13.8" width="6.2" height="6.2" rx="1.2" />
          <path d="M14 14h2.4v2.4H14zM18 14h2v2M14 18v2h2.4M18 18h2v2" />
        </svg>
      );
    case 'at':
      return <svg {...base}><circle cx="12" cy="12" r="4" /><path d="M16 8v4.5a2.5 2.5 0 0 0 4.3 1.7A9 9 0 1 0 17 20" /></svg>;
    default:
      return null;
  }
}
