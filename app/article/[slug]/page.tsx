import { notFound, permanentRedirect } from 'next/navigation';
import { getPostByIdSuffix, postPath } from '@/lib/posts';

type Props = {
  params: Promise<{ slug: string }>;
};

// Legacy article links were previously published without a category segment.
// Resolve by the stable post ID suffix and send visitors and search engines
// to the single canonical URL generated from the current published record.
export const dynamicParams = true;
export const revalidate = 3600;

export default async function LegacyArticlePage({ params }: Props) {
  const { slug } = await params;
  const post = await getPostByIdSuffix(slug);

  if (!post) notFound();

  permanentRedirect(postPath(post));
}
