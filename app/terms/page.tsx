import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import LegalDoc from '@/components/LegalDoc';
import { TERMS } from '@/lib/legalContent';

export const metadata: Metadata = { title: 'Terms of Service — NaijaToday', description: 'Read the terms for using NaijaToday, including content rights, user conduct, accounts, third-party links, advertising and legal enquiries.' };
export const revalidate = 300;

export default function Page() {
  return (
    <PageShell>
      <LegalDoc icon="📜" title="Terms of Service" intro="Please read these Terms carefully before using NaijaToday. By accessing naijatodayblog.com.ng you agree to these terms." sections={TERMS} />
    </PageShell>
  );
}
