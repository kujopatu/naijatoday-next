'use client';

import { useMemo, useState } from 'react';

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
];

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
}: Props) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string[]>(groups.map((group) => group.label));

  const searchableItems = useMemo(
    () => groups.flatMap((group) => group.items.map(([key, label]) => ({ key, label, group: group.label }))),
    [groups],
  );
  const results = search.trim()
    ? searchableItems.filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()))
    : [];
  const availableKeys = new Set(searchableItems.map((item) => item.key));
  const quickActions = QUICK_ACTIONS.filter(([key]) => availableKeys.has(key)).slice(0, isAdmin ? 6 : 4);
  const surface = darkMode ? '#111827' : '#f7f9fc';
  const activeBg = darkMode ? '#183b31' : '#e8f3ed';
  const accent = darkMode ? '#8bd2aa' : '#176b45';

  return (
    <aside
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
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { onNavigate(item.key); setSearch(''); }}
                  style={{
                    textAlign: 'left',
                    border: `1px solid ${item.key === activeSection ? accent : border}`,
                    background: item.key === activeSection ? activeBg : surface,
                    color: text,
                    borderRadius: 8,
                    padding: '9px 10px',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  <span>{item.label}</span>
                  <span style={{ display: 'block', color: muted, fontSize: 10, marginTop: 2 }}>{item.group}</span>
                </button>
              ))}
              {results.length === 0 && <div style={{ color: muted, fontSize: 12, padding: 8 }}>No matching feature.</div>}
            </div>
          ) : (
            <>
              <div style={{ color: muted, fontSize: 11, fontWeight: 800, margin: '16px 0 7px' }}>QUICK ACCESS</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {quickActions.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onNavigate(key)}
                    style={{
                      minHeight: 40,
                      padding: '7px 8px',
                      border: `1px solid ${key === activeSection ? accent : border}`,
                      background: key === activeSection ? activeBg : surface,
                      color: text,
                      borderRadius: 8,
                      textAlign: 'left',
                      fontSize: 11,
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          <div style={{ borderTop: `1px solid ${border}`, margin: '15px 0 10px' }} />
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            style={{
              width: '100%',
              textAlign: 'left',
              border: `1px solid ${activeSection === 'overview' ? accent : border}`,
              background: activeSection === 'overview' ? activeBg : surface,
              color: text,
              borderRadius: 8,
              padding: '10px',
              fontSize: 12,
              fontWeight: 750,
              cursor: 'pointer',
              marginBottom: 8,
            }}
          >
            📊 Dashboard overview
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
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '10px 7px',
                    border: 'none',
                    borderRadius: 7,
                    background: isActive ? activeBg : 'transparent',
                    color: isActive ? accent : text,
                    textAlign: 'left',
                    fontSize: 11,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <span>{group.label}</span>
                  <span aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                </button>
                {isExpanded && (
                  <div style={{ display: 'grid', gap: 3, padding: '2px 0 5px 7px' }}>
                    {group.items.map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onNavigate(key)}
                        aria-current={activeSection === key ? 'page' : undefined}
                        style={{
                          width: '100%',
                          border: `1px solid ${activeSection === key ? accent : 'transparent'}`,
                          background: activeSection === key ? activeBg : 'transparent',
                          color: activeSection === key ? accent : text,
                          borderRadius: 7,
                          padding: '8px 9px',
                          textAlign: 'left',
                          fontSize: 11,
                          fontWeight: activeSection === key ? 750 : 500,
                          cursor: 'pointer',
                        }}
                      >
                        {label}
                      </button>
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
          <button type="button" title="Dashboard overview" onClick={() => onNavigate('overview')} style={{ border: `1px solid ${border}`, background: activeSection === 'overview' ? activeBg : surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}>📊</button>
          {groups.map((group) => (
            <button
              key={group.label}
              type="button"
              title={group.label}
              onClick={() => { onCollapsedChange(false); setExpanded((current) => current.includes(group.label) ? current : [...current, group.label]); }}
              style={{ border: `1px solid ${border}`, background: surface, color: text, borderRadius: 8, padding: 9, cursor: 'pointer' }}
            >
              {group.label === 'Newsroom & Publishing' ? '📰' : group.label === 'Audience & Community' ? '👥' : group.label === 'Distribution' ? '↗' : group.label === 'Analytics & SEO' ? '▥' : '⚙'}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
