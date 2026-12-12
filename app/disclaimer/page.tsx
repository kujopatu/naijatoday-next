import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import LegalDoc from '@/components/LegalDoc';
import { DISCLAIMER } from '@/lib/legalContent';

export const metadata: Metadata = { title: 'Disclaimer — NaijaToday', description: 'Read NaijaToday’s disclaimer covering information accuracy, editorial content, third-party links, advertising and affiliate relationships.' };
export const revalidate = 300;

export default function Page() {
  return (
    <PageShell>
      <LegalDoc title="Disclaimer" sections={DISCLAIMER} />
    </PageShell>
  );
}
