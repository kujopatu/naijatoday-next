import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import { getSiteHeaderStats } from '@/lib/siteData';
import { ForumThread } from '@/lib/forum';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import ThreadView from '@/components/ThreadView';

export const revalidate = 60;

type Props = { params: Promise<{ id: string }> };

async function getThread(idParam: string): Promise<ForumThread | null> {
  const id = Number(idParam);
  if (!Number.isFinite(id)) return null;
  try {
    const loadCachedThread = unstable_cache(
      async () => {
        const { data } = await supabase
          .from('forum_threads')
          .select('id,title,body,preview,category,author,author_email,replies,views,hot,pinned,closed,status,upvotes,created_at')
          .eq('id', id)
          .neq('status', 'pending')
          .maybeSingle();
        return (data as ForumThread | null) ?? null;
      },
      ['naijatoday-forum-thread-v1', String(id)],
      { revalidate: 60, tags: ['forum-thread', `forum-thread-${id}`] }
    );
    return await loadCachedThread();
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const thread = await getThread(id);
  if (!thread) return {};
  const title = thread.title?.trim() || 'Forum discussion';
  const description = (thread.preview || thread.body || 'Join the conversation on NaijaToday Forum.')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  const url = `https://naijatodayblog.com.ng/forum/${id}`;
  const image = `https://naijatodayblog.com.ng/forum/${id}/opengraph-image`;
  const bodyText = (thread.body || '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
  // Keep short, unanswered auto-created discussion stubs out of search indexes.
  // Their canonical URLs and Open Graph metadata remain available for sharing.
  const isThinUnansweredThread = bodyText.length < 400 && (thread.replies ?? 0) === 0;

  return {
    title: `${title} — NaijaToday Forum`,
    description,
    robots: isThinUnansweredThread ? { index: false, follow: true } : { index: true, follow: true },
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      siteName: 'NaijaToday',
      title,
      description,
      url,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function ThreadPage({ params }: Props) {
  const { id } = await params;
  const thread = await getThread(id);
  if (!thread) notFound();

  const headerStats = await getSiteHeaderStats();

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount} memberCount={headerStats.memberCount} />
      <BreakingNewsBar />
      <CategoryPills />
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '24px 16px' }}>
        <ThreadView thread={thread} />
      </div>
    </>
  );
}
