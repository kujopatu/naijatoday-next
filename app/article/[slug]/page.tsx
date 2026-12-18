import { notFound, permanentRedirect } from 'next/navigation';
import { getPostByIdSuffix, postPath } from '@/lib/posts';

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = true;
export const revalidate = 3600;

// Support legacy article URLs that did not include a category segment.
// Resolve only by the stable six-character post ID suffix; unknown or
// unpublished articles remain genuine 404s.
export default async function LegacyArticlePage({ params }: Props) {
  const { slug } = await params;
  const post = await getPostByIdSuffix(slug);
  if (!post) notFound();

  permanentRedirect(postPath(post));
}
