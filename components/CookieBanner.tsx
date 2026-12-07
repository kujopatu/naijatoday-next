'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { G } from '@/lib/theme';
export default function CookieBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(localStorage.getItem('naija_cookie_consent_v2') === null); } catch { setShow(true); }
    const openSettings = () => setShow(true);
    window.addEventListener('naija:open-cookie-settings', openSettings);
    return () => window.removeEventListener('naija:open-cookie-settings', openSettings);
  }, []);
  if (!show) return null;
  const choose = (value: 'accepted' | 'declined') => {
    try { localStorage.setItem('naija_cookie_consent_v2', value); } catch { /* optional tools stay disabled if storage is unavailable */ }
    window.dispatchEvent(new Event('naija:consent-change'));
    setShow(false);
  };
  return (
    <div role="dialog" aria-label="Cookie preferences" aria-live="polite" style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: '#0f1117', borderTop: '2px solid ' + G.green, padding: '16px 24px', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, boxShadow: '0 -4px 20px rgba(0,0,0,0.5)' }}>
      <div style={{ flex: 1, minWidth: 250 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0', marginBottom: 4 }}>🍪 Cookie preferences</div>
        <div style={{ fontSize: 12, color: '#8892a4', lineHeight: 1.6 }}>
          Essential storage supports site functions. If you accept optional tools, we use analytics, social-media measurement and Monetag advertising technologies, which may use cookies or similar storage. You can change your choice later in Cookie Settings. Read our{' '}
          <Link href="/privacy" style={{ color: G.green, textDecoration: 'underline' }}>Privacy Policy</Link>.
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
        <button onClick={() => choose('declined')} style={{ background: 'none', color: '#8892a4', border: '1px solid #252a36', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Decline Optional</button>
        <button onClick={() => choose('accepted')} style={{ background: G.green, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Accept Optional</button>
      </div>
    </div>
  );
}
