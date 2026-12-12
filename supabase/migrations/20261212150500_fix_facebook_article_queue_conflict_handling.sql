-- Fix article enqueue conflict handling.
-- The editorial queue uses a partial unique index for article/forum items.
-- A targetless ON CONFLICT safely handles that index and keeps the enqueue
-- trigger from silently swallowing a conflict-inference error.

create or replace function public.enqueue_facebook_article()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
begin
  begin
    if tg_op = 'INSERT' then
      if new.published is true then
        insert into public.facebook_publish_queue (content_type, content_id)
        values ('article', new.id::text)
        on conflict do nothing;
      end if;
    elsif new.published is true and old.published is distinct from true then
      insert into public.facebook_publish_queue (content_type, content_id)
      values ('article', new.id::text)
      on conflict do nothing;
    end if;
  exception when others then
    raise warning 'Facebook article enqueue failed for post %; article publication will continue: %', new.id, sqlerrm;
  end;
  return new;
end;
$function$;

-- Backfill recently published articles that were missed by the old trigger.
insert into public.facebook_publish_queue (content_type, content_id)
select 'article', p.id::text
from public.posts p
where p.published is true
  and p.published_at >= now() - interval '48 hours'
on conflict do nothing;
