import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_EMAIL } from '@/lib/auth';
import { CATEGORIES, normalizeCategory } from '@/lib/theme';

const CATEGORIES_FOR_PROMPT = CATEGORIES.map((category) => category.name).join(', ');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_SOURCE_DOMAINS = [
  'channelstv.com', 'premiumtimesng.com', 'punchng.com',
  'guardian.ng', 'vanguardngr.com', 'thenationonlineng.net',
  'thisdaylive.com', 'dailytrust.com', 'thecable.ng',
  'businessday.ng', 'arise.tv', 'bbc.com', 'reuters.com',
  'cbn.gov.ng', 'sec.gov.ng', 'nigerianstat.gov.ng', 'nigerialii.org',
  'statehouse.gov.ng', 'finance.gov.ng', 'firs.gov.ng', 'ncc.gov.ng',
  'nuprc.gov.ng', 'nerc.gov.ng', 'nigerianports.gov.ng', 'nihsa.gov.ng',
  'who.int', 'worldbank.org', 'imf.org', 'afdb.org', 'unctad.org',
  'un.org', 'oecd.org', 'bis.org', 'iosco.org',
];

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Server database credentials are not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function requireAdmin(request: NextRequest) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

function truncateAtWord(value: string, max: number) {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const shortened = text.slice(0, max + 1);
  const lastSpace = shortened.lastIndexOf(' ');
  return (lastSpace > Math.floor(max * 0.65) ? shortened.slice(0, lastSpace) : text.slice(0, max)).trim();
}


function buildArticleTags(value: unknown, title: string, excerpt: string, content: string, category: string): string[] {
  const cleanTag = (input: unknown) => String(input || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^#+/, '')
    .replace(/[^a-z0-9\s&'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 40);
  const stopWords = new Set([
    'about','after','again','also','amid','been','being','before','could','from','have','into','just',
    'more','most','over','said','says','that','their','them','then','there','these','they','this',
    'those','than','the','was','were','what','when','where','which','while','will','with','would',
    'your','you','for','and','but','are','not','has','had','its','his','her','she','him','who',
    'why','how','all','any','can','may','new','one','two','out','per','via','our'
  ]);
  const result: string[] = [];
  const add = (candidate: unknown) => {
    if (result.length >= 6) return;
    const tag = cleanTag(candidate);
    if (!tag || tag.length < 3 || stopWords.has(tag) || result.includes(tag)) return;
    result.push(tag);
  };
  const titleWords = (title.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) || [])
    .filter(word => !stopWords.has(word) && !/^\d+$/.test(word));
  // Build tags from the actual headline first; untrusted model-supplied tags
  // previously occupied every slot and could contain truncated first letters.
  for (let i = 0; i < titleWords.length - 1; i++) add(titleWords[i] + ' ' + titleWords[i + 1]);
  for (const word of titleWords) add(word);
  if (Array.isArray(value)) value.forEach(add);
  const plain = [excerpt, content].join(' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, ' and ')
    .toLowerCase();
  const words = (plain.match(/[a-z0-9][a-z0-9'-]{2,}/g) || [])
    .filter(word => !stopWords.has(word) && !/^\d+$/.test(word));
  for (const word of words) add(word);
  add(category);
  if (result.length < 3) { add('Nigeria news'); add('NaijaToday'); }
  return result.slice(0, 6);
}

function cleanText(value: string) {
  return decodeXml(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function decodeXml(value: string) {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
function tagValue(xml: string, names: string[]) {
  for (const name of names) {
    const re = new RegExp('<' + name.replace(':', '\\:') + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name.replace(':', '\\:') + '\\s*>', 'i');
    const match = xml.match(re);
    if (match?.[1]) return cleanText(match[1]);
  }
  return '';
}
function attributeValue(xml: string, tag: string, attribute: string) {
  const tagMatch = xml.match(new RegExp('<' + tag.replace(':', '\\:') + '\\b([^>]*)>', 'i'));
  const match = tagMatch?.[1]?.match(new RegExp(attribute + "=[\"']([^\"']+)[\"']", 'i'));
  return match?.[1] || '';
}
function allowedUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && ALLOWED_SOURCE_DOMAINS.some(d => u.hostname === d || u.hostname.endsWith('.' + d));
  } catch { return false; }
}
function isVideoUrl(value: string) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be' || host.endsWith('.youtu.be');
  } catch { return false; }
}
function feedImage(block: string) {
  const candidates: string[] = [
    attributeValue(block, 'media:thumbnail', 'url'),
    attributeValue(block, 'itunes:image', 'href'),
  ];
  for (const match of block.matchAll(/<(enclosure|media:content)\b([^>]*)>/gi)) {
    const attrs = match[2] || '';
    const url = attrs.match(/\burl=["']([^"']+)["']/i)?.[1] || '';
    const type = attrs.match(/\btype=["']([^"']+)["']/i)?.[1] || '';
    const medium = attrs.match(/\bmedium=["']([^"']+)["']/i)?.[1] || '';
    if (type.startsWith('image/') || medium.toLowerCase() === 'image' || /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(url)) candidates.push(url);
  }
  candidates.push(block.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1] || '');
  for (const candidate of candidates) {
    const decoded = decodeXml(candidate).trim();
    try {
      const u = new URL(decoded);
      if (u.protocol === 'https:' && !u.username && !u.password && u.hostname !== 'localhost') return u.toString();
    } catch { /* Ignore malformed feed image URLs. */ }
  }
  return '';
}
function parseFeed(xml: string) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => m[2]);
  return blocks.slice(0, 15).map(block => {
    const title = tagValue(block, ['title']);
    const link = tagValue(block, ['link']) || attributeValue(block, 'link', 'href') || tagValue(block, ['guid','id']);
    const summary = tagValue(block, ['description','summary','content:encoded','content']);
    const pub = tagValue(block, ['pubDate','published','updated','dc:date']);
    const image = feedImage(block);
    const video = attributeValue(block, 'media:content', 'url') && /video/i.test(block.match(/<media:content\b[^>]*>/i)?.[0] || '')
      ? attributeValue(block, 'media:content', 'url') : '';
    return { title, link, summary: summary.slice(0, 3500), publishedAt: pub, imageUrl: image, videoUrl: video && (allowedUrl(video) || isVideoUrl(video)) ? video : '' };
  }).filter(x => x.title && allowedUrl(x.link));
}
function safeHtml(input: string) {
  const linked = input.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_match, attributes, label) => {
    const href = String(attributes).match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    try {
      const url = new URL(href);
      if (!allowedUrl(url.toString())) return label;
      const safeHref = url.toString().replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return '<a href="' + safeHref + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    } catch { return label; }
  });
  return linked
    .replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?!\/?(?:p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote|a)\b)[^>]*>/gi, '')
    .replace(/<(p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote)\b[^>]*>/gi, '<$1>');
}
function escapeSourceText(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function appendSourceReferences(content: string, sources: Array<{ title: string; url: string }>) {
  const seen = new Set<string>();
  const items = sources.filter(source => {
    if (!source.url || !allowedUrl(source.url) || seen.has(source.url)) return false;
    seen.add(source.url); return true;
  }).slice(0, 6).map(source => '<li><a href="' + escapeSourceText(new URL(source.url).toString()) + '" target="_blank" rel="noopener noreferrer">' + escapeSourceText(source.title || 'Read source') + '</a></li>');
  if (!items.length) return content;
  const articleBody = content.replace(/<h2\b[^>]*>\s*(?:Sources|References|Further Reading)\s*<\/h2>[\s\S]*$/i, '');
  return articleBody + '\n<h2>Sources</h2>\n<ul>' + items.join('') + '</ul>';
}
async function callGeminiWithFallback(key: string, model: string, requestBody: unknown) {
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  const models = [...new Set([model, fallback])];
  let lastError = 'Gemini is temporarily unavailable.';
  for (const candidate of models) {
    // Keep this synchronous API inside the hosting request window: one
    // bounded attempt per model, then return a useful error to the editor.
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) return await response.json();
      const detail = await response.text();
      const shortDetail = detail.replace(/\\s+/g, ' ').slice(0, 180);
      lastError = response.status === 503
        ? `Gemini model ${candidate} is temporarily unavailable (503).`
        : `Gemini model ${candidate} returned HTTP ${response.status}: ${shortDetail}`;
      if (![429, 500, 502, 503, 504].includes(response.status)) throw new Error(lastError);
    } catch (error) {
      if (error instanceof Error && !error.message.includes('fetch failed') && !error.name.includes('Timeout') && !error.name.includes('Abort')) throw error;
      lastError = error instanceof Error && error.name.includes('Timeout')
        ? `Gemini model ${candidate} timed out after 10 seconds. Please retry.`
        : 'Could not reach Gemini. Please check the connection and retry.';
    }
  }
  throw new Error(lastError + ' The primary and fallback models could not complete the request. Please retry in a few minutes.');
}

async function geminiDraft(item: Record<string, unknown>, format: 'news' | 'article' = 'news') {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Gemini is not configured. Add GEMINI_API_KEY to Netlify environment variables and redeploy.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const isLongForm = format === 'article';
  const prompt = [
    'You are the newsroom drafting assistant for NaijaToday, a Nigerian digital news publication.',
    'Create an ORIGINAL, publication-ready ' + (isLongForm ? 'LONG-FORM ARTICLE' : 'NEWS STORY') + ' using only the source details supplied below plus clearly labelled, reliable general background knowledge.',
    'Do not copy source wording, invent quotes, invent statistics, fabricate events, or add unsupported specific claims. Clearly attribute source claims to the named publisher. Do not present allegations as proven facts. Use Nigerian/British English.',
    'Original-value standard: do not stretch one short source report with repetition, generic commentary, speculative “implications”, or filler conclusions. Every paragraph must add a distinct verified fact, useful explanation, sourced context, relevant Nigerian impact, or clearly attributed perspective.',
    'For consequential claims, legal matters, public safety, elections, health, finance or allegations, distinguish confirmed facts, attributed claims and unanswered questions. If sources conflict, explain the conflict. Never invent an official response, statistic, legal provision, quote, date or expert opinion.',
    'If the available source material cannot support an informative long-form article, return an editor note requesting more reporting instead of manufacturing length.',
    'Write complete, concise SEO fields; never cut a word in the middle.',
    'Return ONLY valid JSON with these keys: title, excerpt, content_html, category, seo_title, seo_description, tags.',
    'content_html must use only simple paragraphs and headings (p, h2, h3, strong, em, ul, li). ' + (isLongForm ? 'Write a substantial, in-depth article targeting 1,600-1,900 words. Full Articles must contain at least 1,600 substantive words. Never pad or repeat; if the verified material cannot support this responsibly, request more reporting instead of inventing detail. Include at least 3 meaningful H2 sections, a clear introduction, relevant context, implications, balanced perspectives, practical details where supported, and a concise conclusion. Every section must add distinct information. Do not repeat points or pad. If the source cannot support a responsible 1,600-word article, return an editor note rather than inventing detail; the editor must obtain more reporting before publication.' : 'Write a concise 350-600 word news report, prioritising verified facts and a clear news structure. If source details are limited, keep it shorter rather than filling gaps.') + ' Do not add an invented dateline.',
    'SEO description must be under 160 characters. tags must be an array of 3-6 short strings.',
    'Source name: ' + String(item.source_name || ''),
    'Source headline: ' + String(item.source_title || ''),
    'Source URL: ' + String(item.source_url || ''),
    'Source publication date: ' + String(item.source_published_at || 'Not supplied'),
    'Source summary/extract: ' + String(item.source_summary || 'No summary supplied').slice(0, 3500),
    'Choose exactly one category from this list: ' + CATEGORIES_FOR_PROMPT,
    'Classify by the main subject and where the story takes place, not by the publisher or source website. Use International for general foreign/world affairs and major events whose primary focus is outside Nigeria. Use National for Nigeria-wide domestic affairs. Use Diaspora for stories primarily about Nigerians or Nigerian communities living abroad. For a foreign story that is mainly about a specific beat such as sport, business, technology, health or entertainment, use that subject category when it is the clearest fit. A story about a foreign event with direct Nigerian impact should use the most relevant Nigerian subject category when that impact is the main news angle.',
    'Source feed category hint (may be absent; never treat it as a default): ' + String(item.category || 'Not supplied'),
    'Do not default to National. Infer the most accurate category from the headline and verified source material.'
  ].join('\n');
  const payload = await callGeminiWithFallback(key, model, {
    systemInstruction: { parts: [{ text: 'Be a careful, neutral Nigerian newsroom editor. Never fabricate facts or sources.' }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.35, responseMimeType: 'application/json', maxOutputTokens: format === 'article' ? 8192 : 4096 },
  });
  const readDraft = (result: any) => {
    const responseText = result?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
    if (!responseText) throw new Error('Gemini returned an empty response. Check the API key, model access and quota.');
    const cleaned = responseText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('Gemini returned text that was not a complete JSON article. Please retry generation.');
    const jsonText = cleaned.slice(start, end + 1);
    let value: any;
    try {
      value = JSON.parse(jsonText);
    } catch (firstError) {
      // Gemini occasionally emits a trailing comma despite JSON response mode.
      const repaired = jsonText.replace(/,\s*([}\]])/g, '$1');
      try {
        value = JSON.parse(repaired);
      } catch {
        const detail = firstError instanceof Error ? firstError.message : 'Invalid JSON';
        throw new Error('Gemini returned malformed article JSON (' + detail + '). Please retry; if it repeats, check the selected Gemini model and response quota.');
      }
    }
    if (!value.title || !value.excerpt || !value.content_html) throw new Error('Gemini response was missing required article fields.');
    return value;
  };
  let parsed = readDraft(payload);
  let cleanedContent = safeHtml(String(parsed.content_html));
  const countWords = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').split(/\s+/).filter(Boolean).length;
  let generatedWords = countWords(cleanedContent);

  // Allow at most one short expansion pass so long-form generation does not
  // spend excessive time making repeated full-article requests.
  if (format === 'article') {
    for (let expansion = 0; generatedWords < 1600 && expansion < 1; expansion++) {
      const expansionPrompt = [
        'The previous draft is too short. Return a complete, expanded replacement article in the same JSON schema: title, excerpt, content_html, category, seo_title, seo_description, tags.',
        'The replacement content_html should target 1,600-1,900 substantive words. The minimum is 1,600 words.',
        'Expand with substantive explanation, relevant Nigerian context, clearly separated background, implications, and balanced analysis. Develop substantial, original reporting context and useful explanation; do not pad, repeat points, or invent facts.',
        'Do not invent events, quotes, names, figures, dates, official positions, or claims. Use only the source information, the previous draft, and clearly established general background. Attribute source claims. If the source cannot support further responsible detail, stop rather than fabricate material. Any final article below 1,600 substantive words must be rejected and returned for additional verified reporting.',
        'Source headline: ' + String(item.source_title || ''),
        'Source publisher: ' + String(item.source_name || ''),
        'Source URL: ' + String(item.source_url || ''),
        'Source extract: ' + String(item.source_summary || 'No summary supplied').slice(0, 3500),
        'Previous draft (' + generatedWords + ' words):',
        cleanedContent,
      ].join('\n');
      const expandedPayload = await callGeminiWithFallback(key, model, {
        systemInstruction: { parts: [{ text: 'You are a meticulous Nigerian newsroom editor. Expand responsibly, preserve factual accuracy, and never pad with repetition or fabricate details.' }] },
        contents: [{ role: 'user', parts: [{ text: expansionPrompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: 'application/json', maxOutputTokens: 8192 },
      });
      parsed = readDraft(expandedPayload);
      cleanedContent = safeHtml(String(parsed.content_html));
      generatedWords = countWords(cleanedContent);
    }
    if (generatedWords < 1600) throw new Error('The AI returned ' + generatedWords + ' words after expansion. Full Articles require at least 1,600 substantive words. Add verified source material before retrying.');
    const h2Count = (cleanedContent.match(/<h2\b/gi) || []).length;
    if (h2Count < 3) throw new Error('The AI article has only ' + h2Count + ' H2 sections. Full articles need at least 3 useful, distinct sections.');
  }
  const sourceUrl = String(item.source_url || '');
  cleanedContent = appendSourceReferences(cleanedContent, allowedUrl(sourceUrl)
    ? [{ title: String(item.source_name || 'Original publisher') + ': ' + String(item.source_title || 'Original report'), url: sourceUrl }]
    : []);
  return {
    title: String(parsed.title).slice(0, 240),
    excerpt: String(parsed.excerpt).slice(0, 500),
    content: cleanedContent,
    category: normalizeCategory(String(parsed.category || item.category || 'National')),
    seo_title: truncateAtWord(String(parsed.seo_title || parsed.title), 70),
    seo_description: truncateAtWord(String(parsed.seo_description || parsed.excerpt), 160),
    tags: buildArticleTags(parsed.tags, String(parsed.title), String(parsed.excerpt), String(parsed.content_html), String(parsed.category || 'National')),
  };
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  try {
    const db = serviceClient();
    const [sources, items] = await Promise.all([
      db.from('ai_newsroom_sources').select('id,name,is_active,feed_url').order('created_at', { ascending: false }),
      db.from('ai_newsroom_items')
        .select('id,source_id,source_name,source_url,source_title,source_summary,source_published_at,source_image_url,source_video_url,status,created_at,updated_at,generation_error,generation_started_at,generation_retry_count,generated_title,generated_excerpt,generated_content,generated_category,generated_seo_title,generated_seo_description,generated_tags,generated_image_url,image_generation_status,image_generation_error,post_id')
        .neq('status', 'dismissed')
        .order('created_at', { ascending: false })
        .limit(60),
    ]);
    if (sources.error) throw sources.error;
    if (items.error) throw items.error;
    return NextResponse.json({ sources: sources.data || [], items: items.data || [], providerConfigured: !!process.env.GEMINI_API_KEY });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load newsroom.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  try {
    const body = await request.json();
    const db = serviceClient();

    if (body.action === 'reset_failed_generations') {
      const now = new Date().toISOString();
      const { data, error } = await db.from('ai_newsroom_items')
        .update({
          status: 'discovered',
          generation_error: null,
          generation_retry_count: 0,
          generation_started_at: null,
          updated_at: now,
        })
        .eq('status', 'generation_failed')
        .is('post_id', null)
        .select('id');
      if (error) throw error;
      return NextResponse.json({ ok: true, reset: data?.length || 0 });
    }

    if (body.action === 'save_generated_image') {
      const itemId = String(body.item_id || '');
      const imageUrl = String(body.image_url || '');
      if (!/^[0-9a-f-]{36}$/i.test(itemId)) return NextResponse.json({ error: 'A valid story ID is required.' }, { status: 400 });
      let parsedImage: URL;
      try { parsedImage = new URL(imageUrl); } catch { return NextResponse.json({ error: 'A valid Cloudinary image URL is required.' }, { status: 400 }); }
      if (parsedImage.protocol !== 'https:' || parsedImage.hostname !== 'res.cloudinary.com' || !parsedImage.pathname.startsWith('/dywtb9ky3/image/upload/')) {
        return NextResponse.json({ error: 'Only NaijaToday Cloudinary image URLs can be attached.' }, { status: 400 });
      }
      const { error } = await db.from('ai_newsroom_items').update({
        generated_image_url: imageUrl,
        updated_at: new Date().toISOString(),
      }).eq('id', itemId);
      if (error) throw error;
      return NextResponse.json({ ok: true, image_url: imageUrl });
    }

    if (body.action === 'add_source') {
      const name = String(body.name || '').trim().slice(0, 100);
      const feedUrl = String(body.feed_url || '').trim();
      if (!name || !allowedUrl(feedUrl)) return NextResponse.json({ error: 'Enter a valid HTTPS RSS/Atom feed hosted by an approved news domain.' }, { status: 400 });
      const domain = new URL(feedUrl).hostname;
      const { data, error } = await db.from('ai_newsroom_sources').insert({ name, feed_url: feedUrl, domain }).select('*').single();
      if (error) throw error;
      return NextResponse.json({ source: data });
    }

    if (body.action === 'fetch_feed') {
      const { data: source, error: sourceError } = await db.from('ai_newsroom_sources').select('*').eq('id', body.source_id).single();
      if (sourceError || !source) return NextResponse.json({ error: 'News source not found.' }, { status: 404 });
      if (!source.is_active || !allowedUrl(source.feed_url)) return NextResponse.json({ error: 'This feed is inactive or its domain is not approved.' }, { status: 400 });
      const feedResponse = await fetch(source.feed_url, { headers: { 'User-Agent': 'NaijaTodayNewsroom/1.0', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!feedResponse.ok) throw new Error(`Feed returned HTTP ${feedResponse.status}.`);
      const xml = await feedResponse.text();
      if (xml.length > 2_000_000) throw new Error('Feed is too large to process.');
      const entries = parseFeed(xml);
      if (!entries.length) throw new Error('No readable RSS/Atom stories found. Check that this is a feed URL, not a normal webpage.');
      let added = 0;
      for (const entry of entries) {
        const publishedAt = entry.publishedAt && !Number.isNaN(Date.parse(entry.publishedAt)) ? new Date(entry.publishedAt).toISOString() : null;
        const { data: inserted, error } = await db.from('ai_newsroom_items').upsert({
          source_id: source.id, source_name: source.name, source_url: entry.link,
          source_title: entry.title, source_summary: entry.summary || null,
          source_published_at: publishedAt, source_image_url: entry.imageUrl || null,
          source_video_url: entry.videoUrl || null, status: 'discovered', updated_at: new Date().toISOString(),
        }, { onConflict: 'source_url', ignoreDuplicates: true }).select('id');
        if (!error) added += inserted?.length || 0;
      }
      return NextResponse.json({ found: entries.length, added });
    }

    if (body.action === 'start_article_generation') {
      const itemId = String(body.item_id || '');
      if (!/^[0-9a-f-]{36}$/i.test(itemId)) {
        return NextResponse.json({ error: 'A valid story ID is required.' }, { status: 400 });
      }
      const { data: item, error: itemError } = await db
        .from('ai_newsroom_items')
        .select('id,status,post_id')
        .eq('id', itemId)
        .single();
      if (itemError || !item) return NextResponse.json({ error: 'Story not found.' }, { status: 404 });
      if (item.post_id || ['draft_saved', 'scheduled', 'published'].includes(item.status)) {
        return NextResponse.json({ error: 'This story has already moved into the article workflow.' }, { status: 409 });
      }
      if (['queued', 'generating'].includes(item.status)) {
        return NextResponse.json({ error: 'Article generation is already queued or running for this story.' }, { status: 409 });
      }

      const now = new Date().toISOString();
      const { data: claimedItem, error: queueError } = await db.from('ai_newsroom_items').update({
        status: 'queued',
        generation_error: null,
        generation_retry_count: 0,
        generation_started_at: now,
        updated_at: now,
      }).eq('id', itemId).eq('status', item.status).select('id').maybeSingle();
      if (queueError) throw queueError;
      if (!claimedItem) {
        return NextResponse.json({ error: 'This story was just queued by another request. Refresh the newsroom.' }, { status: 409 });
      }

      try {
        const functionUrl = new URL('/.netlify/functions/generate-ai-article-background', request.nextUrl.origin);
        const invocation = await fetch(functionUrl, {
          method: 'POST',
          headers: {
            Authorization: request.headers.get('authorization') || '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ item_id: itemId }),
          signal: AbortSignal.timeout(12000),
        });
        if (invocation.status !== 202 && !invocation.ok) {
          const detail = (await invocation.text()).slice(0, 300);
          throw new Error(detail || 'Netlify did not accept the background generation job.');
        }
        return NextResponse.json({ ok: true, status: 'queued' });
      } catch (launchError) {
        const message = launchError instanceof Error ? launchError.message.slice(0, 800) : 'Could not launch the background article job.';
        await db.from('ai_newsroom_items').update({
          status: 'generation_failed',
          generation_error: 'Background job launch failed: ' + message,
          updated_at: new Date().toISOString(),
        }).eq('id', itemId);
        return NextResponse.json({ error: 'Could not start article generation: ' + message }, { status: 502 });
      }
    }

    if (body.action === 'generate') {
      const { data: item, error } = await db.from('ai_newsroom_items').select('*').eq('id', body.item_id).single();
      if (error || !item) return NextResponse.json({ error: 'Story not found.' }, { status: 404 });
      const format = body.format === 'article' ? 'article' : 'news';
      let generated: Awaited<ReturnType<typeof geminiDraft>>;
      try {
        generated = await geminiDraft(item, format);
      } catch (generationError) {
        const message = generationError instanceof Error ? generationError.message.slice(0, 1000) : 'AI draft generation failed.';
        await db.from('ai_newsroom_items').update({
          status: 'generation_failed', generation_error: message, updated_at: new Date().toISOString(),
        }).eq('id', item.id);
        return NextResponse.json({ error: message }, { status: 500 });
      }
      const { error: updateError } = await db.from('ai_newsroom_items').update({
        generated_title: generated.title, generated_excerpt: generated.excerpt,
        generated_content: generated.content, generated_category: generated.category,
        generated_seo_title: generated.seo_title, generated_seo_description: generated.seo_description,
        generated_tags: generated.tags, generated_at: new Date().toISOString(),
        generation_error: null, status: 'generated', updated_at: new Date().toISOString(),
      }).eq('id', item.id);
      if (updateError) throw updateError;
      return NextResponse.json({ generated });
    }

    if (body.action === 'save_draft') {
      const { data: item, error } = await db.from('ai_newsroom_items').select('*').eq('id', body.item_id).single();
      if (error || !item?.generated_title || !item.generated_content) return NextResponse.json({ error: 'Generate the article before saving it.' }, { status: 400 });
      if (item.post_id) return NextResponse.json({ error: 'This story has already been saved to the article workflow.' }, { status: 409 });
      const title = String(body.title || item.generated_title).trim().slice(0, 240);
      const excerpt = String(body.excerpt || item.generated_excerpt || '').trim().slice(0, 500);
      const articleContent = safeHtml(String(body.content || item.generated_content));
      const format = body.format === 'article' ? 'article' : 'news';
      // A Sources heading and its bibliography do not count toward editorial length or section requirements.
      const editorialContent = articleContent.replace(/<h2\b[^>]*>\s*(?:Sources|References|Further Reading)\s*<\/h2>[\s\S]*$/i, '');
      const articleWords = editorialContent.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
      if (format === 'article' && articleWords < 1600) return NextResponse.json({ error: 'This article has ' + articleWords + ' words. Full Articles must contain at least 1,600 substantive words. Expand the draft with verified reporting before saving it, or select News brief.' }, { status: 400 });
      const articleH2Count = (editorialContent.match(/<h2\b/gi) || []).length;
      if (format === 'article' && articleH2Count < 3) return NextResponse.json({ error: 'This article has only ' + articleH2Count + ' H2 sections. Add at least 3 useful, distinct sections before saving it as a full article.' }, { status: 400 });
      const category = normalizeCategory(String(body.category || item.generated_category || 'National'));
      if (!title || !excerpt || !articleContent) return NextResponse.json({ error: 'Headline, summary and article body are required.' }, { status: 400 });
      const requestedImage = typeof body.image_url === 'string' ? body.image_url : '';
      const isCloudinaryImage = /^https:\/\/res\.cloudinary\.com\//.test(requestedImage);
      const isConfirmedSourceImage = body.image_rights_confirmed === true
        && typeof item.source_image_url === 'string'
        && item.source_image_url.startsWith('https://')
        && requestedImage === item.source_image_url;
      if (requestedImage && !isCloudinaryImage && !isConfirmedSourceImage) {
        return NextResponse.json({ error: 'Publisher images can only be used when you confirm permission or a valid republication licence for that exact source image.' }, { status: 400 });
      }
      const image = isCloudinaryImage || isConfirmedSourceImage ? requestedImage : (item.generated_image_url || '📰');
      const video = typeof body.video_url === 'string' && (allowedUrl(body.video_url) || isVideoUrl(body.video_url)) ? body.video_url : '';
      const scheduleAt = body.scheduled_at ? new Date(body.scheduled_at) : null;
      const scheduled = !!scheduleAt && !Number.isNaN(scheduleAt.getTime()) && scheduleAt.getTime() > Date.now();
      const safeSourceUrl = new URL(String(item.source_url)).toString().replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const safeSourceName = String(item.source_name).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c));
      const sourceLink = `<p><strong>Source:</strong> <a href="${safeSourceUrl}" target="_blank" rel="nofollow noopener">${safeSourceName}</a></p>`;
      const safeVideoUrl = video ? new URL(video).toString().replace(/&/g, '&amp;').replace(/"/g, '&quot;') : '';
      const videoLink = safeVideoUrl ? `<p><strong>Related video:</strong> <a href="${safeVideoUrl}" target="_blank" rel="nofollow noopener">Watch video</a></p>` : '';
      const imageCredit = isConfirmedSourceImage
        ? `<p><strong>Image credit:</strong> ${safeSourceName} (original publisher image; used with permission or under licence).</p>`
        : '';
      const content = articleContent + sourceLink + videoLink + imageCredit;
      const wordCount = content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
      const now = new Date().toISOString();
      const { data: post, error: postError } = await db.from('posts').insert({
        title, excerpt, content,
        category, image,
        author: 'NaijaToday Desk', read_time: `${Math.max(1, Math.ceil(wordCount / 200))} min`,
        breaking: false, hot: false, featured: false, sponsored: false,
        tags: item.generated_tags || [], views: 0, upvotes: 0, comments: 0,
        published: false, workflow_status: scheduled ? 'scheduled' : 'draft',
        scheduled_at: scheduled ? scheduleAt!.toISOString() : null,
        seo_title: item.generated_seo_title, seo_description: item.generated_seo_description,
        created_at: now, updated_at: now,
      }).select('id').single();
      if (postError) throw postError;
      const { error: itemError } = await db.from('ai_newsroom_items').update({
        status: scheduled ? 'scheduled' : 'draft_saved', post_id: post.id, updated_at: now,
      }).eq('id', item.id);
      if (itemError) throw itemError;
      return NextResponse.json({ post_id: post.id, status: scheduled ? 'scheduled' : 'draft_saved' });
    }

    if (body.action === 'dismiss') {
      const { error } = await db.from('ai_newsroom_items').update({ status: 'dismissed', updated_at: new Date().toISOString() }).eq('id', body.item_id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown newsroom action.' }, { status: 400 });
  } catch (error) {
    console.error('AI Newsroom error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'AI Newsroom request failed.' }, { status: 500 });
  }
}
