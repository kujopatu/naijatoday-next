import { createClient } from '@supabase/supabase-js';
import { publishFacebookQueue } from './publish-scheduled.mts';

// Facebook distribution runs independently from scheduled article publication.
export const config = {
  schedule: '*/5 * * * *',
};

export default async function publishFacebookQueueScheduled() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Facebook queue worker is not configured: missing Supabase URL or service role key.');
    return new Response('Facebook queue worker is not configured.', { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const result = await publishFacebookQueue(supabase);
    return new Response(JSON.stringify({
      facebook_published: result.published,
      facebook_failed: result.failed,
      facebook_skipped: result.skipped,
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown Facebook queue worker error.';
    console.error('Facebook queue worker failed:', detail);
    return new Response('Facebook queue worker failed.', { status: 500 });
  }
}
