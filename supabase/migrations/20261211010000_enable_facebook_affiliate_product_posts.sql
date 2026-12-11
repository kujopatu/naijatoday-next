-- Extend the private Facebook queue to support manually shared affiliate products.
-- Editorial content remains unique; products can be promoted again in future campaigns.

alter table public.facebook_publish_queue
  drop constraint if exists facebook_publish_queue_content_type_check;

alter table public.facebook_publish_queue
  add constraint facebook_publish_queue_content_type_check
  check (content_type in ('article', 'forum_thread', 'affiliate_product'));

alter table public.facebook_publish_queue
  drop constraint if exists facebook_publish_queue_content_type_content_id_key;

create unique index if not exists facebook_publish_queue_editorial_content_unique
  on public.facebook_publish_queue(content_type, content_id)
  where content_type in ('article', 'forum_thread');

create index if not exists facebook_publish_queue_affiliate_lookup_idx
  on public.facebook_publish_queue(content_id, created_at desc)
  where content_type = 'affiliate_product';
