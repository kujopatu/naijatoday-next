import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { getPostByIdSuffix, postPath } from '@/lib/posts';

type Props = {
  params: Promise<{ category: string }>;
};

// Legacy article links were previously published without a category segment.
// This route shares the [category] segment name with the canonical article
// route so Next.js can resolve both route patterns without a slug-name clash.
// Resolve the legacy URL segment by stable post ID suffix and redirect to the
// canonical URL generated from the current published record.
export const dynamicParams = true;
export const revalidate = 3600;

export default async function LegacyArticlePage({ params }: Props) {
  const { category } = await params;
  const post = await getPostByIdSuffix(category);

  if (!post) {
    // The original record may no longer exist. Preserve the article title
    // from a legacy URL and send readers to search instead of a dead 404.
    const searchTitle = category
      .replace(/-[0-9a-f]{6}$/i, '')
      .replace(/-/g, ' ')
      .trim();
    if (/[0-9a-f]{6}$/i.test(category) && searchTitle.length > 5) {
      redirect(`/search?q=${encodeURIComponent(searchTitle)}`);
    }
    notFound();
  }

  permanentRedirect(postPath(post));
}
