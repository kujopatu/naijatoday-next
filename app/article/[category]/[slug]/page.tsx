import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPostBySlug } from '@/lib/posts';
import { getRecentPublishedPosts, getSiteHeaderStats } from '@/lib/siteData';
import { toCloudinaryWm, watermarkHtml } from '@/lib/watermark';
import { supabase, Post } from '@/lib/supabase';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import ArticleView from '@/components/article/ArticleView';
import JsonLd from '@/components/JsonLd';
import { SITE_URL } from '@/lib/site';
import { categorySlug, postPath } from '@/lib/posts';

type Props = {
  params: Promise<{ category: string; slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params;
  const duplicateRedirect = duplicateArticleRedirects[slug.slice(-6).toLowerCase()];
  if (duplicateRedirect) permanentRedirect(duplicateRedirect);

  const post = await getPostBySlug(category, slug);
  if (!post) return {};

  // Link previews (WhatsApp, Facebook, X) carry the NaijaToday watermark, as on the old site.
  const image = new URL(toCloudinaryWm(post.image, 1200, 'jpg') ?? '/og-image.jpg', SITE_URL).toString();
  const shareTitle = post.seo_title?.trim() || post.title;
  const shareDescription = post.seo_description?.trim() || post.excerpt || undefined;
  const canonicalUrl = new URL(postPath(post), SITE_URL).toString();

  return {
    title: `${post.seo_title?.trim() || post.title} | NaijaToday`,
    description: post.seo_description?.trim() || post.excerpt || undefined,
    keywords: post.tags?.length ? post.tags : [post.category, 'Nigeria news'].filter(Boolean),
    openGraph: {
      title: shareTitle,
      description: shareDescription,
      siteName: 'NaijaToday',
      locale: 'en_NG',
      images: [{ url: image, alt: shareTitle }],
      type: 'article',
      publishedTime: post.published_at || post.created_at,
      url: canonicalUrl,
      modifiedTime: post.updated_at || post.published_at || post.created_at,
      authors: [post.author || 'NaijaToday Desk'],
      tags: post.tags ?? [],
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description: shareDescription,
      images: [{ url: image, alt: shareTitle }],
    },
    alternates: { canonical: canonicalUrl },
  };
}

const duplicateArticleRedirects: Record<string, string> = {
  // Correct the legacy Forum URL after reclassifying this political report.
  d4e335: '/article/politics/2027-presidency-why-opposition-coalition-is-withholding-consensus-candidates-identity-baba-ahmed-d4e335',
  // Older duplicate records now point to the retained canonical article.
  ecd5f4: '/article/sports/spain-storm-into-the-world-cup-final-how-they-silenced-france-and-who-they-face-next-27a2bb',
  '9dac17': '/article/lifestyle/10-things-nigerians-do-abroad-that-they-would-never-do-back-home-569c64',
  '4742e2': '/article/business/how-to-avoid-real-estate-fraud-in-nigeria-even-celebrities-get-caught-out-c929d4',
  '7788f7': '/article/jobs/the-complete-2026-guide-to-changing-your-state-of-service-4118c3',
};

export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  // Build article pages on demand instead of pre-rendering up to 200 posts.
  // dynamicParams + ISR still cache each requested article and preserve SEO metadata.
  return [];
}

export default async function ArticlePage({ params }: Props) {
  const { category, slug } = await params;
  const duplicateRedirect = duplicateArticleRedirects[slug.slice(-6).toLowerCase()];
  if (duplicateRedirect) permanentRedirect(duplicateRedirect);

  const post = await getPostBySlug(category, slug);
  if (!post) notFound();

  // Normalize legacy article URLs (older punctuation/dash variants) to one stable URL.
  const canonicalPath = postPath(post);
  if (`/article/${category}/${slug}` !== canonicalPath) permanentRedirect(canonicalPath);

  const [recentPosts, headerStats, { data: authorProfile }] = await Promise.all([
    getRecentPublishedPosts().catch(() => []),
    getSiteHeaderStats().catch(() => ({ articleCount: null, memberCount: null })),
    post.author && post.author !== 'NaijaToday Desk'
      ? supabase.from('author_profiles').select('bio,avatar_url,role_title').eq('author_name', post.author).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Adjacent stories use the already-cached recent list; no additional query is needed.
  const orderedRecent = recentPosts as Post[];
  const currentIndex = orderedRecent.findIndex((item) => item.id === post.id);
  const navigation = currentIndex >= 0
    ? {
        newer: currentIndex > 0 ? orderedRecent[currentIndex - 1] : null,
        older: currentIndex < orderedRecent.length - 1 ? orderedRecent[currentIndex + 1] : null,
      }
    : { newer: null, older: null };

  // Use the same optimized image for structured data and social previews.
  const image = new URL(toCloudinaryWm(post.image, 1200, 'jpg') ?? '/og-image.jpg', SITE_URL).toString();

  // Rank cached recent stories by shared tags and category; use newest stories as a fallback.
  const myTags = new Set((post.tags ?? []).map((t: string) => t.toLowerCase()));
  const related = (recentPosts.filter((p) => p.id !== post.id) as Post[])
    .map((p, index) => ({
      p,
      index,
      score: (p.tags ?? []).filter((t: string) => myTags.has(t.toLowerCase())).length * 10
        + (p.category?.toLowerCase() === post.category?.toLowerCase() ? 6 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3)
    .map((x) => x.p);

  return (
    <>
      <SiteHeader articleCount={headerStats.articleCount ?? 0} memberCount={headerStats.memberCount} />
      <BreakingNewsBar />
      <CategoryPills />
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: post.title,
            description: post.excerpt ?? '',
            image: [image],
            datePublished: (post as typeof post & { published_at?: string | null }).published_at || post.created_at,
            dateModified: post.updated_at || (post as typeof post & { published_at?: string | null }).published_at || post.created_at,
            author: { '@type': 'Person', name: post.author || 'NaijaToday Desk' },
            publisher: { '@type': 'NewsMediaOrganization', '@id': `${SITE_URL}/#publisher`, name: 'NaijaToday', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 } },
            url: `${SITE_URL}${postPath(post)}`,
            mainEntityOfPage: `${SITE_URL}${postPath(post)}`,
            articleSection: post.category || 'News',
            isAccessibleForFree: true,
            keywords: (post.tags ?? []).join(', '),
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
              { '@type': 'ListItem', position: 2, name: post.category || 'News', item: `${SITE_URL}/category/${post.category?.toLowerCase() === 'nigeria' ? 'national' : categorySlug(post.category)}` },
              { '@type': 'ListItem', position: 3, name: post.title, item: `${SITE_URL}${postPath(post)}` },
            ],
          },
        ]}
      />
      <ArticleView post={post} html={watermarkHtml(post.content ?? '')} related={related} navigation={navigation} authorProfile={authorProfile ?? null} />
    </>
  );
}
