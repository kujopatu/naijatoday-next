create or replace function public.sync_ai_newsroom_item_publication_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  linked_post_is_published boolean;
begin
  if tg_table_name = 'posts' then
    if new.published is true then
      update public.ai_newsroom_items
      set status = 'published',
          updated_at = now()
      where post_id = new.id
        and status is distinct from 'published';
    end if;
    return new;
  end if;

  if tg_table_name = 'ai_newsroom_items' then
    if new.post_id is not null then
      select p.published into linked_post_is_published
      from public.posts p
      where p.id = new.post_id;

      if linked_post_is_published is true and new.status is distinct from 'published' then
        update public.ai_newsroom_items
        set status = 'published',
            updated_at = now()
        where id = new.id
          and status is distinct from 'published';
      end if;
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists posts_sync_ai_newsroom_publication on public.posts;
create trigger posts_sync_ai_newsroom_publication
after insert or update of published on public.posts
for each row
execute function public.sync_ai_newsroom_item_publication_status();

drop trigger if exists ai_newsroom_sync_post_publication on public.ai_newsroom_items;
create trigger ai_newsroom_sync_post_publication
after insert or update of post_id on public.ai_newsroom_items
for each row
execute function public.sync_ai_newsroom_item_publication_status();

update public.ai_newsroom_items n
set status = 'published',
    updated_at = now()
from public.posts p
where p.id = n.post_id
  and p.published is true
  and n.status is distinct from 'published';
