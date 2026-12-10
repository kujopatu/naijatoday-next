import { notFound, permanentRedirect } from 'next/navigation';
import { getPostByIdSuffix, postPath } from '@/lib/posts';

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = true;
export const revalidate = 3600;

// Older NaijaToday links used /article/{slug} without a category segment.
// Resolve the stable post ID suffix and send valid published stories to their
// current category/title URL. Unknown or unpublished records remain real 404s.
export default async function LegacyArticlePage({ params }: Props) {
  const { slug } = await params;
  const post = await getPostByIdSuffix(slug);
  if (!post) notFound();

  permanentRedirect(postPath(post));
}
