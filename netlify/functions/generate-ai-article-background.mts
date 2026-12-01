import { createClient } from '@supabase/supabase-js';

export const config = { background: true };

const ADMIN_EMAIL = 'kujopatu@gmail.com';

function wordCount(html: string) {
  return html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

function safeHtml(input: string) {
  return input
    .replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1')
    .replace(/<(?!\/?(?:p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote)\b)[^>]*>/gi, '')
    .replace(/<(p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote)\b[^>]*>/gi, '<$1>');
}

function parseGeminiJson(raw: string, label: string) {
  const clean = raw.replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Gemini returned an incomplete ' + label + ' JSON response. Retry generation.');
  const json = clean.slice(start, end + 1);
  try { return JSON.parse(json); }
  catch (firstError) {
    try { return JSON.parse(json.replace(/,\s*([}\]])/g, '$1')); }
    catch {
      const detail = firstError instanceof Error ? firstError.message : 'Invalid JSON';
      throw new Error('Gemini returned malformed ' + label + ' JSON (' + detail + '). Retry generation.');
    }
  }
}

async function fetchSourceMaterial(sourceUrl: unknown) {
  if (typeof sourceUrl !== 'string' || !sourceUrl.trim()) return '';
  try {
    const parsed = new URL(sourceUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
        /^(localhost|.*\.localhost|.*\.local)$/i.test(parsed.hostname) ||
        /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(parsed.hostname) ||
        parsed.hostname === '::1') return '';
    const response = await fetch(parsed.toString(), {
      headers: { 'User-Agent': 'NaijaTodayNewsroomBot/1.0' },
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (!response.ok || !/text\/(html|plain)/i.test(response.headers.get('content-type') || '')) return '';
    const html = (await response.text()).slice(0, 1000000);
    const text = html
      .replace(/<(script|style|noscript|svg|iframe|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?\s*>|<\/(p|h1|h2|h3|h4|li|article|section)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ').trim();
    return text.slice(0, 12000);
  } catch { return ''; }
}

async function callGemini(
  key: string,
  model: string,
  requestBody: unknown,
  onRetry: (details: { model: string; attempt: number; message: string; delayMs: number }) => Promise<void>,
) {
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  const fallback2 = process.env.GEMINI_FALLBACK_MODEL_2 || '';
  const candidates = [...new Set([model, fallback, fallback2].filter(Boolean))].slice(0, 2);
  let lastError = 'Gemini is temporarily unavailable.';

  for (const candidate of candidates) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      let shouldRetry = false;
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(90000),
        });
        if (response.ok) return await response.json();
        const detail = await response.text();
        lastError = `Gemini model ${candidate} returned HTTP ${response.status}: ${detail.slice(0, 250)}`;
        if (![429, 500, 502, 503, 504].includes(response.status)) throw new Error(lastError);
        shouldRetry = true;
        const retryAfter = Number(response.headers.get('retry-after'));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 30000)
          : Math.min(2000 * (2 ** (attempt - 1)), 20000);
        if (attempt < 2) {
          await onRetry({ model: candidate, attempt, message: lastError, delayMs });
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      } catch (error) {
        if (error instanceof Error && !error.message.includes('fetch failed') && !error.name.includes('Timeout') && !error.name.includes('AbortError')) throw error;
        lastError = error instanceof Error ? error.message : String(error);
        shouldRetry = true;
        if (attempt < 2) {
          const delayMs = Math.min(2000 * (2 ** (attempt - 1)), 20000);
          await onRetry({ model: candidate, attempt, message: lastError, delayMs });
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }
      if (!shouldRetry) break;
    }
  }
  throw new Error(lastError + ' All configured Gemini models and retries were exhausted. Check the model availability and retry later.');
}

async function generateArticle(item: Record<string, unknown>, db: any) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Gemini is not configured. Add GEMINI_API_KEY to Netlify environment variables.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const fetchedSourceMaterial = await fetchSourceMaterial(item.source_url);
  const verifiedSourceMaterial = [
    String(item.source_summary || '').slice(0, 3500),
    fetchedSourceMaterial ? 'Publisher page extract: ' + fetchedSourceMaterial : '',
  ].filter(Boolean).join('\n\n').slice(0, 15000);
  const prompt = [
    'You are the newsroom drafting assistant for NaijaToday, a Nigerian digital news publication.',
    'Create an ORIGINAL, publication-ready LONG-FORM ARTICLE using only the source details supplied below plus clearly labelled, reliable general background knowledge.',
    'Do not copy source wording, invent quotes, invent statistics, fabricate events, or add unsupported specific claims. Clearly attribute source claims to the named publisher. Do not present allegations as proven facts. Use Nigerian/British English.',
    'Return ONLY valid JSON with these keys: title, excerpt, content_html, category, seo_title, seo_description, tags.',
    'content_html must use simple paragraphs and headings (p, h2, h3, strong, em, ul, li). Write a substantive article of about 1,250-1,350 words, and NEVER return fewer than 1,200 words. Develop a clear introduction, 5-7 useful H2 sections, relevant context, implications, balanced perspectives, practical details where supported, and a concise conclusion. Do not repeat points or pad the article. If the supplied source does not contain enough verifiable information for a responsible 1,200-word article, explicitly say so in the content and do not invent details; the editor can add further research.',
    'SEO description must be under 160 characters. tags must be an array of 3-6 short strings.',
    'Source name: ' + String(item.source_name || ''),
    'Source headline: ' + String(item.source_title || ''),
    'Source URL: ' + String(item.source_url || ''),
    'Source publication date: ' + String(item.source_published_at || 'Not supplied'),
    'Verified source material: ' + (verifiedSourceMaterial || 'No source summary or retrievable publisher text was supplied.'),
    'Suggested category: ' + String(item.category || 'Nigeria'),
  ].join('\n');
  const payload = await callGemini(key, model, {
    systemInstruction: { parts: [{ text: 'Be a careful, neutral Nigerian newsroom editor. Never fabricate facts or sources.' }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.35, responseMimeType: 'application/json', maxOutputTokens: 8192 },
  }, async ({ model: retryModel, attempt, message, delayMs }) => {
    const { data: current } = await db.from('ai_newsroom_items')
      .select('generation_retry_count').eq('id', String(item.id)).single();
    const retryCount = Number(current?.generation_retry_count || 0) + 1;
    const { error } = await db.from('ai_newsroom_items').update({
      generation_retry_count: retryCount,
      generation_error: `Temporary Gemini issue on ${retryModel} (retry ${attempt}/3). Retrying in ${Math.ceil(delayMs / 1000)} seconds. Latest error: ${message.slice(0, 500)}`,
      updated_at: new Date().toISOString(),
    }).eq('id', String(item.id));
    if (error) console.error('Could not record Gemini retry status:', error.message);
    console.warn(`Gemini temporary failure; model=${retryModel}, retry=${retryCount}, delayMs=${delayMs}`);
  });
  const candidate = payload?.candidates?.[0];
  const text = candidate?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
  if (!text) throw new Error('Gemini returned an empty response. Check the API key, model access and quota.');
  let parsed: any = parseGeminiJson(text, 'article');
  if (!parsed.title || !parsed.excerpt || !parsed.content_html) throw new Error('Gemini response was missing required article fields.');
  let content = safeHtml(String(parsed.content_html));
  let words = wordCount(content);

  // Expand short drafts in the background worker, away from the browser's
  // synchronous request timeout. Keep the factuality requirement unchanged.
  if (words < 1200) {
    const expansionPrompt = [
      'The previous draft is too short. Return a complete replacement article in the same JSON schema: title, excerpt, content_html, category, seo_title, seo_description, tags.',
      'The replacement content_html should contain about 1,250-1,350 words and must not be shorter than 1,200 words.',
      'Add substantive, non-repetitive context and explanation. Do not invent quotes, statistics, events, names, dates, official positions or unsupported claims.',
      'If the source cannot responsibly support a 1,200-word article, state that clearly rather than fabricating information.',
      'Source headline: ' + String(item.source_title || ''),
      'Source publisher: ' + String(item.source_name || ''),
      'Source URL: ' + String(item.source_url || ''),
      'Verified source material: ' + (verifiedSourceMaterial || 'No source summary or retrievable publisher text was supplied.'),
      'Previous draft (' + words + ' words):',
      content,
    ].join('\n');
    const expanded = await callGemini(key, model, {
      systemInstruction: { parts: [{ text: 'You are a meticulous Nigerian newsroom editor. Expand responsibly, preserve factual accuracy, and never fabricate details.' }] },
      contents: [{ role: 'user', parts: [{ text: expansionPrompt }] }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json', maxOutputTokens: 8192 },
    }, async ({ model: retryModel, attempt, message, delayMs }) => {
      const { data: current } = await db.from('ai_newsroom_items')
        .select('generation_retry_count').eq('id', String(item.id)).single();
      const retryCount = Number(current?.generation_retry_count || 0) + 1;
      await db.from('ai_newsroom_items').update({
        generation_retry_count: retryCount,
        generation_error: `Temporary Gemini issue on ${retryModel} (retry ${attempt}/2). Retrying in ${Math.ceil(delayMs / 1000)} seconds. ${message.slice(0, 350)}`,
        updated_at: new Date().toISOString(),
      }).eq('id', String(item.id));
    });
    const expandedText = expanded?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
    if (!expandedText) throw new Error('Gemini returned an empty expansion response. Retry generation.');
    parsed = parseGeminiJson(expandedText, 'expanded article');
    if (!parsed.title || !parsed.excerpt || !parsed.content_html) throw new Error('Gemini expansion was missing required article fields.');
    content = safeHtml(String(parsed.content_html));
    words = wordCount(content);
  }
  if (words < 1200) {
    throw new Error('The AI returned only ' + words + ' words after using ' + verifiedSourceMaterial.length + ' characters of available source material. The 1,200-word minimum was not met, so the draft was not saved as complete. The publisher page may block automated access or contain too little detail. Add another reliable source or a fuller verified extract, then retry.');
  }
  return {
    generated_title: String(parsed.title).slice(0, 240),
    generated_excerpt: String(parsed.excerpt).slice(0, 500),
    generated_content: content,
    generated_category: String(parsed.category || item.category || 'Nigeria').slice(0, 80),
    generated_seo_title: String(parsed.seo_title || parsed.title).slice(0, 70),
    generated_seo_description: String(parsed.seo_description || parsed.excerpt).slice(0, 160),
    generated_tags: Array.isArray(parsed.tags) ? parsed.tags.map((x: unknown) => String(x).slice(0, 40)).slice(0, 8) : [],
    generated_at: new Date().toISOString(),
    status: 'generated',
    generation_error: null,
    updated_at: new Date().toISOString(),
  };
}

export default async function generateAiArticleBackground(request: Request) {
  console.log('AI Newsroom background function invocation received.', {
    method: request.method,
    hasAuthorization: !!request.headers.get('authorization'),
  });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !serviceKey) {
    console.error('AI article background job is missing Supabase environment variables.');
    return new Response('Background generation is not configured.', { status: 500 });
  }

  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return new Response('Admin access required.', { status: 401 });

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || authData.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return new Response('Admin access required.', { status: 403 });
  }

  let body: { item_id?: string };
  try { body = await request.json(); }
  catch { return new Response('Invalid request.', { status: 400 }); }
  if (!body.item_id || !/^[0-9a-f-]{36}$/i.test(body.item_id)) return new Response('A valid story ID is required.', { status: 400 });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date().toISOString();
  const { data: item, error: itemError } = await db.from('ai_newsroom_items').select('*').eq('id', body.item_id).single();
  if (itemError || !item) {
    console.error('AI article background job could not find its story:', itemError?.message);
    return new Response('Story not found.', { status: 404 });
  }

  const { error: startError } = await db.from('ai_newsroom_items').update({
    status: 'generating',
    generation_error: null,
    generation_retry_count: 0,
    generation_started_at: now,
    generation_attempts: (item.generation_attempts || 0) + 1,
    updated_at: now,
  }).eq('id', item.id);
  if (startError) {
    console.error('Could not mark AI article generation as started:', startError.message);
    return new Response('Could not update the story status. Please retry.', { status: 500 });
  }

  try {
    const generated = await generateArticle(item, db);
    const { error } = await db.from('ai_newsroom_items').update(generated).eq('id', item.id);
    if (error) throw error;
    console.log(`AI Newsroom article generated successfully for item ${item.id}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : 'Article generation failed.';
    console.error('AI Newsroom background generation failed:', message);
    await db.from('ai_newsroom_items').update({
      status: 'generation_failed',
      generation_error: message,
      updated_at: new Date().toISOString(),
    }).eq('id', item.id);
  }
  return new Response(null, { status: 202 });
}
