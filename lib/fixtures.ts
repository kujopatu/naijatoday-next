export type Fixture = {
  id: number;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  kickoff_display: string | null;
  status: 'upcoming' | 'live' | 'finished' | string;
  competition: string | null;
  active: boolean;
  sort_order: number | null;
  updated_at?: string | null;
};

// Fixture rows without a canonical kickoff timestamp are shown only while recently maintained.
export function isFreshFixture(fixture: Fixture, now = Date.now()): boolean {
  const updatedAt = Date.parse(fixture.updated_at ?? '');
  return Number.isFinite(updatedAt) && updatedAt <= now + 5 * 60 * 1000 && now - updatedAt <= 7 * 24 * 60 * 60 * 1000;
}
