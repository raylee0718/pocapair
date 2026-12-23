"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  Flag,
  Heart,
  ImagePlus,
  Info,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
  ZoomIn,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { CardCategory, MarketListing } from "@/types/market";
import { calculatePlatformFee, formatPrice, formatTWD } from "@/lib/fees";
import { trackFunnelEvent } from "@/lib/analytics";
import {
  fetchCategoriesWithStats,
  mapPublicListingRow,
} from "@/lib/listingService";
import {
  CategoryChart,
  CategoryMatchPoint,
} from "@/components/trading/CategoryChart";
import { FeeConfirmModal } from "@/components/trading/FeeConfirmModal";
import { CreateListingModal } from "@/components/market/CreateListingModal";
import { ProductQA } from "@/components/trading/ProductQA";

interface PhotoRequestRow {
  id: string;
  listing_id: string;
  request_type: "BACK" | "CORNERS" | "GLARE";
  status: "OPEN" | "FULFILLED";
  response_image_url: string | null;
  created_at: string;
}

const PHOTO_REQ_LABELS: Record<"BACK" | "CORNERS" | "GLARE", string> = {
  BACK: "請補拍背面",
  CORNERS: "請補拍四角特寫",
  GLARE: "請補拍斜光照片（檢查刮痕）",
};

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取失敗"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("格式不支援"));
      img.onload = () => {
        const maxSide = 720;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const r = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * r);
          height = Math.round(height * r);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("不支援"));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function CategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: categoryId } = use(params);
  const { user, openAuthModal } = useAuth();
  const { state, toggleWatchlist, notifySuccess } = useTrading();
  const isFavorited = (state.watchlist ?? []).includes(categoryId);

  const [category, setCategory] = useState<CardCategory | null>(null);
  const [suggestedCategories, setSuggestedCategories] = useState<CardCategory[]>(
    []
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [matches, setMatches] = useState<CategoryMatchPoint[]>([]);
  const [photoRequests, setPhotoRequests] = useState<PhotoRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Modals
  const [createSide, setCreateSide] = useState<"SELL" | "BUY" | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{
    url: string;
    listingId: string;
    slot: "front" | "back" | "reference" | "extra";
  } | null>(null);

  // Buy Now fee confirm target
  const [buyNowTarget, setBuyNowTarget] = useState<MarketListing | null>(null);
  const [acting, setActing] = useState(false);
  const [myPendingListingIds, setMyPendingListingIds] = useState<string[]>([]);

  // "I Have This" modal (seller attaches real photos to a buyer's BUY listing)
  const [iHaveTarget, setIHaveTarget] = useState<MarketListing | null>(null);
  const [iHaveFront, setIHaveFront] = useState<string | null>(null);
  const [iHaveBack, setIHaveBack] = useState<string | null>(null);
  const [iHaveCond, setIHaveCond] = useState<"S" | "A">("S");
  const [iHaveConfirmStep, setIHaveConfirmStep] = useState(false);

  // Counter-offer modal
  const [counterTarget, setCounterTarget] = useState<MarketListing | null>(
    null
  );
  const [counterPrice, setCounterPrice] = useState("");
  const [counterConfirmStep, setCounterConfirmStep] = useState(false);

  // Report photo modal & status tracking
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    slot: "front" | "back" | "reference" | "extra";
    url: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("照片含有聯絡方式（LINE / IG / 電話等）");
  const [reportedListingIds, setReportedListingIds] = useState<string[]>([]);

  // Anonymous seller/buyer trust card modal (P1-1)
  const [trustModal, setTrustModal] = useState<{
    userAlias: string;
    side: "BUY" | "SELL";
    isDemo: boolean;
    myshipVerified: boolean;
    myshipPickupRate: number | null;
    myshipTradeCount: number | null;
    completedMatches: number;
    completedSales: number;
    disputeCount: number;
    confirmRate: number | null;
    trustScore: number | null;
    memberSince: string;
  } | null>(null);
  const [trustLoading, setTrustLoading] = useState(false);

  // Category price drop alert (P1-6)
  const [priceAlertOpen, setPriceAlertOpen] = useState(false);
  const [activePriceAlert, setActivePriceAlert] = useState<number | null>(null);
  const [priceAlertInput, setPriceAlertInput] = useState("");
  const [priceAlertSaving, setPriceAlertSaving] = useState(false);

  // Seller fulfilling extra photo request
  const replyFileRef = useRef<HTMLInputElement>(null);
  const replyRequestIdRef = useRef<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    setLoadError(null);
    // Run expiry cleanup non-blocking so a transient RPC hiccup never breaks page load
    void Promise.resolve(supabase.rpc("expire_stale_records_rpc")).catch(
      () => {}
    );

    const [catRes, listRes, matchRes] = await Promise.all([
      supabase
        .from("card_categories")
        .select("*")
        .eq("id", categoryId)
        .maybeSingle(),
      supabase
        .from("public_listings_view")
        .select("*")
        .eq("category_id", categoryId)
        .order("created_at", { ascending: true }),
      supabase
        .from("public_category_matches_view")
        .select("*")
        .eq("category_id", categoryId)
        .order("created_at", { ascending: true }),
    ]);

    if (catRes.error) {
      setLoadError("載入分類資料時發生異常，請稍後重試或返回分類市集。");
    }

    if (catRes.data) {
      const c = catRes.data;
      setCategory({
        id: c.id as string,
        groupName: c.group_name as string,
        memberName: c.member_name as string,
        albumEventId: c.album_event_id as string,
        albumTitle: c.album_title as string,
        lastMatchPrice: (c.last_match_price as number | null) ?? null,
        matchCount: (c.match_count as number) ?? 0,
      });
    } else {
      setCategory(null);
      const fallback = await fetchCategoriesWithStats();
      setSuggestedCategories(
        fallback
          .sort(
            (a, b) =>
              (b.sellCount ?? 0) +
              (b.buyCount ?? 0) +
              b.matchCount -
              ((a.sellCount ?? 0) + (a.buyCount ?? 0) + a.matchCount)
          )
          .slice(0, 6)
      );
    }

    const mappedListings = ((listRes.data ?? []) as Record<string, unknown>[]).map(
      mapPublicListingRow
    );
    setListings(mappedListings);

    setMatches(
      ((matchRes.data ?? []) as Record<string, unknown>[]).map((m) => ({
        id: m.id as string,
        price: m.price as number,
        quantity: m.quantity as number,
        conditionTier: m.condition_tier as "S" | "A",
        cardPhotoUrl: (m.card_photo_url as string | null) ?? null,
        createdAt: m.created_at as string,
      }))
    );

    if (mappedListings.length > 0) {
      const ids = mappedListings.map((l) => l.id);
      const { data: reqs } = await supabase
        .from("photo_requests")
        .select("*")
        .in("listing_id", ids)
        .order("created_at", { ascending: false });
      setPhotoRequests((reqs ?? []) as PhotoRequestRow[]);
    } else {
      setPhotoRequests([]);
    }

    if (user && user.id !== LOCAL_GUEST_USER_ID) {
      const { data: myProps } = await supabase
        .from("match_proposals")
        .select("sell_listing_id, buy_listing_id")
        .eq("category_id", categoryId)
        .in("status", ["PENDING_BUYER", "PENDING_SELLER"])
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);
      const pendingIds = new Set<string>();
      for (const p of (myProps ?? []) as {
        sell_listing_id: string | null;
        buy_listing_id: string | null;
      }[]) {
        if (p.sell_listing_id) pendingIds.add(p.sell_listing_id);
        if (p.buy_listing_id) pendingIds.add(p.buy_listing_id);
      }
      setMyPendingListingIds(Array.from(pendingIds));
    } else {
      setMyPendingListingIds([]);
    }

    setLoading(false);
  }, [categoryId, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const sellListings = useMemo(
    () =>
      listings
        .filter((l) => l.side === "SELL")
        .sort((a, b) => a.price - b.price),
    [listings]
  );

  const buyListings = useMemo(
    () =>
      listings
        .filter((l) => l.side === "BUY")
        .sort((a, b) => b.price - a.price),
    [listings]
  );

  const hasUnmatchedCrossedPrice = useMemo(() => {
    if (sellListings.length === 0 || buyListings.length === 0) return false;
    return buyListings[0].price >= sellListings[0].price;
  }, [sellListings, buyListings]);

  // Exact crossed-book explanation (P0-2)
  const crossedReasons = useMemo(() => {
    if (!hasUnmatchedCrossedPrice) return [];
    const reasons = new Set<string>();
    for (const buy of buyListings) {
      for (const sell of sellListings) {
        if (buy.price < sell.price) continue;
        if (buy.hasPendingProposal || sell.hasPendingProposal) {
          reasons.add("系統已自動送出配對推薦，目前等待買賣雙方於 24 小時內確認實拍照片");
        } else if (buy.isDemo || sell.isDemo) {
          reasons.add("包含示範預覽掛單（僅供介面展示，不參與自動配對）");
        } else if (buy.isMine && sell.isMine) {
          reasons.add("同一會員自掛單（系統防自成交，不會與自己配對）");
        } else if (buy.conditionTier === "S" && sell.conditionTier === "A") {
          reasons.add("品相條件不符（買方僅接受 S 級，賣方為 A 級）");
        } else if (
          buy.albumVersion &&
          sell.albumVersion &&
          buy.albumVersion.trim().toLowerCase() !==
            sell.albumVersion.trim().toLowerCase()
        ) {
          reasons.add(
            `專輯版本不同（${buy.albumVersion} vs ${sell.albumVersion}）`
          );
        } else if (
          buy.channel &&
          sell.channel &&
          buy.channel !== sell.channel
        ) {
          reasons.add(`通路／特典不同（${buy.channel} vs ${sell.channel}）`);
        } else {
          reasons.add("系統已檢核並送出通知，請雙方至「我的卡冊 → 待確認配對」確認實拍照片");
        }
      }
    }
    return Array.from(reasons);
  }, [hasUnmatchedCrossedPrice, buyListings, sellListings]);

  // 30-day market stats & bid-ask spread (P2-1)
  const stats30d = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recent = matches.filter((m) => new Date(m.createdAt).getTime() >= cutoff);
    const prices = recent.map((m) => m.price);
    const totalQty = recent.reduce((sum, m) => sum + (m.quantity || 1), 0);
    const lowestAsk = sellListings[0]?.price ?? null;
    const highestBid = buyListings[0]?.price ?? null;
    const spread =
      lowestAsk !== null && highestBid !== null ? lowestAsk - highestBid : null;
    return {
      matchCount: recent.length,
      totalQty,
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      maxPrice: prices.length > 0 ? Math.max(...prices) : null,
      spread,
    };
  }, [matches, sellListings, buyListings]);

  // Load user's active price alert & reported listing IDs for this category
  useEffect(() => {
    if (
      !user ||
      user.id === LOCAL_GUEST_USER_ID ||
      !isSupabaseConfigured ||
      !supabase
    ) {
      setActivePriceAlert(null);
      return;
    }
    supabase
      .from("category_price_alerts")
      .select("target_price, is_active")
      .eq("user_id", user.id)
      .eq("category_id", categoryId)
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.is_active) {
          setActivePriceAlert(data.target_price as number);
          setPriceAlertInput(String(data.target_price));
        } else {
          setActivePriceAlert(null);
        }
      });
  }, [user, categoryId]);

  const openTrustCard = async (listingId: string) => {
    if (!isSupabaseConfigured || !supabase) return;
    setTrustLoading(true);
    try {
      const { data, error } = await supabase.rpc(
        "get_listing_trust_summary_rpc",
        { p_listing_id: listingId }
      );
      if (error || !data?.ok) {
        if (error) console.error("[PocaPair trust summary]", error);
        setFeedback({ type: "err", text: "目前無法載入會員信譽資訊，請稍後再試。" });
        return;
      }
      setTrustModal(data);
    } finally {
      setTrustLoading(false);
    }
  };

  const handleSavePriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireRealUser() || !supabase || !user) return;
    const target = Math.round(Number(priceAlertInput) || 0);
    if (target < 1 || target > 100000) {
      setFeedback({ type: "err", text: "到價提醒金額須介於 NT$ 1 至 NT$ 100,000。" });
      return;
    }
    setPriceAlertSaving(true);
    try {
      const { error } = await supabase.from("category_price_alerts").upsert(
        {
          user_id: user.id,
          category_id: categoryId,
          target_price: target,
          is_active: true,
          triggered_at: null,
        },
        { onConflict: "user_id,category_id" }
      );
      if (error) {
        console.error("[PocaPair price alert]", error);
        setFeedback({ type: "err", text: "設定到價提醒失敗，請稍後再試。" });
        return;
      }
      setActivePriceAlert(target);
      setPriceAlertOpen(false);
      trackFunnelEvent("PRICE_ALERT_SET", { categoryId, targetPrice: target });
      setFeedback({
        type: "ok",
        text: `已設定到價提醒！當此分類有低於或等於 ${formatTWD(target)} 的新售卡單時，系統將立即通知您。`,
      });
    } finally {
      setPriceAlertSaving(false);
    }
  };

  const handleRemovePriceAlert = async () => {
    if (!supabase || !user) return;
    setPriceAlertSaving(true);
    try {
      await supabase
        .from("category_price_alerts")
        .delete()
        .eq("user_id", user.id)
        .eq("category_id", categoryId);
      setActivePriceAlert(null);
      setPriceAlertOpen(false);
      setFeedback({ type: "ok", text: "已取消此分類的到價提醒。" });
    } finally {
      setPriceAlertSaving(false);
    }
  };

  const requireRealUser = (): boolean => {
    if (!user) {
      openAuthModal("login");
      return false;
    }
    if (user.id === LOCAL_GUEST_USER_ID) {
      setFeedback({
        type: "err",
        text: "唯讀試玩模式僅供瀏覽，請先免費註冊正式帳號以進行掛單與雙方確認撮合。",
      });
      openAuthModal("register");
      return false;
    }
    return true;
  };

  // Action: Buy Now
  const handleConfirmBuyNow = async () => {
    if (!buyNowTarget || !supabase || acting) return;
    setActing(true);
    setFeedback(null);
    const target = buyNowTarget;
    try {
      const { data, error } = await supabase.rpc("initiate_proposal_rpc", {
        p_target_listing_id: target.id,
        p_action: "BUY_NOW",
        p_quantity: 1,
      });
      if (error || !data?.ok) {
        const msg = data?.error ?? error?.message ?? "發起購買失敗";
        setFeedback({ type: "err", text: msg });
        setBuyNowTarget(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const msg = `已向 ${target.userAlias}（${formatTWD(target.price)}）送出購買確認！系統已通知賣家於 24 小時內確認「仍可出售」。`;
        setFeedback({ type: "ok", text: msg });
        notifySuccess("已送出購買確認！", msg);
        setMyPendingListingIds((prev) =>
          prev.includes(target.id) ? prev : [...prev, target.id]
        );
        setBuyNowTarget(null);
        await loadAll();
      }
    } finally {
      setActing(false);
    }
  };

  // Action: I Have This
  const handleConfirmIHaveThis = async () => {
    if (!iHaveTarget || !iHaveFront || !supabase || acting) return;
    setActing(true);
    setFeedback(null);
    const target = iHaveTarget;
    try {
      const { data, error } = await supabase.rpc("initiate_proposal_rpc", {
        p_target_listing_id: target.id,
        p_action: "I_HAVE_THIS",
        p_quantity: 1,
        p_seller_front_image: iHaveFront,
        p_seller_back_image: iHaveBack,
        p_condition_tier: iHaveCond,
      });
      if (error || !data?.ok) {
        setFeedback({
          type: "err",
          text: data?.error ?? error?.message ?? "送出配對推薦失敗",
        });
        setIHaveTarget(null);
        setIHaveConfirmStep(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const msg =
          "已附上您的實拍照片向買家送出推薦！買家於 24 小時內確認「是這張」即配對成立。";
        setFeedback({ type: "ok", text: msg });
        notifySuccess("已送出「我有這張」配對推薦！", msg);
        setMyPendingListingIds((prev) =>
          prev.includes(target.id) ? prev : [...prev, target.id]
        );
        setIHaveTarget(null);
        setIHaveFront(null);
        setIHaveBack(null);
        setIHaveConfirmStep(false);
        await loadAll();
      }
    } finally {
      setActing(false);
    }
  };

  // Action: Counter-offer
  const handleConfirmCounter = async () => {
    if (!counterTarget || !supabase || acting) return;
    const p = Math.round(Number(counterPrice) || 0);
    if (p < 1) return;
    setActing(true);
    setFeedback(null);
    const target = counterTarget;
    try {
      const { data, error } = await supabase.rpc("initiate_proposal_rpc", {
        p_target_listing_id: target.id,
        p_action: "COUNTER_OFFER",
        p_proposed_price: p,
        p_quantity: 1,
      });
      if (error || !data?.ok) {
        setFeedback({
          type: "err",
          text: data?.error ?? error?.message ?? "送出還價失敗",
        });
        setCounterTarget(null);
        setCounterConfirmStep(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const msg = `已向 ${target.userAlias} 提出還價 ${formatTWD(p)}！對方按「接受」後配對立即成立。`;
        setFeedback({ type: "ok", text: msg });
        notifySuccess("已送出還價提案！", msg);
        setMyPendingListingIds((prev) =>
          prev.includes(target.id) ? prev : [...prev, target.id]
        );
        setCounterTarget(null);
        setCounterConfirmStep(false);
        await loadAll();
      }
    } finally {
      setActing(false);
    }
  };

  // Action: Fixed-option extra photo request
  const handleRequestPhoto = async (
    listingId: string,
    type: "BACK" | "CORNERS" | "GLARE"
  ) => {
    if (!requireRealUser() || !supabase) return;
    setFeedback(null);
    const { data, error } = await supabase.rpc("request_extra_photo_rpc", {
      p_listing_id: listingId,
      p_request_type: type,
    });
    if (error || !data?.ok) {
      setFeedback({
        type: "err",
        text: data?.error ?? error?.message ?? "請求補拍失敗",
      });
    } else {
      setFeedback({
        type: "ok",
        text: `已向賣家發送「${PHOTO_REQ_LABELS[type]}」請求，賣家補拍後將公開顯示於此售卡單。`,
      });
      loadAll();
    }
  };

  // Seller uploads photo reply
  const handleReplyFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    const reqId = replyRequestIdRef.current;
    if (!file || !reqId || !supabase) return;
    try {
      const url = await compressPhoto(file);
      const { data, error } = await supabase.rpc("fulfill_extra_photo_rpc", {
        p_request_id: reqId,
        p_image_url: url,
      });
      if (error || !data?.ok) {
        setFeedback({
          type: "err",
          text: data?.error ?? error?.message ?? "上傳補拍失敗",
        });
      } else {
        setFeedback({
          type: "ok",
          text: "補拍照片已公開附加至您的售卡單！",
        });
        loadAll();
      }
    } catch {
      setFeedback({ type: "err", text: "照片處理失敗，請更換圖片" });
    }
  };

  // Action: Report photo
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireRealUser() || !reportTarget || !supabase || !user) return;
    const { error } = await supabase.from("photo_reports").insert({
      listing_id: reportTarget.listingId,
      reporter_id: user.id,
      image_slot: reportTarget.slot,
      image_url: reportTarget.url,
      reason: reportReason.trim() || "含有聯絡方式或不當內容",
      status: "PENDING",
    });
    if (error) {
      console.error("[PocaPair photo_reports]", error);
      setFeedback({ type: "err", text: "檢舉送出失敗，請稍後再試" });
    } else {
      setReportedListingIds((prev) =>
        prev.includes(reportTarget.listingId)
          ? prev
          : [...prev, reportTarget.listingId]
      );
      setFeedback({
        type: "ok",
        text: "檢舉已送至管理員後台（審核中），感謝您協助維護交易環境！",
      });
      setReportTarget(null);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-[#8a92a4]">
        載入分類掛單中...
      </div>
    );
  }

  if (!category) {
    return (
      <div className="mx-auto my-10 max-w-lg rounded-2xl border border-[#ebe6f2] bg-white p-7 text-center shadow-xs">
        <h1 className="text-base font-bold text-[#242936]">
          找不到此卡片分類
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#7a8294]">
          {loadError ??
            "此分類連結可能已失效、網址輸入有誤或該分類尚未建立。您可以重新整理，或從下方直接進入熱門活躍分類。"}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回小卡分類市集
          </Link>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1 rounded-full border border-[#e2dde9] bg-[#faf9fc] px-4 py-2 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新載入
          </button>
        </div>

        {suggestedCategories.length > 0 && (
          <div className="mt-6 border-t border-[#f0ecf6] pt-4 text-left">
            <div className="mb-2 text-[11px] font-semibold text-[#7a8294]">
              熱門活躍分類直達：
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {suggestedCategories.map((c) => (
                <Link
                  key={c.id}
                  href={`/category/${c.id}`}
                  className="rounded-xl border border-[#ebe6f2] bg-[#faf9fc] px-3 py-2 text-xs transition-colors hover:border-[#8fa8d6] hover:bg-white"
                >
                  <div className="font-bold text-[#242936]">
                    {c.groupName} {c.memberName}
                  </div>
                  <div className="truncate text-[11px] text-[#7a8294]">
                    {c.albumTitle}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <input
        ref={replyFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleReplyFileChange}
        className="hidden"
      />

      {/* Top Breadcrumb & Category Header */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs text-[#7a8294] hover:text-[#242936]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回分類市集
          </Link>
          <h1 className="mt-1.5 flex flex-wrap items-center gap-2 text-lg font-bold text-[#242936]">
            <span className="rounded-lg bg-[#f4f1f8] px-2 py-0.5 font-mono text-xs text-[#4e73b8]">
              {category.groupName}
            </span>
            <span>{category.memberName}</span>
            <span className="text-[#b0b6c6]">·</span>
            <span>{category.albumTitle}</span>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#7a8294]">
            <span>
              最近成交價：
              <strong className="font-mono text-[#242936]">
                {category.lastMatchPrice !== null
                  ? formatTWD(category.lastMatchPrice)
                  : "—"}
              </strong>
            </span>
            <span>·</span>
            <span>售卡 {sellListings.length} 筆</span>
            <span>·</span>
            <span>徵卡 {buyListings.length} 筆</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthModal("register");
                return;
              }
              toggleWatchlist(
                category.id,
                `${category.groupName} ${category.memberName} · ${category.albumTitle}`
              );
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isFavorited
                ? "border-[#f2b3c8] bg-[#fcebf1] text-[#cf5e85]"
                : "border-[#e6e1ee] bg-white text-[#646c7d] hover:border-[#d5cde2]"
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                isFavorited ? "fill-[#e58aa8] text-[#e58aa8]" : ""
              }`}
            />
            {isFavorited ? "已收藏" : "收藏"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!requireRealUser()) return;
              setPriceAlertInput(
                activePriceAlert
                  ? String(activePriceAlert)
                  : sellListings[0]
                    ? String(Math.max(100, sellListings[0].price - 30))
                    : "450"
              );
              setPriceAlertOpen(true);
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              activePriceAlert
                ? "border-[#c7d6f0] bg-[#ebf1fb] text-[#4e73b8]"
                : "border-[#e6e1ee] bg-white text-[#646c7d] hover:border-[#d5cde2]"
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            {activePriceAlert
              ? `到價 ≤ ${formatTWD(activePriceAlert)}`
              : "到價提醒"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!requireRealUser()) return;
              setCreateSide("SELL");
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            上架售卡
          </button>
          <button
            type="button"
            onClick={() => {
              if (!requireRealUser()) return;
              setCreateSide("BUY");
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#e58aa8] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            掛徵卡單
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="rounded-full border border-[#e6e1ee] p-2 text-[#7a8294] hover:text-[#242936]"
            title="重新整理"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "bg-[#ebf1fb] text-[#4e73b8]"
              : "bg-[#fdf2f6] text-[#cf5e85]"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* P2-1: 30-Day Market Summary Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#ebe6f2] bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-[#8a92a4]">
            近 30 天成交量
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#242936]">
            {stats30d.matchCount > 0
              ? `${stats30d.totalQty} 張（${stats30d.matchCount} 筆）`
              : "尚無成交"}
          </div>
        </div>
        <div className="rounded-2xl border border-[#ebe6f2] bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-[#8a92a4]">
            近 30 天成交價格區間
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#242936]">
            {stats30d.minPrice !== null && stats30d.maxPrice !== null
              ? stats30d.minPrice === stats30d.maxPrice
                ? formatTWD(stats30d.minPrice)
                : `${formatTWD(stats30d.minPrice)} ～ ${formatTWD(stats30d.maxPrice)}`
              : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-[#ebe6f2] bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-[#8a92a4]">
            目前買賣價差（最低售 − 最高徵）
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#4e73b8]">
            {stats30d.spread !== null
              ? stats30d.spread > 0
                ? formatTWD(stats30d.spread)
                : stats30d.spread === 0
                  ? "NT$ 0（同價）"
                  : `${formatTWD(stats30d.spread)}（已達撮合區間）`
              : "單邊掛單中"}
          </div>
        </div>
      </div>

      {/* Requirement 6: Category Match History Chart (Replaces K-Line!) */}
      <CategoryChart matches={matches} />

      {/* P0-2: Exact explanation of why crossed prices haven't auto-matched yet */}
      {hasUnmatchedCrossedPrice && (
        <div className="flex items-start gap-2 rounded-xl border border-[#e6e1ee] bg-[#faf9fc] px-4 py-2.5 text-xs text-[#525969]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4e73b8]" />
          <div>
            <span className="font-semibold text-[#242936]">
              為何買價 ≥ 賣價尚未立即下架成交？
            </span>{" "}
            <span>
              偵測原因：{crossedReasons.join("；")}。
            </span>
          </div>
        </div>
      )}

      {/* Requirement 2-2: Side-by-side SELL & BUY Listings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* LEFT: SELL LISTINGS (Serenity Blue) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#242936]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#7d9cd4]" />
              售卡單（賣方實拍）· {sellListings.length} 筆
            </h2>
            <span className="text-[11px] text-[#8a92a4]">依價格由低到高</span>
          </div>

          {sellListings.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-12 text-center text-xs text-[#8a92a4]">
              此分類目前尚無售卡單，點擊上方「上架售卡」成為第一位賣家！
            </div>
          ) : (
            <div className="space-y-3">
              {sellListings.map((item) => {
                const openReqs = photoRequests.filter(
                  (r) => r.listing_id === item.id && r.status === "OPEN"
                );
                const channelText =
                  item.channel === "其他"
                    ? item.channelOther || "其他通路"
                    : item.channel;

                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs"
                  >
                    {/* Header: Anonymous Alias + MyShip Badge + Price */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTrustCard(item.id)}
                            disabled={trustLoading}
                            title="點擊檢視匿名會員信譽摘要"
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#242936] underline decoration-[#cfd4e0] decoration-dotted underline-offset-2 hover:text-[#4e73b8]"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-[#7d9cd4]" />
                            {item.userAlias}
                          </button>
                          {reportedListingIds.includes(item.id) && (
                            <span className="rounded-full bg-[#fdf2f6] px-2 py-0.5 text-[10px] font-semibold text-[#cf5e85]">
                              已檢舉・審核中
                            </span>
                          )}
                          {item.extraImages.length > 0 && (
                            <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[10px] font-semibold text-[#2d7a4f]">
                              已補拍 {item.extraImages.length} 張
                            </span>
                          )}
                          {openReqs.length > 0 && (
                            <span className="rounded-full bg-[#fff5e6] px-2 py-0.5 text-[10px] font-semibold text-[#b86e14]">
                              待補拍 {openReqs.length} 項
                            </span>
                          )}
                          {item.hasPendingProposal && (
                            <span className="rounded-full bg-[#ebf1fb] px-2 py-0.5 text-[10px] font-bold text-[#4e73b8]">
                              ⏳ 雙方確認中（24h）
                            </span>
                          )}
                          {item.isDemo && (
                            <span className="rounded-full bg-[#fff5e6] px-2 py-0.5 text-[10px] font-bold text-[#b86e14]">
                              示範範例 · 僅供瀏覽
                            </span>
                          )}
                          {item.isMine && (
                            <span className="rounded-full bg-[#f4f1f8] px-2 py-0.5 text-[10px] font-semibold text-[#646c7d]">
                              我的掛單
                            </span>
                          )}
                          {item.userMyshipVerified && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#ebf1fb] px-2 py-0.5 text-[10px] font-semibold text-[#4e73b8]">
                              <CheckCircle2 className="h-3 w-3" />
                              賣貨便 {item.userMyshipPickupRate ?? 90}%+
                            </span>
                          )}
                          {!item.isDemo && (
                            <span className="rounded-full bg-[#f5f3fa] px-2 py-0.5 text-[10px] font-medium text-[#646c7d]">
                              {(item.userMatchCount ?? 0) > 0
                                ? `已成交 ${item.userMatchCount} 筆`
                                : "新手賣家"}
                            </span>
                          )}
                          {hasUnmatchedCrossedPrice && item.isMine && (
                            <span className="rounded-full bg-[#fff5e6] px-2 py-0.5 text-[10px] font-semibold text-[#b86e14]">
                              自掛單・系統防自成交
                            </span>
                          )}
                          <span className="rounded-full bg-[#f4f7fd] px-2 py-0.5 text-[10px] font-bold text-[#4e73b8]">
                            {item.conditionTier} 級
                          </span>
                        </div>
                        {/* Optional tags */}
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                          {item.albumVersion && (
                            <span className="rounded-md bg-[#faf9fc] px-2 py-0.5 text-[#525969]">
                              版本：{item.albumVersion}
                            </span>
                          )}
                          {channelText && (
                            <span className="rounded-md bg-[#faf9fc] px-2 py-0.5 text-[#525969]">
                              通路：{channelText}
                            </span>
                          )}
                          {item.featureName && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fdf4f7] px-2 py-0.5 font-medium text-[#cf5e85]">
                              <Tag className="h-3 w-3" />
                              {item.featureName}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-lg font-extrabold text-[#4e73b8] tabular-nums">
                          {formatTWD(item.price)}
                        </div>
                        <div className="text-[11px] text-[#8a92a4]">
                          剩餘 {item.remainingQty} 張
                        </div>
                      </div>
                    </div>

                    {/* Real Photos (Front + Back + Public Extra Photos) with Report button */}
                    <div className="flex flex-wrap gap-2">
                      {item.frontImageUrl && (
                        <div className="group relative h-24 w-20 overflow-hidden rounded-xl border border-[#e6e1ee]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.frontImageUrl}
                            alt="實拍正面"
                            onClick={() =>
                              setZoomPhoto({
                                url: item.frontImageUrl!,
                                listingId: item.id,
                                slot: "front",
                              })
                            }
                            className="h-full w-full cursor-pointer object-cover"
                          />
                          <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-[#1f2430]/70 px-1 py-0.5 text-[9px] text-white">
                            正面
                          </span>
                          <button
                            type="button"
                            title="檢舉此照片"
                            onClick={() =>
                              setReportTarget({
                                listingId: item.id,
                                slot: "front",
                                url: item.frontImageUrl!,
                              })
                            }
                            className="absolute top-1 right-1 rounded-full bg-white/85 p-1 text-[#8a92a4] opacity-0 transition-opacity group-hover:opacity-100 hover:text-[#cf5e85]"
                          >
                            <Flag className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      )}

                      {item.backImageUrl && (
                        <div className="group relative h-24 w-20 overflow-hidden rounded-xl border border-[#e6e1ee]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.backImageUrl}
                            alt="實拍背面"
                            onClick={() =>
                              setZoomPhoto({
                                url: item.backImageUrl!,
                                listingId: item.id,
                                slot: "back",
                              })
                            }
                            className="h-full w-full cursor-pointer object-cover"
                          />
                          <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-[#1f2430]/70 px-1 py-0.5 text-[9px] text-white">
                            背面
                          </span>
                          <button
                            type="button"
                            title="檢舉此照片"
                            onClick={() =>
                              setReportTarget({
                                listingId: item.id,
                                slot: "back",
                                url: item.backImageUrl!,
                              })
                            }
                            className="absolute top-1 right-1 rounded-full bg-white/85 p-1 text-[#8a92a4] opacity-0 transition-opacity group-hover:opacity-100 hover:text-[#cf5e85]"
                          >
                            <Flag className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      )}

                      {item.extraImages.map((ex, idx) => (
                        <div
                          key={idx}
                          className="group relative h-24 w-20 overflow-hidden rounded-xl border border-[#cfd6e8]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ex.url}
                            alt="賣家補拍"
                            onClick={() =>
                              setZoomPhoto({
                                url: ex.url,
                                listingId: item.id,
                                slot: "extra",
                              })
                            }
                            className="h-full w-full cursor-pointer object-cover"
                          />
                          <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-[#4e73b8]/85 px-1 py-0.5 text-[9px] text-white">
                            補拍
                          </span>
                          <button
                            type="button"
                            title="檢舉此照片"
                            onClick={() =>
                              setReportTarget({
                                listingId: item.id,
                                slot: "extra",
                                url: ex.url,
                              })
                            }
                            className="absolute top-1 right-1 rounded-full bg-white/85 p-1 text-[#8a92a4] opacity-0 transition-opacity group-hover:opacity-100 hover:text-[#cf5e85]"
                          >
                            <Flag className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {item.description && (
                      <p className="text-xs leading-relaxed text-[#525969]">
                        {item.description}
                      </p>
                    )}

                    {/* Requirement 4-5: Fixed-option photo requests OR Seller photo-only reply */}
                    {item.isMine ? (
                      openReqs.length > 0 && (
                        <div className="space-y-1.5 rounded-xl bg-[#f4f7fd] p-2.5 text-xs">
                          <div className="font-semibold text-[#4e73b8]">
                            有買家請求補拍照片（補拍後所有人可見）：
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {openReqs.map((req) => (
                              <button
                                key={req.id}
                                type="button"
                                onClick={() => {
                                  replyRequestIdRef.current = req.id;
                                  replyFileRef.current?.click();
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[#4e73b8] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-95"
                              >
                                <Camera className="h-3 w-3" />
                                上傳「{PHOTO_REQ_LABELS[req.request_type]}」
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#f2eff7] pt-2.5">
                        {(["BACK", "CORNERS", "GLARE"] as const).map((rt) => (
                          <button
                            key={rt}
                            type="button"
                            onClick={() => handleRequestPhoto(item.id, rt)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#e6e1ee] bg-[#faf9fc] px-2.5 py-1 text-[10px] font-medium text-[#525969] hover:border-[#8fa8d6] hover:text-[#4e73b8]"
                          >
                            <Camera className="h-3 w-3" />
                            {PHOTO_REQ_LABELS[rt]}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Action Buttons (Buy Now + Counter-Offer, Pending Banner, or clean Demo notice) */}
                    {!item.isMine &&
                      (item.isDemo ? (
                        <div className="rounded-xl bg-[#fff8ee] px-3 py-2 text-center text-[11px] font-medium text-[#9e6215]">
                          示範掛單僅供瀏覽介面；請以正式帳號上架真實小卡體驗雙向撮合
                        </div>
                      ) : myPendingListingIds.includes(item.id) ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#bfe9d5] bg-[#eefbf4] px-3 py-2.5 text-xs text-[#1d7a4c]">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            已送出購買／還價請求，等待賣家於 24 小時內確認
                          </span>
                          <Link
                            href="/portfolio"
                            className="font-bold underline hover:opacity-80"
                          >
                            前往卡冊查看 →
                          </Link>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (!requireRealUser()) return;
                              setBuyNowTarget(item);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#e58aa8] py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            立即購買
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!requireRealUser()) return;
                              setCounterTarget(item);
                              setCounterPrice(
                                String(Math.max(1, item.price - 20))
                              );
                              setCounterConfirmStep(false);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8]"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            提出還價
                          </button>
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: BUY / WANTED LISTINGS (Rose Quartz) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#242936]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e58aa8]" />
              徵卡單（買方需求）· {buyListings.length} 筆
            </h2>
            <span className="text-[11px] text-[#8a92a4]">依最高願付由高到低</span>
          </div>

          {buyListings.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-12 text-center text-xs text-[#8a92a4]">
              此分類目前尚無徵卡單，點擊上方「掛徵卡單」讓賣家主動來找您！
            </div>
          ) : (
            <div className="space-y-3">
              {buyListings.map((item) => {
                const channelText =
                  item.channel === "其他"
                    ? item.channelOther || "其他通路"
                    : item.channel;

                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTrustCard(item.id)}
                            disabled={trustLoading}
                            title="點擊檢視匿名會員信譽摘要"
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#242936] underline decoration-[#cfd4e0] decoration-dotted underline-offset-2 hover:text-[#cf5e85]"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-[#e58aa8]" />
                            {item.userAlias}
                          </button>
                          {reportedListingIds.includes(item.id) && (
                            <span className="rounded-full bg-[#fdf2f6] px-2 py-0.5 text-[10px] font-semibold text-[#cf5e85]">
                              已檢舉・審核中
                            </span>
                          )}
                          {item.hasPendingProposal && (
                            <span className="rounded-full bg-[#ebf1fb] px-2 py-0.5 text-[10px] font-bold text-[#4e73b8]">
                              ⏳ 雙方確認中（24h）
                            </span>
                          )}
                          {item.isDemo && (
                            <span className="rounded-full bg-[#fff5e6] px-2 py-0.5 text-[10px] font-bold text-[#b86e14]">
                              示範範例 · 僅供瀏覽
                            </span>
                          )}
                          {item.isMine && (
                            <span className="rounded-full bg-[#f4f1f8] px-2 py-0.5 text-[10px] font-semibold text-[#646c7d]">
                              我的徵卡
                            </span>
                          )}
                          {item.userMyshipVerified && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#ebf1fb] px-2 py-0.5 text-[10px] font-semibold text-[#4e73b8]">
                              <CheckCircle2 className="h-3 w-3" />
                              賣貨便 {item.userMyshipPickupRate ?? 90}%+
                            </span>
                          )}
                          {!item.isDemo && (
                            <span className="rounded-full bg-[#f5f3fa] px-2 py-0.5 text-[10px] font-medium text-[#646c7d]">
                              {(item.userMatchCount ?? 0) > 0
                                ? `已成交 ${item.userMatchCount} 筆`
                                : "新手買家"}
                            </span>
                          )}
                          {hasUnmatchedCrossedPrice && item.isMine && (
                            <span className="rounded-full bg-[#fff5e6] px-2 py-0.5 text-[10px] font-semibold text-[#b86e14]">
                              自掛單・系統防自成交
                            </span>
                          )}
                          <span className="rounded-full bg-[#fcebf1] px-2 py-0.5 text-[10px] font-bold text-[#cf5e85]">
                            {item.conditionTier === "S"
                              ? "只接受 S 級"
                              : "S 和 A 都可"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                          {item.albumVersion && (
                            <span className="rounded-md bg-[#faf9fc] px-2 py-0.5 text-[#525969]">
                              版本：{item.albumVersion}
                            </span>
                          )}
                          {channelText && (
                            <span className="rounded-md bg-[#faf9fc] px-2 py-0.5 text-[#525969]">
                              通路：{channelText}
                            </span>
                          )}
                          {item.featureName && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#fdf4f7] px-2 py-0.5 font-medium text-[#cf5e85]">
                              <Tag className="h-3 w-3" />
                              {item.featureName}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-lg font-extrabold text-[#cf5e85] tabular-nums">
                          {formatTWD(item.price)}
                        </div>
                        <div className="text-[11px] text-[#8a92a4]">
                          徵求 {item.remainingQty} 張
                        </div>
                      </div>
                    </div>

                    {item.referenceImageUrl && (
                      <div className="group relative h-24 w-20 overflow-hidden rounded-xl border border-[#e6e1ee]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.referenceImageUrl}
                          alt="徵卡參考圖"
                          onClick={() =>
                            setZoomPhoto({
                              url: item.referenceImageUrl!,
                              listingId: item.id,
                              slot: "reference",
                            })
                          }
                          className="h-full w-full cursor-pointer object-cover"
                        />
                        <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-[#cf5e85]/80 px-1 py-0.5 text-[9px] text-white">
                          參考圖
                        </span>
                        <button
                          type="button"
                          title="檢舉此照片"
                          onClick={() =>
                            setReportTarget({
                              listingId: item.id,
                              slot: "reference",
                              url: item.referenceImageUrl!,
                            })
                          }
                          className="absolute top-1 right-1 rounded-full bg-white/85 p-1 text-[#8a92a4] opacity-0 transition-opacity group-hover:opacity-100 hover:text-[#cf5e85]"
                        >
                          <Flag className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}

                    {item.description && (
                      <p className="text-xs leading-relaxed text-[#525969]">
                        {item.description}
                      </p>
                    )}

                    {!item.isMine &&
                      (item.isDemo ? (
                        <div className="rounded-xl bg-[#fff8ee] px-3 py-2 text-center text-[11px] font-medium text-[#9e6215]">
                          示範徵卡單僅供瀏覽；正式帳號建立徵卡單後將自動推薦配對
                        </div>
                      ) : myPendingListingIds.includes(item.id) ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#bfe9d5] bg-[#eefbf4] px-3 py-2.5 text-xs text-[#1d7a4c]">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            已送出配對推薦／還價，等待買家於 24 小時內確認
                          </span>
                          <Link
                            href="/portfolio"
                            className="font-bold underline hover:opacity-80"
                          >
                            前往卡冊查看 →
                          </Link>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (!requireRealUser()) return;
                              setIHaveTarget(item);
                              setIHaveFront(null);
                              setIHaveBack(null);
                              setIHaveCond("S");
                              setIHaveConfirmStep(false);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#7d9cd4] py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            我有這張
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!requireRealUser()) return;
                              setCounterTarget(item);
                              setCounterPrice(String(item.price + 20));
                              setCounterConfirmStep(false);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8]"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            提出還價
                          </button>
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Kept per user decision #1: Public Q&A Board (with contact filter) */}
      <ProductQA sku={category.id} />

      {/* Create Listing Modal pre-filled with this category */}
      {createSide && (
        <CreateListingModal
          initialSide={createSide}
          initialGroup={category.groupName}
          initialMember={category.memberName}
          initialAlbumEventId={category.albumEventId}
          onClose={() => setCreateSide(null)}
          onCreated={() => {
            setCreateSide(null);
            loadAll();
          }}
        />
      )}

      {/* Buy Now Fee Confirm Modal */}
      {buyNowTarget && (
        <FeeConfirmModal
          title="確認立即購買"
          subtitle={`${category.groupName} ${category.memberName} · ${category.albumTitle}（${buyNowTarget.userAlias}）`}
          price={buyNowTarget.price}
          quantity={1}
          fee={calculatePlatformFee(buyNowTarget.price)}
          confirmLabel="確認送出購買"
          confirmColor="rose"
          loading={acting}
          onConfirm={handleConfirmBuyNow}
          onClose={() => setBuyNowTarget(null)}
        />
      )}

      {/* "I Have This" Photo Upload + Fee Confirm Modal */}
      {iHaveTarget && !iHaveConfirmStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#242936]">
                  我有這張・附上實拍推薦給買家
                </h3>
                <p className="mt-0.5 text-[11px] text-[#7a8294]">
                  {iHaveTarget.userAlias} 徵求價 {formatTWD(iHaveTarget.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIHaveTarget(null)}
                className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  您的卡片品相
                </label>
                <select
                  value={iHaveCond}
                  onChange={(e) => setIHaveCond(e.target.value as "S" | "A")}
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-semibold text-[#242936]"
                >
                  <option value="S">S 級（無損）</option>
                  {iHaveTarget.conditionTier === "S_OR_A" && (
                    <option value="A">A 級（微瑕）</option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex h-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#d4cce2] bg-[#faf9fc] text-[#7a8294] hover:border-[#8fa8d6]">
                  {iHaveFront ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iHaveFront}
                      alt="正面"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      <ImagePlus className="h-5 w-5" />
                      <span className="mt-1 font-semibold">實拍正面（必填）</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setIHaveFront(await compressPhoto(f));
                    }}
                  />
                </label>
                <label className="flex h-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#d4cce2] bg-[#faf9fc] text-[#7a8294] hover:border-[#8fa8d6]">
                  {iHaveBack ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iHaveBack}
                      alt="背面"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      <ImagePlus className="h-5 w-5" />
                      <span className="mt-1 font-semibold">實拍背面（選填）</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setIHaveBack(await compressPhoto(f));
                    }}
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={!iHaveFront}
                onClick={() => setIHaveConfirmStep(true)}
                className="w-full rounded-xl bg-[#7d9cd4] py-2.5 font-bold text-white disabled:opacity-45"
              >
                下一步：確認手續費並送出
              </button>
            </div>
          </div>
        </div>
      )}

      {iHaveTarget && iHaveConfirmStep && (
        <FeeConfirmModal
          title="確認送出「我有這張」"
          subtitle={`將附上實拍推薦給 ${iHaveTarget.userAlias}，對方於 24 小時內確認即成立`}
          price={iHaveTarget.price}
          quantity={1}
          fee={calculatePlatformFee(iHaveTarget.price)}
          confirmLabel="同意並送出推薦"
          confirmColor="serenity"
          loading={acting}
          onConfirm={handleConfirmIHaveThis}
          onClose={() => setIHaveConfirmStep(false)}
        />
      )}

      {/* Counter-Offer Input + Fee Confirm Modal */}
      {counterTarget && !counterConfirmStep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <h3 className="text-sm font-bold text-[#242936]">
                向 {counterTarget.userAlias} 提出還價
              </h3>
              <button
                type="button"
                onClick={() => setCounterTarget(null)}
                className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="text-[#7a8294]">
                對方原掛價：
                <strong className="font-mono text-[#242936]">
                  {formatTWD(counterTarget.price)}
                </strong>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  您欲提出的價格 (TWD)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={counterPrice}
                  onChange={(e) => setCounterPrice(e.target.value)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-right font-mono text-sm font-bold text-[#242936]"
                />
              </div>
              <button
                type="button"
                disabled={Number(counterPrice) < 1}
                onClick={() => setCounterConfirmStep(true)}
                className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 font-bold text-white disabled:opacity-45"
              >
                下一步：確認手續費
              </button>
            </div>
          </div>
        </div>
      )}

      {counterTarget && counterConfirmStep && (
        <FeeConfirmModal
          title="確認提出還價"
          subtitle={`若 ${counterTarget.userAlias} 按下「接受還價」，配對將立即成立`}
          price={Math.round(Number(counterPrice) || 0)}
          quantity={1}
          fee={calculatePlatformFee(Math.round(Number(counterPrice) || 0))}
          confirmLabel="同意並送出還價"
          confirmColor={counterTarget.side === "SELL" ? "rose" : "serenity"}
          loading={acting}
          onConfirm={handleConfirmCounter}
          onClose={() => setCounterConfirmStep(false)}
        />
      )}

      {/* Anonymous Trust Card Modal (P1-1 — preserves pre-match anonymity) */}
      {trustModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs"
          onClick={() => setTrustModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#242936]">
                  <ShieldCheck className="h-4 w-4 text-[#4e73b8]" />
                  {trustModal.userAlias} · 匿名信譽摘要
                </h3>
                <p className="mt-0.5 text-[11px] text-[#8a92a4]">
                  配對成立前隱藏真實暱稱，僅公開可核對之交易信譽指標
                </p>
              </div>
              <button
                type="button"
                aria-label="關閉信譽卡"
                onClick={() => setTrustModal(null)}
                className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#faf9fc] p-3">
                <div className="text-[11px] text-[#8a92a4]">綜合信譽分</div>
                <div className="mt-0.5 font-mono text-lg font-extrabold text-[#4e73b8]">
                  {trustModal.trustScore !== null
                    ? `${trustModal.trustScore} / 100`
                    : "新手會員"}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9fc] p-3">
                <div className="text-[11px] text-[#8a92a4]">站內成交紀錄</div>
                <div className="mt-0.5 font-mono text-lg font-extrabold text-[#242936]">
                  {trustModal.completedMatches} 筆
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9fc] p-3">
                <div className="text-[11px] text-[#8a92a4]">7-11 賣貨便認證</div>
                <div className="mt-0.5 text-xs font-bold text-[#242936]">
                  {trustModal.myshipVerified
                    ? `已認證 · 取貨率 ${trustModal.myshipPickupRate ?? 90}%+`
                    : "尚未申請認證"}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9fc] p-3">
                <div className="text-[11px] text-[#8a92a4]">配對確認率 / 異常</div>
                <div className="mt-0.5 text-xs font-bold text-[#242936]">
                  {trustModal.confirmRate !== null
                    ? `${trustModal.confirmRate}%`
                    : "尚無紀錄"}{" "}
                  · 異常 {trustModal.disputeCount} 次
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[#f0ecf6] bg-[#faf8fc] px-3 py-2 text-[11px] leading-relaxed text-[#646c7d]">
              加入月份：<span className="font-mono">{trustModal.memberSince}</span>
              <br />
              信譽分計算：基礎 80 分 ＋ 賣貨便 90%+ 認證加權 ＋ 站內成交加權 − 異常違約扣分。
              <Link
                href="/guide"
                onClick={() => setTrustModal(null)}
                className="ml-1 font-semibold text-[#4e73b8] underline"
              >
                查看詳細規則
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Category Price Drop Alert Modal (P1-6) */}
      {priceAlertOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs"
          onClick={() => setPriceAlertOpen(false)}
        >
          <form
            onSubmit={handleSavePriceAlert}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#242936]">
                <Bell className="h-4 w-4 text-[#4e73b8]" />
                設定分類到價提醒
              </h3>
              <button
                type="button"
                aria-label="關閉到價提醒"
                onClick={() => setPriceAlertOpen(false)}
                className="rounded-lg p-1 text-[#8c94a6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <p className="leading-relaxed text-[#7a8294]">
                當「{category.groupName} {category.memberName} · {category.albumTitle}」有新售卡單開價<strong>低於或等於</strong>您的目標價時，系統將發送通知提醒。
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  目標通知價（NT$ 1 ～ 100,000）
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={priceAlertInput}
                  onChange={(e) => setPriceAlertInput(e.target.value)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-right font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
                />
              </div>
              <div className="flex items-center gap-2">
                {activePriceAlert && (
                  <button
                    type="button"
                    disabled={priceAlertSaving}
                    onClick={handleRemovePriceAlert}
                    className="rounded-xl border border-[#f0d5df] bg-[#fdf4f7] px-3 py-2 text-xs font-semibold text-[#cf5e85]"
                  >
                    取消提醒
                  </button>
                )}
                <button
                  type="submit"
                  disabled={priceAlertSaving}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2 font-bold text-white"
                >
                  {priceAlertSaving ? "儲存中..." : "開啟到價提醒"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Report Photo Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-xs rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#242936]">
                <Flag className="h-4 w-4 text-[#cf5e85]" />
                檢舉違規照片
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-lg p-1 text-[#8c94a6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <p className="text-[#7a8294]">
                檢舉將送至管理員後台審查，確認違規將立即下架照片並通知上傳者。
              </p>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936]"
              >
                <option value="照片含有聯絡方式（LINE / IG / 電話等）">
                  照片含有聯絡方式（LINE / IG / 電話等）
                </option>
                <option value="疑似盜圖或非本人實拍">疑似盜圖或非本人實拍</option>
                <option value="照片含不當或違規內容">照片含不當或違規內容</option>
              </select>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#cf5e85] py-2 font-bold text-white"
              >
                送出檢舉
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Lightbox with Report Button */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#1f2430]/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setZoomPhoto(null)}
            className="absolute top-4 right-4 rounded-full bg-white/90 p-2 text-[#242936]"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomPhoto.url}
            alt="放大檢視"
            className="max-h-[80vh] max-w-[90vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setReportTarget({
                listingId: zoomPhoto.listingId,
                slot: zoomPhoto.slot,
                url: zoomPhoto.url,
              });
              setZoomPhoto(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-white/90 px-4 py-1.5 text-xs font-semibold text-[#cf5e85] hover:bg-white"
          >
            <Flag className="h-3.5 w-3.5" />
            檢舉此照片（含聯絡方式或不當內容）
          </button>
        </div>
      )}
    </div>
  );
}
