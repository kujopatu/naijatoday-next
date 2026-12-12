import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { ForumThread } from '@/lib/forum';
import { G } from '@/lib/theme';
import { getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import ForumList from '@/components/ForumList';

// Forum discussions are moderated frequently; always read the latest approved threads.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Forum — NaijaToday',
  description: 'Community discussions — browse what Nigerians are talking about right now.',
};

export default async function ForumPage() {
  const [{ data: threads }, headerStats] = await Promise.all([
    // Only approved threads are public; fetch only fields used by the forum list.
    supabase.from('forum_threads')
      .select('id,title,body,preview,category,author,author_email,replies,views,hot,pinned,closed,status,upvotes,created_at')
      .neq('status', 'pending')
      .order('created_at', { ascending: false }),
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
        <ForumList threads={(threads ?? []) as ForumThread[]} />
      </div>
    </>
  );
}
