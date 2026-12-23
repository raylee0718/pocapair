-- ============================================================================
-- PocaPair v2 增量更新腳本（貼進 Supabase SQL Editor -> Run 即可）
-- 1. 手續費改為買賣雙方各收 1.5%（最低 NT$ 10）
-- 2. 現有小卡團體名與成員名統一轉為英文大寫
-- 3. 新增「上架新小卡」原子函數 create_card_listing_rpc
-- ============================================================================

-- 1. 更新手續費公式為 1.5%（最低 NT$ 10）
create or replace function public.calc_platform_fee(gross_amount integer)
returns integer
language plpgsql
immutable
as $$
begin
  if gross_amount <= 0 then
    return 0;
  end if;
  return greatest(10, round(gross_amount * 0.015)::integer);
end;
$$;

-- 2. 既有小卡團體名稱與成員名稱統一轉為英文大寫
update public.cards
set group_name = upper(trim(group_name)),
    member = upper(trim(member));

-- 3. 新增「上架新小卡並掛出首筆賣單」RPC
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
  p_palette jsonb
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
    return jsonb_build_object('ok', false, 'error', '請完整填寫團體、成員、小卡名稱與 SKU');
  end if;

  if v_group !~ '^[A-Z0-9 _&.-]+$' or v_member !~ '^[A-Z0-9 ._-]+$' then
    return jsonb_build_object('ok', false, 'error', '團體名稱與成員名稱請統一使用英文大寫');
  end if;

  if p_ask_price is null or p_ask_price <= 0 or p_quantity is null or p_quantity <= 0 then
    return jsonb_build_object('ok', false, 'error', '請輸入有效的掛賣價格與張數');
  end if;

  if exists (select 1 from public.cards where sku = v_sku) then
    return jsonb_build_object('ok', false, 'error', '此 SKU 編號已存在，請更換編號');
  end if;

  v_other_price := case
    when p_tier = 'S' then greatest(50, round(p_ask_price * 0.78 / 10.0)::integer * 10)
    else round(p_ask_price * 1.25 / 10.0)::integer * 10
  end;

  -- 建立小卡主檔
  insert into public.cards (sku, name, group_name, member, album, channel, release_year, rarity_label, palette)
  values (
    v_sku,
    trim(p_name),
    v_group,
    v_member,
    coalesce(nullif(trim(p_album), ''), 'OFFICIAL'),
    p_channel,
    to_char(now(), 'YYYY'),
    '新上架',
    p_palette
  );

  -- 建立 S / A 兩個獨立撮合池
  insert into public.card_pools (sku, tier, last_price, prev_close_24h, volume_24h)
  values
    (v_sku, p_tier, p_ask_price, p_ask_price, 0),
    (v_sku, v_other_tier, v_other_price, v_other_price, 0);

  -- 幫上架者建立鎖定中的庫存並掛入首筆真實賣單
  insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
  values (v_user_id, v_sku, p_tier, 0, p_quantity, p_ask_price)
  on conflict (user_id, sku, tier) do update
  set locked = public.inventory.locked + p_quantity;

  insert into public.orders (user_id, sku, tier, side, order_type, price, quantity, remaining_qty, frozen_funds, is_market_maker, status)
  values (v_user_id, v_sku, p_tier, 'SELL', 'LIMIT', p_ask_price, p_quantity, p_quantity, 0, false, 'OPEN');

  return jsonb_build_object('ok', true, 'sku', v_sku);
end;
$$;
