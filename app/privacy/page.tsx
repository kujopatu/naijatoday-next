import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import LegalDoc from '@/components/LegalDoc';
import { PRIVACY } from '@/lib/legalContent';

export const metadata: Metadata = { title: 'Privacy Policy — NaijaToday', description: 'How NaijaToday collects, uses and protects your personal information.' };
export const revalidate = 86400;

export default function Page() {
  return (
    <PageShell>
      <LegalDoc icon="🔒" title="Privacy Policy" intro="This policy explains how NaijaToday collects, uses, and protects personal information. We aim to handle personal information responsibly and in line with applicable Nigerian data-protection requirements." sections={PRIVACY} />
    </PageShell>
  );
}
