'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AffiliateProduct } from '@/lib/affiliate-products';
import { G } from '@/lib/theme';
import { useToast } from '../ToastProvider';
import { useTheme } from '../ThemeProvider';

type FormState = {
  title: string;
  description: string;
  image_url: string;
  affiliate_url: string;
  merchant: string;
  category: string;
  button_text: string;
  featured: boolean;
  active: boolean;
  sort_order: string;
};
const blank: FormState = {
  title: '', description: '', image_url: '', affiliate_url: '',
  merchant: 'Jumia', category: 'General', button_text: 'Shop now',
  featured: false, active: true, sort_order: '0',
};

export default function AffiliateProductsManagerPanel() {
  const { showToast } = useToast();
  const { card, border, text, muted, darkMode } = useTheme();
  const [items, setItems] = useState<AffiliateProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [communityShareItem, setCommunityShareItem] = useState<AffiliateProduct | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [showForm, setShowForm] = useState(false);

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '10px 12px', marginBottom: 10,
    border: `1px solid ${border}`, borderRadius: 8, background: darkMode ? '#111520' : '#f5f7fa',
    color: text, fontSize: 13,
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('affiliate_products').select('*')
      .order('sort_order', { ascending: true }).order('created_at', { ascending: false });
    if (error) showToast('Could not load affiliate products: ' + error.message);
    else setItems((data ?? []) as AffiliateProduct[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setForm(blank); setEditingId(null); setShowForm(false); };

  const uploadProductImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Choose an image file (JPG, PNG, WebP, etc.).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('Image must be 8 MB or smaller.');
      return;
    }

    setUploadingImage(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('upload_preset', 'naijatorday_upload');
      body.append('folder', 'naijatorday/affiliate-products');
      const response = await fetch('https://api.cloudinary.com/v1_1/dywtb9ky3/image/upload', {
        method: 'POST',
        body,
      });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || 'Cloudinary could not upload this image.');
      }
      setForm(current => ({ ...current, image_url: result.secure_url }));
      showToast('Product image uploaded. Save the product to publish it.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const save = async () => {
    const title = form.title.trim();
    const url = form.affiliate_url.trim();
    if (!title || !url) { showToast('Enter a product name and affiliate link.'); return; }
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('invalid');
    } catch {
      showToast('Enter a valid affiliate URL beginning with https://');
      return;
    }
    if (form.image_url.trim()) {
      try {
        const imageUrl = new URL(form.image_url.trim());
        if (!['http:', 'https:'].includes(imageUrl.protocol)) throw new Error('invalid');
      } catch {
        showToast('Enter a valid image URL or leave it blank.');
        return;
      }
    }

    setSaving(true);
    const payload = {
      title,
      description: form.description.trim(),
      image_url: form.image_url.trim() || null,
      affiliate_url: url,
      merchant: form.merchant.trim() || 'Other',
      category: form.category.trim() || 'General',
      button_text: form.button_text.trim() || 'View offer',
      featured: form.featured,
      active: form.active,
      sort_order: Number.parseInt(form.sort_order, 10) || 0,
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await supabase.from('affiliate_products').update(payload).eq('id', editingId)
      : await supabase.from('affiliate_products').insert(payload);
    if (result.error) {
      showToast('Save failed: ' + result.error.message);
    } else {
      showToast(editingId ? 'Affiliate product updated.' : 'Affiliate product published.');
      reset();
      await load();
    }
    setSaving(false);
  };

  const edit = (item: AffiliateProduct) => {
    setForm({
      title: item.title, description: item.description ?? '', image_url: item.image_url ?? '',
      affiliate_url: item.affiliate_url, merchant: item.merchant ?? 'Other',
      category: item.category ?? 'General', button_text: item.button_text ?? 'View offer',
      featured: item.featured, active: item.active, sort_order: String(item.sort_order ?? 0),
    });
    setEditingId(item.id);
    setShowForm(true);
  };

  const shareToFacebook = async (item: AffiliateProduct) => {
    if (!item.active || publishingId) return;
    setPublishingId(item.id);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        throw new Error('Your admin session has expired. Sign in again.');
      }
      const response = await fetch('/api/admin/affiliate-products/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + sessionData.session.access_token,
        },
        body: JSON.stringify({ productId: item.id }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || 'Facebook sharing failed.');
      if (result.published) showToast('Published to the NaijaToday Facebook Page.');
      else if (result.duplicate) showToast('This product is already waiting to publish to Facebook.');
      else showToast(result.warning || 'Product added to the Facebook publishing queue.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not share this product to Facebook.');
    } finally {
      setPublishingId(null);
    }
  };

  const shareToCommunity = (item: AffiliateProduct) => {
    if (!item.active) return;
    setCommunityShareItem(item);
  };

  const communityCaption = communityShareItem ? [
    communityShareItem.title,
    communityShareItem.description?.trim(),
    'Shop directly from this offer:',
    communityShareItem.affiliate_url,
    'Affiliate disclosure: NaijaToday may earn a commission if you purchase through this link.',
    '#NaijaToday #Deals',
  ].filter(Boolean).join('\n\n') : '';

  const copyCommunityCaption = async () => {
    if (!communityCaption) return;
    try {
      await navigator.clipboard.writeText(communityCaption);
      showToast('Community post caption copied. Paste it into your Facebook Group post.');
    } catch {
      showToast('Copy was blocked by your browser. Select and copy the caption from the preview.');
    }
  };

  const toggleActive = async (item: AffiliateProduct) => {
    const { error } = await supabase.from('affiliate_products')
      .update({ active: !item.active, updated_at: new Date().toISOString() }).eq('id', item.id);
    if (error) showToast('Could not update status: ' + error.message);
    else await load();
  };

  const remove = async (item: AffiliateProduct) => {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    const { error } = await supabase.from('affiliate_products').delete().eq('id', item.id);
    if (error) showToast('Delete failed: ' + error.message);
    else { showToast('Affiliate product deleted.'); await load(); }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, color: text, fontSize: 18 }}>Affiliate product links</h2>
          <p style={{ margin: '5px 0 0', color: muted, fontSize: 12 }}>Add product links from Jumia or other affiliate networks. Changes appear without a code edit or redeployment.</p>
        </div>
        <button type="button" onClick={() => { if (showForm) reset(); else { setForm(blank); setEditingId(null); setShowForm(true); } }} style={{ background: G.green, color: '#fff', border: 0, borderRadius: 8, padding: '10px 15px', fontWeight: 800, cursor: 'pointer' }}>
          {showForm ? 'Cancel' : '+ Add affiliate product'}
        </button>
      </div>

      <div style={{ background: darkMode ? '#2b2118' : '#fff7ed', border: `1px solid ${darkMode ? '#654321' : '#fed7aa'}`, borderRadius: 9, padding: 12, marginBottom: 16, color: darkMode ? '#fed7aa' : '#9a3412', fontSize: 12, lineHeight: 1.6 }}>
        Paste the complete affiliate URL supplied by the partner. Add an image URL if available. Every Active product appears in the homepage widget and on the Deals page; Featured products are prioritised at the front.
      </div>

      {showForm && (
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 11, padding: 16, marginBottom: 20 }}>
          <h3 style={{ margin: '0 0 12px', color: text, fontSize: 15 }}>{editingId ? 'Edit affiliate product' : 'New affiliate product'}</h3>
          <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Product name *</label>
          <input style={inputStyle} value={form.title} maxLength={160} placeholder="e.g. Smart TV 43-inch" onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Affiliate link *</label>
          <input style={inputStyle} value={form.affiliate_url} placeholder="Paste your Jumia or partner affiliate URL" onChange={e => setForm(f => ({ ...f, affiliate_url: e.target.value }))} />
          <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Short description</label>
          <textarea style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }} maxLength={500} value={form.description} placeholder="A brief description of the product or offer" onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Product image URL (optional)</label>
          <input style={inputStyle} value={form.image_url} placeholder="Paste a product image URL" onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))} />
          <div style={{ border: `1px dashed ${border}`, borderRadius: 9, padding: 12, margin: '-2px 0 12px', background: darkMode ? '#151b27' : '#fafafa' }}>
            <label style={{ display: 'block', color: text, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Or upload an image from your device</label>
            <input
              type="file"
              accept="image/*"
              disabled={uploadingImage}
              onChange={e => { const file = e.target.files?.[0]; void uploadProductImage(file); e.currentTarget.value = ''; }}
              style={{ width: '100%', color: muted, fontSize: 12 }}
            />
            <p style={{ color: muted, fontSize: 10, margin: '6px 0 0' }}>{uploadingImage ? 'Uploading image to Cloudinary…' : 'Maximum 8 MB. JPG, PNG and WebP supported. Uploaded images are stored on Cloudinary.'}</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Affiliate network / store</label>
              <input style={inputStyle} value={form.merchant} placeholder="Jumia, Amazon, etc." onChange={e => setForm(f => ({ ...f, merchant: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Category</label>
              <input style={inputStyle} value={form.category} placeholder="Electronics, Fashion..." onChange={e => setForm(f => ({ ...f, category: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Button label</label>
              <input style={inputStyle} value={form.button_text} maxLength={32} onChange={e => setForm(f => ({ ...f, button_text: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', color: muted, fontSize: 11, marginBottom: 4 }}>Display order (lower appears first)</label>
              <input style={inputStyle} type="number" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: e.target.value }))} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', margin: '2px 0 14px', color: text, fontSize: 12 }}>
            <label style={{ display: 'flex', gap: 7, alignItems: 'center' }}><input type="checkbox" checked={form.featured} onChange={e => setForm(f => ({ ...f, featured: e.target.checked }))} /> Feature on homepage</label>
            <label style={{ display: 'flex', gap: 7, alignItems: 'center' }}><input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} /> Active / visible</label>
          </div>
          {form.image_url && <div style={{ marginBottom: 12 }}><img src={form.image_url} alt="Product preview" style={{ width: 140, height: 105, objectFit: 'cover', borderRadius: 8, display: 'block', marginBottom: 5 }} /><button type="button" onClick={() => setForm(f => ({ ...f, image_url: '' }))} style={{ border: 0, background: 'transparent', color: '#dc2626', fontSize: 11, cursor: 'pointer', padding: 0 }}>Remove image</button></div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" disabled={saving || uploadingImage} onClick={save} style={{ background: G.green, color: '#fff', border: 0, borderRadius: 8, padding: '10px 18px', fontWeight: 800, cursor: 'pointer', opacity: saving ? .6 : 1 }}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Publish product'}</button>
            <button type="button" onClick={reset} style={{ background: 'transparent', color: text, border: `1px solid ${border}`, borderRadius: 8, padding: '10px 15px', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {communityShareItem && (
        <div role="dialog" aria-modal="true" aria-label="Share product to NaijaToday Community" style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,.62)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ width: 'min(100%, 560px)', maxHeight: '90vh', overflowY: 'auto', background: card, color: text, border: `1px solid ${border}`, borderRadius: 14, padding: 18, boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Share to NaijaToday Community</h3>
              <button type="button" onClick={() => setCommunityShareItem(null)} aria-label="Close" style={{ border: `1px solid ${border}`, borderRadius: 8, background: 'transparent', color: text, padding: '6px 10px', cursor: 'pointer' }}>Close</button>
            </div>
            <p style={{ color: muted, fontSize: 12, lineHeight: 1.6 }}>Your post is prepared below. Copy the caption, open the community, create a post, paste the caption and attach the product image.</p>
            {communityShareItem.image_url ? <img src={communityShareItem.image_url} alt={communityShareItem.title} style={{ width: '100%', maxHeight: 230, objectFit: 'contain', background: darkMode ? '#111827' : '#f1f5f9', borderRadius: 9, marginBottom: 12 }} /> : <div style={{ padding: 18, textAlign: 'center', border: `1px dashed ${border}`, borderRadius: 9, color: muted, fontSize: 12, marginBottom: 12 }}>No product image saved. You can still share the caption and link.</div>}
            <label style={{ display: 'block', color: muted, fontSize: 11, fontWeight: 700, marginBottom: 6 }}>READY-TO-POST CAPTION</label>
            <textarea readOnly value={communityCaption} rows={9} onFocus={e => e.currentTarget.select()} style={{ ...inputStyle, minHeight: 190, resize: 'vertical', whiteSpace: 'pre-wrap', lineHeight: 1.55 }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" onClick={() => void copyCommunityCaption()} style={{ background: '#1877f2', color: '#fff', border: 0, borderRadius: 8, padding: '10px 14px', fontWeight: 800, cursor: 'pointer' }}>Copy caption</button>
              <button type="button" onClick={() => window.open('https://www.facebook.com/groups/1727223841621859/', '_blank', 'noopener,noreferrer')} style={{ background: G.green, color: '#fff', border: 0, borderRadius: 8, padding: '10px 14px', fontWeight: 800, cursor: 'pointer' }}>Open Community</button>
              <button type="button" onClick={() => { if (communityShareItem.image_url) window.open(communityShareItem.image_url, '_blank', 'noopener,noreferrer'); else showToast('No product image is saved for this item.'); }} disabled={!communityShareItem.image_url} style={{ background: 'transparent', color: text, border: `1px solid ${border}`, borderRadius: 8, padding: '10px 14px', cursor: communityShareItem.image_url ? 'pointer' : 'not-allowed', opacity: communityShareItem.image_url ? 1 : .5 }}>Open product image</button>
            </div>
            <p style={{ color: muted, fontSize: 11, lineHeight: 1.5, marginBottom: 0 }}>Facebook requires you to publish the Group post yourself. The existing automatic Facebook Page sharing is unchanged.</p>
          </div>
        </div>
      )}

      {loading ? <p style={{ color: muted }}>Loading affiliate products…</p> : items.length === 0 ? (
        <div style={{ background: card, border: `1px dashed ${border}`, borderRadius: 10, padding: 28, textAlign: 'center', color: muted }}>No affiliate products added yet. Use “Add affiliate product” to add your first one.</div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map(item => (
            <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 12, border: `1px solid ${border}`, borderRadius: 10, background: card, opacity: item.active ? 1 : .58 }}>
              {item.image_url ? <img src={item.image_url} alt="" style={{ width: 58, height: 58, objectFit: 'cover', borderRadius: 7 }} /> : <div style={{ width: 58, height: 58, display: 'grid', placeItems: 'center', borderRadius: 7, background: darkMode ? '#202938' : '#f1f5f9', fontSize: 24 }}>🛍️</div>}
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ color: text, fontSize: 13, fontWeight: 800 }}>{item.title}</div>
                <div style={{ color: muted, fontSize: 11, marginTop: 3 }}>{item.merchant} · {item.category} · {item.featured ? 'Homepage feature' : 'Deals page'}</div>
                <div style={{ color: item.active ? G.green : muted, fontSize: 10, marginTop: 3 }}>{item.active ? '● Active' : '○ Hidden'}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {item.active && <><button type="button" disabled={Boolean(publishingId)} onClick={() => void shareToFacebook(item)} style={{ border: 0, color: '#fff', background: '#1877f2', borderRadius: 7, padding: '7px 10px', cursor: publishingId ? 'wait' : 'pointer', opacity: publishingId && publishingId !== item.id ? .55 : 1 }}>{publishingId === item.id ? 'Sharing…' : 'Share to Facebook Page'}</button><button type="button" onClick={() => void shareToCommunity(item)} style={{ border: '1px solid #1877f2', color: '#1877f2', background: 'transparent', borderRadius: 7, padding: '7px 10px', cursor: 'pointer' }}>Share to Community</button></>}
                <button type="button" onClick={() => edit(item)} style={{ border: `1px solid ${border}`, color: text, background: 'transparent', borderRadius: 7, padding: '7px 10px', cursor: 'pointer' }}>Edit</button>
                <button type="button" onClick={() => void toggleActive(item)} style={{ border: `1px solid ${border}`, color: text, background: 'transparent', borderRadius: 7, padding: '7px 10px', cursor: 'pointer' }}>{item.active ? 'Hide' : 'Show'}</button>
                <button type="button" onClick={() => void remove(item)} style={{ border: '1px solid #dc2626', color: '#dc2626', background: 'transparent', borderRadius: 7, padding: '7px 10px', cursor: 'pointer' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
