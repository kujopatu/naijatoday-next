'use client';

import { useMemo, useState } from 'react';
import { Fixture } from '@/lib/fixtures';
import { useTheme } from './ThemeProvider';

type MatchView = 'all' | 'fixtures' | 'results';
type DateView = 'all' | 'today' | 'tomorrow' | 'week';

function dateKey(value: string | null | undefined): string {
  if (!value) return 'tbc';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'tbc';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function matchState(fixture: Fixture, now = Date.now()): 'upcoming' | 'live' | 'finished' | 'pending' {
  const hasScore = fixture.home_score !== null && fixture.away_score !== null;
  if (hasScore) return 'finished';
  if (fixture.status === 'live') return 'live';
  if (fixture.kickoff_at) {
    const kickoff = Date.parse(fixture.kickoff_at);
    if (Number.isFinite(kickoff) && kickoff < now) return 'pending';
  }
  return fixture.status === 'finished' ? 'pending' : 'upcoming';
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();
}

function formatDay(key: string): string {
  if (key === 'tbc') return 'Date to be confirmed';
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const today = dayStart(new Date());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (date.getTime() === today.getTime()) return 'Today';
  if (date.getTime() === tomorrow.getTime()) return 'Tomorrow';
  return date.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' });
}

function Team({ name, align }: { name: string; align: 'left' | 'right' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
      <span aria-hidden="true" style={{ width: 34, height: 34, flex: '0 0 34px', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'var(--background)', border: '1px solid var(--line)', color: 'var(--brand-deep)', fontSize: 10, fontWeight: 800 }}>
        {initials(name)}
      </span>
      <span title={name} style={{ fontSize: 13, fontWeight: 750, lineHeight: 1.25, overflowWrap: 'anywhere', textAlign: align }}>{name}</span>
    </div>
  );
}

function MatchCard({ fixture, featured = false }: { fixture: Fixture; featured?: boolean }) {
  const state = matchState(fixture);
  const finished = state === 'finished';
  const live = state === 'live';
  const hasScore = fixture.home_score !== null && fixture.away_score !== null;
  return (
    <article className={featured ? 'nt-match-card nt-featured-match' : 'nt-match-card'}>
      <div className="nt-match-topline">
        <span className="nt-competition">{fixture.competition || 'Other competition'}</span>
        <span className={live ? 'nt-status nt-status-live' : finished ? 'nt-status nt-status-finished' : 'nt-status'}>
          {live ? '● Live' : finished ? 'Full time' : state === 'pending' ? 'Result pending' : 'Upcoming'}
        </span>
      </div>
      <div className="nt-match-teams">
        <Team name={fixture.home_team} align="left" />
        <div className="nt-match-centre">
          {hasScore ? (
            <strong className="nt-score">{fixture.home_score} <span>:</span> {fixture.away_score}</strong>
          ) : (
            <strong className="nt-vs">VS</strong>
          )}
          <span className="nt-kickoff">{finished ? 'Full time' : fixture.kickoff_display || 'Time TBC'}</span>
        </div>
        <Team name={fixture.away_team} align="right" />
      </div>
    </article>
  );
}

export default function FixturesList({ fixtures }: { fixtures: Fixture[] }) {
  const { darkMode, card, border, text, muted } = useTheme();
  const [matchView, setMatchView] = useState<MatchView>('all');
  const [dateView, setDateView] = useState<DateView>('all');
  const [competition, setCompetition] = useState('all');
  const [search, setSearch] = useState('');

  const competitions = useMemo(
    () => Array.from(new Set(fixtures.map((fixture) => fixture.competition || 'Other'))).sort((a, b) => a.localeCompare(b)),
    [fixtures],
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const today = dayStart(now);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const term = search.trim().toLowerCase();

    return fixtures.filter((fixture) => {
      const state = matchState(fixture, now.getTime());
      if (matchView === 'fixtures' && state !== 'upcoming') return false;
      if (matchView === 'results' && state !== 'finished') return false;
      if (competition !== 'all' && (fixture.competition || 'Other') !== competition) return false;
      if (term && !`${fixture.home_team} ${fixture.away_team} ${fixture.competition || ''}`.toLowerCase().includes(term)) return false;
      if (dateView !== 'all') {
        if (!fixture.kickoff_at) return false;
        const kickoff = new Date(fixture.kickoff_at);
        if (!Number.isFinite(kickoff.getTime())) return false;
        const day = dayStart(kickoff);
        if (dateView === 'today' && day.getTime() !== today.getTime()) return false;
        if (dateView === 'tomorrow' && day.getTime() !== tomorrow.getTime()) return false;
        if (dateView === 'week' && (day < today || day >= weekEnd)) return false;
      }
      return true;
    }).sort((a, b) => {
      const aTime = a.kickoff_at ? Date.parse(a.kickoff_at) : Number.MAX_SAFE_INTEGER;
      const bTime = b.kickoff_at ? Date.parse(b.kickoff_at) : Number.MAX_SAFE_INTEGER;
      return matchView === 'results' ? bTime - aTime : aTime - bTime;
    });
  }, [fixtures, matchView, dateView, competition, search]);

  const nextMatch = matchView !== 'results'
    ? filtered.find((fixture) => matchState(fixture) === 'upcoming' && fixture.kickoff_at && Date.parse(fixture.kickoff_at) >= Date.now())
    : undefined;
  const listFixtures = filtered.filter((fixture) => fixture.id !== nextMatch?.id);
  const grouped = useMemo(() => {
    const groups = new Map<string, Fixture[]>();
    for (const fixture of listFixtures) {
      const key = dateKey(fixture.kickoff_at);
      groups.set(key, [...(groups.get(key) ?? []), fixture]);
    }
    return Array.from(groups.entries());
  }, [listFixtures]);

  const accent = darkMode ? '#35bd83' : '#008751';

  return (
    <section className="nt-fixtures-centre" style={{ color: text }}>
      <style>{`
        .nt-fixtures-centre { width: 100%; }
        .nt-sports-hero { background: linear-gradient(120deg, #073b2b 0%, #006b43 58%, #008751 100%); color: #fff; border-radius: 18px; padding: 25px 26px; margin-bottom: 18px; position: relative; overflow: hidden; }
        .nt-sports-hero:after { content: '⚽'; position: absolute; right: 28px; top: 8px; font-size: 92px; opacity: .10; transform: rotate(-14deg); pointer-events: none; }
        .nt-sports-kicker { font-size: 10px; font-weight: 850; letter-spacing: .16em; text-transform: uppercase; color: #b9f1d4; }
        .nt-sports-title { margin: 4px 0 3px; font: 700 clamp(25px, 4vw, 34px)/1.15 Georgia,serif; letter-spacing: -.02em; }
        .nt-sports-subtitle { color: #d7f2e5; font-size: 13px; max-width: 520px; }
        .nt-view-tabs, .nt-date-tabs { display: flex; flex-wrap: wrap; gap: 7px; }
        .nt-view-tabs { margin: 18px 0 12px; }
        .nt-filter-button { border: 1px solid ${border}; background: ${card}; color: ${muted}; padding: 8px 13px; border-radius: 999px; font-size: 12px; font-weight: 750; cursor: pointer; }
        .nt-filter-button[aria-pressed="true"] { background: ${accent}; border-color: ${accent}; color: white; }
        .nt-filter-row { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(180px, 230px); gap: 10px; margin: 13px 0 19px; }
        .nt-filter-input { min-width: 0; width: 100%; border: 1px solid ${border}; border-radius: 10px; padding: 10px 12px; background: ${card}; color: ${text}; font-size: 13px; }
        .nt-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 22px 0 10px; font-size: 14px; font-weight: 850; }
        .nt-match-card { background: ${card}; border: 1px solid ${border}; border-radius: 13px; padding: 13px 15px; min-width: 0; }
        .nt-featured-match { border-color: ${accent}; box-shadow: 0 8px 22px rgba(0,135,81,.10); }
        .nt-match-topline { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
        .nt-competition { color: ${muted}; font-size: 10px; font-weight: 850; letter-spacing: .07em; text-transform: uppercase; }
        .nt-status { color: ${muted}; font-size: 10px; font-weight: 800; text-transform: uppercase; white-space: nowrap; }
        .nt-status-live { color: #e05252; }
        .nt-status-finished { color: ${accent}; }
        .nt-match-teams { display: flex; align-items: center; gap: 10px; }
        .nt-match-centre { flex: 0 0 auto; min-width: 82px; display: flex; flex-direction: column; align-items: center; gap: 1px; }
        .nt-score { font-size: 20px; line-height: 1.2; font-weight: 900; font-variant-numeric: tabular-nums; }
        .nt-score span { color: ${muted}; padding: 0 2px; }
        .nt-vs { font-size: 14px; color: ${accent}; letter-spacing: .08em; }
        .nt-kickoff { color: ${muted}; font-size: 10px; text-align: center; }
        .nt-featured-label { color: ${accent}; font-size: 10px; font-weight: 900; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 8px; }
        .nt-day-heading { display: flex; align-items: center; gap: 10px; margin: 21px 0 9px; color: ${text}; font-size: 13px; font-weight: 850; }
        .nt-day-heading:after { content: ''; height: 1px; background: ${border}; flex: 1; }
        .nt-match-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .nt-empty { border: 1px dashed ${border}; border-radius: 14px; padding: 32px 18px; text-align: center; color: ${muted}; background: ${card}; }
        @media (max-width: 720px) {
          .nt-sports-hero { padding: 21px 18px; border-radius: 14px; }
          .nt-sports-hero:after { right: 10px; top: 18px; font-size: 65px; }
          .nt-filter-row { grid-template-columns: 1fr; }
          .nt-match-list { grid-template-columns: minmax(0, 1fr); }
          .nt-match-card { padding: 12px; }
          .nt-match-teams { gap: 6px; }
          .nt-match-centre { min-width: 66px; }
        }
      `}</style>

      <div className="nt-sports-hero">
        <div className="nt-sports-kicker">NaijaToday Sports</div>
        <h1 className="nt-sports-title">Fixtures &amp; Results</h1>
        <div className="nt-sports-subtitle">Your matchday centre for fixtures and results across the competitions we cover.</div>
      </div>

      <div className="nt-view-tabs" aria-label="Match type">
        {([['all', 'All matches'], ['fixtures', 'Fixtures'], ['results', 'Results']] as [MatchView, string][]).map(([value, label]) => (
          <button key={value} type="button" className="nt-filter-button" aria-pressed={matchView === value} onClick={() => setMatchView(value)}>{label}</button>
        ))}
      </div>

      <div className="nt-date-tabs" aria-label="Date filter">
        {([['all', 'All dates'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Next 7 days']] as [DateView, string][]).map(([value, label]) => (
          <button key={value} type="button" className="nt-filter-button" aria-pressed={dateView === value} onClick={() => setDateView(value)}>{label}</button>
        ))}
      </div>

      <div className="nt-filter-row">
        <input className="nt-filter-input" type="search" placeholder="Search a team or competition..." aria-label="Search teams or competitions" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="nt-filter-input" aria-label="Filter by competition" value={competition} onChange={(event) => setCompetition(event.target.value)}>
          <option value="all">All competitions</option>
          {competitions.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>

      {nextMatch && (
        <div>
          <div className="nt-featured-label">Next match</div>
          <MatchCard fixture={nextMatch} featured />
        </div>
      )}

      <div className="nt-section-heading">
        <span>{matchView === 'results' ? 'Recent results' : matchView === 'fixtures' ? 'Upcoming fixtures' : 'Match schedule'}</span>
        <span style={{ color: muted, fontSize: 11, fontWeight: 650 }}>{filtered.length} {filtered.length === 1 ? 'match' : 'matches'}</span>
      </div>

      {grouped.length ? grouped.map(([day, dayFixtures]) => (
        <section key={day}>
          <div className="nt-day-heading">{formatDay(day)}</div>
          <div className="nt-match-list">
            {dayFixtures.map((fixture) => <MatchCard key={fixture.id} fixture={fixture} />)}
          </div>
        </section>
      )) : (
        <div className="nt-empty">
          <div style={{ fontSize: 25, marginBottom: 7 }}>⚽</div>
          <div style={{ fontWeight: 800, color: text, marginBottom: 4 }}>
            {matchView === 'results' ? 'No verified results available yet' : 'No matches found'}
          </div>
          <div style={{ fontSize: 12 }}>
            {matchView === 'results'
              ? 'The current free data source has not supplied scores for the recent matches. We will show results when verified scores become available.'
              : 'Try another date, competition or search term.'}
          </div>
        </div>
      )}

      <p style={{ textAlign: 'center', fontSize: 11, color: muted, marginTop: 20 }}>
        Major European league fixtures and results: OpenFootball (CC0), refreshed daily when source data changes. Scores are not live.
      </p>
    </section>
  );
}
