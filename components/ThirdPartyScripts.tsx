'use client';
import { useEffect } from 'react';
const LIVE_HOSTS = ['naijatodayblog.com.ng', 'www.naijatodayblog.com.ng'];
const GA_ID = 'G-1K4GJFTWXC';
const META_PIXEL_ID = '4525219914426774';
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    __naijaAnalyticsLoaded?: boolean;
    __naijaMetaPixelLoaded?: boolean;
  }
}
function loadGoogleAnalytics() {
  if (window.__naijaAnalyticsLoaded) return;
  window.__naijaAnalyticsLoaded = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
  const inline = document.createElement('script');
  inline.text = `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', '${GA_ID}', { anonymize_ip: true });
  `;
  document.head.appendChild(inline);
}
function loadMetaPixel() {
  if (window.__naijaMetaPixelLoaded) return;
  window.__naijaMetaPixelLoaded = true;
  const inline = document.createElement('script');
  inline.text = `
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window, document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', '${META_PIXEL_ID}');
  `;
  document.head.appendChild(inline);
}
export default function ThirdPartyScripts() {
  useEffect(() => {
    if (!LIVE_HOSTS.includes(window.location.hostname)) return;
    const syncConsent = () => {
      let accepted = false;
      try { accepted = localStorage.getItem('naija_cookie_consent') === 'accepted'; } catch { accepted = false; }
      if (accepted) {
        loadGoogleAnalytics();
        loadMetaPixel();
        window.gtag?.('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
        window.fbq?.('consent', 'grant');
      } else {
        window.gtag?.('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
        window.fbq?.('consent', 'revoke');
      }
    };
    syncConsent();
    window.addEventListener('naija:consent-change', syncConsent);
    return () => window.removeEventListener('naija:consent-change', syncConsent);
  }, []);
  return null;
}
