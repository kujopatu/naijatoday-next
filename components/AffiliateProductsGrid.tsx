'use client';

import { useEffect, useState } from 'react';
import { AffiliateProduct } from '@/lib/affiliate-products';
import { useTheme } from './ThemeProvider';

export default function AffiliateProductsGrid({
  products,
  compact = false,
}: {
  products: AffiliateProduct[];
  compact?: boolean;
}) {
  const { card, border, text, muted, darkMode } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visibleCount, setVisibleCount] = useState(3);
  const maxIndex = Math.max(0, products.length - visibleCount);

  useEffect(() => {
    const updateVisibleCount = () => setVisibleCount(window.innerWidth <= 680 ? 1 : window.innerWidth <= 900 ? 2 : 3);
    updateVisibleCount();
    window.addEventListener('resize', updateVisibleCount);
    return () => window.removeEventListener('resize', updateVisibleCount);
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [products.length]);

  useEffect(() => {
    if (paused || products.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => current >= maxIndex ? 0 : current + 1);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused, products.length, maxIndex]);

  if (!products.length) return null;

  const move = (direction: number) => {
    setActiveIndex((current) => {
      const next = current + direction;
      return next < 0 ? maxIndex : next > maxIndex ? 0 : next;
    });
  };

  return (
    <section
      aria-label="Featured products and deals"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
      style={{
        margin: '0 0 16px',
        padding: compact ? '13px 14px 11px' : '18px',
        border: `1px solid ${border}`,
        borderRadius: 13,
        background: card,
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 11 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: '1.1px', color: '#e87918', marginBottom: 2 }}>PARTNER OFFERS</div>
          <h2 style={{ margin: 0, color: text, fontFamily: 'Georgia,serif', fontSize: compact ? 19 : 25, lineHeight: 1.2 }}>Featured products & deals</h2>
          <p style={{ margin: '3px 0 0', color: muted, fontSize: 11 }}>Discover offers from our partners.</p>
        </div>
        <a href="/deals" style={{ flex: '0 0 auto', color: darkMode ? '#fdba74' : '#b45309', fontSize: 11, fontWeight: 800, textDecoration: 'none' }}>All deals ↗</a>
      </div>

      <div style={{ overflow: 'hidden', width: '100%' }}>
        <div
          className="naija-deal-track"
          style={{
            display: 'flex',
            transform: `translateX(calc(${activeIndex} * -1 * var(--deal-step, 33.333333%)))`,
            transition: 'transform 550ms cubic-bezier(.22,.75,.25,1)',
            willChange: 'transform',
          }}
        >
          {products.map((product) => (
            <article
              key={product.id}
              style={{
                flex: '0 0 33.333333%',
                minWidth: 0,
                padding: '0 6px',
                display: 'flex',
              }}
              className="naija-deal-slide"
            >
              <div style={{ width: '100%', minWidth: 0, border: `1px solid ${border}`, borderRadius: 10, overflow: 'hidden', display: 'flex', background: darkMode ? '#151b28' : '#fff' }}>
                {product.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image_url} alt={product.title} loading="lazy" style={{ width: '37%', minWidth: 82, height: 112, objectFit: 'cover', background: darkMode ? '#171d29' : '#f3f4f6' }} />
                ) : (
                  <div aria-hidden="true" style={{ width: '37%', minWidth: 82, display: 'grid', placeItems: 'center', background: darkMode ? '#171d29' : '#f3f4f6', fontSize: 30 }}>🛍️</div>
                )}
                <div style={{ padding: '9px 10px', minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                  <div style={{ color: '#e87918', fontSize: 9, fontWeight: 900, letterSpacing: '.5px', textTransform: 'uppercase' }}>{product.merchant}</div>
                  <h3 style={{ color: text, fontSize: 12, lineHeight: 1.3, margin: '4px 0 5px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{product.title}</h3>
                  {product.description && <p style={{ color: muted, fontSize: 10, lineHeight: 1.35, margin: '0 0 6px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{product.description}</p>}
                  <a href={product.affiliate_url} target="_blank" rel="sponsored noopener noreferrer" style={{ marginTop: 'auto', display: 'inline-block', background: '#f68b1e', color: '#241204', padding: '6px 9px', borderRadius: 6, textDecoration: 'none', fontSize: 9, fontWeight: 900 }}>
                    {product.button_text} ↗
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 9 }}>
        <span style={{ color: muted, fontSize: 9 }}>Affiliate links · NaijaToday may earn a commission at no extra cost to you.</span>
        {products.length > 3 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }}>
            <span style={{ color: muted, fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>{activeIndex + 1} / {maxIndex + 1}</span>
            <button type="button" aria-label="Previous deals" onClick={() => move(-1)} style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${border}`, background: 'transparent', color: text, cursor: 'pointer' }}>‹</button>
            <button type="button" aria-label="Next deals" onClick={() => move(1)} style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${border}`, background: 'transparent', color: text, cursor: 'pointer' }}>›</button>
          </div>
        )}
      </div>
      <style>{`
        @media (max-width: 680px) {
          .naija-deal-track { --deal-step: 88%; }
          .naija-deal-slide { flex-basis: 88% !important; }
          .naija-deal-slide > div { min-height: 116px; }
        }
        @media (min-width: 681px) and (max-width: 900px) {
          .naija-deal-track { --deal-step: 50%; }
          .naija-deal-slide { flex-basis: 50% !important; }
        }
      `}</style>
    </section>
  );
}
