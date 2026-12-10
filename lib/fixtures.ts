export type Fixture = {
  id: string;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  kickoff_display: string | null;
  kickoff_at?: string | null;
  source_fixture_id?: string | null;
  status: 'upcoming' | 'live' | 'finished' | string;
  competition: string | null;
  active: boolean;
  sort_order: number | null;
  updated_at?: string | null;
};

// Imported fixtures and recent results are shown for the last 30 days and next 14 days.
// Manually managed rows without kickoff_at retain the recent-update fallback.
export function isFreshFixture(fixture: Fixture, now = Date.now()): boolean {
  if (fixture.kickoff_at) {
    const kickoffAt = Date.parse(fixture.kickoff_at);
    return Number.isFinite(kickoffAt)
      && kickoffAt >= now - 30 * 24 * 60 * 60 * 1000
      && kickoffAt <= now + 14 * 24 * 60 * 60 * 1000;
  }
  const updatedAt = Date.parse(fixture.updated_at ?? '');
  return Number.isFinite(updatedAt)
    && updatedAt <= now + 5 * 60 * 1000
    && now - updatedAt <= 7 * 24 * 60 * 60 * 1000;
}
