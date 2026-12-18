import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/theme';
import { categorySlug } from '@/lib/posts';
import { SITE_URL } from '@/lib/site';
import { getPublishedCategoryNames, getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import HomeFeed from '@/components/HomeFeed';
import MostReadSidebar from '@/components/MostReadSidebar';
import Breadcrumbs from '@/components/Breadcrumbs';

type Props = {
  params: Promise<{ slug: string }>;
};

export const revalidate = 300;

const FEED_POST_FIELDS = 'id,title,excerpt,category,image,author,read_time,breaking,hot,featured,published,views,upvotes,comments,created_at,tags,sponsored';

// Accepts the old site's URLs too, e.g. /category/Entertainment or
// /category/Relationship%20Advice, by normalising before matching.
function findCategoryBySlug(raw: string) {
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch { /* keep raw */ }
  const slug = categorySlug(decoded);
  const directMatch = CATEGORIES.find((c) => categorySlug(c.name) === slug);
  if (directMatch) return directMatch;
  // Legacy posts saved under "Nigeria" belong on the National category page.
  if (slug === 'nigeria') return CATEGORIES.find((c) => c.name === 'National');
  return undefined;
}

function categoryValues(name: string) {
  return name === 'National' ? ['National', 'Nigeria', 'News', 'National News'] : [name];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cat = findCategoryBySlug(slug);
  if (!cat) return {};

  const countQuery = supabase
    .from('posts')
    .select('id', { count: 'exact', head: true })
    .eq('published', true);
  const countRequest = cat.name === 'Transport'
    ? countQuery.or('category.eq.Transport,title.ilike.%transport%')
    : countQuery.in('category', categoryValues(cat.name));
  const { count: publishedCount, error: countError } = await countRequest;
  const hasEnoughPublishedStories = !countError && (publishedCount ?? 0) >= 3;

  const title = `${cat.name} News — NaijaToday`;
  const description = `Read the latest ${cat.name.toLowerCase()} news from Nigeria, with timely reports, explainers and updates selected for NaijaToday readers.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/category/${categorySlug(cat.name)}` },
    openGraph: { title, description, type: 'website', url: `${SITE_URL}/category/${categorySlug(cat.name)}` },
    ...(!hasEnoughPublishedStories ? { robots: { index: false, follow: true } } : {}),
  };
}

export async function generateStaticParams() {
  return CATEGORIES.map((c) => ({ slug: categorySlug(c.name) }));
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const cat = findCategoryBySlug(slug);
  if (!cat) notFound();

  let postsQuery = supabase
    .from('posts')
    .select(FEED_POST_FIELDS)
    .eq('published', true);

  // Transport coverage may be filed under a broader desk; include stories
  // whose headlines explicitly cover transport so this archive is useful.
  if (cat.name === 'Transport') {
    postsQuery = postsQuery.or('category.eq.Transport,title.ilike.%transport%');
  } else {
    postsQuery = postsQuery.in('category', categoryValues(cat.name));
  }

  const { data: posts, error: postsError } = await postsQuery
    .order('created_at', { ascending: false })
    .limit(200);

  const allPosts = posts ?? [];
  // Known category archives remain valid landing pages even when empty.
  // generateMetadata keeps archives with fewer than three published stories noindex.

  const [headerStats, categoryNames] = await Promise.all([
    getSiteHeaderStats().catch(() => ({ articleCount: allPosts.length, memberCount: null })),
    getPublishedCategoryNames().catch(() => [cat.name]),
  ]);

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount ?? allPosts.length} memberCount={headerStats.memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills categoryNames={categoryNames} />
      <div className="home-grid" style={{ maxWidth: 1200, margin: '0 auto', padding: '20px 16px' }}>
        <main style={{ minWidth: 0 }}>
          <Breadcrumbs items={[{ label: cat.name }]} />
          <h1 style={{ fontSize: 'clamp(28px,4vw,38px)', lineHeight: 1.15, fontFamily: 'Georgia,serif', margin: '18px 0 8px' }}>{cat.name} News in Nigeria</h1>
          <p style={{ color: '#718096', fontSize: 14, lineHeight: 1.7, margin: '0 0 18px' }}>Latest {cat.name.toLowerCase()} reports, explainers and updates for readers in Nigeria and beyond.</p>
          <HomeFeed posts={allPosts} title={`${cat.icon} ${cat.name}`} />
        </main>
        <aside>
          <MostReadSidebar posts={allPosts} />
        </aside>
      </div>
      <style>{`
        .home-grid { display: grid; grid-template-columns: 1fr 340px; gap: 24px; }
        @media (max-width: 900px) {
          .home-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </>
  );
}