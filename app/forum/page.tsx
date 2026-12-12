import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import { ForumThread } from '@/lib/forum';
import { G } from '@/lib/theme';
import { getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import ForumList from '@/components/ForumList';

// Forum discussions remain dynamic, but the public list is cached briefly to avoid
// repeating a large Supabase read on every visitor request.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const getPublicForumThreads = unstable_cache(
  async () => {
    const { data, error } = await supabase.from('forum_threads')
      .select('id,title,preview,category,author,replies,views,hot,pinned,closed,upvotes,created_at')
      .neq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Could not load forum threads: ${error.message}`);
    return (data ?? []) as ForumThread[];
  },
  ['naijatoday-public-forum-threads-v1'],
  { revalidate: 60, tags: ['public-forum-threads'] }
);

export const metadata: Metadata = {
  title: 'Forum — NaijaToday',
  description: 'Community discussions — browse what Nigerians are talking about right now.',
};

export default async function ForumPage() {
  const [threads, headerStats] = await Promise.all([
    getPublicForumThreads(),
    getSiteHeaderStats(),
  ]);

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount} memberCount={headerStats.memberCount} />
      <BreakingNewsBar />
      <CategoryPills />
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px' }}>
        <div
          style={{
            marginBottom: 20,
            paddingBottom: 10,
            borderBottom: `2px solid ${G.green}`,
          }}
        >
          <h1 style={{ fontSize: 28, fontWeight: 700, fontFamily: 'Georgia,serif', margin: 0 }}>💬 Community Forum</h1>
        </div>
        <ForumList threads={threads} />
      </div>
    </>
  );
}
