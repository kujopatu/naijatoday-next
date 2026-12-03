import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';

export const metadata: Metadata = {
  title: 'Editorial Workspace — NaijaToday',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false, noimageindex: true } },
};

// Gives /admin the same header, breaking-news bar and category pills as the
// rest of the site, so there is always a Home link and navigation.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <PageShell>{children}</PageShell>;
}
