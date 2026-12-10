import { createClient } from '@supabase/supabase-js';

export const config = { background: true };

const ADMIN_EMAIL = 'kujopatu@gmail.com';
const CLOUDINARY_CLOUD = 'dywtb9ky3';
const CLOUDINARY_PRESET = 'naijatorday_upload';

export default async function generateAiImageBackground(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cloudflareApiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!url || !anon || !serviceKey || !cloudflareAccountId || !cloudflareApiToken) {
    return new Response('Image generation is not configured. Check Supabase and Cloudflare Workers AI environment variables.', { status: 500 });
  }

  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return new Response('Admin access required.', { status: 401 });

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || authData.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return new Response('Admin access required.', { status: 403 });
  }

  let body: { item_id?: string; title?: string; excerpt?: string; content?: string; category?: string };
  try { body = await request.json(); } catch { return new Response('Invalid request.', { status: 400 }); }
  if (!body.item_id || !/^[0-9a-f-]{36}$/i.test(body.item_id)) return new Response('A valid story ID is required.', { status: 400 });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const title = String(body.title || '').trim().slice(0, 240);
  const excerpt = String(body.excerpt || '').trim().slice(0, 600);
  const content = String(body.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2600);
  const category = String(body.category || 'Nigeria').trim().slice(0, 80);
  if (!title || !content) return new Response('A headline and article content are required.', { status: 400 });

  const { error: startError } = await db.from('ai_newsroom_items').update({
    image_generation_status: 'generating',
    image_generation_error: null,
    updated_at: new Date().toISOString(),
  }).eq('id', body.item_id);
  if (startError) return new Response('Could not update image-generation status.', { status: 500 });

  try {
    const prompt = [
      'STORY HEADLINE — PRIMARY SUBJECT: ' + title,
      'STORY SUMMARY — PRIMARY VISUAL SOURCE: ' + excerpt.slice(0, 500),
      'SUPPORTING ARTICLE DETAILS: ' + content.slice(0, 350),
      'Create a photorealistic editorial news photograph for NaijaToday, a Nigerian digital news publication. The image must clearly depict the specific subject, event, object, or action stated in the headline and summary.',
      'Treat the headline and summary as the source of truth. Category is secondary context only. Do not substitute a generic Nigerian skyline, flag, crowd, office, or politician unless the story specifically concerns it.',
      'If the story is about a policy, economic trend, or abstract issue with no verifiable scene, create a restrained symbolic editorial photograph directly tied to the named issue. Do not invent a specific event or visual claim.',
      'Landscape 16:9. One clear focal subject, believable documentary photography, natural lighting, authentic setting and clothing. Use generic non-identifiable people only when needed; never imitate an identifiable public figure or celebrity.',
      'No text, captions, logos, watermarks, fake newspaper layouts, cartoons, illustrations, paintings, CGI, exaggerated expressions, graphic violence, injuries, or weapons.',
    ].join('\\n').slice(0, 1950);

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cloudflareAccountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cloudflareApiToken}`,
      },
      body: JSON.stringify({ prompt, steps: 4 }),
      signal: AbortSignal.timeout(180000),
    });

    if (!response.ok) {
      const rawError = await response.text();
      throw new Error(`Cloudflare Workers AI image generation returned HTTP ${response.status}: ${rawError.replace(/\s+/g, ' ').slice(0, 650)}`);
    }

    const result = await response.json();
    const imageBase64 = result?.result?.image || result?.image;
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      throw new Error('Cloudflare Workers AI did not return an image. Check the Workers AI model access and daily free allocation.');
    }
    const imagePart = { inlineData: { data: imageBase64, mimeType: 'image/jpeg' } };
    const mimeType = imagePart.inlineData.mimeType || 'image/jpeg';
    const bytes = Buffer.from(imagePart.inlineData.data, 'base64');
    const uploadForm = new FormData();
    uploadForm.append('file', new Blob([Uint8Array.from(bytes)], { type: mimeType }), 'naijatoday-editorial.png');
    uploadForm.append('upload_preset', CLOUDINARY_PRESET);
    uploadForm.append('folder', 'naijatorday/articles/ai-generated');
    const upload = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, {
      method: 'POST',
      body: uploadForm,
      signal: AbortSignal.timeout(60000),
    });
    const uploaded = await upload.json();
    if (!upload.ok || !uploaded.secure_url) throw new Error(uploaded.error?.message || 'Cloudinary could not store the generated image.');

    const { error: saveError } = await db.from('ai_newsroom_items').update({
      generated_image_url: uploaded.secure_url,
      image_generation_status: 'generated',
      image_generation_error: null,
      updated_at: new Date().toISOString(),
    }).eq('id', body.item_id);
    if (saveError) throw saveError;
    console.log(`NaijaToday AI image generated for newsroom item ${body.item_id}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 800) : 'Image generation failed.';
    console.error('NaijaToday AI image generation failed:', message);
    await db.from('ai_newsroom_items').update({
      image_generation_status: 'failed',
      image_generation_error: message,
      updated_at: new Date().toISOString(),
    }).eq('id', body.item_id);
  }
  return new Response(null, { status: 202 });
}
