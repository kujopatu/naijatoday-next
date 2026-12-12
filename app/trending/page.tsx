import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { supabase, PostPreview } from '@/lib/supabase';
import { getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import PostCard from '@/components/PostCard';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Trending — NaijaToday',
  description: 'Catch up on trending Nigerian news and popular stories, ranked by recent reader interest and engagement on NaijaToday.',
};

// Ported exactly from the original TrendingPage's scoring function:
// a Reddit-style "hotness" score — engagement weighted, decaying with age.
function scorePost(p: PostPreview): number {
  const views = typeof p.views === 'number' ? p.views : 0;
  const upvotes = typeof p.upvotes === 'number' ? p.upvotes : 0;
  const comments = typeof p.comments === 'number' ? p.comments : 0;
  const hoursOld = p.created_at
    ? Math.max(0, (Date.now() - new Date(p.created_at).getTime()) / 3600000)
    : 48;
  const engagement = upvotes * 3 + comments * 5 + views / 50;
  return engagement / Math.pow(hoursOld + 2, 1.5);
}

const TRENDING_POST_FIELDS = 'id,title,excerpt,category,image,author,read_time,breaking,hot,featured,published,views,upvotes,comments,created_at,tags,sponsored';

const getTrendingPosts = unstable_cache(
  async () => {
    const { data, error } = await supabase.from('posts')
      .select(TRENDING_POST_FIELDS)
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) throw new Error(`Could not load trending stories: ${error.message}`);
    return (data ?? []) as PostPreview[];
  },
  ['naijatoday-trending-posts-v1'],
  { revalidate: 60, tags: ['trending-posts'] }
);

export default async function TrendingPage() {
  const [allPosts, headerStats] = await Promise.all([
    getTrendingPosts(),
    getSiteHeaderStats().catch(() => ({ articleCount: null, memberCount: null })),
  ]);
  const scored = allPosts
    .map((p) => ({ post: p, score: scorePost(p) }))
    .sort((a, b) => b.score - a.score);

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount ?? allPosts.length} memberCount={headerStats.memberCount} />
      <BreakingNewsBar />
      <CategoryPills />
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 12,
            marginBottom: 16,
            paddingBottom: 10,
            borderBottom: '2px solid #008751',
            flexWrap: 'wrap',
          }}
        >
          <h1 style={{ fontSize: 28, fontWeight: 700, fontFamily: 'Georgia,serif', margin: 0 }}>
            🔥 Trending Right Now
          </h1>
          <span style={{ fontSize: 12, color: '#8892a4' }}>
            Hot stories — engagement & recency combined
          </span>
        </div>

        {scored.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#8892a4' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🔍</div>
            <div>No articles published yet.</div>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
              gap: 12,
            }}
          >
            {scored.map(({ post: p }) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
