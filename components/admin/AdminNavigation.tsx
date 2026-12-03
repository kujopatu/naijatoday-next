'use client';

import { useEffect, useMemo, useState } from 'react';

type MenuGroup = { label: string; items: [string, string][] };

type Props = {
  groups: MenuGroup[];
  activeSection: string;
  onNavigate: (section: string) => void;
  darkMode: boolean;
  card: string;
  border: string;
  text: string;
  muted: string;
  isAdmin: boolean;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  badgeCounts?: Record<string, number>;
};

const QUICK_ACTIONS: [string, string][] = [
  ['new', '✍️ Write article'],
  ['ai-newsroom', '🤖 AI Newsroom'],
  ['manage', '📋 Manage articles'],
  ['breaking', '🔴 Breaking news'],
  ['forum', '💬 Forum manager'],
  ['reports', '🚩 Review reports'],
  ['editorial-workflow', '🗂️ Editorial workflow'],
  ['assignments', '📝 Assignments'],
  ['activity-centre', '🔔 Activity Centre'],
  ['publishing-monitor', '📣 Publishing operations'],
];
const STORAGE_KEY = 'naijatoday-admin-navigation-v1';
const MAX_PINNED = 6;
const MAX_RECENT = 5;

export default function AdminNavigation({
  groups,
  activeSection,
  onNavigate,
  darkMode,
  card,
  border,
  text,
  muted,
  isAdmin,
  collapsed,
  onCollapsedChange,
  badgeCounts = {},
}: Props) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string[]>(groups.map((group) => group.label));
  const [pinned, setPinned] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { pinned?: unknown; recent?: unknown };
        if (Array.isArray(parsed.pinned)) setPinned(parsed.pinned.filter((key): key is string => typeof key === 'string').slice(0, MAX_PINNED));
        if (Array.isArray(parsed.recent)) setRecent(parsed.recent.filter((key): key is string => typeof key === 'string').slice(0, MAX_RECENT));
      }
    } catch {
      // Navigation remains fully usable when browser storage is unavailable.
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ pinned, recent }));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }, [pinned, recent, storageReady]);

  const searchableItems = useMemo(
    () => groups.flatMap((group) => group.items.map(([key, label]) => ({ key, label, group: group.label }))),
    [groups],
  );
  const itemByKey = new Map(searchableItems.map((item) => [item.key, item]));
  const results = search.trim()
    ? searchableItems.filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()))
    : [];
  const availableKeys = new Set(searchableItems.map((item) => item.key));
  const quickActions = QUICK_ACTIONS.filter(([key]) => availableKeys.has(key)).slice(0, isAdmin ? 6 : 4);
  const pinnedItems = pinned.map((key) => itemByKey.get(key)).filter((item): item is { key: string; label: string; group: string } => Boolean(item));
  const recentItems = recent.map((key) => itemByKey.get(key)).filter((item): item is { key: string; label: string; group: string } => Boolean(item));
  const surface = darkMode ? '#111827' : '#f7f9fc';
  const activeBg = darkMode ? '#183b31' : '#e8f3ed';
  const accent = darkMode ? '#8bd2aa' : '#176b45';

  const navigate = (key: string) => {
    setRecent((current) => [key, ...current.filter((item) => item !== key)].slice(0, MAX_RECENT));
    onNavigate(key);
  };
  const togglePin = (key: string) => {
    setPinned((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : current.length < MAX_PINNED ? [...current, key] : current);
  };
  const actionButtonStyle = (key: string): React.CSSProperties => ({
    minWidth: 0,
    border: `1px solid ${key === activeSection ? accent : border}`,
    background: key === activeSection ? activeBg : surface,
    color: key === activeSection ? accent : text,
    borderRadius: 8,
    textAlign: 'left',
    fontSize: 11,
    fontWeight: 650,
    cursor: 'pointer',
  });

  return (
    <aside
      className="admin-navigation"
      aria-label="Admin navigation"
      style={{
        minWidth: 0,
        background: card,
        border: `1px solid ${border}`,
        borderRadius: 14,
        padding: collapsed ? 10 : 14,
        position: 'sticky',
        top: 16,
        alignSelf: 'start',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
        {!collapsed && (
          <div>
            <div style={{ color: text, fontSize: 13, fontWeight: 800 }}>WORKSPACE MENU</div>
            <div style={{ color: muted, fontSize: 11, marginTop: 2 }}>All authorised tools</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => onCollapsedChange(!collapsed)}
          aria-label={collapsed ? 'Expand admin navigation' : 'Collapse admin navigation'}
          title={collapsed ? 'Expand menu' : 'Collapse menu'}
          style={{ border: `1px solid ${border}`, background: surface, color: text, borderRadius: 8, padding: '7px 9px', cursor: 'pointer' }}
        >
          {collapsed ? '☰' : '⇤'}
        </button>
      </div>

      {!collapsed && (
        <>
          <label style={{ display: 'block', color: muted, fontSize: 11, fontWeight: 700, marginBottom: 6 }} htmlFor="admin-feature-search">
            FIND A FEATURE
          </label>
          <input
            id="admin-feature-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search admin tools…"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '10px 11px',
              border: `1px solid ${border}`,
              borderRadius: 9,
              background: surface,
              color: text,
              fontSize: 13,
              outlineOffset: 2,
            }}
          />

          {search.trim() ? (
            <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
              {results.map((item) => (
                <div key={item.key} style={{ display: 'flex', alignItems: 'stretch', gap: 4 }}>
                  <button
                    type="button"
                    onClick={() => { navigate(item.key); setSearch(''); }}
                    style={{ flex: 1, minWidth: 0, textAlign: 'left', border: `1px solid ${item.key === activeSection ? accent : border}`, background: item.key === activeSection ? activeBg : surface, color: text, borderRadius: 8, padding: '9px 10px', cursor: 'pointer', fontSize: 12 }}
                  >
                    <span>{item.label}</span>
                    <span style={{ display: 'block', color: muted, fontSize: 10, marginTop: 2 }}>{item.group}</span>
                  </button>
                  <button type="button" onClick={() => togglePin(item.key)} aria-label={pinned.includes(item.key) ? `Unpin ${item.label}` : `Pin ${item.label}`} title={pinned.includes(item.key) ? 'Unpin shortcut' : pinned.length >= MAX_PINNED ? 'Maximum of six pinned shortcuts' : 'Pin shortcut'} disabled={!pinned.includes(item.key) && pinned.length >= MAX_PINNED} style={{ border: `1px solid ${border}`, background: surface, color: pinned.includes(item.key) ? accent : muted, borderRadius: 8, padding: '0 9px', cursor: 'pointer', opacity: !pinned.includes(item.key) && pinned.length >= MAX_PINNED ? 0.45 : 1 }}>★</button>
                </div>
              ))}
              {results.length === 0 && <div style={{ color: muted, fontSize: 12, padding: 8 }}>No matching feature.</div>}
            </div>
          ) : (
            <>
              {pinnedItems.length > 0 && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: muted, fontSize: 11, fontWeight: 800, margin: '15px 0 7px' }}>
                    <span>★ PINNED SHORTCUTS</span><span>{pinnedItems.length}/{MAX_PINNED}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 5 }}>
                    {pinnedItems.map((item) => (
                      <div key={item.key} style={{ display: 'flex', gap: 4 }}>
                        <button type="button" onClick={() => navigate(item.key)} style={{ ...actionButtonStyle(item.key), flex: 1, padding: '8px 9px' }}>{item.label}</button>
                        <button type="button" onClick={() => togglePin(item.key)} aria-label={`Unpin ${item.label}`} title="Unpin shortcut" style={{ border: `1px solid ${border}`, background: surface, color: accent, borderRadius: 8, padding: '0 9px', cursor: 'pointer' }}>★</button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {recentItems.length > 0 && (
                <>
                  <div style={{ color: muted, fontSize: 11, fontWeight: 800, margin: '15px 0 7px' }}>↻ RECENTLY USED</div>
                  <div style={{ display: 'grid', gap: 4 }}>
                    {recentItems.map((item) => (
                      <button key={item.key} type="button" onClick={() => navigate(item.key)} style={{ border: `1px solid ${item.key === activeSection ? accent : 'transparent'}`, background: item.key === activeSection ? activeBg : 'transparent', color: text, borderRadius: 7, padding: '7px 9px', textAlign: 'left', fontSize: 11, cursor: 'pointer' }}>{item.label}</button>
                    ))}
                  </div>
                </>
              )}

              <div style={{ color: muted, fontSize: 11, fontWeight: 800, margin: '16px 0 7px' }}>QUICK ACCESS</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {quickActions.map(([key, label]) => (
                  <button key={key} type="button" onClick={() => navigate(key)} style={{ ...actionButtonStyle(key), minHeight: 40, padding: '7px 8px' }}>
                    {label}
                  </button>
                ))}
              </div>
              <div style={{ color: muted, fontSize: 10, marginTop: 6 }}>Pin tools from search using ★. Up to six shortcuts are saved on this browser.</div>
            </>
          )}

          <div style={{ borderTop: `1px solid ${border}`, margin: '15px 0 10px' }} />
          <button
            type="button"
            onClick={() => navigate('command-centre')}
            style={{
              width: '100%',
              textAlign: 'left',
              border: `1px solid ${activeSection === 'command-centre' ? accent : border}`,
              background: activeSection === 'command-centre' ? activeBg : surface,
              color: text,
              borderRadius: 8,
              padding: '10px',
              fontSize: 12,
              fontWeight: 750,
              cursor: 'pointer',
              marginBottom: 6,
            }}
          >
            ⚡ Command Centre
          </button>
          <button
            type="button"
            onClick={() => navigate('overview')}
            style={{
              width: '100%',
              textAlign: 'left',
              border: `1px solid ${activeSection === 'overview' ? accent : border}`,
              background: activeSection === 'overview' ? activeBg : surface,
              color: activeSection === 'overview' ? accent : text,
              borderRadius: 8,
              padding: '9px 10px',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              marginBottom: 8,
            }}
          >
            📊 Site Analytics
          </button>

          {groups.filter((group) => group.label !== 'Dashboard').map((group) => {
            const isExpanded = expanded.includes(group.label);
            const isActive = group.items.some(([key]) => key === activeSection);
            return (
              <section key={group.label} style={{ marginBottom: 5 }}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpanded((current) => isExpanded
                    ? current.filter((label) => label !== group.label)
                    : [...current, group.label])}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                    padding: '10px 7px', border: 'none', borderRadius: 7,
                    background: isActive ? activeBg : 'transparent', color: isActive ? accent : text,
                    textAlign: 'left', fontSize: 11, fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  <span>{group.label}</span>
                  <span aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                </button>
                {isExpanded && (
                  <div style={{ display: 'grid', gap: 3, padding: '2px 0 5px 7px' }}>
                    {group.items.map(([key, label]) => (
                      <div key={key} style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => navigate(key)}
                          aria-current={activeSection === key ? 'page' : undefined}
                          style={{
                            flex: 1, minWidth: 0, border: `1px solid ${activeSection === key ? accent : 'transparent'}`,
                            background: activeSection === key ? activeBg : 'transparent',
                            color: activeSection === key ? accent : text, borderRadius: 7, padding: '8px 9px',
                            textAlign: 'left', fontSize: 11, fontWeight: activeSection === key ? 750 : 500, cursor: 'pointer',
                          }}
                        >
                          <span>{label}</span>
                          {(badgeCounts[key] ?? 0) > 0 && <span aria-label={`${badgeCounts[key]} pending`} style={{ float: 'right', marginLeft: 6, minWidth: 18, padding: '1px 5px', borderRadius: 10, background: '#b42318', color: '#fff', textAlign: 'center', fontSize: 10, fontWeight: 800 }}>{badgeCounts[key] > 99 ? '99+' : badgeCounts[key]}</span>}
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePin(key)}
                          aria-label={pinned.includes(key) ? `Unpin ${label}` : `Pin ${label}`}
                          title={pinned.includes(key) ? 'Unpin shortcut' : pinned.length >= MAX_PINNED ? 'Maximum of six pinned shortcuts' : 'Pin shortcut'}
                          disabled={!pinned.includes(key) && pinned.length >= MAX_PINNED}
                          style={{ border: 'none', background: 'transparent', color: pinned.includes(key) ? accent : muted, padding: '5px 6px', cursor: 'pointer', opacity: !pinned.includes(key) && pinned.length >= MAX_PINNED ? 0.4 : 1 }}
                        >
                          {pinned.includes(key) ? '★' : '☆'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}

      {collapsed && (
        <div style={{ display: 'grid', gap: 7 }}>
          <button type="button" title="Activity Centre" onClick={() => navigate('activity-centre')} style={{ border: `1px solid ${border}`, background: activeSection === 'activity-centre' ? activeBg : surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}>🔔</button>
          <button type="button" title="Command Centre" onClick={() => navigate('command-centre')} style={{ border: `1px solid ${border}`, background: activeSection === 'command-centre' ? activeBg : surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}>⚡</button>
          <button type="button" title="Site Analytics" onClick={() => navigate('overview')} style={{ border: `1px solid ${border}`, background: activeSection === 'overview' ? activeBg : surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}>📊</button>
          {groups.map((group) => (
            <button
              key={group.label}
              type="button"
              title={group.label}
              onClick={() => { onCollapsedChange(false); setExpanded((current) => current.includes(group.label) ? current : [...current, group.label]); }}
              style={{ border: `1px solid ${border}`, background: surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}
            >
              {group.label === 'Articles & Publishing' ? '📰' : group.label === 'Community & Users' ? '👥' : group.label === 'Content & Engagement' ? '✨' : group.label === 'Services & Updates' ? '🔔' : '⚙'}
            </button>
          ))}
        </div>
      )}
      <style jsx>{`
        .admin-navigation { min-width: 0; }
        @media (max-width: 760px) {
          .admin-navigation {
            position: relative !important;
            top: auto !important;
            max-height: min(44vh, 380px);
            overflow-y: auto;
            overscroll-behavior: contain;
            -webkit-overflow-scrolling: touch;
          }
          .admin-navigation button { min-height: 38px; }
        }
      `}</style>
    </aside>
  );
}
