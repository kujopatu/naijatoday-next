import { createClient } from '@supabase/supabase-js';

export const config = { schedule: '0 */2 * * *' };

const ALLOWED = ['channelstv.com','premiumtimesng.com','punchng.com','guardian.ng','vanguardngr.com','thenationonlineng.net','thisdaylive.com','dailytrust.com','thecable.ng','businessday.ng','arise.tv','bbc.com','reuters.com'];
const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_EMAIL = 'kujopatu@gmail.com';

function buildArticleTags(value: unknown, title: string, excerpt: string, content: string, category: string): string[] {
  const cleanTag = (input: unknown) => String(input || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^#+/, '')
    .replace(/[^\p{L}\p{N}\s&'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 40);
  const stopWords = new Set([
    'about','after','again','also','amid','been','being','before','could','from','have','into','just',
    'more','most','over','said','says','that','their','them','then','there','these','they','this',
    'those','than','the','was','were','what','when','where','which','while','will','with','would',
    'your','you','for','and','but','are','not','has','had','its','his','her','she','him','who',
    'why','how','all','any','can','may','new','one','two','out','per','via','its','our','they'
  ]);
  const result: string[] = [];
  const add = (candidate: unknown) => {
    const tag = cleanTag(candidate);
    if (!tag || tag.length < 3 || stopWords.has(tag) || result.includes(tag)) return;
    result.push(tag);
  };

  if (Array.isArray(value)) value.forEach(add);

  const plain = [title, excerpt, content]
    .join(' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, ' and ')
    .toLowerCase();
  const words = (plain.match(/[\p{L}\p{N}][\p{L}\p{N}'-]{2,}/gu) || [])
    .filter(word => !stopWords.has(word) && !/^\d+$/.test(word));
  const titleWords = (title.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]{2,}/gu) || [])
    .filter(word => !stopWords.has(word) && !/^\d+$/.test(word));

  // Prefer meaningful two-word phrases from the headline before single keywords.
  for (let i = 0; i < titleWords.length - 1; i++) add(titleWords[i] + ' ' + titleWords[i + 1]);
  for (const word of titleWords) add(word);
  for (const word of words) {
    if (result.length >= 6) break;
    add(word);
  }
  add(category);
  if (result.length < 3) {
    add('Nigeria news');
    add('NaijaToday');
  }
  return result.slice(0, 6);
}


async function recordAutomationEvent(db: any, action: string, detail: string, notify = false) {
  try {
    const { error } = await db.from('admin_activity_log').insert({
      action, detail: detail.slice(0, 2000), admin_email: 'system@naijatoday',
    });
    if (error) console.error('Could not write AI Newsroom activity log:', error.message);
  } catch (error) {
    console.error('AI Newsroom activity log failed:', error);
  }
  if (notify) {
    try {
      const message = 'NaijaToday AI Newsroom needs attention';
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: recent } = await db.from('notifications').select('id')
        .eq('recipient_email', ADMIN_EMAIL).eq('type', 'system').eq('message', message)
        .gte('created_at', since).limit(1);
      if (!recent?.length) {
        const { error } = await db.from('notifications').insert({
          recipient_email: ADMIN_EMAIL, type: 'system', message,
          preview: detail.slice(0, 500), read: false, post_id: null,
        });
        if (error) console.error('Could not create AI Newsroom failure notification:', error.message);
      }
    } catch (error) {
      console.error('AI Newsroom failure notification failed:', error);
    }
  }
}

function approved(url: string) {
  try { const u = new URL(url); return u.protocol === 'https:' && ALLOWED.some(d => u.hostname === d || u.hostname.endsWith('.' + d)); }
  catch { return false; }
}
function approvedVideo(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com') || u.hostname === 'youtu.be' || u.hostname.endsWith('.youtu.be'));
  } catch { return false; }
}
function decode(s: string) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'");
}
function textTag(xml: string, name: string) {
  const m = xml.match(new RegExp('<' + name.replace(':','\\:') + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name.replace(':','\\:') + '\\s*>','i'));
  return m?.[1] ? decode(m[1]).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim() : '';
}
function attr(xml: string, tag: string, name: string) {
  const m = xml.match(new RegExp('<' + tag.replace(':','\\:') + '\\b([^>]*)>','i'));
  return m?.[1]?.match(new RegExp(name + "=[\"']([^\"']+)[\"']", 'i'))?.[1] || '';
}
function safeFeedImage(value: string) {
  const decoded = decode(value).trim();
  try {
    const u = new URL(decoded);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname || u.hostname === 'localhost') return '';
    return u.toString();
  } catch { return ''; }
}
function feedImage(block: string) {
  const candidates: string[] = [attr(block, 'media:thumbnail', 'url'), attr(block, 'itunes:image', 'href')];
  for (const match of block.matchAll(/<(enclosure|media:content)\b([^>]*)>/gi)) {
    const attrs = match[2] || '';
    const url = attrs.match(/\burl=["']([^"']+)["']/i)?.[1] || '';
    const type = attrs.match(/\btype=["']([^"']+)["']/i)?.[1] || '';
    const medium = attrs.match(/\bmedium=["']([^"']+)["']/i)?.[1] || '';
    if (type.startsWith('image/') || medium.toLowerCase() === 'image' || /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(url)) candidates.push(url);
  }
  candidates.push(block.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1] || '');
  for (const candidate of candidates) {
    const safe = safeFeedImage(candidate);
    if (safe) return safe;
  }
  return '';
}
function parse(xml: string) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].slice(0,12).map(m => {
    const b=m[2]; const title=textTag(b,'title');
    const link=textTag(b,'link') || attr(b,'link','href') || textTag(b,'guid') || textTag(b,'id');
    const summary=(textTag(b,'description') || textTag(b,'summary') || textTag(b,'content:encoded')).slice(0,3000);
    const date=textTag(b,'pubDate') || textTag(b,'published') || textTag(b,'updated');
    const image=feedImage(b);
    const mediaTag=b.match(/<media:content\b[^>]*>/i)?.[0] || '';
    const video=/video/i.test(mediaTag)?attr(b,'media:content','url'):'';
    return {title,link,summary,date,image,video};
  }).filter(x=>x.title && approved(x.link));
}
function cleanHtml(value: string) {
  return value.replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<(?!\/?(?:p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote)\b)[^>]*>/gi,'')
    .replace(/<(p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote)\b[^>]*>/gi,'<$1>');
}
function parseGeminiJson(raw: string) {
  const clean = raw.replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Gemini returned an incomplete JSON response.');
  const json = clean.slice(start, end + 1);
  try { return JSON.parse(json); }
  catch (firstError) {
    try { return JSON.parse(json.replace(/,\s*([}\]])/g, '$1')); }
    catch {
      const detail = firstError instanceof Error ? firstError.message : 'Invalid JSON';
      throw new Error('Gemini returned malformed JSON (' + detail + ').');
    }
  }
}

async function callGeminiWithFallback(key: string, model: string, requestBody: unknown) {
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  const models = [...new Set([model, fallback].filter(Boolean))].slice(0, 2);
  let lastError = 'Gemini is temporarily unavailable.';

  for (const candidate of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(60000),
        });
        if (response.ok) return await response.json();

        const detail = await response.text();
        let providerMessage = detail.slice(0, 350);
        try { providerMessage = JSON.parse(detail)?.error?.message || providerMessage; } catch { /* retain provider response */ }
        lastError = `Gemini model ${candidate} returned HTTP ${response.status}: ${providerMessage.slice(0, 350)}`;
        if (![429, 500, 502, 503, 504].includes(response.status)) throw new Error(lastError);

        // A hard quota/billing 429 will not clear by retrying the same model.
        // Move directly to the configured fallback instead of wasting the cycle.
        const quotaExhausted = response.status === 429 && /exceeded.*quota|quota exceeded|billing|daily.*limit/i.test(providerMessage);
        if (quotaExhausted) break;

        if (attempt < 2) {
          const retryAfter = Number(response.headers.get('retry-after'));
          const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 5000)
            : Math.min(1500 * (2 ** (attempt - 1)), 5000);
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      } catch (error) {
        if (error instanceof Error && !error.message.includes('fetch failed') && !error.name.includes('Timeout') && !error.name.includes('AbortError')) throw error;
        lastError = error instanceof Error ? error.message : String(error);
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
  }
  throw new Error(lastError + ' The configured fallback was also unavailable. Check Gemini quota and model availability before retrying.');
}

async function generate(item: Record<string, unknown>) {
  const key=process.env.GEMINI_API_KEY; if(!key) throw new Error('GEMINI_API_KEY is missing');
  const model=process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const prompt=`Write an original NaijaToday news draft using only these source details. Do not copy source wording, invent quotes, statistics or facts, or present allegations as proven. Attribute claims to the named publisher. Use Nigerian/British English. Return only JSON: title, excerpt, content_html, category, seo_title, seo_description, tags. content_html uses simple p/h2/h3/strong/em/ul/li tags. 180-450 words depending on available facts; shorter is better than invented context. SEO description under 160 characters.
Publisher: ${item.source_name}
Headline: ${item.source_title}
URL: ${item.source_url}
Date: ${item.source_published_at || 'Not supplied'}
Extract: ${String(item.source_summary || '').slice(0,3000)}`;
  const data=await callGeminiWithFallback(key,model,{
    systemInstruction:{parts:[{text:'Act as a cautious Nigerian newsroom editor. Accuracy and attribution come before length.'}]},
    contents:[{role:'user',parts:[{text:prompt}]}],
    generationConfig:{temperature:0.3,responseMimeType:'application/json'},
  });
  const raw=data?.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||'').join('');
  if(!raw) throw new Error('Gemini returned no text');
  const parsed=parseGeminiJson(raw);
  if(!parsed.title || !parsed.excerpt || !parsed.content_html) throw new Error('Gemini response missing article fields');
  return {generated_title:String(parsed.title).slice(0,240),generated_excerpt:String(parsed.excerpt).slice(0,500),generated_content:cleanHtml(String(parsed.content_html)),generated_category:String(parsed.category||'Nigeria').slice(0,80),generated_seo_title:String(parsed.seo_title||parsed.title).slice(0,70),generated_seo_description:String(parsed.seo_description||parsed.excerpt).slice(0,160),generated_tags:buildArticleTags(parsed.tags,String(parsed.title),String(parsed.excerpt),String(parsed.content_html),String(parsed.category||'National')),generated_at:new Date().toISOString(),status:'generated',updated_at:new Date().toISOString()};
}

export default async function collectAndDraftNews() {
  if(!dbUrl || !serviceKey) { console.error('AI newsroom collector missing Supabase server credentials'); return new Response('Not configured',{status:500}); }
  const db=createClient(dbUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:sources,error}=await db.from('ai_newsroom_sources').select('*').eq('is_active',true).limit(20);
  if(error) { console.error('Could not load AI newsroom feeds',error.message); return new Response('Source query failed',{status:500}); }
  let discovered=0, drafted=0, failed=0, feedsChecked=0;
  for(const source of sources||[]) {
    if(!approved(source.feed_url)) {
      failed++;
      await recordAutomationEvent(db,'ai_newsroom_feed_failed',`${source.name}: feed URL is outside the approved source domains.`);
      continue;
    }
    feedsChecked++;
    try {
      const response=await fetch(source.feed_url,{headers:{'User-Agent':'NaijaTodayNewsroom/1.0',Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml'},redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw new Error('Feed HTTP '+response.status);
      const xml=await response.text(); if(xml.length>2000000) throw new Error('Feed too large');
      const feedItems = parse(xml).map(entry => {
        const publishedAt=entry.date && !Number.isNaN(Date.parse(entry.date))?new Date(entry.date).toISOString():null;
        return {
          source_id:source.id,source_name:source.name,source_url:new URL(entry.link).toString(),
          source_title:entry.title,source_summary:entry.summary||null,source_published_at:publishedAt,
          source_image_url:entry.image||null,source_video_url:entry.video && (approved(entry.video) || approvedVideo(entry.video)) ? entry.video : null,status:'discovered',
        };
      });
      // One bulk request per feed instead of one insert request per story.
      // source_url is unique, so already-seen stories are safely ignored.
      if (feedItems.length) {
        const {data:insertedItems,error:insertError}=await db
          .from('ai_newsroom_items')
          .upsert(feedItems,{onConflict:'source_url',ignoreDuplicates:true})
          .select('id');
        if(insertError) {
          failed++;
          console.error('Feed item batch insert failed',insertError.message);
        } else {
          discovered += insertedItems?.length ?? 0;
        }
      }
      await recordAutomationEvent(db,'ai_newsroom_feed_checked',`${source.name}: checked successfully; feed parsed and new stories recorded.`);
    } catch(error) { failed++; console.error('Feed fetch failed for',source.name,error); await recordAutomationEvent(db,'ai_newsroom_feed_failed',`${source.name}: ${error instanceof Error ? error.message : String(error)}`); }
  }

  if(process.env.GEMINI_API_KEY) {
    const {data:queue,error:queueError}=await db.from('ai_newsroom_items').select('*').eq('status','discovered').order('created_at',{ascending:false}).limit(5);
    if(queueError) { failed++; console.error('Could not load draft queue',queueError.message); await recordAutomationEvent(db,'ai_newsroom_queue_failed',queueError.message,true); }
    for(const item of queue||[]) {
      try {
        const generated=await generate(item);
        const {error:updateError}=await db.from('ai_newsroom_items').update(generated).eq('id',item.id).eq('status','discovered');
        if(updateError) throw updateError;
        drafted++;
      } catch(error) {
        failed++;
        const message = error instanceof Error ? error.message.slice(0, 1000) : 'AI draft generation failed.';
        console.error('AI draft generation failed for',item.source_title,message);
        const { error: statusError } = await db.from('ai_newsroom_items').update({
          status: 'generation_failed', generation_error: message, updated_at: new Date().toISOString(),
        }).eq('id',item.id).eq('status','discovered');
        if (statusError) console.error('Could not mark failed AI draft:',statusError.message);
        await recordAutomationEvent(db,'ai_newsroom_draft_failed',`${item.source_title}: ${message}`);
      }
    }
  }
  const detail = `Checked ${feedsChecked} feeds; discovered ${discovered} new stories; generated ${drafted} drafts; ${failed} errors.${!process.env.GEMINI_API_KEY ? ' Automatic drafting skipped because GEMINI_API_KEY is not configured.' : ''}`;
  console.log('AI Newsroom cycle complete:',detail);
  await recordAutomationEvent(db,'ai_newsroom_cycle',detail,failed > 0);
  return new Response(JSON.stringify({discovered,drafted,failed,feedsChecked}),{headers:{'Content-Type':'application/json'}});
}
