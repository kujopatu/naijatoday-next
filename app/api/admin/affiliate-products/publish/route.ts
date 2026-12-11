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
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\\s+/i, '');
  if (!token) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return false;
  const admin = serviceClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  return profile?.role === 'admin' || (data.user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export async function POST(request: NextRequest) {
  if (!await authorisedAdmin(request)) {
    return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  }

  try {
    const body = await request.json() as { productId?: unknown };
    const productId = String(body.productId || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
      return NextResponse.json({ error: 'A valid product ID is required.' }, { status: 400 });
    }

    const admin = serviceClient();
    const { data: product, error: productError } = await admin.from('affiliate_products')
      .select('id,title,active,affiliate_url').eq('id', productId).maybeSingle();
    if (productError) throw productError;
    if (!product || product.active !== true) {
      return NextResponse.json({ error: 'This product is missing or inactive.' }, { status: 404 });
    }
    if (!/^https?:\\/\\//i.test(product.affiliate_url || '')) {
      return NextResponse.json({ error: 'The product affiliate URL is invalid.' }, { status: 400 });
    }

    const { data: existing, error: existingError } = await admin.from('facebook_publish_queue')
      .select('id,status').eq('content_type', 'affiliate_product').eq('content_id', productId)
      .in('status', ['pending', 'processing']).order('created_at', { ascending: false }).limit(1);
    if (existingError) throw existingError;
    if (existing?.length) {
      return NextResponse.json({ success: true, queued: true, duplicate: true, status: existing[0].status });
    }

    const { data: queued, error: queueError } = await admin.from('facebook_publish_queue')
      .insert({ content_type: 'affiliate_product', content_id: productId })
      .select('id').single();
    if (queueError) throw queueError;

    const webhookSecret = process.env.FACEBOOK_QUEUE_WEBHOOK_SECRET;
    if (webhookSecret) {
      try {
        const publishUrl = new URL('/.netlify/functions/publish-facebook-queue-now', request.url);
        const response = await fetch(publishUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + webhookSecret },
          body: JSON.stringify({ id: queued.id }),
          signal: AbortSignal.timeout(25000),
        });
        const result = await response.json().catch(() => ({})) as {
          facebook_published?: number; facebook_failed?: number; facebook_skipped?: boolean;
        };
        if (response.ok && result.facebook_published === 1) {
          return NextResponse.json({ success: true, published: true, title: product.title });
        }
        if (!response.ok || result.facebook_failed) {
          return NextResponse.json({ success: true, queued: true, warning: 'The product is queued, but immediate publishing did not complete. The scheduled worker will retry it.' });
        }
        if (result.facebook_skipped) {
          return NextResponse.json({ success: true, queued: true, warning: 'The product is queued. Facebook publishing is currently paused; the scheduled worker will retry when the Page connection is available.' });
        }
      } catch {
        // The scheduled queue worker remains the fallback if the immediate webhook is unavailable.
      }
    }

    return NextResponse.json({ success: true, queued: true, title: product.title });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Could not queue this affiliate product for Facebook.',
    }, { status: 500 });
  }
}
