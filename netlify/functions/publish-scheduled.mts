import { createClient } from '@supabase/supabase-js';

// Netlify runs scheduled article publication every five minutes.
// Facebook distribution is handled by publish-facebook-queue.mts.
export const config = {
  schedule: '*/5 * * * *',
};

const ADMIN_EMAIL = 'kujopatu@gmail.com';
const SITE_URL = 'https://naijatodayblog.com.ng';

async function recordPublishingEvent(supabase: any, action: string, detail: string, notify = false) {
  try {
    const { error } = await supabase.from('admin_activity_log').insert({
      action, detail: detail.slice(0, 2000), admin_email: 'system@naijatoday',
    });
    if (error) console.error('Could not write scheduled-publishing activity log:', error.message);
  } catch (error) {
    console.error('Scheduled-publishing activity log failed:', error);
  }
  if (notify) {
    try {
      const message = 'NaijaToday scheduled publishing needs attention';
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: recent } = await supabase.from('notifications').select('id')
        .eq('recipient_email', ADMIN_EMAIL).eq('type', 'system').eq('message', message)
        .gte('created_at', since).limit(1);
      if (!recent?.length) {
        const { error } = await supabase.from('notifications').insert({
          recipient_email: ADMIN_EMAIL, type: 'system', message,
          preview: detail.slice(0, 500), read: false, post_id: null,
        });
        if (error) console.error('Could not create scheduled-publishing notification:', error.message);
      }
    } catch (error) {
      console.error('Scheduled-publishing notification failed:', error);
    }
  }
}

function slugify(value: string) {
  return (value || 'article').toLowerCase().replace(/[^a-z0-9\s-]/g, '')
    .trim().replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 80) || 'article';
}

function categorySlug(value: string) {
  return (value || 'news').toLowerCase().replace(/[^a-z0-9\s-]/g, '')
    .trim().replace(/\s+/g, '-').replace(/-+/g, '-') || 'news';
}

function plainText(value: string | null | undefined) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ').trim();
}

export async function publishFacebookQueue(supabase: any) {
  const pageId = process.env.META_PAGE_ID;
  const pageToken = process.env.META_PAGE_ACCESS_TOKEN;
  if (!pageId || !pageToken) {
    console.log('Facebook distribution skipped: META_PAGE_ID or META_PAGE_ACCESS_TOKEN is missing.');
    return { published: 0, failed: 0, skipped: true };
  }

  const graphVersion = process.env.META_GRAPH_API_VERSION || 'v27.0';

  // Validate access to the configured Page directly. A Business System User
  // token identifies the System User at /me, not the Page, so /me cannot be
  // compared with META_PAGE_ID. Reading this Page confirms the token's access.
  try {
    const validationResponse = await fetch(
      'https://graph.facebook.com/' + graphVersion + '/' + encodeURIComponent(pageId) +
        '?fields=id&access_token=' + encodeURIComponent(pageToken),
      { signal: AbortSignal.timeout(15000) },
    );
    const validation = await validationResponse.json().catch(() => ({})) as {
      id?: string;
      error?: { message?: string; code?: number; type?: string; error_subcode?: number };
    };
    if (!validationResponse.ok || validation.error || !validation.id) {
      const metaError = validation.error;
      const detail = [
        metaError?.message || 'Could not verify access to the configured Facebook Page',
        'HTTP ' + validationResponse.status,
        metaError?.type ? 'type ' + metaError.type : '',
        metaError?.code != null ? 'code ' + metaError.code : '',
        metaError?.error_subcode != null ? 'subcode ' + metaError.error_subcode : '',
      ].filter(Boolean).join(' · ');
      await recordPublishingEvent(supabase, 'facebook_token_validation_failed', detail, true);
      console.warn('Facebook queue paused until the token can access the configured Page:', detail);
      return { published: 0, failed: 0, skipped: true };
    }
    if (String(validation.id) !== String(pageId)) {
      const detail = 'The configured Facebook token could not verify the Page ID in META_PAGE_ID.';
      await recordPublishingEvent(supabase, 'facebook_token_page_mismatch', detail, true);
      console.warn(detail);
      return { published: 0, failed: 0, skipped: true };
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown Facebook token validation error.';
    await recordPublishingEvent(supabase, 'facebook_token_validation_unavailable', detail, true);
    console.warn('Facebook queue paused because token validation could not complete:', detail);
    return { published: 0, failed: 0, skipped: true };
  }

  // Once a valid token is restored, automatically return only token-expired
  // failures to the queue. Other failed items still require admin review.
  const { error: restoreError } = await supabase.from('facebook_publish_queue')
    .update({ status: 'pending', attempts: 0, last_attempt_at: null, last_error: null })
    .eq('status', 'failed')
    .is('facebook_post_id', null)
    .ilike('last_error', '%code 190%');
  if (restoreError) {
    console.error('Could not restore Facebook items that failed only because of an expired token:', restoreError.message);
    await recordPublishingEvent(supabase, 'facebook_expired_token_items_restore_failed', restoreError.message, true);
  }

  // Publishing guardrails: minimum 15-minute spacing, at most 4 posts in
  // any rolling hour, and at most 20 posts in any rolling 24-hour period.
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const [latestResult, hourlyResult, dailyResult] = await Promise.all([
    supabase.from('facebook_publish_queue')
      .select('published_at').eq('status', 'published').not('published_at', 'is', null)
      .order('published_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('facebook_publish_queue')
      .select('id', { count: 'exact', head: true }).eq('status', 'published')
      .gte('published_at', hourAgo),
    supabase.from('facebook_publish_queue')
      .select('id', { count: 'exact', head: true }).eq('status', 'published')
      .gte('published_at', dayAgo),
  ]);
  const limitError = latestResult.error || hourlyResult.error || dailyResult.error;
  if (limitError) {
    console.error('Could not verify Facebook publishing limits; skipping this run:', limitError.message);
    await recordPublishingEvent(supabase, 'facebook_publishing_limit_check_failed', limitError.message, true);
    return { published: 0, failed: 0, skipped: true };
  }
  const latestPublished = latestResult.data;
  const hourlyPublished = hourlyResult.count || 0;
  const dailyPublished = dailyResult.count || 0;
  if (latestPublished?.published_at && nowMs - new Date(latestPublished.published_at).getTime() < 15 * 60 * 1000) {
    console.log('Facebook publishing paused: minimum 15-minute spacing has not elapsed.');
    return { published: 0, failed: 0, skipped: true };
  }
  if (hourlyPublished >= 4) {
    console.log('Facebook publishing paused: rolling hourly limit of 4 posts reached.');
    return { published: 0, failed: 0, skipped: true };
  }
  if (dailyPublished >= 20) {
    console.log('Facebook publishing paused: rolling 24-hour limit of 20 posts reached.');
    return { published: 0, failed: 0, skipped: true };
  }
  const staleProcessingBefore = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  await supabase.from('facebook_publish_queue').update({ status: 'pending' })
    .eq('status', 'processing').or('last_attempt_at.is.null,last_attempt_at.lt.' + staleProcessingBefore);

  const { data: queue, error: queueError } = await supabase.from('facebook_publish_queue')
    .select('id,content_type,content_id,attempts,last_attempt_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (queueError) {
    console.error('Could not load Facebook publishing queue:', queueError.message);
    await recordPublishingEvent(supabase, 'facebook_queue_load_failed', queueError.message, true);
    return { published: 0, failed: 1, skipped: false };
  }

  let published = 0;
  let failed = 0;

  for (const item of queue || []) {
    // Back off repeated transient failures instead of retrying on every 5-minute run.
    const priorAttempts = Number(item.attempts || 0);
    const retryDelayMinutes = priorAttempts <= 0 ? 0 : priorAttempts === 1 ? 5 : priorAttempts === 2 ? 15 : 30;
    const lastAttempt = item.last_attempt_at ? new Date(item.last_attempt_at).getTime() : 0;
    if (retryDelayMinutes > 0 && lastAttempt && Date.now() - lastAttempt < retryDelayMinutes * 60 * 1000) continue;

    try {
      const nextAttempt = Number(item.attempts || 0) + 1;
      const { data: claimed, error: claimError } = await supabase.from('facebook_publish_queue')
        .update({ status: 'processing', attempts: nextAttempt, last_attempt_at: new Date().toISOString() })
        .eq('id', item.id).eq('status', 'pending').select('id').maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) continue;

      let title = '';
      let summary = '';
      let link = '';

      if (item.content_type === 'article') {
        const { data: post, error } = await supabase.from('posts')
          .select('id,title,excerpt,category,published')
          .eq('id', item.content_id).maybeSingle();
        if (error) throw error;
        if (!post || post.published !== true) throw new Error('Article is no longer publicly published.');
        title = post.title || 'NaijaToday News';
        summary = plainText(post.excerpt).slice(0, 500);
        link = SITE_URL + '/article/' + categorySlug(post.category) + '/' + slugify(title) + '-' + String(post.id).slice(-6);
      } else if (item.content_type === 'forum_thread') {
        const { data: thread, error } = await supabase.from('forum_threads')
          .select('id,title,body,preview,status')
          .eq('id', item.content_id).maybeSingle();
        if (error) throw error;
        if (!thread || thread.status !== 'approved') throw new Error('Forum thread is no longer approved.');
        title = thread.title || 'NaijaToday Forum Discussion';
        summary = plainText(thread.body || thread.preview).slice(0, 500);
        link = SITE_URL + '/forum/' + encodeURIComponent(String(thread.id));
      } else {
        throw new Error('Unsupported Facebook distribution content type.');
      }

      const message = [
        title,
        summary,
        'Join the conversation and read more on NaijaToday:',
        link,
        '#NaijaToday #NigeriaNews',
      ].filter(Boolean).join('\n\n').slice(0, 1800);

      const params = new URLSearchParams({
        message,
        link,
        access_token: pageToken,
      });
      const response = await fetch('https://graph.facebook.com/' + graphVersion + '/' + encodeURIComponent(pageId) + '/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json().catch(() => ({})) as { id?: string; error?: { message?: string; code?: number; type?: string; error_subcode?: number } };
      if (!response.ok || result.error || !result.id) {
        const metaError = result.error;
        const diagnostic = [metaError?.message || 'Meta Graph API request failed', 'HTTP ' + response.status, metaError?.type ? 'type ' + metaError.type : '', metaError?.code != null ? 'code ' + metaError.code : '', metaError?.error_subcode != null ? 'subcode ' + metaError.error_subcode : ''].filter(Boolean).join(' · ');
        const error = new Error(diagnostic);
        (error as Error & { metaCode?: number }).metaCode = metaError?.code;
        throw error;
      }

      const { error: updateError } = await supabase.from('facebook_publish_queue').update({
        status: 'published',
        facebook_post_id: result.id,
        published_at: new Date().toISOString(),
        last_attempt_at: new Date().toISOString(),
        last_error: null,
      }).eq('id', item.id);
      if (updateError) throw updateError;
      published++;
      await recordPublishingEvent(supabase, 'facebook_post_published', 'Published ' + item.content_type + ' "' + title + '" to the NaijaToday Facebook Page. Facebook post ID: ' + result.id);
    } catch (error) {
      const attempts = Number(item.attempts || 0) + 1;
      const detail = error instanceof Error ? error.message.slice(0, 900) : 'Unknown Facebook publishing error.';
      const uncertainOutcome = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      const metaCode = error instanceof Error ? (error as Error & { metaCode?: number }).metaCode : undefined;
      // Invalid/expired credentials and invalid request parameters need human action, not repeated retries.
      const permanentMetaError = metaCode === 190 || metaCode === 100 || metaCode === 10;
      const status = attempts >= 4 || uncertainOutcome || permanentMetaError ? 'failed' : 'pending';
      const { error: updateError } = await supabase.from('facebook_publish_queue').update({
        status,
        attempts,
        last_attempt_at: new Date().toISOString(),
        last_error: detail,
      }).eq('id', item.id);
      if (updateError) console.error('Could not update Facebook queue failure:', updateError.message);
      failed++;
      console.error('Facebook publishing failed for queue item ' + item.id + ':', detail);
      if (status === 'failed') {
        await recordPublishingEvent(supabase, 'facebook_post_failed', item.content_type + ' ' + item.content_id + ': ' + detail, true);
      }
    }
  }

  if (published || failed) {
    await recordPublishingEvent(supabase, 'facebook_distribution_run', 'Facebook publishing run: ' + published + ' published, ' + failed + ' failed or deferred.');
  }
  return { published, failed, skipped: false };
}

export default async function publishScheduledArticles() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Scheduled publishing is not configured: missing Supabase URL or service role key.');
    return new Response('Scheduled publishing is not configured.', { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('posts')
    .update({
      published: true,
      workflow_status: 'published',
      published_at: now,
      scheduled_at: null,
      updated_at: now,
    })
    .eq('workflow_status', 'scheduled')
    .eq('published', false)
    .lte('scheduled_at', now)
    .select('id,title');

  if (error) {
    console.error('Scheduled article publishing failed:', error.message);
    await recordPublishingEvent(supabase, 'scheduled_publishing_failed', error.message, true);
    return new Response('Scheduled publishing failed.', { status: 500 });
  }

  const publishedIds = (data || []).map((row: { id: string }) => row.id);
  if (publishedIds.length) {
    const { error: newsroomError } = await supabase
      .from('ai_newsroom_items')
      .update({ status: 'published', updated_at: now })
      .in('post_id', publishedIds);
    if (newsroomError) {
      console.error('Could not sync AI newsroom publication statuses:', newsroomError.message);
      await recordPublishingEvent(supabase, 'scheduled_publishing_sync_failed', newsroomError.message, true);
    }
  }

  const publishedCount = data?.length || 0;
  console.log(`Published ${publishedCount} scheduled NaijaToday article(s).`);
  if (publishedCount > 0) await recordPublishingEvent(supabase, 'scheduled_articles_published', `Published ${publishedCount} article(s): ${(data || []).map((row: { title?: string }) => row.title || 'Untitled').join('; ').slice(0, 1500)}`);

  return new Response(JSON.stringify({ published: publishedCount }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
