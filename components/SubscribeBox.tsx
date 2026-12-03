'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '@/lib/supabase';

type Status = 'idle' | 'loading' | 'done' | 'already' | 'error';

// Uses the existing subscribers table shared with Admin → User Management.
export default function SubscribeBox() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  const subscribe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return;

    setStatus('loading');
    try {
      // Let the unique constraint handle duplicates in one request. This avoids
      // a separate lookup and does not reveal whether an address is registered.
      const { error } = await supabase.from('subscribers').insert([{
        email: normalizedEmail,
        subscribed_at: new Date().toISOString(),
      }]);

      if (error?.code === '23505') {
        setStatus('already');
        return;
      }
      if (error) {
        setStatus('error');
        return;
      }

      setEmail('');
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  const reset = () => setStatus('idle');

  return (
    <section
      aria-labelledby="naija-subscribe-title"
      style={{ background: 'linear-gradient(135deg, #005c37, #0a2018)', borderRadius: 12, padding: 24, textAlign: 'center', border: '1px solid rgba(0,135,81,0.3)', marginBottom: 16 }}
    >
      <div aria-hidden="true" style={{ fontSize: 28, marginBottom: 8 }}>🚀</div>
      <h2 id="naija-subscribe-title" style={{ fontSize: 18, fontWeight: 700, color: '#fff', margin: '0 0 6px', fontFamily: 'Georgia,serif' }}>Never Miss a Story</h2>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.78)', margin: '0 0 16px' }}>Get the Daily Naija Digest. Free forever.</p>

      <div aria-live="polite" aria-atomic="true">
        {status === 'done' || status === 'already' ? (
          <div style={{ background: 'rgba(0,135,81,0.3)', borderRadius: 8, padding: '12px 16px', color: '#fff', fontSize: 14, fontWeight: 600 }}>
            <p style={{ margin: 0 }}>{status === 'already' ? "This email is already subscribed." : 'You’re subscribed! Welcome to the Naija Digest.'}</p>
            <button type="button" onClick={reset} style={{ marginTop: 10, border: '1px solid rgba(255,255,255,.55)', borderRadius: 7, padding: '7px 11px', color: '#fff', background: 'transparent', fontWeight: 700, cursor: 'pointer' }}>
              Subscribe another email
            </button>
          </div>
        ) : (
          <form onSubmit={subscribe} style={{ display: 'flex', gap: 8, maxWidth: 420, margin: '0 auto', flexWrap: 'wrap' }}>
            <label htmlFor="naija-newsletter-email" style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }}>
              Email address
            </label>
            <input
              id="naija-newsletter-email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (status === 'error') setStatus('idle');
              }}
              placeholder="Enter your email…"
              autoComplete="email"
              inputMode="email"
              required
              maxLength={254}
              disabled={status === 'loading'}
              aria-invalid={status === 'error'}
              aria-describedby={status === 'error' ? 'naija-newsletter-error' : undefined}
              style={{ flex: 1, minWidth: 180, padding: '10px 14px', borderRadius: 8, border: status === 'error' ? '1px solid #ff6b6b' : '1px solid rgba(255,255,255,0.35)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 14, outline: 'none', fontFamily: 'Georgia,serif' }}
            />
            <button
              type="submit"
              disabled={status === 'loading' || !email.trim()}
              style={{ background: '#F4A800', color: '#000', border: 'none', borderRadius: 8, padding: '10px 16px', fontWeight: 700, cursor: status === 'loading' || !email.trim() ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap', opacity: status === 'loading' || !email.trim() ? 0.7 : 1 }}
            >
              {status === 'loading' ? 'Subscribing…' : 'Subscribe'}
            </button>
          </form>
        )}
      </div>
      {status === 'error' && (
        <p id="naija-newsletter-error" role="alert" style={{ fontSize: 12, color: '#ffb0b0', margin: '9px 0 0' }}>
          We couldn’t complete your subscription. Please check your connection and try again.
        </p>
      )}
      <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.62)', margin: '12px 0 0' }}>
        News and updates from NaijaToday, delivered to your inbox.
      </p>
    </section>
  );
}
