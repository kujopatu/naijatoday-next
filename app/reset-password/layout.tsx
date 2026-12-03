import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Reset Password — NaijaToday',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false, noimageindex: true } },
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
