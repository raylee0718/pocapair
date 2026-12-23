-- ============================================================================
-- PocaPair v5 升級腳本（整合 v4 + v5，貼進 Supabase SQL Editor -> Run）
-- 1. 新增 cards.description、shipping_method、images (多圖陣列) 欄位
-- 2. 更新 create_card_listing_rpc 支援多圖 + 賣家敘述 + 運送方式
-- 3. 新增 card_comments 商品問答留言表（含 RLS 與 Realtime 多人即時同步）
-- ============================================================================

alter table public.cards
  add column if not exists description text,
  add column if not exists shipping_method text default '7-11 賣貨便（NT$ 38）',
  add column if not exists images jsonb default '[]'::jsonb;

drop function if exists public.create_card_listing_rpc(text, text, text, text, text, text, text, integer, integer, jsonb, text);
drop function if exists public.create_card_listing_rpc(text, text, text, text, text, text, text, integer, integer, jsonb, text, text, text);

create or replace function public.create_card_listing_rpc(
  p_sku text,
  p_group text,
  p_member text,
  p_name text,
  p_album text,
  p_channel text,
  p_tier text,
  p_ask_price integer,
  p_quantity integer,
  p_palette jsonb,
  p_image_url text default null,
  p_images jsonb default '[]'::jsonb,
  p_description text default null,
  p_shipping_method text default '7-11 賣貨便（NT$ 38）'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_sku text := upper(trim(p_sku));
  v_group text := upper(trim(p_group));
  v_member text := upper(trim(p_member));
  v_other_tier text := case when p_tier = 'S' then 'A' else 'S' end;
  v_other_price integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入帳號才能上架小卡');
  end if;

  if v_sku = '' or v_group = '' or v_member = '' or trim(p_name) = '' then
    return jsonb_build_object('ok', false, 'error', '請完整填寫團體、藝人與小卡名稱');
  end if;

  if v_group !~ '^[A-Z0-9 _&.-]+$' or v_member !~ '^[A-Z0-9 ._-]+$' then
    return jsonb_build_object('ok', false, 'error', '團體名稱與藝人名稱請統一使用英文大寫');
  end if;

  if p_ask_price is null or p_ask_price <= 0 or p_quantity is null or p_quantity <= 0 then
    return jsonb_build_object('ok', false, 'error', '請輸入有效的掛賣價格與張數');
  end if;

  v_other_price := case
    when p_tier = 'S' then greatest(50, round(p_ask_price * 0.78 / 10.0)::integer * 10)
    else round(p_ask_price * 1.25 / 10.0)::integer * 10
  end;

  insert into public.cards (
    sku, name, group_name, member, album, channel, release_year, rarity_label,
    palette, image_url, images, description, shipping_method
  )
  values (
    v_sku,
    trim(p_name),
    v_group,
    v_member,
    coalesce(nullif(trim(p_album), ''), 'OFFICIAL'),
    p_channel,
    to_char(now(), 'YYYY'),
    '新上架',
    p_palette,
    p_image_url,
    coalesce(p_images, '[]'::jsonb),
    p_description,
    coalesce(nullif(trim(p_shipping_method), ''), '7-11 賣貨便（NT$ 38）')
  );

  insert into public.card_pools (sku, tier, last_price, prev_close_24h, volume_24h)
  values
    (v_sku, p_tier, p_ask_price, p_ask_price, 0),
    (v_sku, v_other_tier, v_other_price, v_other_price, 0);

  insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
  values (v_user_id, v_sku, p_tier, 0, p_quantity, p_ask_price)
  on conflict (user_id, sku, tier) do update
  set locked = public.inventory.locked + p_quantity;

  insert into public.orders (user_id, sku, tier, side, order_type, price, quantity, remaining_qty, frozen_funds, is_market_maker, status)
  values (v_user_id, v_sku, p_tier, 'SELL', 'LIMIT', p_ask_price, p_quantity, p_quantity, 0, false, 'OPEN');

  return jsonb_build_object('ok', true, 'sku', v_sku);
end;
$$;

-- 商品問答留言表
create table if not exists public.card_comments (
  id uuid primary key default gen_random_uuid(),
  sku text not null references public.cards(sku) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null default '收藏家',
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_card_comments_sku_time
  on public.card_comments (sku, created_at asc);

alter table public.card_comments enable row level security;

drop policy if exists "Public read card_comments" on public.card_comments;
create policy "Public read card_comments"
  on public.card_comments for select using (true);

drop policy if exists "Auth insert card_comments" on public.card_comments;
create policy "Auth insert card_comments"
  on public.card_comments for insert with check (auth.uid() = user_id);

drop policy if exists "Own delete card_comments" on public.card_comments;
create policy "Own delete card_comments"
  on public.card_comments for delete using (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'card_comments'
  ) then
    alter publication supabase_realtime add table public.card_comments;
  end if;
end $$;
