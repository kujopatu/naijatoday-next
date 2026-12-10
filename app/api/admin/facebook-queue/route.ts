import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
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
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return false;
  const email = (data.user.email || '').toLowerCase();
  const admin = serviceClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  return profile?.role === 'admin' || email === ADMIN_EMAIL.toLowerCase();
}

export async function GET(request: NextRequest) {
  if (!await authorisedAdmin(request)) return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  try {
    const admin = serviceClient();
    const { data: queue, error } = await admin.from('facebook_publish_queue')
      .select('id,content_type,content_id,status,attempts,created_at,last_attempt_at,published_at,last_error,facebook_post_id')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;

    const articleIds = [...new Set((queue || []).filter((item) => item.content_type === 'article').map((item) => item.content_id))];
    const forumIds = [...new Set((queue || []).filter((item) => item.content_type === 'forum_thread').map((item) => item.content_id))];
    const [articles, threads] = await Promise.all([
      articleIds.length ? admin.from('posts').select('id,title,published').in('id', articleIds) : Promise.resolve({ data: [], error: null }),
      forumIds.length ? admin.from('forum_threads').select('id,title,status').in('id', forumIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (articles.error) throw articles.error;
    if (threads.error) throw threads.error;
    const articleMap = new Map((articles.data || []).map((item) => [String(item.id), item]));
    const threadMap = new Map((threads.data || []).map((item) => [String(item.id), item]));
    const entries = (queue || []).map((item) => {
      const article = item.content_type === 'article' ? articleMap.get(String(item.content_id)) : null;
      const thread = item.content_type === 'forum_thread' ? threadMap.get(String(item.content_id)) : null;
      const contentAvailable = item.content_type === 'article'
        ? Boolean(article?.published)
        : Boolean(thread?.status === 'approved');
      return {
        ...item,
        title: article?.title || thread?.title || (item.content_type === 'article' ? 'Article unavailable' : 'Forum discussion unavailable'),
        content_available: contentAvailable,
        content_status: item.content_type === 'article' ? (article ? (article.published ? 'published' : 'unpublished') : 'missing') : (thread?.status || 'missing'),
      };
    });
    return NextResponse.json({ entries });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load Facebook publishing queue.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!await authorisedAdmin(request)) return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  try {
    const body = await request.json() as { id?: unknown; action?: unknown };
    if (body.action === 'refresh_site_stats') {
      const tags = [
        'site-header-stats',
        'published-category-counts',
        'published-category-names',
        'recent-published-posts',
        'published-posts',
      ];
      for (const tag of tags) revalidateTag(tag, { expire: 0 });
      revalidatePath('/', 'page');
      revalidatePath('/category/[slug]', 'page');
      revalidatePath('/sitemap.xml');
      revalidatePath('/news-sitemap.xml');
      revalidatePath('/feed.xml');
      return NextResponse.json({ success: true, refreshed: tags });
    }
    const id = String(body.id || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'A valid queue item ID is required.' }, { status: 400 });
    }
    const admin = serviceClient();
    const { data: item, error: itemError } = await admin.from('facebook_publish_queue')
      .select('id,content_type,content_id,status,facebook_post_id')
      .eq('id', id).maybeSingle();
    if (itemError) throw itemError;
    if (!item) return NextResponse.json({ error: 'Queue item not found.' }, { status: 404 });
    if (item.status !== 'failed') return NextResponse.json({ error: 'Only failed queue items can be requeued.' }, { status: 409 });
    if (item.facebook_post_id) return NextResponse.json({ error: 'This item already has a Facebook post ID and cannot be retried safely.' }, { status: 409 });

    let available = false;
    if (item.content_type === 'article') {
      const { data, error } = await admin.from('posts').select('id,published').eq('id', item.content_id).maybeSingle();
      if (error) throw error;
      available = Boolean(data?.published);
    } else if (item.content_type === 'forum_thread') {
      const { data, error } = await admin.from('forum_threads').select('id,status').eq('id', item.content_id).maybeSingle();
      if (error) throw error;
      available = data?.status === 'approved';
    }
    if (!available) return NextResponse.json({ error: 'The linked article is not published or the forum thread is not approved. It cannot be requeued.' }, { status: 409 });

    const { data: updated, error: updateError } = await admin.from('facebook_publish_queue')
      .update({ status: 'pending', attempts: 0, last_attempt_at: null, last_error: null })
      .eq('id', id).eq('status', 'failed').is('facebook_post_id', null)
      .select('id').maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: 'The queue item changed before it could be requeued. Refresh and try again.' }, { status: 409 });

    await admin.from('admin_activity_log').insert({
      action: 'facebook_queue_item_requeued',
      detail: 'One failed Facebook queue item was manually returned to pending: ' + item.content_type + ' ' + item.content_id,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, id });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to requeue Facebook item.' }, { status: 500 });
  }
}
