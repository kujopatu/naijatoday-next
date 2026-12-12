import { supabase } from '@/lib/supabase';
import { getPublishedCategoryNames, getSiteHeaderStats } from '@/lib/siteData';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import FeaturedCarousel from '@/components/FeaturedCarousel';
import TrendingTicker from '@/components/TrendingTicker';
import JumiaAffiliateBanner from '@/components/JumiaAffiliateBanner';
import AffiliateProductsGrid from '@/components/AffiliateProductsGrid';
import { AffiliateProduct } from '@/lib/affiliate-products';
import HomeFeed from '@/components/HomeFeed';
import MostReadSidebar from '@/components/MostReadSidebar';
import SubscribeBox from '@/components/SubscribeBox';
import SidebarWidgets from '@/components/SidebarWidgets';
import ProductsSidebar from '@/components/widgets/ProductsSidebar';
import PollsExperience from '@/components/PollsExperience';
import JsonLd from '@/components/JsonLd';
import { SITE_URL } from '@/lib/site';
import { postPath } from '@/lib/posts';

// Refresh the homepage feed more frequently so newly published stories appear promptly.
export const revalidate = 60;

const FEED_POST_FIELDS = 'id,title,excerpt,category,image,author,read_time,breaking,hot,featured,published,views,upvotes,comments,created_at,tags,sponsored';

export default async function HomePage() {
  const [{ data: posts }, headerStats, categoryNames, { data: affiliateProducts }] = await Promise.all([
    supabase.from('posts').select(FEED_POST_FIELDS).eq('published', true).order('created_at', { ascending: false }).limit(200),
    getSiteHeaderStats().catch(() => ({ articleCount: null, memberCount: null })),
    getPublishedCategoryNames().catch(() => []),
    supabase.from('affiliate_products').select('*').eq('active', true).order('featured', { ascending: false }).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
  ]);

  const allPosts = posts ?? [];
  const flaggedFeatured = allPosts.filter((p) => p.featured).slice(0, 5);
  const featuredList = flaggedFeatured.length > 0 ? flaggedFeatured : allPosts.slice(0, 5);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Latest News from NaijaToday',
          url: SITE_URL,
          itemListElement: allPosts.slice(0, 10).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${postPath(p)}`, name: p.title })),
        }}
      />
      <SiteHeader articleCount={headerStats.articleCount ?? allPosts.length} memberCount={headerStats.memberCount} />
      <BreakingNewsBar />
      <CategoryPills categoryNames={categoryNames} />
      <div className="home-ad-wrap">
        <div className="home-ad-row">
          <div style={{ minWidth: 0 }}>
            <AffiliateProductsGrid products={(affiliateProducts ?? []) as AffiliateProduct[]} compact />
          </div>
          <div style={{ minWidth: 0 }}>
            <JumiaAffiliateBanner compact />
          </div>
        </div>
      </div>
      <div className="home-grid" style={{ maxWidth: 1240, margin: '0 auto', padding: '8px 18px 28px' }}>
        <main style={{ minWidth: 0 }}>
          <FeaturedCarousel posts={featuredList} />
          <TrendingTicker />
          <HomeFeed posts={allPosts} />
          <div style={{ marginTop: 24 }}>
            <PollsExperience featuredOnly />
          </div>
        </main>
        <aside>
          <MostReadSidebar posts={allPosts} />
          <ProductsSidebar />
          <SidebarWidgets />
          <SubscribeBox />
        </aside>
      </div>
      <style>{`
        .home-ad-wrap { max-width: 1240px; margin: 0 auto; padding: 8px 18px 0; }
        .home-ad-row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(250px, 1fr); gap: 14px; align-items: stretch; }
        .home-ad-row > div { min-width: 0; }
        .home-grid { display: grid; grid-template-columns: minmax(0, 1fr) 310px; gap: 22px; align-items: start; }
        .home-grid aside { position: sticky; top: 16px; }
        @media (max-width: 900px) {
          .home-ad-row { grid-template-columns: minmax(0, 1.5fr) minmax(220px, 1fr); gap: 10px; }
          .home-grid { grid-template-columns: 1fr; gap: 18px; }
          .home-grid aside { position: static; }
        }
        @media (max-width: 680px) {
          .home-ad-row { grid-template-columns: 1fr; gap: 10px; }
          .home-ad-wrap { padding-top: 6px; }
        }
      `}</style>
    </>
  );
}
