import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import LegalDoc from '@/components/LegalDoc';
import { PRIVACY } from '@/lib/legalContent';

export const metadata: Metadata = { title: 'Privacy Policy — NaijaToday', description: 'Learn how NaijaToday collects, uses, stores and protects personal information, and how cookies, analytics and advertising choices work.' };
export const revalidate = 300;

export default function Page() {
  return (
    <PageShell>
      <LegalDoc icon="🔒" title="Privacy Policy" intro="This policy explains how NaijaToday collects, uses, and protects personal information. We aim to handle personal information responsibly and in line with applicable Nigerian data-protection requirements." sections={PRIVACY} />
    </PageShell>
  );
}
