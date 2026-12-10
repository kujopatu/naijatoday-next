import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { publishFacebookQueue } from './publish-scheduled.mts';

export const config = {
  runtime: 'nodejs',
};

function authorisedWebhook(request: Request) {
  const expectedSecret = process.env.FACEBOOK_QUEUE_WEBHOOK_SECRET || '';
  const authorization = request.headers.get('authorization') || '';
  const suppliedSecret = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (!expectedSecret || !suppliedSecret) return false;
  const expected = Buffer.from(expectedSecret);
  const supplied = Buffer.from(suppliedSecret);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export default async function publishFacebookQueueNow(request: Request) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 });
  }
  if (!authorisedWebhook(request)) {
    return Response.json({ error: 'Unauthorised.' }, { status: 401 });
  }

  let queueItemId = '';
  try {
    const body = await request.json() as { id?: unknown };
    queueItemId = String(body.id || '').trim();
  } catch {
    return Response.json({ error: 'A valid JSON body is required.' }, { status: 400 });
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queueItemId)) {
    return Response.json({ error: 'A valid queue item ID is required.' }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Immediate Facebook publisher is not configured: missing Supabase credentials.');
    return Response.json({ error: 'Publisher is not configured.' }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const result = await publishFacebookQueue(supabase, queueItemId);
    return Response.json({
      facebook_published: result.published,
      facebook_failed: result.failed,
      facebook_skipped: result.skipped,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown immediate Facebook publishing error.';
    console.error('Immediate Facebook publisher failed:', detail);
    return Response.json({ error: 'Facebook publishing failed.' }, { status: 500 });
  }
}
