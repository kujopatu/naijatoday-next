'use client';

import { useState } from 'react';
import ProductsManagerPanel from './ProductsManagerPanel';
import AffiliateProductsManagerPanel from './AffiliateProductsManagerPanel';
import { useTheme } from '../ThemeProvider';

export default function ProductsResourcesHub() {
  const [tab, setTab] = useState<'resources' | 'affiliate'>('resources');
  const { border, text, muted, darkMode } = useTheme();
  const tabs = [
    { id: 'resources' as const, label: '📚 Resources & Products' },
    { id: 'affiliate' as const, label: '🔗 Affiliate Products' },
  ];
  return (
    <section>
      <div style={{ marginBottom: 17 }}>
        <h2 style={{ margin: 0, color: text, fontSize: 20 }}>Products & Resources</h2>
        <p style={{ margin: '5px 0 0', color: muted, fontSize: 12 }}>Manage your existing resources and separate affiliate product promotions.</p>
      </div>
      <div role="tablist" aria-label="Products and resources" style={{ display: 'flex', gap: 7, flexWrap: 'wrap', borderBottom: `1px solid ${border}`, marginBottom: 18, paddingBottom: 10 }}>
        {tabs.map(item => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} style={{ border: `1px solid ${tab === item.id ? '#e87918' : border}`, borderRadius: 8, background: tab === item.id ? (darkMode ? '#3a2819' : '#fff1e5') : 'transparent', color: text, padding: '9px 12px', fontSize: 12, fontWeight: 750, cursor: 'pointer' }}>{item.label}</button>
        ))}
      </div>
      {tab === 'resources' ? <ProductsManagerPanel /> : <AffiliateProductsManagerPanel />}
    </section>
  );
}
