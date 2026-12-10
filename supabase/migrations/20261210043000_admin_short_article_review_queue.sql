create or replace function public.admin_short_article_review_queue(p_limit integer default 50)
returns table (
  id uuid,
  title text,
  category text,
  word_count integer,
  published_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    p.id,
    p.title,
    p.category,
    case
      when btrim(regexp_replace(coalesce(p.content, ''), '<[^>]+>', ' ', 'g')) = '' then 0
      else cardinality(
        regexp_split_to_array(
          btrim(regexp_replace(coalesce(p.content, ''), '<[^>]+>', ' ', 'g')),
          E'\\s+'
        )
      )
    end::integer as word_count,
    p.published_at
  from public.posts as p
  where p.published = true
    and ((select public.is_editor()) or (select public.is_moderator()))
    and case
      when btrim(regexp_replace(coalesce(p.content, ''), '<[^>]+>', ' ', 'g')) = '' then 0
      else cardinality(
        regexp_split_to_array(
          btrim(regexp_replace(coalesce(p.content, ''), '<[^>]+>', ' ', 'g')),
          E'\\s+'
        )
      )
    end < 600
  order by coalesce(p.published_at, p.created_at) desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;

revoke all on function public.admin_short_article_review_queue(integer) from public, anon;
grant execute on function public.admin_short_article_review_queue(integer) to authenticated;
