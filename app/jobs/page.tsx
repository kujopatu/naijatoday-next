import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { Job, Scholarship } from '@/lib/jobs';
import SiteHeader from '@/components/SiteHeader';
import BreakingNewsBar from '@/components/BreakingNewsBar';
import CategoryPills from '@/components/CategoryPills';
import JobsBoard from '@/components/JobsBoard';

export const revalidate = 300;

// Filter expired listings on the server as well as in the client board so
// crawlers and visitors receive the same current set in the initial HTML.
function hasExpiredDeadline(value: string | null | undefined): boolean {
  if (!value?.trim()) return false;
  const parsed = new Date(value.trim());
  if (Number.isNaN(parsed.getTime())) return false;
  const endOfDeadline = new Date(parsed);
  endOfDeadline.setHours(23, 59, 59, 999);
  return endOfDeadline.getTime() < Date.now();
}

function deduplicateScholarships(items: Scholarship[]): Scholarship[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const rawUrl = item.apply_url?.trim();
    if (!rawUrl) return true;
    try {
      const parsed = new URL(rawUrl);
      const key = `${parsed.hostname.toLowerCase().replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '').toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    } catch {
      return true;
    }
  });
}

export const metadata: Metadata = {
  title: 'Jobs & Scholarships — NaijaToday',
  description: 'Find current job vacancies, graduate opportunities and scholarship openings in Nigeria, with application details and deadlines.',
};

export default async function JobsPage() {
  const [{ data: jobs }, { data: scholarships }, { count: articleCount }, { count: memberCount }] = await Promise.all([
    supabase.from('jobs').select('*').order('created_at', { ascending: false }).limit(500),
    supabase.from('scholarships').select('*').order('created_at', { ascending: false }).limit(500),
    supabase.from('posts').select('*', { count: 'exact', head: true }).eq('published', true),
    supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'user'),
  ]);

  const currentJobs = ((jobs ?? []) as Job[]).filter((job) => !hasExpiredDeadline(job.deadline));
  const currentScholarships = deduplicateScholarships(((scholarships ?? []) as Scholarship[]).filter((item) => !hasExpiredDeadline(item.deadline)));

  return (
    <>
      <SiteHeader articleCount={articleCount ?? 0} memberCount={memberCount ?? null} />
      <BreakingNewsBar />
      <CategoryPills />
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px 0' }}>
        <h1 style={{ fontSize: 'clamp(28px,4vw,38px)', lineHeight: 1.15, fontFamily: 'Georgia,serif', margin: '0 0 8px' }}>Jobs and Scholarships in Nigeria</h1>
        <p style={{ color: '#718096', fontSize: 14, lineHeight: 1.7, margin: 0 }}>Browse job vacancies and scholarship opportunities, check eligibility and deadlines, and follow the official application instructions provided by each organisation.</p>
      </div>
      <JobsBoard jobs={currentJobs} scholarships={currentScholarships} />
    </>
  );
}
