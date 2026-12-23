import { supabase } from "@/lib/supabaseClient";
import { CardComment, ExchangeState } from "@/types/market";

/**
 * 輕量化載入新版 PocaPair 即時狀態（錢包餘額、收藏分類、進行中掛單數、分類問答留言）
 * 移除舊版 v1 多餘查詢，將切頁與即時同步耗時大幅縮短至 1 秒內。
 */
export async function fetchSupabaseExchangeState(
  userId?: string | null
): Promise<ExchangeState | null> {
  if (!supabase) return null;

  const commentsPromise = supabase
    .from("category_comments")
    .select("id, category_id, user_id, nickname, content, created_at")
    .eq("is_archived", false)
    .order("created_at", { ascending: true })
    .limit(400);

  let wallet = { available: 0, bonus: 0, frozen: 0 };
  let watchlist: string[] = [];
  let activeListingCount = 0;

  if (userId) {
    const [catCommentsRes, profRes, watchRes, activeListRes] = await Promise.all([
      commentsPromise,
      supabase
        .from("profiles")
        .select("available_twd, bonus_twd, frozen_twd")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("category_watchlist")
        .select("category_id")
        .eq("user_id", userId),
      supabase
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "ACTIVE")
        .gt("remaining_qty", 0)
        .gt("expires_at", new Date().toISOString()),
    ]);

    if (profRes.data) {
      wallet = {
        available: (profRes.data.available_twd as number) ?? 0,
        bonus: (profRes.data.bonus_twd as number) ?? 0,
        frozen: (profRes.data.frozen_twd as number) ?? 0,
      };
    }

    watchlist = (watchRes.data ?? []).map((w) => w.category_id as string);
    activeListingCount = activeListRes.count ?? 0;

    return {
      cards: {},
      wallet,
      inventory: [],
      shipments: [],
      watchlist,
      priceAlerts: [],
      tradeHistory: [],
      comments: mapCategoryComments(catCommentsRes.data, userId),
      activeListingCount,
    };
  }

  const catCommentsRes = await commentsPromise;
  return {
    cards: {},
    wallet,
    inventory: [],
    shipments: [],
    watchlist,
    priceAlerts: [],
    tradeHistory: [],
    comments: mapCategoryComments(catCommentsRes.data, null),
    activeListingCount: 0,
  };
}

function mapCategoryComments(
  rows: Record<string, unknown>[] | null,
  userId: string | null
): Record<string, CardComment[]> {
  const comments: Record<string, CardComment[]> = {};
  if (!rows) return comments;
  for (const c of rows) {
    const catKey = c.category_id as string;
    if (!comments[catKey]) comments[catKey] = [];
    comments[catKey].push({
      id: c.id as string,
      sku: catKey,
      userId: (c.user_id as string) ?? null,
      isMine: Boolean(userId && c.user_id === userId),
      nickname: (c.nickname as string) || "收藏家",
      content: c.content as string,
      createdAt: new Date(c.created_at as string).getTime(),
    });
  }
  return comments;
}
