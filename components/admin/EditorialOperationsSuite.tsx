'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { G } from '@/lib/theme';
import { useTheme } from '../ThemeProvider';

type Article = {
  id: string; title: string; category: string; author: string | null;
  workflow_status: string; published: boolean | null; assigned_to: string | null;
  due_at: string | null; scheduled_at: string | null; published_at: string | null;
  created_at: string | null; submitted_at: string | null; reviewed_at?: string | null;
  views?: number | null; comments?: number | null; upvotes?: number | null;
};
type EventRow = { id: string; post_id: string; actor_email: string | null; action: string; notes: string | null; created_at: string };

const dateValue = (value: string | null | undefined) => value ? new Date(value).getTime() : 0;
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';

export default function EditorialOperationsSuite({ posts, showHistory = true }: { posts: Article[]; showHistory?: boolean }) {
  const { card, border, text, muted } = useTheme();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventsError, setEventsError] = useState('');
  const [eventsLoading, setEventsLoading] = useState(true);
  const [calendarFilter, setCalendarFilter] = useState<'all' | 'scheduled' | 'deadlines'>('all');
  const [calendarSearch, setCalendarSearch] = useState('');

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    const { data, error } = await supabase.from('article_workflow_events')
      .select('id,post_id,actor_email,action,notes,created_at')
      .order('created_at', { ascending: false }).limit(150);
    if (error) setEventsError('Workflow history is unavailable: ' + error.message);
    else { setEvents(data || []); setEventsError(''); }
    setEventsLoading(false);
  }, []);
  useEffect(() => { if (showHistory) void loadEvents(); }, [loadEvents, showHistory]);

  const openArticles = posts.filter(p => p.published !== true);
  const now = Date.now();
  const overdue = openArticles.filter(p => p.due_at && dateValue(p.due_at) < now && !['approved','rejected'].includes((p.workflow_status||'').toLowerCase()));
  const awaiting = openArticles.filter(p => ['submitted','in_review','review','pending','awaiting_review'].includes((p.workflow_status||'').toLowerCase()));
  const scheduled = posts.filter(p => p.published !== true && p.scheduled_at).sort((a,b)=>dateValue(a.scheduled_at)-dateValue(b.scheduled_at));
  const dueSoon = openArticles.filter(p => p.due_at && dateValue(p.due_at) >= now && dateValue(p.due_at) <= now + 7*86400000);
  const reviewDurations = posts.filter(p=>p.submitted_at&&p.reviewed_at).map(p=>(dateValue(p.reviewed_at)-dateValue(p.submitted_at))/3600000).filter(n=>n>=0);
  const avgReviewHours = reviewDurations.length ? reviewDurations.reduce((a,b)=>a+b,0)/reviewDurations.length : null;

  const calendarItems = useMemo(() => posts.flatMap(p => {
    const items = [];
    if (p.scheduled_at && dateValue(p.scheduled_at) >= now - 86400000 && dateValue(p.scheduled_at) <= now + 30*86400000) items.push({kind:'Scheduled publication',date:p.scheduled_at,title:p.title,person:p.author||p.assigned_to||'Unassigned'});
    if (p.due_at && p.published!==true && dateValue(p.due_at) >= now - 86400000 && dateValue(p.due_at) <= now + 30*86400000) items.push({kind:'Editorial deadline',date:p.due_at,title:p.title,person:p.assigned_to||p.author||'Unassigned'});
    return items;
  }).sort((a,b)=>dateValue(a.date)-dateValue(b.date)),[posts,now]);

  const filteredCalendarItems = useMemo(() => {
    const query = calendarSearch.trim().toLowerCase();
    return calendarItems.filter(item => {
      const matchesType = calendarFilter === 'all' ||
        (calendarFilter === 'scheduled' ? item.kind === 'Scheduled publication' : item.kind === 'Editorial deadline');
      const matchesSearch = !query || [item.title, item.person, item.kind].join(' ').toLowerCase().includes(query);
      return matchesType && matchesSearch;
    });
  }, [calendarItems, calendarFilter, calendarSearch]);

  const alerts = [
    ...overdue.map(p=>({tone:'#dc2626',title:'Overdue assignment',detail:p.title+' · '+(p.assigned_to||'Unassigned'),date:p.due_at})),
    ...awaiting.map(p=>({tone:'#d97706',title:'Awaiting editorial review',detail:p.title+' · '+(p.author||'NaijaToday Desk'),date:p.submitted_at})),
    ...dueSoon.map(p=>({tone:'#6478d3',title:'Deadline within 7 days',detail:p.title+' · '+(p.assigned_to||'Unassigned'),date:p.due_at})),
  ].slice(0,12);

  const panel: React.CSSProperties={background:card,border:'1px solid '+border,borderRadius:12,padding:16,marginBottom:14};
  const button: React.CSSProperties={border:'1px solid '+border,borderRadius:8,padding:'8px 11px',background:'transparent',color:text,cursor:'pointer',fontSize:12,fontWeight:700};
  const th: React.CSSProperties={padding:'9px 8px',textAlign:'left',borderBottom:'1px solid '+border,color:muted,fontSize:11};

  return <div>
    <section style={panel}>
      <h3 style={{margin:'0 0 5px',color:text,fontSize:15}}>🚦 Deadline & SLA monitor</h3>
      <p style={{margin:'0 0 12px',color:muted,fontSize:11}}>Uses assignment due dates and recorded submission/review timestamps.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:9}}>
        {[['Overdue assignments',overdue.length,'#dc2626'],['Awaiting review',awaiting.length,'#d97706'],['Due in 7 days',dueSoon.length,'#6478d3'],['Avg. review time',avgReviewHours===null?'—':avgReviewHours.toFixed(1)+' hrs',G.green]].map(([label,value,color])=><div key={String(label)} style={{border:'1px solid '+border,borderRadius:9,padding:11}}><strong style={{display:'block',fontSize:21,color:String(color)}}>{value}</strong><span style={{fontSize:11,color:muted}}>{label}</span></div>)}
      </div>
      {[...overdue,...dueSoon].slice(0,8).map(p=><div key={p.id} style={{padding:'8px 0',borderBottom:'1px solid '+border,color:text,fontSize:11}}><b>{p.title}</b><span style={{color:muted}}> · {p.assigned_to||'Unassigned'} · Due {dateLabel(p.due_at)}</span></div>)}
    </section>

    <section style={panel}>
      <h3 style={{margin:'0 0 5px',color:text,fontSize:15}}>🗓️ Editorial calendar · Next 30 days</h3>
      <p style={{margin:'0 0 10px',color:muted,fontSize:11}}>Scheduled publication dates and assignment deadlines.</p>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}}>
        <input aria-label="Search editorial calendar" value={calendarSearch} onChange={e=>setCalendarSearch(e.target.value)} placeholder="Search article or editor…" style={{flex:'1 1 180px',minWidth:150,padding:'8px 10px',border:'1px solid '+border,borderRadius:8,background:card,color:text,fontSize:11}} />
        <select aria-label="Filter calendar events" value={calendarFilter} onChange={e=>setCalendarFilter(e.target.value as 'all'|'scheduled'|'deadlines')} style={{padding:'8px 10px',border:'1px solid '+border,borderRadius:8,background:card,color:text,fontSize:11}}>
          <option value="all">All calendar events</option><option value="scheduled">Scheduled publications</option><option value="deadlines">Editorial deadlines</option>
        </select>
      </div>
      {calendarItems.length===0?<p style={{color:muted,fontSize:12}}>No scheduled publications or due dates in the next 30 days.</p>:filteredCalendarItems.length===0?<p style={{color:muted,fontSize:12}}>No calendar events match these filters.</p>:filteredCalendarItems.map((item,i)=><div key={item.title+item.kind+i} style={{display:'grid',gridTemplateColumns:'145px 1fr',gap:10,padding:'9px 0',borderBottom:'1px solid '+border,fontSize:11}}><span style={{color:G.green,fontWeight:700}}>{dateLabel(item.date)}</span><span style={{color:text}}><b>{item.kind}:</b> {item.title}<span style={{color:muted}}> · {item.person}</span></span></div>)}
    </section>

    <section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap'}}><h3 style={{margin:0,color:text,fontSize:15}}>🔔 Editorial attention inbox</h3><span style={{fontSize:10,color:muted}}>In-dashboard alerts</span></div>
      <p style={{margin:'5px 0 10px',color:muted,fontSize:11}}>Highlights deadlines and review work that may need attention. These are dashboard alerts, not email or push notifications.</p>
      {alerts.length===0?<p style={{color:muted,fontSize:12}}>No overdue deadlines or pending review alerts at this time.</p>:alerts.map((a,i)=><div key={a.title+a.detail+i} style={{borderLeft:'3px solid '+a.tone,padding:'8px 10px',margin:'7px 0',background:a.tone+'0d'}}><b style={{fontSize:11,color:a.tone}}>{a.title}</b><div style={{fontSize:11,color:text,marginTop:3}}>{a.detail}</div><div style={{fontSize:10,color:muted,marginTop:2}}>{dateLabel(a.date)}</div></div>)}
    </section>

    {showHistory && <section style={panel}>
      <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap',marginBottom:8}}><h3 style={{margin:0,color:text,fontSize:15}}>📜 Editorial activity & accountability</h3><button onClick={()=>void loadEvents()} style={button}>↻ Refresh history</button></div>
      <p style={{margin:'0 0 10px',color:muted,fontSize:11}}>Latest recorded assignment, submission, review and workflow actions.</p>
      {eventsError&&<p role="alert" style={{color:'#dc2626',fontSize:11}}>{eventsError}</p>}
      {eventsLoading?<p style={{color:muted,fontSize:12}}>Loading workflow history…</p>:events.length===0?<p style={{color:muted,fontSize:12}}>No workflow events have been recorded yet.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:620,fontSize:11}}><thead><tr>{['Date','Article','Action','By','Notes'].map(x=><th key={x} style={th}>{x}</th>)}</tr></thead><tbody>{events.map(ev=><tr key={ev.id} style={{color:text}}><td style={{padding:8,borderBottom:'1px solid '+border,whiteSpace:'nowrap'}}>{dateLabel(ev.created_at)}</td><td style={{padding:8,borderBottom:'1px solid '+border}}>{posts.find(p=>p.id===ev.post_id)?.title||'Article record'}</td><td style={{padding:8,borderBottom:'1px solid '+border}}>{ev.action.replace(/_/g,' ')}</td><td style={{padding:8,borderBottom:'1px solid '+border}}>{ev.actor_email||'System / unknown'}</td><td style={{padding:8,borderBottom:'1px solid '+border}}>{ev.notes||'—'}</td></tr>)}</tbody></table></div>}
    </section>}
  </div>;
}
