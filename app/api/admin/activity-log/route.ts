import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_EMAIL } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Server database credentials are not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function authorisedAdmin(request: NextRequest) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return null;
  const email = (data.user.email || '').toLowerCase();
  const admin = serviceClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  if (profile?.role !== 'admin' && email !== ADMIN_EMAIL.toLowerCase()) return null;
  return { email: data.user.email || '' };
}

export async function GET(request: NextRequest) {
  const actor = await authorisedAdmin(request);
  if (!actor) return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  try {
    const admin = serviceClient();
    if (request.nextUrl.searchParams.get('source') === 'ai-newsroom') {
      const actions = [
        'ai_newsroom_cycle',
        'ai_newsroom_manual_collection_started',
        'ai_newsroom_manual_collection_failed',
        'ai_newsroom_feed_checked',
        'ai_newsroom_feed_failed',
        'ai_newsroom_queue_failed',
        'ai_newsroom_draft_failed',
        'scheduled_articles_published',
        'scheduled_publishing_failed',
        'scheduled_publishing_sync_failed',
      ];
      const { data, error } = await admin.from('admin_activity_log')
        .select('action,detail,created_at')
        .in('action', actions)
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return NextResponse.json({ entries: data ?? [] });
    }
    if (request.nextUrl.searchParams.get('countOnly') === '1') {
      const { count, error } = await admin.from('admin_activity_log').select('id', { count: 'exact', head: true });
      if (error) throw error;
      return NextResponse.json({ count: count ?? 0 });
    }
    const [activityResult, workflowEventsResult, draftResult, tipResult, forumResult, reportResult, facebookFailedResult, aiFailedResult, aiReviewResult, scheduledResult, facebookPendingResult, facebookProcessingResult, facebookPublishedResult, queueRecentResult, scheduledListResult] = await Promise.all([
      admin.from('admin_activity_log').select('id,action,detail,admin_email,created_at').order('created_at', { ascending: false }).limit(100),
      admin.from('article_workflow_events').select('id,post_id,actor_email,action,notes,created_at').order('created_at', { ascending: false }).limit(100),
      admin.from('posts').select('id', { count: 'exact', head: true }).eq('published', false),
      admin.from('story_submissions').select('id', { count: 'exact', head: true }).in('status', ['new', 'reviewing']),
      admin.from('forum_threads').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      admin.from('forum_reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      admin.from('facebook_publish_queue').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
      admin.from('ai_newsroom_items').select('id', { count: 'exact', head: true }).eq('status', 'generation_failed'),
      admin.from('ai_newsroom_items').select('id', { count: 'exact', head: true }).eq('status', 'generated'),
      admin.from('posts').select('id', { count: 'exact', head: true }).eq('published', false).eq('workflow_status', 'scheduled'),
      admin.from('facebook_publish_queue').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      admin.from('facebook_publish_queue').select('id', { count: 'exact', head: true }).eq('status', 'processing'),
      admin.from('facebook_publish_queue').select('id', { count: 'exact', head: true }).eq('status', 'published'),
      admin.from('facebook_publish_queue').select('id,content_type,content_id,status,attempts,created_at,last_attempt_at,published_at,last_error,facebook_post_id').order('created_at', { ascending: false }).limit(15),
      admin.from('posts').select('id,title,category,scheduled_at').eq('published', false).eq('workflow_status', 'scheduled').order('scheduled_at', { ascending: true }).limit(10),
    ]);
    const results = [activityResult, workflowEventsResult, draftResult, tipResult, forumResult, reportResult, facebookFailedResult, aiFailedResult, aiReviewResult, scheduledResult, facebookPendingResult, facebookProcessingResult, facebookPublishedResult, queueRecentResult, scheduledListResult];
    const failed = results.find((result) => result.error);
    if (failed?.error) throw failed.error;

    const workflowPostIds = [...new Set((workflowEventsResult.data ?? []).map((event) => event.post_id).filter(Boolean))];
    const workflowPostsResult = workflowPostIds.length
      ? await admin.from('posts').select('id,title').in('id', workflowPostIds)
      : { data: [], error: null };
    if (workflowPostsResult.error) throw workflowPostsResult.error;
    const workflowTitles = new Map((workflowPostsResult.data ?? []).map((post) => [post.id, post.title]));
    const combinedActivity = [
      ...(activityResult.data ?? []).map((entry) => ({ ...entry, id: `admin-${entry.id}` })),
      ...(workflowEventsResult.data ?? []).map((event) => ({
        id: `workflow-${event.id}`,
        action: `Editorial workflow: ${event.action}`,
        detail: [workflowTitles.get(event.post_id) || `Article #${event.post_id}`, event.notes].filter(Boolean).join(' — '),
        admin_email: event.actor_email,
        created_at: event.created_at,
      })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 200);

    const articleIds = [...new Set((queueRecentResult.data ?? [])
      .filter((item) => item.content_type === 'article')
      .map((item) => item.content_id))];
    const articleResult = articleIds.length
      ? await admin.from('posts').select('id,title').in('id', articleIds)
      : { data: [], error: null };
    if (articleResult.error) throw articleResult.error;
    const articleTitles = new Map((articleResult.data ?? []).map((post) => [post.id, post.title]));

    return NextResponse.json({
      entries: combinedActivity,
      scheduledItems: scheduledListResult.data ?? [],
      publishingRecent: (queueRecentResult.data ?? []).map((item) => ({
        ...item,
        title: item.content_type === 'article' ? articleTitles.get(item.content_id) ?? 'Article unavailable' : 'Forum discussion',
      })),
      stats: {
        draftArticles: draftResult.count ?? 0,
        readerTips: tipResult.count ?? 0,
        forumQueue: forumResult.count ?? 0,
        reports: reportResult.count ?? 0,
        facebookFailed: facebookFailedResult.count ?? 0,
        aiFailed: aiFailedResult.count ?? 0,
        aiReview: aiReviewResult.count ?? 0,
        scheduledArticles: scheduledResult.count ?? 0,
        facebookPending: facebookPendingResult.count ?? 0,
        facebookProcessing: facebookProcessingResult.count ?? 0,
        facebookPublished: facebookPublishedResult.count ?? 0,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load activity records.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const actor = await authorisedAdmin(request);
  if (!actor) return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  try {
    const body = await request.json() as { action?: unknown; detail?: unknown };
    const action = String(body.action ?? '').trim().slice(0, 100);
    const detail = String(body.detail ?? '').trim().slice(0, 500);
    if (!action) return NextResponse.json({ error: 'An activity action is required.' }, { status: 400 });
    const admin = serviceClient();
    const { error } = await admin.from('admin_activity_log').insert({
      action,
      detail: detail || null,
      admin_email: actor.email,
      created_at: new Date().toISOString(),
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to record activity.' }, { status: 500 });
  }
}
