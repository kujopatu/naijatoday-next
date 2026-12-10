import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { Fixture, isFreshFixture } from '@/lib/fixtures';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import FixturesList from '@/components/FixturesList';

// Scores change more often than articles, so refresh more frequently.
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Fixtures & Results — NaijaToday Sports',
  description: 'Follow upcoming football fixtures and results across the competitions covered by NaijaToday.',
};

export default async function ScoresPage() {
  const fixtureWindowStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const fixtureWindowEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data: fixtures }, { count: articleCount }, { count: memberCount }] = await Promise.all([
    supabase.from('fixtures').select('*').eq('active', true)
      .or(`kickoff_at.is.null,and(kickoff_at.gte.${fixtureWindowStart},kickoff_at.lte.${fixtureWindowEnd})`)
      .order('kickoff_at', { ascending: true, nullsFirst: false })
      .order('sort_order', { ascending: true }).limit(500),
    supabase.from('posts').select('*', { count: 'exact', head: true }).eq('published', true),
    supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'user'),
  ]);

  return (
    <>
      <SiteHeader articleCount={articleCount ?? 0} memberCount={memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills />
      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '24px 16px 36px' }}>
        <FixturesList fixtures={((fixtures ?? []) as Fixture[]).filter((fixture) => isFreshFixture(fixture))} />
      </main>
    </>
  );
}
