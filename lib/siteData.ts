import { unstable_cache } from 'next/cache';
import { supabase, Post } from '@/lib/supabase';
import { CATEGORIES, normalizeCategory } from '@/lib/theme';

export type RecentPost = Pick<Post, 'id' | 'title' | 'category' | 'tags' | 'image'>;

// These figures change infrequently, so share one cached result across
// the homepage and article pages instead of counting on every render.
export const getSiteHeaderStats = unstable_cache(
  async () => {
    const [
      { count: articleCount, error: articleError },
      { count: memberCount, error: memberError },
    ] = await Promise.all([
      supabase.from('posts').select('id', { count: 'exact', head: true }).eq('published', true),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'user'),
    ]);

    if (articleError) throw new Error(`Could not load article count: ${articleError.message}`);
    if (memberError) throw new Error(`Could not load member count: ${memberError.message}`);

    return {
      articleCount: articleCount ?? 0,
      memberCount: memberCount ?? null,
    };
  },
  ['naijatoday-site-header-stats-v1'],
  { revalidate: 3600, tags: ['site-header-stats'] }
);

// Navigation lists every configured category, including categories that
// currently have no published stories. Archive metadata independently keeps
// categories with fewer than three published stories out of search indexing.
export const getPublishedCategoryNames = unstable_cache(
  async (): Promise<string[]> => {
    const { data, error } = await supabase
      .from('posts')
      .select('category')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) throw new Error(`Could not load published categories: ${error.message}`);

    // Keep the published-category query as a health check, but do not use
    // article counts to hide valid categories from the site's navigation.
    for (const row of data ?? []) normalizeCategory(row.category, '');
    return CATEGORIES.map((category) => category.name);
  },
  ['naijatoday-published-category-names-v2'],
  { revalidate: 3600, tags: ['published-category-names'] }
);

// One shared published-story list supports relevant internal links on every article.
// Fetch one extra row so excluding the current article still leaves all 113
// currently published stories available as candidates for related-story ranking.
export const getRecentPublishedPosts = unstable_cache(
  async (): Promise<RecentPost[]> => {
    const { data, error } = await supabase
      .from('posts')
      .select('id,title,category,tags,image')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(114);

    if (error) throw new Error(`Could not load recent articles: ${error.message}`);
    return (data ?? []) as RecentPost[];
  },
  ['naijatoday-recent-published-posts-v1'],
  { revalidate: 3600, tags: ['recent-published-posts'] }
);
