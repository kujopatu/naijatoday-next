'use client';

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

  if (!products.length) return null;

  return (
    <section aria-label="Affiliate product offers" style={{ margin: '22px 0 28px' }}>
      <div style={{ display: 'flex', alignItems: 'end', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: '1.2px', color: '#e87918', marginBottom: 5 }}>PARTNER OFFERS</div>
          <h2 style={{ margin: 0, color: text, fontFamily: 'Georgia,serif', fontSize: compact ? 21 : 27 }}>Featured products & deals</h2>
          <p style={{ margin: '5px 0 0', color: muted, fontSize: 12 }}>Selected offers from our affiliate partners.</p>
        </div>
        {compact && (
          <a href="/deals" style={{ color: darkMode ? '#fdba74' : '#b45309', fontSize: 12, fontWeight: 800, textDecoration: 'none' }}>View all deals ↗</a>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
        {products.map((product) => (
          <article key={product.id} style={{ background: card, border: `1px solid ${border}`, borderRadius: 13, overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            {product.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image_url} alt={product.title} loading="lazy" style={{ width: '100%', height: 155, objectFit: 'cover', background: darkMode ? '#171d29' : '#f3f4f6' }} />
            ) : (
              <div aria-hidden="true" style={{ height: 115, display: 'grid', placeItems: 'center', background: darkMode ? '#171d29' : '#f3f4f6', fontSize: 38 }}>🛍️</div>
            )}
            <div style={{ padding: 13, display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center', marginBottom: 7 }}>
                <span style={{ color: '#e87918', fontSize: 9, fontWeight: 900, letterSpacing: '.6px', textTransform: 'uppercase' }}>{product.merchant}</span>
                <span style={{ color: muted, fontSize: 10 }}>{product.category}</span>
              </div>
              <h3 style={{ color: text, fontSize: 14, lineHeight: 1.35, margin: '0 0 6px' }}>{product.title}</h3>
              {product.description && <p style={{ color: muted, fontSize: 11.5, lineHeight: 1.5, margin: '0 0 12px', flex: 1 }}>{product.description}</p>}
              <a href={product.affiliate_url} target="_blank" rel="sponsored noopener noreferrer" style={{ display: 'block', textAlign: 'center', background: '#f68b1e', color: '#241204', padding: '10px 12px', borderRadius: 8, textDecoration: 'none', fontSize: 11, fontWeight: 900, marginTop: 'auto' }}>
                {product.button_text} ↗
              </a>
            </div>
          </article>
        ))}
      </div>
      <p style={{ color: muted, fontSize: 10, margin: '10px 0 0' }}>Some links are affiliate links. NaijaToday may earn a commission if you make a purchase, at no extra cost to you.</p>
    </section>
  );
}
