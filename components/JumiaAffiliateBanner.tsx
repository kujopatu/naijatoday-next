'use client';

import { useTheme } from './ThemeProvider';

const JUMIA_AFFILIATE_URL = 'https://jforce.jumia.com.ng/s/vmacdDy';

export default function JumiaAffiliateBanner() {
  const { darkMode, text, muted, border } = useTheme();

  return (
    <section
      aria-label="Jumia affiliate advertisement"
      style={{
        position: 'relative',
        overflow: 'hidden',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        alignItems: 'center',
        gap: 20,
        margin: '18px 0 26px',
        padding: 'clamp(18px, 3vw, 26px)',
        borderRadius: 16,
        border: `1px solid ${darkMode ? '#75421f' : '#f4c18e'}`,
        background: darkMode
          ? 'linear-gradient(115deg, #352014 0%, #4a2815 58%, #67330f 100%)'
          : 'linear-gradient(115deg, #fff7ed 0%, #ffedd5 58%, #fed7aa 100%)',
        color: darkMode ? '#fff7ed' : '#32180a',
      }}
    >
      <div style={{ position: 'relative', zIndex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            borderRadius: 999,
            padding: '4px 9px',
            background: '#f68b1e',
            color: '#241204',
            fontSize: 9,
            fontWeight: 900,
            letterSpacing: '1.1px',
          }}>ADVERTISEMENT</span>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', color: darkMode ? '#ffd4aa' : '#9a4b0b' }}>
            NAijaToday PARTNER OFFER
          </span>
        </div>
        <div style={{
          fontFamily: 'Georgia, serif',
          fontSize: 'clamp(23px, 3vw, 32px)',
          lineHeight: 1.12,
          fontWeight: 800,
          letterSpacing: '-.7px',
          maxWidth: 570,
        }}>
          Great finds. Everyday shopping.
        </div>
        <p style={{
          margin: '8px 0 0',
          maxWidth: 560,
          color: darkMode ? '#f5d9c2' : '#70401f',
          fontSize: 13,
          lineHeight: 1.6,
        }}>
          Explore electronics, fashion, home essentials and more on Jumia.
        </p>
        <div style={{ marginTop: 8, fontSize: 10, color: darkMode ? '#d8b9a0' : '#8a5a36' }}>
          NaijaToday may earn a commission if you shop through this link.
        </div>
      </div>

      <a
        href={JUMIA_AFFILIATE_URL}
        target="_blank"
        rel="sponsored noopener noreferrer"
        aria-label="Shop on Jumia — opens in a new tab"
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 9,
          minHeight: 46,
          padding: '0 19px',
          borderRadius: 9,
          background: '#f68b1e',
          color: '#241204',
          fontSize: 12,
          fontWeight: 900,
          textDecoration: 'none',
          whiteSpace: 'nowrap',
          boxShadow: '0 5px 14px rgba(126, 62, 9, .18)',
        }}
      >
        SHOP JUMIA <span aria-hidden="true" style={{ fontSize: 16 }}>↗</span>
      </a>

      <div aria-hidden="true" style={{
        position: 'absolute',
        right: 100,
        top: -70,
        width: 220,
        height: 220,
        borderRadius: '50%',
        border: `26px solid ${darkMode ? 'rgba(246,139,30,.09)' : 'rgba(246,139,30,.16)'}`,
        pointerEvents: 'none',
      }} />

      <style>{`
        @media (max-width: 560px) {
          .jumia-affiliate-placeholder {}
        }
        @media (max-width: 560px) {
          section[aria-label="Jumia affiliate advertisement"] {
            grid-template-columns: minmax(0, 1fr) !important;
            gap: 15px !important;
          }
          section[aria-label="Jumia affiliate advertisement"] a {
            width: 100%;
          }
        }
      `}</style>
    </section>
  );
}
