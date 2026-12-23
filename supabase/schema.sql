-- ============================================================================
-- PocaPair — Supabase PostgreSQL Schema + Atomic Matching Engine (FOR UPDATE)
-- 請將整份腳本貼入 Supabase Dashboard -> SQL Editor -> Run 一次即可完成建置
-- ============================================================================

-- 1. Profiles (使用者錢包與暱稱)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nickname text not null default '收藏家',
  available_twd integer not null default 10000 check (available_twd >= 0),
  frozen_twd integer not null default 0 check (frozen_twd >= 0),
  created_at timestamptz not null default now()
);

-- 2. Cards (小卡主檔)
create table if not exists public.cards (
  sku text primary key,
  name text not null,
  group_name text not null,
  member text not null,
  album text not null,
  channel text not null,
  release_year text not null,
  rarity_label text not null,
  palette jsonb not null
);

-- 3. Card Pools (S 級 / A 級獨立撮合池)
create table if not exists public.card_pools (
  sku text not null references public.cards(sku) on delete cascade,
  tier text not null check (tier in ('S', 'A')),
  last_price integer not null,
  prev_close_24h integer not null,
  volume_24h integer not null default 0,
  history jsonb not null default '[]'::jsonb,
  primary key (sku, tier)
);

-- 4. Orders (共用委託簿：多人同時競價的真實五檔)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  sku text not null,
  tier text not null check (tier in ('S', 'A')),
  side text not null check (side in ('BUY', 'SELL')),
  order_type text not null check (order_type in ('LIMIT', 'MARKET')),
  price integer not null check (price > 0),
  quantity integer not null check (quantity > 0),
  remaining_qty integer not null check (remaining_qty >= 0),
  frozen_funds integer not null default 0 check (frozen_funds >= 0),
  is_market_maker boolean not null default false,
  status text not null default 'OPEN' check (status in ('OPEN', 'FILLED', 'CANCELLED')),
  created_at timestamptz not null default now(),
  foreign key (sku, tier) references public.card_pools(sku, tier) on delete cascade
);

create index if not exists idx_orders_book_match
  on public.orders (sku, tier, side, status, price, created_at);

-- 5. Trades (全市場逐筆成交紀錄 + 個人成交損益)
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  sku text not null,
  tier text not null check (tier in ('S', 'A')),
  price integer not null,
  quantity integer not null,
  taker_side text not null check (taker_side in ('BUY', 'SELL')),
  buyer_id uuid references auth.users(id) on delete set null,
  seller_id uuid references auth.users(id) on delete set null,
  taker_fee integer not null default 0,
  realized_pnl integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_trades_sku_tier_time
  on public.trades (sku, tier, created_at desc);

-- 6. Inventory (電子卡冊持倉)
create table if not exists public.inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null references public.cards(sku) on delete cascade,
  tier text not null check (tier in ('S', 'A')),
  available integer not null default 0 check (available >= 0),
  locked integer not null default 0 check (locked >= 0),
  avg_cost integer not null default 0,
  primary key (user_id, sku, tier)
);

-- 7. Shipments (7-11 賣貨便寄件申請)
create table if not exists public.shipments (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null references public.cards(sku) on delete cascade,
  tier text not null check (tier in ('S', 'A')),
  quantity integer not null check (quantity > 0),
  store_name text not null,
  recipient_name text not null,
  phone text not null,
  shipping_fee integer not null default 38,
  status text not null default '待出貨',
  created_at timestamptz not null default now()
);

-- 8. Watchlist (自選清單)
create table if not exists public.watchlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null references public.cards(sku) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, sku)
);

-- 9. Price Alerts (到價提醒)
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null references public.cards(sku) on delete cascade,
  tier text not null check (tier in ('S', 'A')),
  condition text not null check (condition in ('ABOVE', 'BELOW')),
  target_price integer not null check (target_price > 0),
  triggered boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Auto-create Profile + Starter Cards on New User Signup
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, nickname, available_twd, frozen_twd)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'nickname', split_part(coalesce(new.email, 'user'), '@', 1)),
    10000,
    0
  )
  on conflict (id) do nothing;

  -- 贈送 2 張初始測試小卡方便立即體驗賣出功能
  insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
  values
    (new.id, 'NJ-HRN-AL23', 'S', 2, 0, 590),
    (new.id, 'AES-WNT-AL24', 'A', 1, 0, 420)
  on conflict (user_id, sku, tier) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- Helper: 3% Platform Fee (min NT$ 10)
-- ============================================================================
create or replace function public.calc_platform_fee(gross_amount integer)
returns integer
language plpgsql
immutable
as $$
begin
  if gross_amount <= 0 then
    return 0;
  end if;
  return greatest(10, round(gross_amount * 0.03)::integer);
end;
$$;

-- ============================================================================
-- ATOMIC MATCHING ENGINE RPC (SELECT ... FOR UPDATE 防止多人超賣與併發競態)
-- ============================================================================
create or replace function public.place_order_rpc(
  p_sku text,
  p_tier text,
  p_side text,
  p_order_type text,
  p_price integer,
  p_quantity integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_pool public.card_pools%rowtype;
  v_profile public.profiles%rowtype;
  v_inv public.inventory%rowtype;
  v_maker public.orders%rowtype;
  v_remaining integer := p_quantity;
  v_filled_qty integer := 0;
  v_filled_gross integer := 0;
  v_last_fill_price integer;
  v_fill_qty integer;
  v_fill_amount integer;
  v_maker_fee integer;
  v_maker_release integer;
  v_maker_actual_cost integer;
  v_taker_fee integer := 0;
  v_avg_fill_price integer := 0;
  v_resting_qty integer := 0;
  v_frozen_funds integer := 0;
  v_pre_sell_cost integer := 0;
  v_realized_pnl integer := null;
  v_sim_rem integer := p_quantity;
  v_sim_gross integer := 0;
  v_sim_req integer := 0;
  v_order_id uuid;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入帳號');
  end if;

  if p_quantity is null or p_quantity <= 0 then
    return jsonb_build_object('ok', false, 'error', '張數必須大於 0');
  end if;

  if p_order_type = 'LIMIT' and (p_price is null or p_price <= 0) then
    return jsonb_build_object('ok', false, 'error', '限價單必須輸入有效價格');
  end if;

  -- 1. 鎖定該商品撮合池（關鍵！確保同時 100 人搶同一張卡時嚴格排隊、絕不超賣）
  select * into v_pool
  from public.card_pools
  where sku = p_sku and tier = p_tier
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '找不到指定的小卡撮合池');
  end if;

  v_last_fill_price := v_pool.last_price;

  -- 2. 鎖定下單者錢包
  select * into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    insert into public.profiles (id, email, nickname)
    values (v_user_id, '', '收藏家')
    returning * into v_profile;
  end if;

  -- 3. 賣單檢查可用庫存
  if p_side = 'SELL' then
    select * into v_inv
    from public.inventory
    where user_id = v_user_id and sku = p_sku and tier = p_tier
    for update;

    if not found or v_inv.available < p_quantity then
      return jsonb_build_object(
        'ok', false,
        'error', format('電子卡冊可用張數不足（現有 %s 張，欲賣出 %s 張）', coalesce(v_inv.available, 0), p_quantity)
      );
    end if;
    v_pre_sell_cost := coalesce(v_inv.avg_cost, 0);
  end if;

  -- 4. 買單先試算所需總資金（含 3% 手續費）
  if p_side = 'BUY' then
    for v_maker in
      select * from public.orders
      where sku = p_sku and tier = p_tier and side = 'SELL' and status = 'OPEN' and remaining_qty > 0
        and (p_order_type = 'MARKET' or p_price >= price)
      order by price asc, created_at asc
    loop
      exit when v_sim_rem <= 0;
      v_fill_qty := least(v_sim_rem, v_maker.remaining_qty);
      v_sim_gross := v_sim_gross + (v_fill_qty * v_maker.price);
      v_sim_rem := v_sim_rem - v_fill_qty;
    end loop;

    if p_order_type = 'MARKET' and v_sim_gross = 0 then
      return jsonb_build_object('ok', false, 'error', '目前賣方五檔無掛單，無法市價買進');
    end if;

    v_sim_req := v_sim_gross + public.calc_platform_fee(v_sim_gross);
    if p_order_type = 'LIMIT' and v_sim_rem > 0 then
      v_sim_req := v_sim_req + (v_sim_rem * p_price) + public.calc_platform_fee(v_sim_rem * p_price);
    end if;

    if v_profile.available_twd < v_sim_req then
      return jsonb_build_object(
        'ok', false,
        'error', format('可用餘額不足！本次預估需 NT$ %s，目前餘額 NT$ %s', v_sim_req, v_profile.available_twd)
      );
    end if;
  else
    if p_order_type = 'MARKET' and not exists (
      select 1 from public.orders
      where sku = p_sku and tier = p_tier and side = 'BUY' and status = 'OPEN' and remaining_qty > 0
    ) then
      return jsonb_build_object('ok', false, 'error', '目前買方五檔無掛單，無法市價賣出');
    end if;
  end if;

  -- 5. 正式執行「價格優先、時間優先」撮合迴圈
  if p_side = 'BUY' then
    for v_maker in
      select * from public.orders
      where sku = p_sku and tier = p_tier and side = 'SELL' and status = 'OPEN' and remaining_qty > 0
        and (p_order_type = 'MARKET' or p_price >= price)
      order by price asc, created_at asc
      for update
    loop
      exit when v_remaining <= 0;
      v_fill_qty := least(v_remaining, v_maker.remaining_qty);
      v_fill_amount := v_fill_qty * v_maker.price;

      -- 更新賣方掛單
      update public.orders
      set remaining_qty = remaining_qty - v_fill_qty,
          status = case when remaining_qty - v_fill_qty = 0 then 'FILLED' else 'OPEN' end
      where id = v_maker.id;

      -- 若賣方為真實會員：扣除其鎖定庫存並入帳（扣 3% 手續費）
      if v_maker.user_id is not null then
        v_maker_fee := public.calc_platform_fee(v_fill_amount);
        update public.profiles
        set available_twd = available_twd + greatest(0, v_fill_amount - v_maker_fee)
        where id = v_maker.user_id;

        update public.inventory
        set locked = greatest(0, locked - v_fill_qty)
        where user_id = v_maker.user_id and sku = p_sku and tier = p_tier;

        delete from public.inventory
        where user_id = v_maker.user_id and sku = p_sku and tier = p_tier
          and available = 0 and locked = 0;
      end if;

      -- 寫入逐筆成交明細
      insert into public.trades (sku, tier, price, quantity, taker_side, buyer_id, seller_id, taker_fee)
      values (p_sku, p_tier, v_maker.price, v_fill_qty, 'BUY', v_user_id, v_maker.user_id, public.calc_platform_fee(v_fill_amount));

      v_remaining := v_remaining - v_fill_qty;
      v_filled_qty := v_filled_qty + v_fill_qty;
      v_filled_gross := v_filled_gross + v_fill_amount;
      v_last_fill_price := v_maker.price;
    end loop;
  else
    -- SELL matching against highest BUY orders
    for v_maker in
      select * from public.orders
      where sku = p_sku and tier = p_tier and side = 'BUY' and status = 'OPEN' and remaining_qty > 0
        and (p_order_type = 'MARKET' or p_price <= price)
      order by price desc, created_at asc
      for update
    loop
      exit when v_remaining <= 0;
      v_fill_qty := least(v_remaining, v_maker.remaining_qty);
      v_fill_amount := v_fill_qty * v_maker.price;

      if v_maker.user_id is not null then
        v_maker_release := round(v_maker.frozen_funds * (v_fill_qty::numeric / v_maker.remaining_qty::numeric))::integer;
        v_maker_actual_cost := v_fill_amount + public.calc_platform_fee(v_fill_amount);

        update public.orders
        set remaining_qty = remaining_qty - v_fill_qty,
            frozen_funds = greatest(0, frozen_funds - v_maker_release),
            status = case when remaining_qty - v_fill_qty = 0 then 'FILLED' else 'OPEN' end
        where id = v_maker.id;

        update public.profiles
        set frozen_twd = greatest(0, frozen_twd - v_maker_release),
            available_twd = available_twd + greatest(0, v_maker_release - v_maker_actual_cost)
        where id = v_maker.user_id;

        -- 買方獲得卡片！
        insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
        values (v_maker.user_id, p_sku, p_tier, v_fill_qty, 0, v_maker.price)
        on conflict (user_id, sku, tier) do update
        set avg_cost = round(((public.inventory.avg_cost * (public.inventory.available + public.inventory.locked)) + (excluded.avg_cost * v_fill_qty))::numeric / greatest(1, public.inventory.available + public.inventory.locked + v_fill_qty))::integer,
            available = public.inventory.available + v_fill_qty;
      else
        update public.orders
        set remaining_qty = remaining_qty - v_fill_qty,
            status = case when remaining_qty - v_fill_qty = 0 then 'FILLED' else 'OPEN' end
        where id = v_maker.id;
      end if;

      v_realized_pnl := greatest(0, v_fill_amount - public.calc_platform_fee(v_fill_amount)) - (v_pre_sell_cost * v_fill_qty);

      insert into public.trades (sku, tier, price, quantity, taker_side, buyer_id, seller_id, taker_fee, realized_pnl)
      values (p_sku, p_tier, v_maker.price, v_fill_qty, 'SELL', v_maker.user_id, v_user_id, public.calc_platform_fee(v_fill_amount), v_realized_pnl);

      v_remaining := v_remaining - v_fill_qty;
      v_filled_qty := v_filled_qty + v_fill_qty;
      v_filled_gross := v_filled_gross + v_fill_amount;
      v_last_fill_price := v_maker.price;
    end loop;
  end if;

  -- 6. 結算下單者（Taker）成交部分
  v_taker_fee := public.calc_platform_fee(v_filled_gross);
  if v_filled_qty > 0 then
    v_avg_fill_price := round(v_filled_gross::numeric / v_filled_qty::numeric)::integer;

    if p_side = 'BUY' then
      update public.profiles
      set available_twd = greatest(0, available_twd - (v_filled_gross + v_taker_fee))
      where id = v_user_id;

      insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
      values (v_user_id, p_sku, p_tier, v_filled_qty, 0, v_avg_fill_price)
      on conflict (user_id, sku, tier) do update
      set avg_cost = round(((public.inventory.avg_cost * (public.inventory.available + public.inventory.locked)) + (v_avg_fill_price * v_filled_qty))::numeric / greatest(1, public.inventory.available + public.inventory.locked + v_filled_qty))::integer,
          available = public.inventory.available + v_filled_qty;
    else
      update public.profiles
      set available_twd = available_twd + greatest(0, v_filled_gross - v_taker_fee)
      where id = v_user_id;

      update public.inventory
      set available = greatest(0, available - v_filled_qty)
      where user_id = v_user_id and sku = p_sku and tier = p_tier;

      delete from public.inventory
      where user_id = v_user_id and sku = p_sku and tier = p_tier
        and available = 0 and locked = 0;
    end if;

    -- 更新撮合池最新價與 24H 成交量
    update public.card_pools
    set last_price = v_last_fill_price,
        volume_24h = volume_24h + v_filled_qty
    where sku = p_sku and tier = p_tier;

    -- 檢查並標記已觸發的到價提醒
    update public.price_alerts
    set triggered = true
    where sku = p_sku and tier = p_tier and triggered = false
      and ((condition = 'BELOW' and v_last_fill_price <= target_price)
        or (condition = 'ABOVE' and v_last_fill_price >= target_price));
  end if;

  -- 7. 若為限價單且尚有未成交餘量，掛入共用五檔並凍結資金/卡片
  if v_remaining > 0 and p_order_type = 'LIMIT' then
    v_resting_qty := v_remaining;

    if p_side = 'BUY' then
      v_frozen_funds := (v_resting_qty * p_price) + public.calc_platform_fee(v_resting_qty * p_price);
      update public.profiles
      set available_twd = greatest(0, available_twd - v_frozen_funds),
          frozen_twd = frozen_twd + v_frozen_funds
      where id = v_user_id;

      insert into public.orders (user_id, sku, tier, side, order_type, price, quantity, remaining_qty, frozen_funds, is_market_maker, status)
      values (v_user_id, p_sku, p_tier, 'BUY', 'LIMIT', p_price, p_quantity, v_resting_qty, v_frozen_funds, false, 'OPEN')
      returning id into v_order_id;
    else
      update public.inventory
      set available = greatest(0, available - v_resting_qty),
          locked = locked + v_resting_qty
      where user_id = v_user_id and sku = p_sku and tier = p_tier;

      insert into public.orders (user_id, sku, tier, side, order_type, price, quantity, remaining_qty, frozen_funds, is_market_maker, status)
      values (v_user_id, p_sku, p_tier, 'SELL', 'LIMIT', p_price, p_quantity, v_resting_qty, 0, false, 'OPEN')
      returning id into v_order_id;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'orderId', coalesce(v_order_id::text, ''),
    'filledQty', v_filled_qty,
    'restingQty', v_resting_qty,
    'avgFillPrice', v_avg_fill_price,
    'filledFee', v_taker_fee,
    'frozenFunds', v_frozen_funds
  );
end;
$$;

-- ============================================================================
-- CANCEL ORDER RPC
-- ============================================================================
create or replace function public.cancel_order_rpc(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_ord public.orders%rowtype;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入');
  end if;

  select * into v_ord
  from public.orders
  where id = p_order_id and user_id = v_user_id and status = 'OPEN'
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '找不到該筆委託單或已全數成交');
  end if;

  update public.orders
  set status = 'CANCELLED', remaining_qty = 0, frozen_funds = 0
  where id = p_order_id;

  if v_ord.side = 'BUY' then
    update public.profiles
    set frozen_twd = greatest(0, frozen_twd - v_ord.frozen_funds),
        available_twd = available_twd + v_ord.frozen_funds
    where id = v_user_id;
  else
    update public.inventory
    set locked = greatest(0, locked - v_ord.remaining_qty),
        available = available + v_ord.remaining_qty
    where user_id = v_user_id and sku = v_ord.sku and tier = v_ord.tier;
  end if;

  return jsonb_build_object(
    'ok', true,
    'side', v_ord.side,
    'sku', v_ord.sku,
    'tier', v_ord.tier,
    'refundFunds', v_ord.frozen_funds,
    'releasedQty', v_ord.remaining_qty
  );
end;
$$;

-- ============================================================================
-- SIMULATE DEPOSIT CARD / WALLET / SHIPMENT RPCs
-- ============================================================================
create or replace function public.simulate_deposit_card_rpc(p_sku text, p_tier text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_ref_price integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入');
  end if;

  select last_price into v_ref_price
  from public.card_pools
  where sku = p_sku and tier = p_tier;

  if v_ref_price is null then
    return jsonb_build_object('ok', false, 'error', '找不到小卡');
  end if;

  insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
  values (v_user_id, p_sku, p_tier, 1, 0, v_ref_price)
  on conflict (user_id, sku, tier) do update
  set available = public.inventory.available + 1;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.wallet_transfer_rpc(p_mode text, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_avail integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入');
  end if;
  if p_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', '金額必須大於 0');
  end if;

  select available_twd into v_avail from public.profiles where id = v_user_id for update;

  if p_mode = 'deposit' then
    update public.profiles set available_twd = available_twd + p_amount where id = v_user_id;
  elsif p_mode = 'withdraw' then
    if coalesce(v_avail, 0) < p_amount then
      return jsonb_build_object('ok', false, 'error', '提領金額超過可用餘額');
    end if;
    update public.profiles set available_twd = available_twd - p_amount where id = v_user_id;
  else
    return jsonb_build_object('ok', false, 'error', '無效的操作類型');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.request_shipment_rpc(
  p_sku text,
  p_tier text,
  p_quantity integer,
  p_store_name text,
  p_recipient_name text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_avail_cash integer;
  v_avail_cards integer;
  v_ship_id text;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', '請先登入');
  end if;

  select available_twd into v_avail_cash from public.profiles where id = v_user_id for update;
  if coalesce(v_avail_cash, 0) < 38 then
    return jsonb_build_object('ok', false, 'error', '可用餘額不足支付 NT$ 38 運費');
  end if;

  select available into v_avail_cards from public.inventory
  where user_id = v_user_id and sku = p_sku and tier = p_tier for update;

  if coalesce(v_avail_cards, 0) < p_quantity then
    return jsonb_build_object('ok', false, 'error', '可用小卡張數不足');
  end if;

  update public.profiles set available_twd = available_twd - 38 where id = v_user_id;
  update public.inventory set available = available - p_quantity
  where user_id = v_user_id and sku = p_sku and tier = p_tier;
  delete from public.inventory
  where user_id = v_user_id and sku = p_sku and tier = p_tier and available = 0 and locked = 0;

  v_ship_id := 'SHP-711-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);
  insert into public.shipments (id, user_id, sku, tier, quantity, store_name, recipient_name, phone, shipping_fee, status)
  values (v_ship_id, v_user_id, p_sku, p_tier, p_quantity, p_store_name, p_recipient_name, p_phone, 38, '待出貨');

  return jsonb_build_object('ok', true, 'shipmentId', v_ship_id);
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.card_pools enable row level security;
alter table public.orders enable row level security;
alter table public.trades enable row level security;
alter table public.inventory enable row level security;
alter table public.shipments enable row level security;
alter table public.watchlist enable row level security;
alter table public.price_alerts enable row level security;

-- Public market read policies
drop policy if exists "Public read cards" on public.cards;
create policy "Public read cards" on public.cards for select using (true);

drop policy if exists "Public read card_pools" on public.card_pools;
create policy "Public read card_pools" on public.card_pools for select using (true);

drop policy if exists "Public read open orders" on public.orders;
create policy "Public read open orders" on public.orders for select using (status = 'OPEN' or auth.uid() = user_id);

drop policy if exists "Public read trades" on public.trades;
create policy "Public read trades" on public.trades for select using (true);

-- User-scoped private policies
drop policy if exists "Own profile read" on public.profiles;
create policy "Own profile read" on public.profiles for select using (auth.uid() = id);

drop policy if exists "Own inventory read" on public.inventory;
create policy "Own inventory read" on public.inventory for select using (auth.uid() = user_id);

drop policy if exists "Own shipments read" on public.shipments;
create policy "Own shipments read" on public.shipments for select using (auth.uid() = user_id);

drop policy if exists "Own watchlist all" on public.watchlist;
create policy "Own watchlist all" on public.watchlist for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Own price_alerts all" on public.price_alerts;
create policy "Own price_alerts all" on public.price_alerts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- ENABLE SUPABASE REALTIME ON LIVE MARKET TABLES
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'card_pools'
  ) then
    alter publication supabase_realtime add table public.card_pools;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'trades'
  ) then
    alter publication supabase_realtime add table public.trades;
  end if;
end $$;

-- ============================================================================
-- SEED 10 K-POP PHOTOCARDS + INITIAL S/A POOLS + 5-LEVEL LIQUIDITY
-- ============================================================================
insert into public.cards (sku, name, group_name, member, album, channel, release_year, rarity_label, palette)
values
  ('NJ-HNI-WM24', 'Hanni 貓耳耳機特典', 'NewJeans', 'Hanni', 'Supernatural', 'Withmuu', '2024', 'SSR 熱門', '{"bgFrom":"#3b1d5e","bgVia":"#6d28d9","bgTo":"#db2777","accent":"#f472b6","badge":"WM POB"}'),
  ('NJ-HRN-AL23', 'Haerin 飛天小女警海報卡', 'NewJeans', 'Haerin', 'Get Up', '專輯卡', '2023', '人氣長青', '{"bgFrom":"#1e3a5f","bgVia":"#2563eb","bgTo":"#7c3aed","accent":"#60a5fa","badge":"ALBUM"}'),
  ('SVT-JH-FS24', '淨漢 玫瑰手持簽售特典', 'SEVENTEEN', 'Jeonghan', '17 IS RIGHT HERE', '簽售卡', '2024', '限量稀缺', '{"bgFrom":"#4c1d4b","bgVia":"#9d174d","bgTo":"#f43f5e","accent":"#fda4af","badge":"FANSIGN"}'),
  ('SVT-WW-AM24', '圓佑 眼鏡西裝通路卡', 'SEVENTEEN', 'Wonwoo', 'SPILL THE FEELS', 'Apple Music', '2024', '高流動性', '{"bgFrom":"#1e1b4b","bgVia":"#4338ca","bgTo":"#0ea5e9","accent":"#818cf8","badge":"APPLE MUSIC"}'),
  ('AES-KRN-WM24', 'Karina 賽博金屬雙馬尾', 'aespa', 'Karina', 'Armageddon', 'Withmuu', '2024', '今日焦點', '{"bgFrom":"#2e1065","bgVia":"#7e22ce","bgTo":"#ec4899","accent":"#e879f9","badge":"WM POB"}'),
  ('AES-WNT-AL24', 'Winter 墨鏡皮衣限定卡', 'aespa', 'Winter', 'Whiplash', '專輯卡', '2024', '熱門流通', '{"bgFrom":"#0f172a","bgVia":"#334155","bgTo":"#6366f1","accent":"#a5b4fc","badge":"LIMITED"}'),
  ('ZB1-ZHO-FS24', '章昊 小提琴紅絲絨簽售', 'ZEROBASEONE', 'Zhang Hao', 'CINEMA PARADISE', '簽售卡', '2024', '稀缺藏品', '{"bgFrom":"#450a0a","bgVia":"#991b1b","bgTo":"#c026d3","accent":"#f9a8d4","badge":"FANSIGN"}'),
  ('ZB1-SHB-AM24', '成韓彬 藍玫瑰手寫背卡', 'ZEROBASEONE', 'Sung Hanbin', 'You had me at HELLO', 'Apple Music', '2024', '人氣通路', '{"bgFrom":"#0c4a6e","bgVia":"#0284c7","bgTo":"#8b5cf6","accent":"#38bdf8","badge":"APPLE MUSIC"}'),
  ('IVE-WY-WM24', '張員瑛 芭蕾緞帶公主卡', 'IVE', 'Wonyoung', 'IVE SWITCH', 'Withmuu', '2024', '話題爆款', '{"bgFrom":"#500724","bgVia":"#be185d","bgTo":"#a855f7","accent":"#f472b6","badge":"WM POB"}'),
  ('LSF-CW-AL24', '金采源 閃電針織自拍卡', 'LE SSERAFIM', 'Chaewon', 'CRAZY', '專輯卡', '2024', '穩健成交', '{"bgFrom":"#1f2937","bgVia":"#4c1d95","bgTo":"#06b6d4","accent":"#67e8f9","badge":"ALBUM"}')
on conflict (sku) do nothing;

-- Seed pools & 5-level initial bids/asks if orders table is empty
do $$
declare
  rec record;
  v_tier text;
  v_base integer;
  v_prev integer;
  v_tick integer;
  v_lvl integer;
begin
  for rec in
    select * from (values
      ('NJ-HNI-WM24', 1280, 1180, 64),
      ('NJ-HRN-AL23', 620, 600, 92),
      ('SVT-JH-FS24', 2450, 2200, 38),
      ('SVT-WW-AM24', 890, 930, 78),
      ('AES-KRN-WM24', 1650, 1550, 85),
      ('AES-WNT-AL24', 540, 575, 115),
      ('ZB1-ZHO-FS24', 1950, 1870, 44),
      ('ZB1-SHB-AM24', 760, 780, 57),
      ('IVE-WY-WM24', 1420, 1300, 73),
      ('LSF-CW-AL24', 480, 490, 68)
    ) as t(sku, price_s, prev_s, vol)
  loop
    foreach v_tier in array array['S', 'A'] loop
      v_base := case when v_tier = 'S' then rec.price_s else round(rec.price_s * 0.76 / 10.0)::integer * 10 end;
      v_prev := case when v_tier = 'S' then rec.prev_s else round(rec.prev_s * 0.76 / 10.0)::integer * 10 end;
      v_tick := case when v_base >= 1500 then 50 when v_base >= 500 then 10 else 5 end;

      insert into public.card_pools (sku, tier, last_price, prev_close_24h, volume_24h)
      values (rec.sku, v_tier, v_base, v_prev, case when v_tier = 'S' then rec.vol else round(rec.vol * 0.65)::integer end)
      on conflict (sku, tier) do nothing;

      if not exists (select 1 from public.orders where sku = rec.sku and tier = v_tier and status = 'OPEN') then
        for v_lvl in 1..5 loop
          insert into public.orders (user_id, sku, tier, side, order_type, price, quantity, remaining_qty, is_market_maker, status)
          values
            (null, rec.sku, v_tier, 'SELL', 'LIMIT', v_base + (v_lvl * v_tick), 1 + (v_lvl % 4), 1 + (v_lvl % 4), true, 'OPEN'),
            (null, rec.sku, v_tier, 'BUY', 'LIMIT', greatest(v_tick, v_base - (v_lvl * v_tick)), 1 + ((v_lvl + 1) % 4), 1 + ((v_lvl + 1) % 4), true, 'OPEN');
        end loop;
      end if;
    end loop;
  end loop;
end $$;
