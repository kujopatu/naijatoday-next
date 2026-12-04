import type { Metadata } from 'next';
import { getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import ProfileView from '@/components/ProfileView';

export const metadata: Metadata = {
  title: 'My Profile — NaijaToday',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false, noimageindex: true } },
};
export const revalidate = 300;

export default async function ProfilePage() {
  const { articleCount, memberCount } = await getSiteHeaderStats().catch(() => ({ articleCount: 0, memberCount: null }));
  return (
    <>
      <SiteHeader articleCount={articleCount ?? 0} memberCount={memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills />
      <ProfileView />
    </>
  );
}
