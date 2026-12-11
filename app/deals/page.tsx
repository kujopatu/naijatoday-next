import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { AffiliateProduct } from '@/lib/affiliate-products';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import AffiliateProductsGrid from '@/components/AffiliateProductsGrid';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Deals & Offers — NaijaToday',
  description: 'Selected product offers from NaijaToday affiliate partners.',
};

export default async function DealsPage() {
  const [{ data: products }, { count: articleCount }, { count: memberCount }] = await Promise.all([
    supabase.from('affiliate_products').select('*').eq('active', true)
      .order('featured', { ascending: false }).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    supabase.from('posts').select('*', { count: 'exact', head: true }).eq('published', true),
    supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'user'),
  ]);

  return (
    <>
      <SiteHeader articleCount={articleCount ?? 0} memberCount={memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills />
      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 16px 48px' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ color: '#e87918', fontSize: 10, fontWeight: 900, letterSpacing: '1.3px', marginBottom: 7 }}>NAIJATODAY PARTNER OFFERS</div>
          <h1 style={{ fontFamily: 'Georgia,serif', fontSize: 'clamp(26px, 4vw, 36px)', margin: 0 }}>Deals & Product Picks</h1>
          <p style={{ color: '#8892a4', fontSize: 13, maxWidth: 580, lineHeight: 1.6, margin: '9px auto 0' }}>
            Browse selected products and offers from our affiliate partners. Some links may earn NaijaToday a commission at no extra cost to you.
          </p>
        </div>
        {(products ?? []).length ? (
          <AffiliateProductsGrid products={(products ?? []) as AffiliateProduct[]} />
        ) : (
          <div style={{ textAlign: 'center', padding: 48, color: '#8892a4', border: '1px dashed #9ca3af', borderRadius: 12 }}>
            No offers are available right now. Please check back soon.
          </div>
        )}
      </main>
    </>
  );
}
