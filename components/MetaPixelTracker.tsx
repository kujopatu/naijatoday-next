'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
declare global { interface Window { fbq?: (...args: unknown[]) => void; } }
export default function MetaPixelTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    const readConsent = () => {
      try { setConsent(localStorage.getItem('naija_cookie_consent_v2') === 'accepted'); }
      catch { setConsent(false); }
    };
    readConsent();
    window.addEventListener('naija:consent-change', readConsent);
    return () => window.removeEventListener('naija:consent-change', readConsent);
  }, []);
  useEffect(() => {
    if (!consent || typeof window.fbq !== 'function') return;
    window.fbq('track', 'PageView');
  }, [consent, pathname, searchParams]);
  return null;
}
