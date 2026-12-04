import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import Link from 'next/link';
import { supabase, PostPreview } from '@/lib/supabase';
import { getSiteHeaderStats } from '@/lib/siteData';
import { CATEGORIES, G } from '@/lib/theme';
import { categorySlug } from '@/lib/posts';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import PostCard from '@/components/PostCard';

type Props = {
  searchParams: Promise<{ q?: string; tag?: string; page?: string }>;
};

const PAGE_SIZE = 20;
const FEED_POST_FIELDS = 'id,title,excerpt,category,image,author,read_time,breaking,hot,featured,published,views,upvotes,comments,created_at,tags,sponsored';
const QUICK_CATEGORIES = ['National', 'Politics', 'Business', 'Economy', 'Entertainment', 'Sports', 'Technology', 'Jobs', 'Education'];

const getCachedSearchResults = (mode: 'tag' | 'query', term: string, page: number) => unstable_cache(
  async () => {
    let request = supabase
      .from('posts')
      .select(FEED_POST_FIELDS, { count: 'exact' })
      .eq('published', true);
    if (mode === 'tag') {
      request = request.contains('tags', [term]);
    } else {
      const escaped = term.replace(/[%_]/g, '\\const QUICK_CATEGORIES = ['National', 'Politics', 'Business', 'Economy', 'Entertainment', 'Sports', 'Technology', 'Jobs', 'Education'];
');
      request = request.or(`title.ilike.%${escaped}%,excerpt.ilike.%${escaped}%,category.ilike.%${escaped}%,author.ilike.%${escaped}%`);
    }
    const { data, count, error } = await request
      .order('created_at', { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (error) return { data: [] as PostPreview[], count: 0 };
    return { data: (data ?? []) as PostPreview[], count: count ?? 0 };
  },
  ['naijatoday-search-results-v1', mode, term.toLowerCase(), String(page)],
  { revalidate: 300, tags: ['published-posts', 'search-results'] }
)();

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q, tag } = await searchParams;
  if (tag) return { title: `#${tag} — NaijaToday`, robots: { index: false, follow: true } };
  return { title: q ? `Search: ${q} — NaijaToday` : 'Search — NaijaToday', robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const { q, tag, page } = await searchParams;
  const query = (q ?? '').trim().slice(0, 100);
  const tagQuery = (tag ?? '').trim().slice(0, 60);
  const requestedPage = Number.parseInt(page ?? '1', 10);
  const currentPage = Number.isFinite(requestedPage) ? Math.max(1, Math.min(requestedPage, 500)) : 1;
  const start = (currentPage - 1) * PAGE_SIZE;

  let results: PostPreview[] = [];
  let resultCount = 0;

  if (tagQuery) {
    const cached = await getCachedSearchResults('tag', tagQuery, currentPage);
    results = cached.data;
    resultCount = cached.count;
  } else if (query.length > 1) {
    const cached = await getCachedSearchResults('query', query, currentPage);
    results = cached.data;
    resultCount = cached.count;
  }

  const headerStats = await getSiteHeaderStats().catch(() => ({ articleCount: 0, memberCount: null }));
  const totalPages = Math.max(1, Math.ceil(resultCount / PAGE_SIZE));
  const pageHref = (pageNumber: number) => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (tagQuery) params.set('tag', tagQuery);
    params.set('page', String(pageNumber));
    return `/search?${params.toString()}`;
  };

  const quickCategories = QUICK_CATEGORIES
    .map((name) => CATEGORIES.find((category) => category.name === name))
    .filter((category): category is (typeof CATEGORIES)[number] => Boolean(category));

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount ?? 0} memberCount={headerStats.memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills />
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '26px 16px 40px' }}>
        <div style={{ marginBottom: 24 }}>
          <div style={{ color: G.green, fontSize: 10, fontWeight: 800, letterSpacing: '1.5px', marginBottom: 7 }}>DISCOVER NAIJATODAY</div>
          <h1 style={{ fontSize: 25, fontWeight: 800, fontFamily: 'Georgia,serif', margin: '0 0 7px' }}>
            {tagQuery ? `#${tagQuery}` : query ? `Search results for “${query}”` : 'Find the stories that matter'}
          </h1>
          <div style={{ fontSize: 13, color: '#8892a4' }}>
            {query.length > 1 || tagQuery
              ? `${resultCount.toLocaleString()} article${resultCount !== 1 ? 's' : ''} found`
              : 'Search Nigerian news, people, topics and updates.'}
          </div>
        </div>

        <section aria-label="Browse popular categories" style={{ marginBottom: 24, padding: 17, border: '1px solid #e2e8f0', borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 12 }}>Explore popular categories</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {quickCategories.map((category) => (
              <Link key={category.name} href={`/category/${categorySlug(category.name)}`} style={{ textDecoration: 'none', color: '#425248', background: '#f0f7f3', border: '1px solid #dcebe1', borderRadius: 20, padding: '7px 12px', fontSize: 12, fontWeight: 700 }}>
                {category.icon} {category.name}
              </Link>
            ))}
          </div>
        </section>

        {query.length < 2 && !tagQuery ? (
          <div style={{ textAlign: 'center', padding: '30px 18px', color: '#8892a4', background: '#f8faf9', borderRadius: 12 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🔎</div>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 5 }}>Ready when you are</div>
            <div style={{ fontSize: 13 }}>Use the search bar above to find an article or topic.</div>
          </div>
        ) : results.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#8892a4', background: '#f8faf9', borderRadius: 12 }}>
            <div style={{ fontSize: 42, marginBottom: 12 }}>🔍</div>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>No matching articles yet</div>
            <div style={{ fontSize: 13 }}>Try another keyword or browse one of the categories above.</div>
          </div>
        ) : (
          <>
            {results.map((post) => <PostCard key={post.id} post={post} />)}
            {totalPages > 1 && (
              <nav aria-label="Search result pages" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 22 }}>
                {currentPage > 1
                  ? <Link href={pageHref(currentPage - 1)} style={{ color: G.green, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>← Previous</Link>
                  : <span style={{ color: '#9ca3af', fontSize: 13 }}>← Previous</span>}
                <span aria-live="polite" style={{ fontSize: 13, color: '#8892a4' }}>Page {currentPage} of {totalPages}</span>
                {currentPage < totalPages
                  ? <Link href={pageHref(currentPage + 1)} style={{ color: G.green, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>Next →</Link>
                  : <span style={{ color: '#9ca3af', fontSize: 13 }}>Next →</span>}
              </nav>
            )}
          </>
        )}
      </div>
    </>
  );
}
