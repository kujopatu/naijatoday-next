import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { supabase, Post } from './supabase';

export function slugify(title: string | null | undefined): string {
  if (!title) return 'article';
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\\s-]/g, '')
    .trim()
    .replace(/\\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

export function categorySlug(category: string | null | undefined): string {
  if (!category) return 'news';
  return (
    String(category)
      .toLowerCase()
      .replace(/[^a-z0-9\\s-]/g, '')
      .trim()
      .replace(/\\s+/g, '-')
      .replace(/-+/g, '-') || 'news'
  );
}

export function postPath(post: Pick<Post, 'id' | 'title' | 'category'>): string {
  return `/article/${categorySlug(post.category)}/${slugify(post.title)}-${String(
    post.id
  ).slice(-6)}`;
}

// Look up a published article by its stable UUID suffix. The suffix remains
// valid when an article's title or category changes, so legacy URLs can be
// redirected to the current canonical path instead of returning a false 404.
export const getPostByIdSuffix = cache(async function getPostByIdSuffix(
  slugParam: string
): Promise<Post | null> {
  const idSuffix = slugParam.slice(-6).toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(idSuffix)) return null;

  try {
    const loadCandidates = unstable_cache(
      async () => {
        const { data, error } = await supabase
          .from('posts')
          .select('*')
          .eq('published', true)
          .eq('id_suffix', idSuffix)
          .limit(10);
        if (error || !data) return null;
        return data as Post[];
      },
      ['naijatoday-public-post-by-suffix-v1', idSuffix],
      { revalidate: 3600, tags: ['published-posts'] }
    );
    const candidates = await loadCandidates();
    if (!candidates) return null;

    const match = candidates.find(
      (post) => String(post.id).slice(-6).toLowerCase() === idSuffix
    );
    return (match as Post | undefined) ?? null;
  } catch {
    return null;
  }
});

// Keep the existing category/slug route API. Resolve by the stable suffix,
// then let ArticlePage permanently redirect any old category or title to the
// one canonical URL generated from the current database record.
export const getPostBySlug = cache(async function getPostBySlug(
  _categoryParam: string,
  slugParam: string
): Promise<Post | null> {
  return getPostByIdSuffix(slugParam);
});

export async function getAllPublishedPostPaths() {
  try {
    const { data } = await supabase
      .from('posts')
      .select('id, title, category')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(200);

    const paths: { category: string; slug: string }[] = (data ?? []).map((p) => ({
      category: categorySlug(p.category),
      slug: `${slugify(p.title)}-${String(p.id).slice(-6)}`,
    }));

    return paths;
  } catch {
    return [] as { category: string; slug: string }[];
  }
}
