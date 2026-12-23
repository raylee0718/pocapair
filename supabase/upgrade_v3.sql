-- ============================================================================
-- PocaPair v3 整合升級腳本（貼進 Supabase SQL Editor -> Run 一次即可）
-- 1. 手續費更新為買賣雙方各收 1.5%（最低 NT$ 10）
-- 2. cards 資料表新增 image_url 欄位支援小卡實拍圖片上傳
-- 3. 更新 create_card_listing_rpc 支援圖片與強制英文大寫
-- 4. 將示範商品更新為 PLAVE / TXT / TWICE 三團（共 12 張小卡 + 五檔）
-- ============================================================================

-- 1. 手續費 1.5%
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

-- 2. 新增圖片欄位
alter table public.cards
  add column if not exists image_url text;

-- 3. 更新上架小卡 RPC（含 image_url + 強制英文大寫）
drop function if exists public.create_card_listing_rpc(text, text, text, text, text, text, text, integer, integer, jsonb);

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
  p_image_url text default null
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

  insert into public.cards (sku, name, group_name, member, album, channel, release_year, rarity_label, palette, image_url)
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
    p_image_url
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

-- 4. 清除舊版示範小卡，換上 PLAVE / TXT / TWICE 三團
delete from public.cards
where sku in (
  'NJ-HNI-WM24', 'NJ-HRN-AL23', 'SVT-JH-FS24', 'SVT-WW-AM24',
  'AES-KRN-WM24', 'AES-WNT-AL24', 'ZB1-ZHO-FS24', 'ZB1-SHB-AM24',
  'IVE-WY-WM24', 'LSF-CW-AL24'
);

insert into public.cards (sku, name, group_name, member, album, channel, release_year, rarity_label, palette)
values
  ('PLV-YJN-WM24', '藍鯨耳麥特典', 'PLAVE', 'YEJUN', 'ASTERUM : 134-1', 'Withmuu', '2024', '熱門特典', '{"bgFrom":"#9fbce6","bgVia":"#7398d4","bgTo":"#5a7ab8","accent":"#4e73b8","badge":"WM POB"}'),
  ('PLV-NOH-FS24', '銀髮王子簽售卡', 'PLAVE', 'NOAH', 'ASTERUM : 134-1', '簽售卡', '2024', '限量稀缺', '{"bgFrom":"#dfd1f0","bgVia":"#b99fd8","bgTo":"#92a8d1","accent":"#8f79bf","badge":"FANSIGN"}'),
  ('PLV-BMB-AL24', '粉櫻貝雷帽自拍', 'PLAVE', 'BAMBY', 'Pump Up The Volume!', '專輯卡', '2024', '人氣長青', '{"bgFrom":"#f9c8d7","bgVia":"#ea95b3","bgTo":"#d587a7","accent":"#cf5e85","badge":"ALBUM"}'),
  ('PLV-EHO-AM24', '銀狼墨鏡通路卡', 'PLAVE', 'EUNHO', 'WAY 4 LUV', 'Apple Music', '2024', '高流動性', '{"bgFrom":"#ebb6c6","bgVia":"#cf829c","bgTo":"#7b8eb8","accent":"#cf5e85","badge":"APPLE MUSIC"}'),
  ('PLV-HMN-WM24', '黑貓連帽限定卡', 'PLAVE', 'HAMIN', 'Caligo Pt.1', 'Withmuu', '2025', '今日焦點', '{"bgFrom":"#b8c7e0","bgVia":"#829bc9","bgTo":"#5c74a6","accent":"#4e73b8","badge":"WM POB"}'),
  ('TXT-SBN-WM24', '兔耳針織特典', 'TXT', 'SOOBIN', 'The Star Chapter: SANCTUARY', 'Withmuu', '2024', '人氣特典', '{"bgFrom":"#b6cdef","bgVia":"#85a6dc","bgTo":"#6f92ce","accent":"#4e73b8","badge":"WM POB"}'),
  ('TXT-YJN-FS24', 'GGUM 限定簽售卡', 'TXT', 'YEONJUN', 'GGUM', '簽售卡', '2024', '稀缺藏品', '{"bgFrom":"#f4b8cc","bgVia":"#dc7e9f","bgTo":"#8b93c9","accent":"#cf5e85","badge":"FANSIGN"}'),
  ('TXT-BGY-AL24', '玫瑰長髮海報卡', 'TXT', 'BEOMGYU', 'minisode 3: TOMORROW', '專輯卡', '2024', '熱門流通', '{"bgFrom":"#f7cac9","bgVia":"#e2a2b4","bgTo":"#92a8d1","accent":"#d65a85","badge":"ALBUM"}'),
  ('TXT-THN-AM24', '星光眼鏡通路卡', 'TXT', 'TAEHYUN', 'The Star Chapter: SANCTUARY', 'Apple Music', '2024', '穩健成交', '{"bgFrom":"#c5d3ec","bgVia":"#90a9d8","bgTo":"#738fc2","accent":"#4e73b8","badge":"APPLE MUSIC"}'),
  ('TWC-SAN-AM24', '柴犬比心通路卡', 'TWICE', 'SANA', 'STRATEGY', 'Apple Music', '2024', '話題爆款', '{"bgFrom":"#fad0dd","bgVia":"#ee9bb7","bgTo":"#d498c8","accent":"#cf5e85","badge":"APPLE MUSIC"}'),
  ('TWC-TZY-FS24', '蝴蝶結絲帶簽售卡', 'TWICE', 'TZUYU', 'abouTZU', '簽售卡', '2024', '限量稀缺', '{"bgFrom":"#c8daf5","bgVia":"#8faad8","bgTo":"#d9a9c7","accent":"#4e73b8","badge":"FANSIGN"}'),
  ('TWC-NYN-WM24', '草莓汽水特典卡', 'TWICE', 'NAYEON', 'NA', 'Withmuu', '2024', '高流動性', '{"bgFrom":"#f7c4d0","bgVia":"#e58aa8","bgTo":"#9eb4db","accent":"#cf5e85","badge":"WM POB"}')
on conflict (sku) do nothing;

-- 建立 PLAVE / TXT / TWICE 的 S/A 雙池與 5 檔初始掛單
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
      ('PLV-YJN-WM24', 1180, 1090, 74),
      ('PLV-NOH-FS24', 2150, 1930, 42),
      ('PLV-BMB-AL24', 580, 555, 96),
      ('PLV-EHO-AM24', 860, 890, 68),
      ('PLV-HMN-WM24', 1320, 1235, 82),
      ('TXT-SBN-WM24', 1240, 1155, 79),
      ('TXT-YJN-FS24', 2380, 2170, 48),
      ('TXT-BGY-AL24', 520, 550, 112),
      ('TXT-THN-AM24', 740, 755, 59),
      ('TWC-SAN-AM24', 1380, 1270, 88),
      ('TWC-TZY-FS24', 2290, 2160, 51),
      ('TWC-NYN-WM24', 920, 955, 71)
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

-- 更新新會員註冊時贈送的 2 張初始測試小卡（PLAVE BAMBY + TXT BEOMGYU）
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

  insert into public.inventory (user_id, sku, tier, available, locked, avg_cost)
  values
    (new.id, 'PLV-BMB-AL24', 'S', 2, 0, 560),
    (new.id, 'TXT-BGY-AL24', 'A', 1, 0, 400)
  on conflict (user_id, sku, tier) do nothing;

  return new;
end;
$$;
