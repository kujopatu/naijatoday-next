-- Queue newly published articles and newly approved forum threads for Facebook.
-- The queue is private to server-side service-role code; it is not exposed to browser roles.

create table if not exists public.facebook_publish_queue (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('article', 'forum_thread')),
  content_id text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'published', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz,
  facebook_post_id text,
  last_error text,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (content_type, content_id)
);

alter table public.facebook_publish_queue enable row level security;
revoke all on public.facebook_publish_queue from anon, authenticated;
grant all on public.facebook_publish_queue to service_role;

create index if not exists facebook_publish_queue_pending_idx
  on public.facebook_publish_queue(status, created_at asc)
  where status = 'pending';

create or replace function public.enqueue_facebook_article()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    if new.published is true then
      insert into public.facebook_publish_queue (content_type, content_id)
      values ('article', new.id::text)
      on conflict (content_type, content_id) do nothing;
    end if;
  elsif new.published is true and old.published is distinct from true then
    insert into public.facebook_publish_queue (content_type, content_id)
    values ('article', new.id::text)
    on conflict (content_type, content_id) do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.enqueue_facebook_forum_thread()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'approved' and old.status = 'pending' then
    insert into public.facebook_publish_queue (content_type, content_id)
    values ('forum_thread', new.id::text)
    on conflict (content_type, content_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_enqueue_facebook_publish on public.posts;
create trigger posts_enqueue_facebook_publish
after insert or update of published on public.posts
for each row execute function public.enqueue_facebook_article();

drop trigger if exists forum_threads_enqueue_facebook_publish on public.forum_threads;
create trigger forum_threads_enqueue_facebook_publish
after update of status on public.forum_threads
for each row execute function public.enqueue_facebook_forum_thread();

revoke all on function public.enqueue_facebook_article() from public, anon, authenticated;
revoke all on function public.enqueue_facebook_forum_thread() from public, anon, authenticated;
