import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import {
  AlbumEvent,
  CardCategory,
  ListingChannelOption,
  ListingConditionTier,
  ListingExtraPhoto,
  MarketListing,
} from "@/types/market";

export interface CreateListingPayload {
  groupName: string;
  memberName: string;
  albumEventId: string;
  side: "BUY" | "SELL";
  conditionTier: ListingConditionTier;
  price: number;
  quantity: number;
  albumVersion?: string;
  channel?: ListingChannelOption | "";
  channelOther?: string;
  featureName?: string;
  frontImageUrl?: string | null;
  backImageUrl?: string | null;
  referenceImageUrl?: string | null;
  description?: string;
}

export async function fetchAlbumsForGroup(
  groupName: string
): Promise<AlbumEvent[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from("albums_events")
    .select("id, group_name, title, release_year, is_active")
    .eq("group_name", groupName.toUpperCase())
    .eq("is_active", true)
    .order("release_year", { ascending: false })
    .order("title", { ascending: true });

  if (error || !data) return [];
  return data.map((row) => ({
    id: row.id as string,
    groupName: row.group_name as string,
    title: row.title as string,
    releaseYear: (row.release_year as string | null) ?? null,
    isActive: Boolean(row.is_active),
  }));
}

export async function fetchAllActiveAlbums(): Promise<AlbumEvent[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from("albums_events")
    .select("id, group_name, title, release_year, is_active")
    .eq("is_active", true)
    .order("group_name", { ascending: true })
    .order("release_year", { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({
    id: row.id as string,
    groupName: row.group_name as string,
    title: row.title as string,
    releaseYear: (row.release_year as string | null) ?? null,
    isActive: Boolean(row.is_active),
  }));
}

export async function fetchFeatureNameSuggestions(
  groupName: string,
  memberName: string,
  albumEventId: string
): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase || !albumEventId) return [];

  const { data: cat } = await supabase
    .from("card_categories")
    .select("id")
    .eq("group_name", groupName.toUpperCase())
    .eq("member_name", memberName)
    .eq("album_event_id", albumEventId)
    .maybeSingle();

  if (!cat?.id) return [];

  const { data: rows } = await supabase
    .from("public_listings_view")
    .select("feature_name")
    .eq("category_id", cat.id)
    .not("feature_name", "is", null);

  if (!rows) return [];
  const unique = new Set<string>();
  for (const r of rows) {
    const val = (r.feature_name as string | null)?.trim();
    if (val) unique.add(val);
  }
  return Array.from(unique).slice(0, 20);
}

let categoriesCache: CardCategory[] | null = null;
let categoriesCacheAt = 0;

export function getCachedCategoriesWithStats(): CardCategory[] | null {
  if (!categoriesCache) return null;
  // Valid for 5 minutes for instant back-navigation while refreshing silently
  if (Date.now() - categoriesCacheAt > 5 * 60 * 1000) return null;
  return categoriesCache;
}

export async function fetchCategoriesWithStats(): Promise<CardCategory[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const [catRes, listRes] = await Promise.all([
    supabase
      .from("card_categories")
      .select("id, group_name, member_name, album_event_id, album_title, last_match_price, match_count, updated_at")
      .order("updated_at", { ascending: false }),
    supabase
      .from("public_listings_view")
      .select("category_id, side, price, remaining_qty, condition_tier, front_image_url, reference_image_url"),
  ]);

  if (catRes.error || !catRes.data) return categoriesCache ?? [];
  const listings = (listRes.data ?? []) as Record<string, unknown>[];

  const mapped: CardCategory[] = catRes.data.map((c) => {
    const catListings = listings.filter((l) => l.category_id === c.id);
    const sells = catListings.filter((l) => l.side === "SELL");
    const buys = catListings.filter((l) => l.side === "BUY");

    const sellPrices = sells.map((l) => l.price as number);
    const buyPrices = buys.map((l) => l.price as number);
    const cover =
      (sells.find((l) => l.front_image_url)?.front_image_url as string | null) ??
      (buys.find((l) => l.reference_image_url)?.reference_image_url as
        | string
        | null) ??
      null;

    const hasConditionS = catListings.some(
      (l) => l.condition_tier === "S" || l.condition_tier === "S_OR_A"
    );
    const hasConditionA = catListings.some(
      (l) => l.condition_tier === "A" || l.condition_tier === "S_OR_A"
    );

    return {
      id: c.id as string,
      groupName: c.group_name as string,
      memberName: c.member_name as string,
      albumEventId: c.album_event_id as string,
      albumTitle: c.album_title as string,
      lastMatchPrice: (c.last_match_price as number | null) ?? null,
      matchCount: (c.match_count as number) ?? 0,
      sellCount: sells.reduce((s, l) => s + ((l.remaining_qty as number) || 0), 0),
      buyCount: buys.reduce((s, l) => s + ((l.remaining_qty as number) || 0), 0),
      lowestSellPrice: sellPrices.length > 0 ? Math.min(...sellPrices) : null,
      highestBuyPrice: buyPrices.length > 0 ? Math.max(...buyPrices) : null,
      coverImageUrl: cover,
      hasConditionS,
      hasConditionA,
    };
  });

  categoriesCache = mapped;
  categoriesCacheAt = Date.now();
  return mapped;
}

export function mapPublicListingRow(
  row: Record<string, unknown>
): MarketListing {
  return {
    id: row.id as string,
    categoryId: row.category_id as string,
    groupName: row.group_name as string,
    memberName: row.member_name as string,
    albumEventId: row.album_event_id as string,
    albumTitle: row.album_title as string,
    userAlias: row.user_alias as string,
    isMine: Boolean(row.is_mine),
    side: row.side as "BUY" | "SELL",
    albumVersion: (row.album_version as string | null) ?? null,
    channel: (row.channel as ListingChannelOption | null) ?? null,
    channelOther: (row.channel_other as string | null) ?? null,
    featureName: (row.feature_name as string | null) ?? null,
    conditionTier: row.condition_tier as ListingConditionTier,
    price: row.price as number,
    quantity: row.quantity as number,
    remainingQty: row.remaining_qty as number,
    frontImageUrl: (row.front_image_url as string | null) ?? null,
    backImageUrl: (row.back_image_url as string | null) ?? null,
    extraImages: Array.isArray(row.extra_images)
      ? (row.extra_images as ListingExtraPhoto[])
      : [],
    referenceImageUrl: (row.reference_image_url as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    frozenFeeTwd: (row.frozen_fee_twd as number) ?? 0,
    status: row.status as MarketListing["status"],
    expiresAt: row.expires_at as string,
    createdAt: row.created_at as string,
    userMyshipVerified: Boolean(row.user_myship_verified),
    userMyshipPickupRate: (row.user_myship_pickup_rate as number | null) ?? null,
    userMatchCount: Number(row.user_match_count ?? 0),
    hasPendingProposal: Boolean(row.has_pending_proposal),
    isDemo: Boolean(row.is_demo),
  };
}

export async function createListingViaRpc(
  payload: CreateListingPayload
): Promise<{
  ok: boolean;
  error?: string;
  listingId?: string;
  categoryId?: string;
  frozenFee?: number;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: "目前尚未連線至伺服器，請稍後再試" };
  }

  const { data, error } = await supabase.rpc("create_listing_rpc", {
    p_group_name: payload.groupName,
    p_member_name: payload.memberName,
    p_album_event_id: payload.albumEventId,
    p_side: payload.side,
    p_condition_tier: payload.conditionTier,
    p_price: Math.round(payload.price),
    p_quantity: Math.floor(payload.quantity),
    p_album_version: payload.albumVersion?.trim() || null,
    p_channel: payload.channel || null,
    p_channel_other:
      payload.channel === "其他" ? payload.channelOther?.trim() || null : null,
    p_feature_name: payload.featureName?.trim() || null,
    p_front_image_url: payload.frontImageUrl || null,
    p_back_image_url: payload.backImageUrl || null,
    p_reference_image_url: payload.referenceImageUrl || null,
    p_description: payload.description?.trim() || null,
  });

  if (error || !data?.ok) {
    if (error) console.error("[PocaPair createListingViaRpc]", error);
    return {
      ok: false,
      error: data?.error ?? "掛單建立失敗，請確認輸入資料後再試",
    };
  }

  return {
    ok: true,
    listingId: data.listingId as string,
    categoryId: data.categoryId as string,
    frozenFee: data.frozenFee as number,
  };
}
