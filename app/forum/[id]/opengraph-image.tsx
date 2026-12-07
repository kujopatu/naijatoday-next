import { ImageResponse } from 'next/og';
import { supabase } from '@/lib/supabase';

export const runtime = 'edge';
export const alt = 'NaijaToday Forum discussion';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

type Props = { params: Promise<{ id: string }> };

export default async function OpenGraphImage({ params }: Props) {
  const { id: idParam } = await params;
  const id = Number(idParam);
  let title = 'Join the conversation';
  let category = 'COMMUNITY FORUM';

  if (Number.isSafeInteger(id) && id > 0) {
    try {
      const { data } = await supabase
        .from('forum_threads')
        .select('title,category,status')
        .eq('id', id)
        .neq('status', 'pending')
        .maybeSingle();
      if (data?.title) title = data.title;
      if (data?.category) category = data.category.toUpperCase();
    } catch {
      // Keep the branded fallback image if the thread cannot be loaded.
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '66px 76px',
          background: 'linear-gradient(135deg, #061b16 0%, #073d2c 58%, #008751 100%)',
          color: '#ffffff',
          fontFamily: 'Arial, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ width: 12, height: 54, background: '#f5c542', borderRadius: 8 }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1 }}>NaijaToday</div>
            <div style={{ fontSize: 17, color: '#d7eee4' }}>No 1, Nigeria Digital Media</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 1030 }}>
          <div style={{ fontSize: 21, fontWeight: 700, letterSpacing: 3, color: '#f5c542' }}>{category}</div>
          <div
            style={{
              fontSize: title.length > 95 ? 44 : title.length > 65 ? 52 : 62,
              lineHeight: 1.16,
              fontWeight: 800,
              letterSpacing: -1.5,
              display: 'flex',
              overflow: 'hidden',
            }}
          >
            {title.slice(0, 150)}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.28)', paddingTop: 22 }}>
          <div style={{ fontSize: 22, color: '#e6f4ed' }}>Join the discussion</div>
          <div style={{ fontSize: 19, color: '#f5c542', fontWeight: 700 }}>naijatodayblog.com.ng</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
