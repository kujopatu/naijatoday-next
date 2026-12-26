import { createClient } from '@supabase/supabase-js';

export const config = { background: true };

const ADMIN_EMAIL = 'kujopatu@gmail.com';
const APPROVED_SOURCE_DOMAINS = ['channelstv.com','premiumtimesng.com','punchng.com','guardian.ng','vanguardngr.com','thenationonlineng.net','thisdaylive.com','dailytrust.com','thecable.ng','businessday.ng','arise.tv','bbc.com','reuters.com','cbn.gov.ng','sec.gov.ng','nigerianstat.gov.ng','nigerialii.org','statehouse.gov.ng','finance.gov.ng','firs.gov.ng','nrs.gov.ng','nfiu.gov.ng','ncc.gov.ng','nuprc.gov.ng','nerc.gov.ng','nigerianports.gov.ng','nihsa.gov.ng','who.int','worldbank.org','imf.org','afdb.org','unctad.org','un.org','oecd.org','bis.org','iosco.org','coinbase.com','fireblocks.com','bitgo.com','circle.com','ripple.com','zerohash.com','transak.com','moonpay.com','stripe.com','paxos.com','blockchain.com','kraken.com','binance.com','gemini.com','chainalysis.com','elliptic.co','ledger.com','alchemy.com','quicknode.com'];
function isApprovedSourceUrl(value: string | URL) {
  try { const u = typeof value === 'string' ? new URL(value) : value; return u.protocol === 'https:' && !u.username && !u.password && APPROVED_SOURCE_DOMAINS.some(d => u.hostname === d || u.hostname.endsWith('.' + d)); }
  catch { return false; }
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

function wordCount(html: string) {
  return html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

function safeHtml(input: string) {
  const linked = input.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_match, attributes, label) => {
    const href = String(attributes).match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    try {
      const url = new URL(href);
      if (!isApprovedSourceUrl(url)) return label;
      const safeHref = url.toString().replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return '<a href="' + safeHref + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    } catch { return label; }
  });
  return linked
    .replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?!\/?(?:p|h2|h3|h4|ul|ol|li|strong|b|em|i|blockquote|a)\b)[^>]*>/gi, '')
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
    if (!isApprovedSourceUrl(parsed) ||
        /^(localhost|.*\.localhost|.*\.local)$/i.test(parsed.hostname) ||
        /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(parsed.hostname) ||
        parsed.hostname === '::1') return '';

    const response = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NaijaTodayNewsroomBot/1.2; +https://naijatodayblog.com.ng)',
        'Accept': 'text/html,application/xhtml+xml,text/plain',
      },
      signal: AbortSignal.timeout(10000),
      redirect: 'follow',
    });
    // Permit normal publisher redirects, but never trust content hosted outside the allowlist.
    if (!response.ok || !isApprovedSourceUrl(response.url) || !/text\/(html|plain)/i.test(response.headers.get('content-type') || '')) return '';
    const html = (await response.text()).slice(0, 1500000);

    const decodeEntities = (value: string) => value
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&').replace(/&quot;|&#34;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_, n) => {
        const code = Number(n);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
      })
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
        const code = parseInt(n, 16);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
      });

    // Prefer structured article text or the publisher's article/main element over
    // navigation and page-wide boilerplate. Keep metadata as attribution context.
    const jsonLdBodies: string[] = [];
    for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const parsedJson = JSON.parse(match[1].trim());
        const visit = (node: any) => {
          if (!node || typeof node !== 'object') return;
          if (typeof node.articleBody === 'string') jsonLdBodies.push(node.articleBody);
          if (Array.isArray(node)) node.forEach(visit);
          else {
            if (node['@graph']) visit(node['@graph']);
            if (node.mainEntity) visit(node.mainEntity);
            if (node['@type'] === 'NewsArticle' || node['@type'] === 'Article') {
              if (typeof node.description === 'string') jsonLdBodies.push(node.description);
            }
          }
        };
        visit(parsedJson);
      } catch { /* Ignore malformed publisher structured data. */ }
    }

    const stripMarkup = (value: string) => decodeEntities(value
      .replace(/<(script|style|noscript|svg|iframe|nav|footer|header|aside|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<br\s*\/?\s*>|<\/(p|h1|h2|h3|h4|h5|li|article|section|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '))
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .replace(/\s+/g, ' ')
      .trim();

    const articleBlocks = [
      ...html.matchAll(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/gi),
    ].map(match => stripMarkup(match[2])).filter(text => text.length > 500);
    const structuredText = jsonLdBodies.map(text => text.trim()).filter(text => text.length > 500).join('\n\n');
    const pageText = articleBlocks.sort((a, b) => b.length - a.length)[0] || stripMarkup(html);
    const selected = structuredText.length > pageText.length ? structuredText : pageText;
    return selected.slice(0, 14000);
  } catch (error) {
    console.warn('Could not retrieve full publisher article text:', error instanceof Error ? error.message : String(error));
    return '';
  }
}

function decodeFeedText(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ').trim();
}

function feedField(block: string, name: string) {
  const match = block.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i'));
  if (match) return decodeFeedText(match[1]);
  if (name === 'link') {
    const atomMatch = block.match(new RegExp(String.raw`<link\b[^>]*href=["']([^"']+)["'][^>]*>`, 'i'));
    const atom = atomMatch?.[1] || '';
    return atom;
  }
  return '';
}

function storyTerms(value: string) {
  const stop = new Set(['about','after','again','against','among','because','before','being','between','could','during','first','from','have','into','more','most','other','over','said','says','should','their','there','these','they','this','those','through','under','were','what','when','where','which','while','with','would','calls','called','says','amid','over']);
  return new Set((value.toLowerCase().match(/[a-z]{4,}/g) || []).filter(word => !stop.has(word)));
}

async function fetchRelatedSourceMaterial(item: Record<string, unknown>, db: any) {
  const headline = String(item.source_title || '').trim();
  if (!headline) return [];
  try {
    const { data: sources, error } = await db.from('ai_newsroom_sources')
      .select('name,feed_url').eq('is_active', true).limit(12);
    if (error || !Array.isArray(sources) || !sources.length) return [];
    const primaryUrl = String(item.source_url || '');
    const primaryTerms = storyTerms(headline);
    if (primaryTerms.size < 3) return [];
    const candidates: Array<{ title: string; url: string; publisher: string; score: number }> = [];

    for (const source of sources) {
      const feedUrl = String(source.feed_url || '');
      if (!feedUrl || feedUrl === primaryUrl) continue;
      try {
        const parsed = new URL(feedUrl);
        if (!isApprovedSourceUrl(parsed)) continue;
        const response = await fetch(parsed.toString(), {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NaijaTodayNewsroomBot/1.2; +https://naijatodayblog.com.ng)', 'Accept': 'application/rss+xml,application/atom+xml,application/xml,text/xml' },
          signal: AbortSignal.timeout(7000),
          redirect: 'follow',
        });
        if (!response.ok || !isApprovedSourceUrl(response.url)) continue;
        const xml = (await response.text()).slice(0, 500000);
        const blocks = [...xml.matchAll(new RegExp(String.raw`<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>`, 'gi'))].slice(0, 35);
        for (const match of blocks) {
          const block = match[2];
          const title = feedField(block, 'title');
          const link = feedField(block, 'link');
          if (!title || !link || link === primaryUrl) continue;
          let articleUrl: URL;
          try { articleUrl = new URL(link, parsed); } catch { continue; }
          if (!isApprovedSourceUrl(articleUrl)) continue;
          const terms = storyTerms(title);
          const shared = [...primaryTerms].filter(term => terms.has(term));
          const score = shared.length / Math.max(1, Math.min(primaryTerms.size, terms.size));
          // Require multiple distinctive headline terms to avoid joining unrelated events.
          if (shared.length < 2 || score < 0.28) continue;
          candidates.push({ title, url: articleUrl.toString(), publisher: String(source.name || articleUrl.hostname), score });
        }
      } catch (feedError) {
        console.warn('Related newsroom feed could not be checked:', feedError instanceof Error ? feedError.message : String(feedError));
      }
    }

    const unique = [...new Map(candidates.sort((a,b) => b.score-a.score).map(x => [x.url, x])).values()].slice(0, 2);
    const related: Array<{ title: string; url: string; publisher: string; material: string }> = [];
    for (const candidate of unique) {
      const material = await fetchSourceMaterial(candidate.url);
      if (material.length < 350) continue;
      related.push({ ...candidate, material: material.slice(0, 6500) });
    }
    return related;
  } catch (error) {
    console.warn('Related source enrichment was unavailable:', error instanceof Error ? error.message : String(error));
    return [];
  }
}

async function callGemini(
  key: string,
  model: string,
  requestBody: unknown,
  onRetry: (details: { model: string; attempt: number; message: string; delayMs: number }) => Promise<void>,
  options: { preferFallback?: boolean } = {},
) {
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
  const fallback2 = process.env.GEMINI_FALLBACK_MODEL_2 || 'gemini-3.1-flash-lite';
  // Drafting uses the configured primary first. Expansion/completion starts with
  // a different model so recovery does not immediately return to the same bottleneck.
  const orderedModels = options.preferFallback
    ? [fallback2, fallback, model]
    : [model, fallback, fallback2];
  const candidates = [...new Set(orderedModels.filter(Boolean))].slice(0, 3);
  let lastError = 'Gemini is temporarily unavailable.';
  let quotaFailure = '';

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
        // Quota/billing exhaustion is project-level in many Gemini API plans.
        // Stop immediately rather than burning retries across models when the response
        // clearly identifies a hard quota or billing limit.
        if (response.status === 429 && /(quota|billing|resource[_ ]exhausted|daily.*limit|requests per .* exceeded|limit: 0)/i.test(detail)) {
          quotaFailure = lastError;
          break;
        }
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
  if (quotaFailure) {
    throw new Error('Gemini API quota or billing limit reached. Automatic model switching cannot resolve a project-level quota restriction. Check Google AI Studio/Google Cloud billing and quota settings. Latest response: ' + quotaFailure.slice(0, 350));
  }
  throw new Error(lastError + ' All configured Gemini models and retries were exhausted. Check model availability and Gemini API quota.');
}

async function fetchGroundedResearchMaterial(item: Record<string, unknown>, key: string, model: string) {
  const headline = String(item.source_title || '').trim();
  const summary = String(item.source_summary || '').trim().slice(0, 1800);
  const empty = { material: '', sources: [] as Array<{ title: string; url: string }>, sufficientForFullArticle: null as boolean | null, missingEvidence: [] as string[], retrievedCount: 0, foundCount: 0, diagnostics: 'No headline was available for grounded research.' };
  if (!headline) return empty;

  const isCryptoAsAService = /\bcrypto(?:currency)?[\s-]+as[\s-]+a[\s-]+service\b|\bcaas\b/i.test(headline + ' ' + summary);
  const commonRules = [
    'Research this story using Google Search grounding for a Nigerian newsroom.',
    'Search for and retrieve multiple directly relevant source documents; do not rely on the supplied publisher summary or repeat its introductory paragraph.',
    'Prefer original primary documents, regulator announcements, legislation, official statistics, provider developer documentation, technical papers and reputable independent reporting.',
    'Use specific searches for each subtopic in this research pass. Return the most relevant sources as grounding citations, not just a general overview.',
    'Infer the relevant regulator from the actual activity; do not assume CBN or SEC applies.',
    'Do not invent documents, URLs, figures, API standards, endpoints, fees, supported assets, settlement times, quotes or regulatory conclusions.',
    'A search snippet or un-retrieved document is a lead, not verified evidence. State when a document cannot be retrieved or when a provider keeps details behind onboarding.',
    'Return ONLY valid JSON with keys research_brief, sufficient_for_full_article, missing_evidence. The brief must distinguish facts found in retrieved sources from unanswered questions.',
    'Headline: ' + headline,
    'Publisher summary (a lead only, not sufficient evidence): ' + summary,
  ];

  const passes = isCryptoAsAService ? [
    {
      name: 'Nigerian law and regulatory framework',
      focus: [
        'Search SEC Nigeria official website for current digital asset rules, virtual asset service provider requirements, licensing categories, securities classification and the Investments and Securities Act 2025.',
        'Search CBN official website for current virtual asset service provider banking guidelines, permissible bank relationships, designated accounts, payment and settlement rules.',
        'Search NFIU official website for AML/CFT obligations, customer due diligence, suspicious transaction reporting and relevant VASP guidance.',
        'Search Nigeria Revenue Service / former FIRS official sources for current tax treatment and tax administration affecting digital asset businesses.',
        'Identify dates, document titles, exact scope and the activities each rule covers. Do not imply every merchant accepting crypto for its own goods needs a VASP licence.',
      ],
    },
    {
      name: 'Crypto infrastructure providers and API documentation',
      focus: [
        'Search official developer documentation for Coinbase, Fireblocks, BitGo, Circle, Ripple, Zero Hash, Transak, MoonPay, Stripe and other relevant providers.',
        'Find concrete documentation for embedded crypto purchase or sale, hosted or white-label wallets, custody and key management, on/off ramps, merchant payments, transfers, settlement, sandbox access and webhooks.',
        'For each provider, identify the exact product/documentation page and what it actually supports. Separate a provider marketing page from technical API documentation.',
        'Explain which integration details are publicly documented and which require commercial onboarding. Do not imply every provider offers every service or operates in Nigeria.',
      ],
    },
    {
      name: 'Implementation, controls and business trade-offs',
      focus: [
        'Find authoritative technical documentation on API authentication, OAuth or API keys where actually used, webhook verification and retries, idempotency, transaction state handling, reconciliation, custody/key controls, wallet security and incident response.',
        'Search provider documentation and recognised standards bodies for relevant implementation guidance; name a standard only when a source directly supports its relevance.',
        'Find sourced information on KYC/AML allocation, sanctions screening, fraud controls, customer support, liquidity, conversion spreads, transaction fees, volatility exposure, settlement timing and operational dependencies.',
        'Build a practical integration lifecycle from verified provider documentation: provider due diligence, legal/activity mapping, sandbox testing, security review, reconciliation and monitoring. Do not invent endpoints or present generic best practice as a legal requirement.',
      ],
    },
  ] : [{
    name: 'Story-specific reporting',
    focus: [
      'Search for primary documents, official statistics, named experts, technical papers and independent reporting directly relevant to the headline.',
      'Find multiple independent sources and retrieve the original documents where possible.',
    ],
  }];

  const runPass = async (pass: { name: string; focus: string[] }) => {
    const prompt = [...commonRules, 'Research pass: ' + pass.name, ...pass.focus].join('\n');
    // Only use a fallback explicitly configured for this deployment. Avoid
    // guessing Gemini model IDs that may not be enabled for the project's API key.
    const models = [...new Set([model, process.env.GEMINI_FALLBACK_MODEL].filter((value): value is string => !!value))];
    let lastStatus = 0;
    let lastError = '';
    let bestResult: any = null;
    const attemptDiagnostics: string[] = [];
    for (const researchModel of models) {
      try {
        const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(researchModel) + ':generateContent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 2500 },
          }),
          signal: AbortSignal.timeout(30000),
        });
        lastStatus = response.status;
        if (!response.ok) {
          lastError = (await response.text()).slice(0, 350);
          attemptDiagnostics.push(researchModel + ': HTTP ' + response.status + ' — ' + lastError.slice(0, 180));
          console.warn('Grounded research pass returned an error:', pass.name, researchModel, response.status, lastError);
          continue;
        }
        const payload: any = await response.json();
        const candidate = payload?.candidates?.[0];
        const responseText = candidate?.content?.parts?.map((p: { text?: string }) => p.text || '').join(' ').trim() || '';
        let assessment: any = null;
        try { assessment = parseGeminiJson(responseText, 'research assessment'); }
        catch { /* Source extraction can still proceed when the model does not return valid JSON. */ }
        const rawChunks = candidate?.groundingMetadata?.groundingChunks || [];
        const sources: Array<{ title: string; url: string }> = [];
        const rejectedHosts: string[] = [];
        for (const chunk of rawChunks) {
          const url = String(chunk?.web?.uri || '');
          if (!url) continue;
          if (isApprovedSourceUrl(url)) {
            if (!sources.some(source => source.url === url)) sources.push({ title: String(chunk?.web?.title || 'Source'), url });
          } else {
            try { rejectedHosts.push(new URL(url).hostname); } catch { rejectedHosts.push('invalid-url'); }
          }
        }
        const result = {
          name: pass.name,
          brief: String(assessment?.research_brief || responseText).trim().slice(0, 3200),
          assessment,
          sources,
          rawSourceCount: rawChunks.filter((chunk: any) => !!chunk?.web?.uri).length,
          rejectedHosts: [...new Set(rejectedHosts)].slice(0, 8),
          modelUsed: researchModel,
          httpStatus: response.status,
          error: '',
        };
        if (sources.length) return { ...result, error: attemptDiagnostics.join(' | ') };
        // HTTP 200 is not enough: if grounding supplied no approved URLs, try
        // the explicitly configured fallback rather than treating an empty result as success.
        bestResult = result;
        attemptDiagnostics.push(researchModel + ': HTTP 200, raw URLs ' + result.rawSourceCount + ', approved URLs 0' +
          (result.rejectedHosts.length ? ', rejected domains ' + result.rejectedHosts.join(', ') : ''));
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        attemptDiagnostics.push(researchModel + ': ' + lastError.slice(0, 180));
        console.warn('Grounded research pass failed:', pass.name, researchModel, lastError);
      }
    }
    if (bestResult) return { ...bestResult, error: attemptDiagnostics.join(' | ') };
    return {
      name: pass.name, brief: '', assessment: null as any,
      sources: [] as Array<{ title: string; url: string }>,
      rawSourceCount: 0, rejectedHosts: [] as string[],
      modelUsed: models.join(', '), httpStatus: lastStatus,
      error: attemptDiagnostics.join(' | ') || lastError || 'No research model returned a successful response.',
    };
  };
  // Split broad crypto research into focused requests so Google Search grounding
  // does not have to satisfy several unrelated searches in one prompt. Keep the
  // requests parallel and bounded to avoid serial timeout accumulation.
  const focusedPasses = isCryptoAsAService
    ? passes.flatMap(pass => {
        const groupSize = pass.name === 'Nigerian law and regulatory framework' ? 2 : 2;
        const groups: string[][] = [];
        for (let i = 0; i < pass.focus.length; i += groupSize) groups.push(pass.focus.slice(i, i + groupSize));
        return groups.map((focus, index) => ({ name: pass.name + ' — focused search ' + (index + 1), focus }));
      })
    : passes;
  const passResults = await Promise.all(focusedPasses.map(runPass));
  const allSources = passResults.flatMap(result => result.sources);
  const uniqueSources = [...new Map(allSources.map(source => [source.url, source])).values()].slice(0, 24);
  const retrieved = await Promise.all(uniqueSources.map(async source => ({
    source,
    body: await fetchSourceMaterial(source.url),
  })));

  const extracts: string[] = [];
  const retrievedSources: Array<{ title: string; url: string }> = [];
  for (const result of retrieved) {
    if (result.body.length >= 250) {
      extracts.push('Retrieved source (' + result.source.title + ', ' + result.source.url + '): ' + result.body.slice(0, 3200));
      retrievedSources.push(result.source);
    }
  }
  const briefs = passResults
    .filter(result => result.brief)
    .map(result => 'Research pass — ' + result.name + ': ' + result.brief);
  const missingEvidence = [...new Set(passResults.flatMap(result =>
    Array.isArray(result.assessment?.missing_evidence)
      ? result.assessment.missing_evidence.map((value: unknown) => String(value).slice(0, 180))
      : []
  ))].slice(0, 10);
  const assessments = passResults.map(result => result.assessment?.sufficient_for_full_article).filter((value): value is boolean => typeof value === 'boolean');

  return {
    material: [...briefs, 'Research retrieval diagnostics: ' + uniqueSources.length + ' approved source URLs discovered; ' + retrievedSources.length + ' source pages yielded readable text.', ...extracts].join('\n\n').slice(0, 48000),
    sources: retrievedSources,
    sufficientForFullArticle: assessments.length ? assessments.every(value => value) : null,
    missingEvidence,
    retrievedCount: retrievedSources.length,
    foundCount: uniqueSources.length,
    diagnostics: passResults.map(result =>
      result.name + ': HTTP ' + (result.httpStatus || 'n/a') +
      ', model ' + result.modelUsed +
      ', raw URLs ' + result.rawSourceCount +
      ', approved ' + result.sources.length +
      (result.rejectedHosts.length ? ', rejected domains ' + result.rejectedHosts.join(', ') : '') +
      (result.error ? ', error ' + result.error.slice(0, 180) : '')
    ).join(' | '),
  };
}
function escapeSourceText(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function appendSourceReferences(content: string, sources: Array<{ title: string; url: string }>) {
  const seen = new Set<string>();
  const items = sources.filter(source => {
    if (!source.url || !isApprovedSourceUrl(source.url) || seen.has(source.url)) return false;
    seen.add(source.url); return true;
  }).slice(0, 8).map(source => '<li><a href="' + escapeSourceText(new URL(source.url).toString()) + '" target="_blank" rel="noopener noreferrer">' + escapeSourceText(source.title || 'Read source') + '</a></li>');
  if (!items.length) return content;
  const articleBody = content.replace(/<h2>\s*(?:Sources|References|Further Reading)\s*<\/h2>[\s\S]*$/i, '');
  return articleBody + '\n<h2>Sources</h2>\n<ul>' + items.join('') + '</ul>';
}

async function generateArticle(item: Record<string, unknown>, db: any) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Gemini is not configured. Add GEMINI_API_KEY to Netlify environment variables.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const fetchedSourceMaterial = await fetchSourceMaterial(item.source_url);
  const relatedSources = await fetchRelatedSourceMaterial(item, db);
  const groundedResearch = await fetchGroundedResearchMaterial(item, key, model);
  const researchAssessmentNote = groundedResearch.sufficientForFullArticle === false
    ? 'Initial Google-grounded assessment flagged evidence gaps. Treat this as an editorial warning, not a final decision, because the full publisher and related-source extracts are assembled below. Missing evidence identified: ' + (groundedResearch.missingEvidence.join('; ') || 'not specified') + '. Search results found: ' + groundedResearch.foundCount + '; readable approved source texts retrieved: ' + groundedResearch.retrievedCount + '. Reassess sufficiency using all supplied extracts; if the combined evidence still cannot support 1,600 substantive words, return an editor_note and do not draft.'
    : '';
  const verifiedSourceMaterial = [
    researchAssessmentNote,
    String(item.source_summary || '').slice(0, 3500),
    fetchedSourceMaterial ? 'Primary publisher page extract (' + String(item.source_name || 'publisher') + ', ' + String(item.source_url || '') + '): ' + fetchedSourceMaterial : '',
    ...relatedSources.map((source, index) => 'Additional corroborating report ' + (index + 1) + ' (' + source.publisher + ', ' + source.url + ', headline: ' + source.title + '): ' + source.material),
    groundedResearch.material ? 'Grounded research and primary-source extracts: ' + groundedResearch.material : '',
  ].filter(Boolean).join('\n\n').slice(0, 48000);
  const prompt = [
    'You are the newsroom drafting assistant for NaijaToday, a Nigerian digital news publication.',
    'Create an ORIGINAL, publication-ready LONG-FORM ARTICLE using only the source details supplied below plus clearly labelled, reliable general background knowledge.',
    'Do not copy source wording, invent quotes, invent statistics, fabricate events, or add unsupported specific claims. Clearly attribute source claims to the named publisher. Do not present allegations as proven facts. Use Nigerian/British English.',
    'Original-value standard: do not turn one short source report into a long article by repeating the same facts, adding generic statements about what an event means, or using filler conclusions such as “broader implications” or “moving forward”. Every paragraph must contribute a distinct verified fact, useful explanation, sourced context, relevant Nigerian impact, or clearly attributed perspective. Avoid unsupported generalisations and speculation.',
    'For consequential claims, legal matters, public safety, elections, health, finance or allegations, distinguish confirmed facts, attributed claims and unanswered questions. Use official or primary records when supplied. If sources conflict, explain the conflict rather than choosing a side. Never invent a response from a person or institution.',
    'Use only the information actually supplied. Do not manufacture additional polling data, financial figures, legal provisions, biographies, quotes, dates, or expert opinions to meet a word target. If the available material cannot support an informative long-form article, return an editor note and request more reporting.',
    'Write a concise, factual headline and SEO description that end on complete words and do not overpromise beyond the source material.',
    'Return ONLY valid JSON. For a publishable draft use these keys: title, excerpt, content_html, category, seo_title, seo_description, tags. If the combined evidence is insufficient, return ONLY { editor_note: "..." } with a concise explanation of the missing reporting; do not invent an article.',
    'content_html must use simple paragraphs and headings (p, h2, h3, strong, em, ul, li). Write a substantial, in-depth article targeting 1,600-1,900 words. A Full Article must contain at least 1,600 substantive words. Never pad, repeat or invent facts to reach the minimum; if verified reporting cannot support a responsible article of this length, return an editor note requesting more reporting. Include at least 3 meaningful H2 sections, a clear introduction, relevant context, implications, balanced perspectives, practical details where supported, and a concise conclusion. Every section must add distinct information. Do not repeat points or pad the article. If the supplied source does not contain enough verifiable information for a responsible 1,600-word article, return a concise editor note instead of manufacturing length; the editor must obtain more reporting before publication.',
    'SEO description must be under 160 characters. tags must be an array of 3-6 short strings.',
    'Source name: ' + String(item.source_name || ''),
    'Source headline: ' + String(item.source_title || ''),
    'Source URL: ' + String(item.source_url || ''),
    'Source publication date: ' + String(item.source_published_at || 'Not supplied'),
    'Verified source material: ' + (verifiedSourceMaterial || 'No source summary or retrievable publisher text was supplied.'),
    'Choose exactly one category from this list: National, International, Metro & Local, Politics, Government & Policy, Crime & Security, Business, Economy, Energy, Agriculture, Transport, Environment, Education, Jobs, Scholarships, Health, Technology, Science & Innovation, Sports, Entertainment, Music, Celebrity, Lifestyle, Food & Culture, Travel & Tourism, Relationship, Religion, Opinion, Diaspora, Viral, Forum.',
    'Classify by the main subject and where the story takes place, not by the publisher or source website. Use International for general foreign/world affairs and major events whose primary focus is outside Nigeria. Use National for Nigeria-wide domestic affairs. Use Diaspora for stories primarily about Nigerians or Nigerian communities living abroad. For a foreign story that is mainly about a specific beat such as sport, business, technology, health or entertainment, use that subject category when it is the clearest fit. A story about a foreign event with direct Nigerian impact should use the most relevant Nigerian subject category when that impact is the main news angle.',
    'Source feed category hint (may be absent; never treat it as a default): ' + String(item.category || 'Not supplied'),
    'Do not default to National. Infer the most accurate category from the headline and verified source material.',
    'When additional corroborating reports are supplied, distinguish their reporting and attribute relevant claims to the correct publisher. Do not imply independent confirmation unless the reports genuinely support the same fact.',
    'Prefer original regulator, government, court, statistical agency and technical documents for claims within their authority. Cite source names and dates where available. A search snippet or un-retrieved document is not verified evidence. Do not name a regulator unless the subject and evidence show it is relevant.',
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
  if (parsed.editor_note && !parsed.content_html) {
    const diagnostics = ' Research retrieval: ' + groundedResearch.foundCount + ' approved source URLs discovered; ' + groundedResearch.retrievedCount + ' readable source pages retrieved. Related reports retrieved: ' + relatedSources.length + '. Original publisher page text: ' + (fetchedSourceMaterial ? 'available' : 'not retrievable') + '. Pass diagnostics: ' + String(groundedResearch.diagnostics || 'not available').slice(0, 1400);
    throw new Error('Research check: the combined verified material is still insufficient for a responsible 1,600-word article. ' + String(parsed.editor_note).slice(0, 520) + diagnostics);
  }
  if (!parsed.title || !parsed.excerpt || !parsed.content_html) throw new Error('Gemini response was missing required article fields.');
  let content = safeHtml(String(parsed.content_html));
  let words = wordCount(content);

  // A short first draft gets one substantive expansion pass. This prevents a near-miss
  // (for example, 528 words) from being rejected without a chance to complete it.
  if (words < 1600) {
    const expansionPrompt = [
      'Expand the previous draft into a complete, publication-ready full article. Return ONLY valid JSON with keys: title, excerpt, content_html, category, seo_title, seo_description, tags.',
      'The replacement content_html should target 1,600-1,900 substantive words. The hard minimum is 1,600 words. Never pad or repeat.',
      'Use only the supplied verified source material, the previous draft, and clearly established general background. Do not invent quotes, statistics, names, dates, events, official positions, or claims. Attribute claims to the source publisher.',
      'Add useful context, distinct H2 sections, implications and balanced explanation only where supported. If the verified material cannot support 1,600 responsible words, preserve the facts and return a concise editor note rather than fabricating detail.',
      'Source headline: ' + String(item.source_title || ''),
      'Source publisher: ' + String(item.source_name || ''),
      'Source URL: ' + String(item.source_url || ''),
      'Verified source material: ' + (verifiedSourceMaterial || 'No additional source material was retrievable.'),
      'Previous draft (' + words + ' words):',
      content,
    ].join('\n');
    const expandedPayload = await callGemini(key, model, {
      systemInstruction: { parts: [{ text: 'You are a meticulous Nigerian newsroom editor. Expand responsibly, preserve factual accuracy, and never pad or fabricate.' }] },
      contents: [{ role: 'user', parts: [{ text: expansionPrompt }] }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json', maxOutputTokens: 8192 },
    }, async ({ model: retryModel, attempt, message, delayMs }) => {
      const { data: current } = await db.from('ai_newsroom_items')
        .select('generation_retry_count').eq('id', String(item.id)).single();
      const retryCount = Number(current?.generation_retry_count || 0) + 1;
      const { error } = await db.from('ai_newsroom_items').update({
        generation_retry_count: retryCount,
        generation_error: `Temporary Gemini issue during article expansion on ${retryModel} (retry ${attempt}/3). Retrying in ${Math.ceil(delayMs / 1000)} seconds. Latest error: ${message.slice(0, 500)}`,
        updated_at: new Date().toISOString(),
      }).eq('id', String(item.id));
      if (error) console.error('Could not record Gemini expansion retry status:', error.message);
      console.warn(`Gemini expansion retry; model=${retryModel}, retry=${retryCount}, delayMs=${delayMs}`);
    }, { preferFallback: true });
    const expandedText = expandedPayload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
    if (!expandedText) throw new Error('Gemini returned an empty response while expanding the short draft.');
    parsed = parseGeminiJson(expandedText, 'expanded article');
    if (!parsed.title || !parsed.excerpt || !parsed.content_html) throw new Error('Gemini expansion was missing required article fields.');
    content = safeHtml(String(parsed.content_html));
    words = wordCount(content);
  }

  // If the first expansion is still short, make one final focused continuation request.
  // Only append genuinely new, source-supported material; never lower the quality threshold.
  if (words < 1600) {
    const continuationPrompt = [
      'The current article is still below the 1,600-word minimum. Add only NEW, non-repetitive, source-supported material that can responsibly complete it.',
      'Return ONLY valid JSON with keys: additional_html, insufficient_material, editor_note.',
      'If the supplied evidence supports further reporting, provide 350-600 words of genuinely useful new paragraphs and, where appropriate, new H2/H3 sections. Do not rewrite or repeat the existing article.',
      'Use only the verified source material and facts already present in the draft. Do not invent quotes, numbers, names, dates, locations, official statements, causes, motives, or details of events. Do not speculate.',
      'If the evidence cannot responsibly support at least 250 additional words, set insufficient_material to true, provide an empty additional_html string, and explain what verified reporting is missing in editor_note.',
      'Headline: ' + String(item.source_title || ''),
      'Publisher: ' + String(item.source_name || ''),
      'Verified source material: ' + (verifiedSourceMaterial || 'No additional publisher material was retrievable.'),
      'Current draft (' + words + ' words):',
      content,
    ].join('\n');
    const continuationPayload = await callGemini(key, model, {
      systemInstruction: { parts: [{ text: 'You are a careful Nigerian newsroom editor. Add only verifiable, genuinely new reporting context. Never pad or fabricate.' }] },
      contents: [{ role: 'user', parts: [{ text: continuationPrompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 4096 },
    }, async ({ model: retryModel, attempt, message, delayMs }) => {
      const { data: current } = await db.from('ai_newsroom_items')
        .select('generation_retry_count').eq('id', String(item.id)).single();
      const retryCount = Number(current?.generation_retry_count || 0) + 1;
      const { error } = await db.from('ai_newsroom_items').update({
        generation_retry_count: retryCount,
        generation_error: `Temporary Gemini issue during final article completion on ${retryModel} (retry ${attempt}/3). Retrying in ${Math.ceil(delayMs / 1000)} seconds. Latest error: ${message.slice(0, 500)}`,
        updated_at: new Date().toISOString(),
      }).eq('id', String(item.id));
      if (error) console.error('Could not record Gemini completion retry status:', error.message);
      console.warn(`Gemini final completion retry; model=${retryModel}, retry=${retryCount}, delayMs=${delayMs}`);
    }, { preferFallback: true });
    const continuationText = continuationPayload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
    if (!continuationText) throw new Error('Gemini returned an empty response while completing the short article.');
    const continuation = parseGeminiJson(continuationText, 'article completion');
    if (continuation.insufficient_material === true) {
      throw new Error('The available verified reporting is insufficient for a responsible full article. ' + String(continuation.editor_note || 'Obtain more verified source material before retrying.').slice(0, 400));
    }
    const additional = safeHtml(String(continuation.additional_html || ''));
    const additionalWords = wordCount(additional);
    if (additionalWords < 250) {
      throw new Error('The AI could not add enough distinct, source-supported material to complete the full article. Obtain more verified reporting before retrying.');
    }
    content = content + '\n' + additional;
    words = wordCount(content);
  }

  const h2Count = (content.match(/<h2\b/gi) || []).length;
  if (words < 1600) {
    throw new Error('The AI returned only ' + words + ' words after its expansion attempts; Full Articles require at least 1,600 substantive words. The available source material may be too limited for a responsible full article; add verified reporting before retrying.');
  }
  if (h2Count < 3) {
    throw new Error('The AI article has only ' + h2Count + ' H2 sections. Full articles need at least 3 useful, distinct sections; retry generation.');
  }
  const sourceReferences = [
    { title: String(item.source_name || 'Original report') + ': ' + String(item.source_title || 'Original report'), url: String(item.source_url || '') },
    ...relatedSources.map(source => ({ title: source.publisher + ': ' + source.title, url: source.url })),
    ...groundedResearch.sources,
  ];
  content = appendSourceReferences(content, sourceReferences);
  return {
    generated_title: String(parsed.title).slice(0, 240),
    generated_excerpt: String(parsed.excerpt).slice(0, 500),
    generated_content: content,
    generated_category: String(parsed.category || item.category || 'Nigeria').slice(0, 80),
    generated_seo_title: truncateAtWord(String(parsed.seo_title || parsed.title), 70),
    generated_seo_description: truncateAtWord(String(parsed.seo_description || parsed.excerpt), 160),
    generated_tags: buildArticleTags(parsed.tags, String(parsed.title), String(parsed.excerpt), content, String(parsed.category || item.category || 'National')),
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

  const { data: claimedItem, error: startError } = await db.from('ai_newsroom_items').update({
    status: 'generating',
    generation_error: null,
    generation_retry_count: 0,
    generation_started_at: now,
    generation_attempts: (item.generation_attempts || 0) + 1,
    updated_at: now,
  }).eq('id', item.id).eq('status', 'queued').select('id').maybeSingle();
  if (startError) {
    console.error('Could not mark AI article generation as started:', startError.message);
    return new Response('Could not update the story status. Please retry.', { status: 500 });
  }
  if (!claimedItem) {
    console.log('AI article generation was already claimed or is no longer queued:', item.id);
    return new Response('This article generation job has already been claimed.', { status: 409 });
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