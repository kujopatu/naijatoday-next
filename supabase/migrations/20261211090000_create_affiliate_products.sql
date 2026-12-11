create table if not exists public.affiliate_products (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 160),
  description text not null default '' check (char_length(description) <= 500),
  image_url text,
  affiliate_url text not null check (affiliate_url ~* '^https?://'),
  merchant text not null default 'Jumia' check (char_length(merchant) <= 80),
  category text not null default 'General' check (char_length(category) <= 60),
  button_text text not null default 'View offer' check (char_length(button_text) between 2 and 32),
  featured boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists affiliate_products_public_order_idx
  on public.affiliate_products (active, featured desc, sort_order asc, created_at desc);

alter table public.affiliate_products enable row level security;

drop policy if exists "Public can read active affiliate products" on public.affiliate_products;
create policy "Public can read active affiliate products"
  on public.affiliate_products for select
  to anon, authenticated
  using (active = true or (select public.is_admin()));

drop policy if exists "Admins manage affiliate products" on public.affiliate_products;
create policy "Admins manage affiliate products"
  on public.affiliate_products for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.affiliate_products from public;
grant select on public.affiliate_products to anon, authenticated;
grant insert, update, delete on public.affiliate_products to authenticated;
