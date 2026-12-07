'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
declare global { interface Window { fbq?: (...args: unknown[]) => void; } }
export default function MetaPixelTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [consent, setConsent] = useState(false);
  const [pixelReady, setPixelReady] = useState(false);
  useEffect(() => {
    const readConsent = () => {
      try { setConsent(localStorage.getItem('naija_cookie_consent_v2') === 'accepted'); }
      catch { setConsent(false); }
    };
    const readPixelReady = () => setPixelReady(typeof window.fbq === 'function');
    readConsent();
    readPixelReady();
    window.addEventListener('naija:consent-change', readConsent);
    window.addEventListener('naija:pixel-ready', readPixelReady);
    return () => {
      window.removeEventListener('naija:consent-change', readConsent);
      window.removeEventListener('naija:pixel-ready', readPixelReady);
    };
  }, []);
  useEffect(() => {
    if (!consent || !pixelReady || typeof window.fbq !== 'function') return;
    window.fbq('track', 'PageView');
  }, [consent, pixelReady, pathname, searchParams]);
  return null;
}
