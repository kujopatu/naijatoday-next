'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CATEGORIES, G, normalizeCategory } from '@/lib/theme';
import { useTheme } from '../ThemeProvider';
import { useToast } from '../ToastProvider';

type Source = { id: string; name: string; feed_url: string; domain: string; is_active: boolean };
type Story = {
  id: string; source_name: string; source_url: string; source_title: string;
  source_summary: string | null; source_published_at: string | null;
  source_image_url: string | null; source_video_url: string | null; generated_image_url?: string | null; image_generation_status?: string; image_generation_error?: string | null; status: string;
  generated_title: string | null; generated_excerpt: string | null;
  generated_content: string | null; generated_category: string | null;
  generated_seo_title: string | null; generated_seo_description: string | null;
  generated_tags: string[] | null; post_id: string | null;
  generation_error?: string | null; generation_started_at?: string | null; generation_attempts?: number; generation_retry_count?: number;
};
type Draft = { title: string; excerpt: string; content: string; category: string; image: string; video: string; scheduledAt: string };
const CLOUDINARY_CLOUD = 'dywtb9ky3';
const CLOUDINARY_PRESET = 'naijatorday_upload';
const FEED_PRESETS = [
  { name: 'PUNCH Latest News', url: 'https://rss.punchng.com/v1/category/latest_news' },
  { name: 'Premium Times', url: 'https://www.premiumtimesng.com/feed' },
  { name: 'Channels Television', url: 'https://www.channelstv.com/feed/' },
  { name: 'The Guardian Nigeria', url: 'https://guardian.ng/feed/' },
  { name: 'Vanguard Nigeria', url: 'https://www.vanguardngr.com/feed/' },
];

export default function AINewsroomStudio() {
  const { card, border, text, muted } = useTheme();
  const { showToast } = useToast();
  const [sources, setSources] = useState<Source[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [articleFormat, setArticleFormat] = useState<'news' | 'article'>('news');
  const [sourceName, setSourceName] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [activeStory, setActiveStory] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ title: '', excerpt: '', content: '', category: 'National', image: '', video: '', scheduledAt: '' });
  const [uploading, setUploading] = useState(false);
  const [imageGenerating, setImageGenerating] = useState(false);
  const [imageMode, setImageMode] = useState<'both' | 'automatic' | 'manual'>('both');
  const [imageRightsConfirmed, setImageRightsConfirmed] = useState(false);

  const api = useCallback(async (payload?: Record<string, unknown>, method: 'GET' | 'POST' = 'GET') => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Your admin session has expired. Sign in again.');
    const response = await fetch('/api/admin/ai-newsroom', {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      body: payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
    });
    const raw = await response.text();
    let result: any;
    try { result = raw ? JSON.parse(raw) : {}; } catch { result = {}; }
    if (!response.ok) throw new Error(result.error || (raw ? raw.slice(0, 220) : 'AI Newsroom request failed.'));
    return result;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api();
      setSources(result.sources || []);
      setStories(result.items || []);
      setProviderConfigured(!!result.providerConfigured);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load AI Newsroom.');
    } finally { setLoading(false); }
  }, [api, showToast]);

  useEffect(() => { void load(); }, [load]);

  // Bring the editorial review area into view whenever a draft is generated
  // or an existing generated story is opened for review.
  useEffect(() => {
    if (!activeStory) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('ai-newsroom-editor-' + activeStory)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeStory]);

  const action = async (id: string, payload: Record<string, unknown>, success: string) => {
    setBusy(id);
    try { await api(payload, 'POST'); showToast(success); await load(); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Action failed.'); }
    finally { setBusy(null); }
  };

  const addSource = async () => {
    if (!sourceName.trim() || !feedUrl.trim()) { showToast('Enter a source name and RSS/Atom feed URL.'); return; }
    setBusy('source');
    try {
      await api({ action: 'add_source', name: sourceName.trim(), feed_url: feedUrl.trim() }, 'POST');
      setSourceName(''); setFeedUrl(''); showToast('News source added.'); await load();
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not add source.'); }
    finally { setBusy(null); }
  };

  const resetFailedGenerations = async () => {
    const failedCount = stories.filter(story => story.status === 'generation_failed' && !story.post_id).length;
    if (!failedCount) { showToast('There are no failed generations to reset.'); return; }
    if (!window.confirm(`Reset all ${failedCount} failed generation(s) to the retryable queue? Existing generated content and saved articles will not be changed.`)) return;
    setBusy('reset-failed');
    try {
      const result = await api({ action: 'reset_failed_generations' }, 'POST');
      showToast(`${result.reset || 0} failed generation(s) reset. Select Full article and retry each story when ready.`);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not reset failed generations.');
    } finally { setBusy(null); }
  };

  const fetchFeed = async (source: Source) => {
    setBusy(source.id);
    try {
      const result = await api({ action: 'fetch_feed', source_id: source.id }, 'POST');
      showToast(`Feed checked: ${result.found} stories found; ${result.added} new item(s) queued.`);
      await load();
    } catch (error) { showToast(error instanceof Error ? error.message : 'Feed check failed.'); }
    finally { setBusy(null); }
  };

  const generate = async (story: Story) => {
    setBusy(story.id);
    try {
      if (articleFormat === 'article') {
        await api({ action: 'start_article_generation', item_id: story.id }, 'POST');
        showToast('Full article generation started. This may take a few minutes; you can wait here while NaijaToday checks its progress.');
        // Background functions return 202 immediately and continue processing.
        // Poll the newsroom record rather than keeping a long browser request open.
        for (let check = 0; check < 150; check++) {
          await new Promise(resolve => setTimeout(resolve, 8000));
          const newsroom = await api();
          setSources(newsroom.sources || []);
          setStories(newsroom.items || []);
          const updated = (newsroom.items || []).find((item: Story) => item.id === story.id) as Story | undefined;
          if (updated?.status === 'generated' && updated.generated_content) {
            const words = updated.generated_content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
            if (words < 1600) throw new Error(`The background generator saved only ${words} words. Full Articles require at least 1,600 substantive words; please retry or add more verified source material.`);
            setDraft({
              title: updated.generated_title || '', excerpt: updated.generated_excerpt || '',
              content: updated.generated_content, category: normalizeCategory(updated.generated_category),
              image: updated.generated_image_url || '', video: story.source_video_url || '', scheduledAt: '',
            });
            setActiveStory(story.id);
            showToast('Full article generated. Review and edit it before saving.');
            // Show the completed article immediately. Image generation runs independently
            // so a slow image provider cannot keep the article editor in a busy state.
            if (imageMode !== 'manual') {
              void generateEditorialImage(story, updated.generated_title || '', updated.generated_excerpt || '', updated.generated_content, normalizeCategory(updated.generated_category));
            }
            return;
          }
          if (updated?.status === 'generation_failed') {
            throw new Error(updated.generation_error || 'Background article generation failed. Please retry.');
          }
        }
        throw new Error('Article generation is taking longer than expected. Refresh the newsroom shortly to check its status.');
      }

      const result = await api({ action: 'generate', item_id: story.id, format: 'news' }, 'POST');
      setDraft({
        title: result.generated.title, excerpt: result.generated.excerpt,
        content: result.generated.content, category: normalizeCategory(result.generated.category),
        image: story.generated_image_url || '', video: story.source_video_url || '', scheduledAt: '',
      });
      setImageRightsConfirmed(false);
      setActiveStory(story.id);
      showToast('AI news brief generated. Review and edit it before saving.');
      if (imageMode !== 'manual') {
        await generateEditorialImage(story, result.generated.title, result.generated.excerpt, result.generated.content, result.generated.category);
      }
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Article generation failed.');
      await load();
    } finally { setBusy(null); }
  };

  const openDraft = (story: Story) => {
    setActiveStory(story.id);
    setDraft({
      title: story.generated_title || '', excerpt: story.generated_excerpt || '',
      content: story.generated_content || '', category: normalizeCategory(story.generated_category),
      image: story.generated_image_url || '', video: story.source_video_url || '', scheduledAt: '',
    });
    setImageRightsConfirmed(false);
  };

  const uploadImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
      showToast('Choose an image file smaller than 8 MB.'); return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('upload_preset', CLOUDINARY_PRESET);
      form.append('folder', 'naijatorday/articles');
      const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok || !result.secure_url) throw new Error(result.error?.message || 'Cloudinary upload failed.');
      setDraft(d => ({ ...d, image: result.secure_url }));
      setImageRightsConfirmed(false);
      showToast('Editorial image uploaded to Cloudinary.');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Image upload failed.'); }
    finally { setUploading(false); }
  };

  const generateEditorialImage = async (story: Story, title: string, excerpt: string, content: string, category: string) => {
    setImageGenerating(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your admin session has expired. Sign in again.');
      const response = await fetch('/.netlify/functions/generate-ai-image-background', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: story.id, title, excerpt, content, category }),
      });
      if (!response.ok && response.status !== 202) {
        const message = await response.text();
        throw new Error(message.slice(0, 240) || 'Could not start background image generation.');
      }
      showToast('Cloudflare AI image generation started. NaijaToday will save the finished image to Cloudinary.');
      for (let check = 0; check < 90; check++) {
        await new Promise(resolve => setTimeout(resolve, 4000));
        const newsroom = await api();
        setSources(newsroom.sources || []);
        setStories(newsroom.items || []);
        const updated = (newsroom.items || []).find((item: Story) => item.id === story.id) as Story | undefined;
        if (updated?.image_generation_status === 'generated' && updated.generated_image_url) {
          setDraft(d => ({ ...d, image: updated.generated_image_url || '' }));
          setImageRightsConfirmed(false);
          showToast('AI editorial image generated and saved to Cloudinary.');
          return updated.generated_image_url;
        }
        if (updated?.image_generation_status === 'failed') {
          throw new Error(updated.image_generation_error || 'The image provider could not complete the request.');
        }
      }
      throw new Error('Image generation is taking longer than expected. Refresh the newsroom shortly to check its status.');
    } catch (error) {
      showToast(error instanceof Error ? `Article is ready, but image generation failed: ${error.message}` : 'Article is ready, but image generation failed. You can retry from the editor.');
      return null;
    } finally {
      setImageGenerating(false);
    }
  };

  const saveDraft = async (story: Story) => {
    if (!draft.title.trim() || !draft.excerpt.trim() || !draft.content.trim()) { showToast('Complete the headline, summary and article content first.'); return; }
    if (draft.scheduledAt && new Date(draft.scheduledAt).getTime() <= Date.now()) { showToast('Choose a future date and time, or leave scheduling blank.'); return; }
    setBusy(story.id);
    try {
      const result = await api({
        action: 'save_draft', item_id: story.id, image_url: draft.image,
        image_rights_confirmed: imageRightsConfirmed,
        video_url: draft.video, scheduled_at: draft.scheduledAt || null, format: articleFormat,
        title: draft.title, excerpt: draft.excerpt, content: draft.content, category: draft.category,
      }, 'POST');
      showToast(result.status === 'scheduled' ? 'Article scheduled. The publishing service will post it at the selected time.' : 'Article saved as an unpublished draft.');
      setActiveStory(null); await load();
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not save article.'); }
    finally { setBusy(null); }
  };

  const dismiss = (story: Story) => {
    if (window.confirm('Remove this story from the AI Newsroom queue?')) void action(story.id, { action: 'dismiss', item_id: story.id }, 'Story dismissed.');
  };

  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: 10, border: `1px solid ${border}`, borderRadius: 8, background: card, color: text, fontSize: 13 };
  const button: React.CSSProperties = { border: `1px solid ${border}`, borderRadius: 8, padding: '8px 12px', background: 'transparent', color: text, fontSize: 12, cursor: 'pointer' };
  const label: React.CSSProperties = { fontSize: 10, fontWeight: 800, letterSpacing: '.06em', color: muted, marginBottom: 5, display: 'block' };

  return <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
      <div><div style={{ fontSize: 18, fontWeight: 800, color: text }}>🤖 AI Newsroom & Auto-Drafting</div><div style={{ fontSize: 12, color: muted, marginTop: 4 }}>Collect source headlines, generate original drafts, add approved media and schedule publication.</div></div>
      <button style={button} onClick={() => void load()}>↻ Refresh</button>
    </div>
    <div style={{ padding: 12, border: `1px solid ${providerConfigured ? G.green : G.gold}`, borderRadius: 9, marginBottom: 16, background: providerConfigured ? G.green + '10' : G.gold + '12' }}>
      <div style={{ fontWeight: 800, color: text, fontSize: 13 }}>{providerConfigured ? '✓ Gemini API detected' : 'Gemini API key not detected'}</div>
      <div style={{ fontSize: 11, color: muted, marginTop: 4 }}>{providerConfigured ? 'The server can reach the configured provider. A live generation test is performed when you generate your first story.' : 'Add GEMINI_API_KEY to Netlify environment variables, then redeploy.'}</div>
    </div>

    <div style={{ border: `1px solid ${border}`, borderRadius: 10, padding: 14, marginBottom: 18 }}>
      <div style={{ fontWeight: 800, color: text, marginBottom: 4 }}>1. Trusted news feeds</div>
      <div style={{ fontSize: 11, color: muted, marginBottom: 12 }}>Add an RSS or Atom feed from an approved publisher. The system only accepts HTTPS feeds from its source-domain allowlist.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 8 }}>
        <input style={input} value={sourceName} onChange={e => setSourceName(e.target.value)} placeholder="Publisher name"/>
        <input style={input} value={feedUrl} onChange={e => setFeedUrl(e.target.value)} placeholder="https://publisher.com/rss.xml"/>
        <button disabled={busy === 'source'} style={{ ...button, background: G.green, borderColor: G.green, color: '#fff' }} onClick={() => void addSource()}>{busy === 'source' ? 'Adding…' : '+ Add feed'}</button>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, marginBottom: 8 }}>
        {FEED_PRESETS.map(preset => <button key={preset.name} style={button} onClick={() => { setSourceName(preset.name); setFeedUrl(preset.url); }}>{preset.name}</button>)}
      </div>
      <div style={{ marginTop: 12 }}>
        {sources.length === 0 ? <div style={{ fontSize: 12, color: muted }}>No feeds configured yet. Add the RSS feed addresses your editorial team wants to monitor.</div> : sources.map(source => <div key={source.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: `1px solid ${border}`, padding: '10px 0' }}>
          <div style={{ minWidth: 180, flex: 1 }}><div style={{ fontSize: 13, fontWeight: 700, color: text }}>{source.name}</div><div style={{ fontSize: 10, color: muted, overflowWrap: 'anywhere' }}>{source.feed_url}</div></div>
          <button disabled={busy === source.id} style={{ ...button, background: G.green, color: '#fff', borderColor: G.green }} onClick={() => void fetchFeed(source)}>{busy === source.id ? 'Checking…' : '↓ Fetch latest stories'}</button>
        </div>)}
      </div>
    </div>

    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
      <div style={{ fontWeight: 800, color: text }}>2. Story discovery & generation</div>
      {stories.some(story => story.status === 'generation_failed' && !story.post_id) && <button
        disabled={busy === 'reset-failed'}
        style={{ ...button, color: G.gold, borderColor: G.gold, opacity: busy === 'reset-failed' ? .6 : 1 }}
        onClick={() => void resetFailedGenerations()}
      >{busy === 'reset-failed' ? 'Resetting…' : `↻ Reset failed (${stories.filter(story => story.status === 'generation_failed' && !story.post_id).length})`}</button>}
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12, padding: 11, border: `1px solid ${border}`, borderRadius: 9 }}>
      <div style={{ flex: 1, minWidth: 190 }}><div style={{ fontSize: 12, fontWeight: 800, color: text }}>Generation format</div><div style={{ fontSize: 10, color: muted, marginTop: 3 }}>Choose a short news report or a full article.</div></div>
      <select value={articleFormat} onChange={e => setArticleFormat(e.target.value === 'article' ? 'article' : 'news')} style={{ ...input, width: 'auto', minWidth: 190 }}><option value="news">News brief (350–600 words)</option><option value="article">Full article (minimum 1,600 words)</option></select>
      <select value={imageMode} onChange={e => setImageMode(e.target.value as 'both' | 'automatic' | 'manual')} style={{ ...input, width: 'auto', minWidth: 190 }} aria-label="AI image generation mode"><option value="both">Images: Both options (recommended)</option><option value="automatic">Images: Automatic</option><option value="manual">Images: Manual only</option></select>
    </div>
    {loading ? <div style={{ padding: 24, color: muted, textAlign: 'center' }}>Loading newsroom queue…</div> : stories.length === 0 ? <div style={{ padding: 24, border: `1px dashed ${border}`, borderRadius: 9, color: muted, fontSize: 12, textAlign: 'center' }}>No stories yet. Add a feed above and fetch its latest stories.</div> : stories.map(story => <div key={story.id} style={{ border: `1px solid ${border}`, borderRadius: 10, padding: 13, marginBottom: 9 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 220, flex: 1 }}>
          <div style={{ fontSize: 10, color: muted, marginBottom: 4 }}>{story.source_name} · {story.source_published_at ? new Date(story.source_published_at).toLocaleString('en-NG') : 'Date not supplied'}</div>
          <div style={{ fontSize: 14, fontWeight: 800, color: text }}>{story.source_title}</div>
          {story.source_summary && <div style={{ fontSize: 11, color: muted, marginTop: 5 }}>{story.source_summary.slice(0, 260)}{story.source_summary.length > 260 ? '…' : ''}</div>}
          {story.status === 'generation_failed' && story.generation_error && <div style={{ fontSize: 11, color: G.red, marginTop: 7 }}>Generation failed: {story.generation_error}</div>}
          {story.status === 'generating' && <div style={{ fontSize: 11, color: G.gold, marginTop: 7 }}>Generation in progress{typeof story.generation_retry_count === 'number' && story.generation_retry_count > 0 ? ` · ${story.generation_retry_count} provider retry(s)` : ''}{story.generation_error ? `: ${story.generation_error}` : ' · Waiting for the AI provider.'}</div>}
          <a href={story.source_url} target="_blank" rel="noreferrer" style={{ color: G.green, fontSize: 11, display: 'inline-block', marginTop: 6 }}>Open original source ↗</a>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
          <span style={{ color: story.status === 'scheduled' || story.status === 'draft_saved' ? G.green : G.gold, fontSize: 10, fontWeight: 800 }}>{story.status.replace('_', ' ').toUpperCase()}</span>
          {story.source_image_url?.startsWith('https://') && <span style={{ fontSize: 10, color: muted }}>Image suggestion available</span>}
          {story.source_video_url?.startsWith('https://') && <a href={story.source_video_url} target="_blank" rel="noreferrer" style={{ color: G.green, fontSize: 10 }}>Related video ↗</a>}
        </div>
      </div>
      {story.source_image_url?.startsWith('https://') && <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10 }}><img src={story.source_image_url} alt="Source feed image suggestion" style={{ width: 104, height: 68, objectFit: 'cover', borderRadius: 7, border: `1px solid ${border}` }}/><span style={{ fontSize: 10, color: muted }}>Publisher-supplied image preview. If you confirm reuse rights, the source image URL can be attached to the article; otherwise use the Cloudflare-generated image or an authorised upload.</span></div>}
      {story.status !== 'draft_saved' && story.status !== 'scheduled' && story.status !== 'published' && <div style={{ display: 'flex', gap: 7, marginTop: 10, flexWrap: 'wrap' }}>
        {story.generated_title && (articleFormat !== 'article' || (story.generated_content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length >= 1600) ? <button style={{ ...button, background: G.green, color: '#fff', borderColor: G.green }} onClick={() => openDraft(story)}>Review generated article</button> : <button disabled={!providerConfigured || busy === story.id || (['queued', 'generating'].includes(story.status) && !(story.generation_started_at && Date.now() - new Date(story.generation_started_at).getTime() > 4 * 60 * 1000))} style={{ ...button, background: G.green, color: '#fff', borderColor: G.green, opacity: !providerConfigured ? .5 : 1 }} onClick={() => void generate(story)}>{busy === story.id ? 'Generating…' : ['queued', 'generating'].includes(story.status) ? '↻ Retry stuck generation' : articleFormat === 'article' ? '✨ Generate full article' : story.status === 'generation_failed' ? '↻ Retry news brief' : '✨ Generate article with Gemini'}</button>}
        <button disabled={busy === story.id} style={{ ...button, color: G.red, borderColor: G.red }} onClick={() => dismiss(story)}>Dismiss</button>
      </div>}
      {activeStory === story.id && <div id={'ai-newsroom-editor-' + story.id} style={{ borderTop: `1px solid ${border}`, marginTop: 12, paddingTop: 12, scrollMarginTop: 24 }}>
        <div style={{ fontWeight: 800, color: text, marginBottom: 10 }}>3. Editorial review & publication</div>
        <label style={label}>HEADLINE</label><input style={{ ...input, marginBottom: 9 }} value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}/>
        <label style={label}>SUMMARY / EXCERPT</label><textarea style={{ ...input, minHeight: 65, marginBottom: 9, resize: 'vertical' }} value={draft.excerpt} onChange={e => setDraft(d => ({ ...d, excerpt: e.target.value }))}/>
        <label style={label}>ARTICLE BODY (HTML)</label><div style={{ fontSize: 10, color: muted, marginBottom: 5 }}>Approx. {draft.content.replace(/<h2\b[^>]*>\s*(?:Sources|References|Further Reading)\s*<\/h2>[\s\S]*$/i, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length.toLocaleString()} words {articleFormat === 'article' ? '· Minimum required: 1,600' : '· News brief format'}</div><textarea style={{ ...input, minHeight: 300, marginBottom: 9, resize: 'vertical', fontFamily: 'monospace', fontSize: 11 }} value={draft.content} onChange={e => setDraft(d => ({ ...d, content: e.target.value }))}/>
        <label style={label}>CATEGORY</label><select style={{ ...input, marginBottom: 9 }} value={draft.category} onChange={e => setDraft(d => ({ ...d, category: e.target.value }))}>{CATEGORIES.map(category => <option key={category.name} value={category.name}>{category.icon} {category.name}</option>)}</select>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 9 }}>
          <div>
            <label style={label}>EDITORIAL IMAGE (AI + CLOUDINARY)</label>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 7 }}>
              {imageMode !== 'automatic' && <button type="button" disabled={imageGenerating || story.image_generation_status === 'generating' || uploading || !draft.title.trim() || !draft.content.trim()} style={{ ...button, background: G.green, color: '#fff', borderColor: G.green, opacity: imageGenerating || story.image_generation_status === 'generating' ? .65 : 1 }} onClick={() => void generateEditorialImage(story, draft.title, draft.excerpt, draft.content, draft.category)}>{imageGenerating || story.image_generation_status === 'generating' ? 'Creating image…' : draft.image ? '↻ Regenerate image' : '✨ Generate image'}</button>}
              <button type="button" disabled={uploading} style={button} onClick={() => document.getElementById('naijatoday-editorial-image-upload')?.click()}>{uploading ? 'Uploading…' : 'Upload image'}</button>
              <input id="naijatoday-editorial-image-upload" type="file" accept="image/*" disabled={uploading} style={{ display: 'none' }} onChange={e => void uploadImage(e.target.files?.[0])}/>
            </div>
            <div style={{ fontSize: 10, color: muted }}>{imageGenerating || story.image_generation_status === 'generating' ? 'Cloudflare is creating a landscape editorial image, then saving it to Cloudinary…' : story.image_generation_status === 'failed' && story.image_generation_error ? `Last image attempt failed: ${story.image_generation_error}` : draft.image ? '✓ Image attached from Cloudinary. You can regenerate or upload a replacement.' : 'Generate a matching image with Cloudflare AI, select a licensed feed image, or upload an authorised image.'}</div>
          </div>
          <div><label style={label}>RELATED VIDEO URL (OPTIONAL)</label><input style={input} value={draft.video} onChange={e => setDraft(d => ({ ...d, video: e.target.value }))} placeholder="YouTube or approved publisher video URL"/><div style={{ fontSize: 10, color: muted, marginTop: 4 }}>A link to the related video is added to the article.</div></div>
        </div>
        {draft.image && <div style={{ marginTop: 10 }}><img src={draft.image} alt="Generated editorial image preview" style={{ width: '100%', maxWidth: 620, aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 9, border: `1px solid ${border}` }}/></div>}
        <div style={{ marginTop: 10 }}><label style={label}>SCHEDULE PUBLICATION (OPTIONAL)</label><input type="datetime-local" style={{ ...input, maxWidth: 320 }} value={draft.scheduledAt} onChange={e => setDraft(d => ({ ...d, scheduledAt: e.target.value }))}/><div style={{ fontSize: 10, color: muted, marginTop: 4 }}>Leave blank to save as an unpublished draft. Scheduled stories are published by the existing five-minute publishing service.</div></div>
        {story.source_image_url?.startsWith('https://') && <div style={{ marginTop: 10, padding: 10, border: `1px solid ${border}`, borderRadius: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: text, marginBottom: 4 }}>Image found in the original news feed</div>
          <div style={{ fontSize: 10, color: muted, marginBottom: 8 }}>Use only when NaijaToday has explicit permission or a licence for republication. Merely citing the article or naming the publisher is not enough. The image source will be credited in the article.</div>
          <button type="button" style={button} onClick={() => {
            if (window.confirm('Confirm that NaijaToday has explicit permission or a licence covering republication of this exact photograph, including on a commercial news website. Attribution alone is not permission.')) {
              setDraft(d => ({ ...d, image: story.source_image_url || '' }));
              setImageRightsConfirmed(true);
              showToast('Source image selected. Its publisher credit will be added to the article.');
            }
          }}>Use source feed image (rights confirmed)</button>
        </div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <button disabled={busy === story.id || uploading} style={{ ...button, background: G.green, borderColor: G.green, color: '#fff' }} onClick={() => void saveDraft(story)}>{busy === story.id ? 'Saving…' : draft.scheduledAt ? '✓ Review & schedule' : '✓ Save as draft'}</button>
          <button style={button} onClick={() => setActiveStory(null)}>Close editor</button>
        </div>
      </div>}
    </div>)}
    <div style={{ fontSize: 10, color: muted, marginTop: 12 }}>Editorial safeguards: AI output is a draft, not a verified report. Confirm facts with the original source and independent reporting before scheduling. AI images are illustrative, not documentary evidence; review them for accuracy and suitability before publication. Uploaded images must be licensed or otherwise authorised.</div>
  </div>;
}
