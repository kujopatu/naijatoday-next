-- Immediately notify the Netlify Facebook publisher when a queue item becomes pending.
-- The shared webhook secret is stored in Supabase Vault, never in this migration.

create or replace function public.notify_facebook_queue_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  webhook_secret text;
begin
  if new.status <> 'pending' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'pending' then
    return new;
  end if;

  select ds.decrypted_secret
    into webhook_secret
    from vault.decrypted_secrets as ds
   where ds.name = 'facebook_queue_webhook_secret'
   limit 1;

  -- Safe fallback: until the Vault secret is configured, the scheduled worker
  -- continues to process the queue as before.
  if webhook_secret is null or btrim(webhook_secret) = '' then
    return new;
  end if;

  perform net.http_post(
    url := 'https://naijatodayblog.com.ng/.netlify/functions/publish-facebook-queue-now',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || webhook_secret
    ),
    timeout_milliseconds := 5000
  );

  return new;
exception
  when others then
    raise warning 'Could not notify the immediate Facebook publisher for queue item %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists facebook_queue_notify_publisher on public.facebook_publish_queue;

create trigger facebook_queue_notify_publisher
after insert or update of status on public.facebook_publish_queue
for each row
execute function public.notify_facebook_queue_publish();

revoke all on function public.notify_facebook_queue_publish() from public, anon, authenticated;
