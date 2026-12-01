'use client';

import { useState } from 'react';

export default function ForumShare({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  const shareUrl = () => typeof window !== 'undefined' ? window.location.href : '';
  const message = `Join the discussion on NaijaToday: ${title}`;
  const encodedText = encodeURIComponent(message);
  const encodedUrl = encodeURIComponent(shareUrl());

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Copy this forum link:', shareUrl());
    }
  };

  const buttonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    border: '1px solid var(--forum-share-border, #d7dee7)',
    borderRadius: 7,
    padding: '7px 11px',
    background: 'transparent',
    color: 'inherit',
    fontSize: 12,
    fontWeight: 600,
    textDecoration: 'none',
    cursor: 'pointer',
  };

  return (
    <section aria-label="Share this discussion" style={{ margin: '4px 0 18px', padding: '12px 0', borderTop: '1px solid var(--forum-share-border, #d7dee7)', borderBottom: '1px solid var(--forum-share-border, #d7dee7)' }}>
      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 9 }}>Share this discussion</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        <a href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`} target="_blank" rel="noopener noreferrer" style={{ ...buttonStyle, color: '#16834a' }}>WhatsApp</a>
        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`} target="_blank" rel="noopener noreferrer" style={{ ...buttonStyle, color: '#1877f2' }}>Facebook</a>
        <a href={`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`} target="_blank" rel="noopener noreferrer" style={{ ...buttonStyle, color: '#2998d5' }}>X</a>
        <button type="button" onClick={copyLink} style={buttonStyle}>{copied ? '✓ Link copied' : '🔗 Copy link'}</button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button type="button" onClick={() => navigator.share({ title, text: message, url: shareUrl() }).catch(() => {})} style={buttonStyle}>More options</button>
        )}
      </div>
    </section>
  );
}
