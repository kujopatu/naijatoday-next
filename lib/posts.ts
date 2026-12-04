import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { supabase, Post } from './supabase';

export function slugify(title: string | null | undefined): string {
  if (!title) return 'article';
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

export function categorySlug(category: string | null | undefined): string {
  if (!category) return 'news';
  return (
    String(category)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'news'
  );
}

export function postPath(post: Pick<Post, 'id' | 'title' | 'category'>): string {
  return `/article/${categorySlug(post.category)}/${slugify(post.title)}-${String(
    post.id
  ).slice(-6)}`;
}

// React cache deduplicates metadata and page-render lookups within one request.
export const getPostBySlug = cache(async function getPostBySlug(
  categoryParam: string,
  slugParam: string
): Promise<Post | null> {
  const idSuffix = slugParam.slice(-6).toLowerCase();
  if (idSuffix.length !== 6) return null;

  try {
    // Fetch the article in the suffix lookup itself. The previous two-step
    // lookup fetched id/category first, then made a second request for the
    // complete row. Published suffixes were checked for collisions before
    // this change; retain the category and UUID-suffix validation regardless.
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
      (p) =>
        categorySlug(p.category) === categoryParam &&
        String(p.id).slice(-6).toLowerCase() === idSuffix
    );
    if (!match) return null;

    return match as Post;
  } catch {
    return null;
  }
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
