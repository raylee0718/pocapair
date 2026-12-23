"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  CheckCircle2,
  Clock,
  Heart,
  Lock,
  LogIn,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { CardCategory, FeeLedgerItem, MarketListing } from "@/types/market";
import { calculatePlatformFee, formatTWD } from "@/lib/fees";
import {
  fetchCategoriesWithStats,
  getCachedCategoriesWithStats,
  mapPublicListingRow,
} from "@/lib/listingService";
import { trackFunnelEvent } from "@/lib/analytics";
import { WalletModal } from "@/components/portfolio/WalletModal";
import { MyshipVerificationCard } from "@/components/portfolio/MyshipVerificationCard";
import { FeeConfirmModal } from "@/components/trading/FeeConfirmModal";
import {
  MatchChatModal,
  MatchedRecordView,
} from "@/components/trading/MatchChatModal";

type PortfolioTab = "proposals" | "listings" | "matches" | "favorites" | "ledger";

interface ProposalView {
  id: string;
  categoryId: string;
  groupName: string;
  memberName: string;
  albumTitle: string;
  myRole: "BUY" | "SELL";
  myAlias: string;
  opponentAlias: string;
  proposalType: "AUTO_RECOMMEND" | "BUY_NOW" | "I_HAVE_THIS" | "COUNTER_OFFER";
  proposedPrice: number;
  quantity: number;
  feePerSide: number;
  conditionTier: "S" | "A";
  cardFrontImage?: string | null;
  cardBackImage?: string | null;
  buyerConfirmed: boolean;
  sellerConfirmed: boolean;
  status: string;
  expiresAt: string;
}

interface PriceDiffAlert {
  id: string;
  title: string;
  description: string;
  myListingId?: string;
  suggestedPrice?: number;
  opponentPhoto?: string | null;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

function hoursLeft(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return "已逾時";
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hrs} 小時 ${mins} 分`;
}

function daysLeft(iso: string): number {
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
}

export default function PortfolioPage() {
  const { user, openAuthModal, loginDemo } = useAuth();
  const {
    state: tradingState,
    toggleWatchlist,
    refreshExchangeState,
  } = useTrading();
  const [activeTab, setActiveTab] = useState<PortfolioTab>("proposals");
  const [wallet, setWallet] = useState({ available: 0, bonus: 0, frozen: 0 });
  const [proposals, setProposals] = useState<ProposalView[]>([]);
  const [myListings, setMyListings] = useState<MarketListing[]>([]);
  const [matchedRecords, setMatchedRecords] = useState<MatchedRecordView[]>([]);
  const [ledger, setLedger] = useState<FeeLedgerItem[]>([]);
  const [allCategories, setAllCategories] = useState<CardCategory[]>(
    () => getCachedCategoriesWithStats() ?? []
  );
  const [priceDiffAlerts, setPriceDiffAlerts] = useState<PriceDiffAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const lastExpireCheckRef = useRef<number>(0);
  const realtimeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [walletModal, setWalletModal] = useState<"deposit" | "withdraw" | null>(
    null
  );
  const [chatMatch, setChatMatch] = useState<MatchedRecordView | null>(null);

  // Fee confirmation before confirming proposal or one-click price adjustment
  const [confirmProposal, setConfirmProposal] = useState<ProposalView | null>(
    null
  );
  const [confirmPriceDiff, setConfirmPriceDiff] =
    useState<PriceDiffAlert | null>(null);
  const [counteringProposal, setCounteringProposal] =
    useState<ProposalView | null>(null);
  const [counterInput, setCounterInput] = useState("");
  const [acting, setActing] = useState(false);

  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;

  const loadData = useCallback(
    async (silent = false) => {
      if (!user || isLocalGuest || !isSupabaseConfigured || !supabase) {
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      // Run stale-record expiration in background (throttled to once every 3 minutes)
      if (Date.now() - lastExpireCheckRef.current > 3 * 60 * 1000) {
        lastExpireCheckRef.current = Date.now();
        supabase.rpc("expire_stale_records_rpc").then(
          () => {},
          () => {}
        );
      }

      const [profRes, propRes, listRes, matchRes, ledgerRes, notifRes] =
        await Promise.all([
        supabase
          .from("profiles")
          .select("available_twd, bonus_twd, frozen_twd")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("match_proposals")
          .select(
            "*, card_categories(group_name, member_name, album_title)"
          )
          .in("status", ["PENDING_BUYER", "PENDING_SELLER"])
          .order("optional_match_score", { ascending: false })
          .order("created_at", { ascending: true }),
        supabase
          .from("public_listings_view")
          .select("*")
          .eq("is_mine", true)
          .order("created_at", { ascending: false }),
        supabase
          .from("matched_records")
          .select("*, card_categories(group_name, member_name, album_title)")
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("fee_ledger")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(60),
        supabase
          .from("user_notifications")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_archived", false)
          .eq("kind", "PRICE_DIFF")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

    if (profRes.data) {
      setWallet({
        available: (profRes.data.available_twd as number) ?? 0,
        bonus: (profRes.data.bonus_twd as number) ?? 0,
        frozen: (profRes.data.frozen_twd as number) ?? 0,
      });
    }

    setProposals(
      ((propRes.data ?? []) as Record<string, unknown>[]).map((r) => {
        const cat = r.card_categories as Record<string, string> | null;
        const isBuyer = r.buyer_id === user.id;
        return {
          id: r.id as string,
          categoryId: r.category_id as string,
          groupName: cat?.group_name ?? "",
          memberName: cat?.member_name ?? "",
          albumTitle: cat?.album_title ?? "",
          myRole: isBuyer ? "BUY" : "SELL",
          myAlias: isBuyer
            ? (r.buyer_alias as string)
            : (r.seller_alias as string),
          opponentAlias: isBuyer
            ? (r.seller_alias as string)
            : (r.buyer_alias as string),
          proposalType: r.proposal_type as ProposalView["proposalType"],
          proposedPrice: r.proposed_price as number,
          quantity: r.quantity as number,
          feePerSide: r.fee_per_side as number,
          conditionTier: r.condition_tier as "S" | "A",
          cardFrontImage: (r.card_front_image as string | null) ?? null,
          cardBackImage: (r.card_back_image as string | null) ?? null,
          buyerConfirmed: Boolean(r.buyer_confirmed),
          sellerConfirmed: Boolean(r.seller_confirmed),
          status: r.status as string,
          expiresAt: r.expires_at as string,
        };
      })
    );

    setMyListings(
      ((listRes.data ?? []) as Record<string, unknown>[]).map(
        mapPublicListingRow
      )
    );

    setMatchedRecords(
      ((matchRes.data ?? []) as Record<string, unknown>[])
        .filter((r) => r.buyer_id !== r.seller_id)
        .map((r) => {
        const cat = r.card_categories as Record<string, string> | null;
        const isBuyer = r.buyer_id === user.id;
        return {
          id: r.id as string,
          categoryId: r.category_id as string,
          groupName: cat?.group_name ?? "",
          memberName: cat?.member_name ?? "",
          albumTitle: cat?.album_title ?? "",
          myRole: isBuyer ? "BUY" : "SELL",
          partnerNickname: isBuyer
            ? (r.seller_nickname as string)
            : (r.buyer_nickname as string),
          price: r.price as number,
          quantity: r.quantity as number,
          conditionTier: r.condition_tier as "S" | "A",
          cardPhotoUrl: (r.card_photo_url as string | null) ?? null,
          myFee: isBuyer ? (r.buyer_fee as number) : (r.seller_fee as number),
          createdAt: r.created_at as string,
        };
      })
    );

    setLedger(
      ((ledgerRes.data ?? []) as Record<string, unknown>[]).map((r) => ({
        id: r.id as string,
        listingId: (r.listing_id as string | null) ?? null,
        kind: r.kind as FeeLedgerItem["kind"],
        amountTwd: r.amount_twd as number,
        note: r.note as string,
        createdAt: r.created_at as string,
      }))
    );

    setPriceDiffAlerts(
      ((notifRes.data ?? []) as Record<string, unknown>[]).map((n) => {
        const meta = (n.meta as Record<string, unknown>) ?? {};
        return {
          id: n.id as string,
          title: n.title as string,
          description: n.description as string,
          myListingId: meta.myListingId as string | undefined,
          suggestedPrice: meta.suggestedPrice as number | undefined,
          opponentPhoto: (meta.opponentPhoto as string | null) ?? null,
        };
      })
    );

    setLoading(false);
  },
  [user, isLocalGuest]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    fetchCategoriesWithStats().then(setAllCategories);
  }, []);

  // Debounced silent Realtime sync + window focus/visibility sync (fixes P0-3 dual-tab count lag!)
  useEffect(() => {
    if (!user || isLocalGuest || !isSupabaseConfigured || !supabase) return;
    const client = supabase;

    const scheduleSilentSync = () => {
      if (realtimeTimerRef.current) clearTimeout(realtimeTimerRef.current);
      realtimeTimerRef.current = setTimeout(() => {
        loadData(true);
        refreshExchangeState();
      }, 200);
    };

    const channel = client
      .channel(`portfolio-live-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${user.id}`,
        },
        scheduleSilentSync
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "listings" },
        scheduleSilentSync
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_proposals" },
        scheduleSilentSync
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matched_records" },
        scheduleSilentSync
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_notifications",
          filter: `user_id=eq.${user.id}`,
        },
        scheduleSilentSync
      )
      .subscribe();

    const handleFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        scheduleSilentSync();
      }
    };

    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    // Lightweight 10-second fallback silent poll while tab is visible (guarantees dual-account sync!)
    const fallbackPoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadData(true);
        refreshExchangeState();
      }
    }, 10000);

    return () => {
      if (realtimeTimerRef.current) clearTimeout(realtimeTimerRef.current);
      clearInterval(fallbackPoll);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
      client.removeChannel(channel);
    };
  }, [user, isLocalGuest, loadData, refreshExchangeState]);

  const favoriteCategories = allCategories.filter((c) =>
    tradingState.watchlist.includes(c.id)
  );

  const handleProposalDecision = async (
    proposalId: string,
    decision: "CONFIRM" | "REJECT" | "COUNTER",
    counterPrice?: number
  ) => {
    if (!supabase || acting) return;
    setActing(true);
    setBanner(null);
    try {
      const { data, error } = await supabase.rpc("respond_proposal_rpc", {
        p_proposal_id: proposalId,
        p_decision: decision,
        p_counter_price: counterPrice ?? null,
      });
      if (error || !data?.ok) {
        if (error) console.error("[PocaPair respond_proposal_rpc]", error);
        setBanner({
          type: "err",
          text: data?.error ?? "操作失敗，請稍後再試",
        });
      } else {
        if (data.status === "CONFIRMED") {
          setProposals((prev) => prev.filter((item) => item.id !== proposalId));
          trackFunnelEvent("MATCH_CONFIRMED", {
            proposalId,
            matchId: data.matchId,
            feeDeducted: data.feeDeducted ?? 10,
          });
          setBanner({
            type: "ok",
            text: `配對成立！已扣除配對服務費 ${formatTWD(data.feeDeducted ?? 10)}，請至「已配對紀錄」開啟私訊討論 7-11 賣貨便！`,
          });
          setActiveTab("matches");
        } else if (data.status === "PENDING_SELLER") {
          setProposals((prev) =>
            prev.map((item) =>
              item.id === proposalId
                ? { ...item, buyerConfirmed: true, status: "PENDING_SELLER" }
                : item
            )
          );
          setBanner({
            type: "ok",
            text: "已確認是這張！系統已通知賣家於 24 小時內確認「仍可出售」。",
          });
        } else if (data.status === "COUNTERED") {
          setBanner({ type: "ok", text: "已送出還價，等待對方回應。" });
        } else {
          setProposals((prev) => prev.filter((item) => item.id !== proposalId));
          setBanner({
            type: "ok",
            text: "已拒絕此筆推薦，雙方均不扣費，您的掛單維持有效。",
          });
        }
        setConfirmProposal(null);
        setCounteringProposal(null);
        await Promise.all([loadData(true), refreshExchangeState()]);
      }
    } finally {
      setActing(false);
    }
  };

  const handleOneClickAdjustPrice = async (alert: PriceDiffAlert) => {
    if (!supabase || !alert.myListingId || !alert.suggestedPrice || acting)
      return;
    setActing(true);
    try {
      const { data, error } = await supabase.rpc("update_listing_price_rpc", {
        p_listing_id: alert.myListingId,
        p_new_price: alert.suggestedPrice,
      });
      if (error || !data?.ok) {
        setBanner({
          type: "err",
          text: data?.error ?? error?.message ?? "改價失敗",
        });
      } else {
        await supabase.from("user_notifications").delete().eq("id", alert.id);
        setBanner({
          type: "ok",
          text: `已一鍵改價為 ${formatTWD(alert.suggestedPrice)}，系統已自動觸發配對推薦！`,
        });
        setConfirmPriceDiff(null);
        await Promise.all([loadData(), refreshExchangeState()]);
      }
    } finally {
      setActing(false);
    }
  };

  const handleRenewListing = async (listingId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("renew_listing_rpc", {
      p_listing_id: listingId,
    });
    if (error || !data?.ok) {
      setBanner({ type: "err", text: data?.error ?? error?.message ?? "續掛失敗" });
    } else {
      setBanner({ type: "ok", text: `已續掛延長 ${data.ttlDays ?? 14} 天！` });
      await loadData();
    }
  };

  const handleCancelListing = async (listingId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("cancel_listing_rpc", {
      p_listing_id: listingId,
    });
    if (error || !data?.ok) {
      if (error) console.error("[PocaPair cancel_listing_rpc]", error);
      setBanner({ type: "err", text: data?.error ?? "撤單失敗，請稍後再試" });
    } else {
      const refundFee = Number(data.refundFee ?? 0);
      const refundBonus = Number(data.refundBonus ?? 0);
      const refundAvail = Number(data.refundAvail ?? 0);
      // Immediate optimistic UI update so cancelled listing & unlocked balance update instantly
      setMyListings((prev) => prev.filter((item) => item.id !== listingId));
      setWallet((prev) => ({
        available: prev.available + refundAvail,
        bonus: prev.bonus + refundBonus,
        frozen: Math.max(0, prev.frozen - refundFee),
      }));
      let refundText = `已撤銷掛單，解凍手續費 ${formatTWD(refundFee)} 已退回可用儲值餘額。`;
      if (refundBonus > 0 && refundAvail > 0) {
        refundText = `已撤銷掛單，解凍手續費已退回折抵金 ${formatTWD(refundBonus)} 與可用儲值餘額 ${formatTWD(refundAvail)}。`;
      } else if (refundBonus > 0) {
        refundText = `已撤銷掛單，解凍手續費 ${formatTWD(refundBonus)} 已退回折抵金。`;
      }
      setBanner({
        type: "ok",
        text: refundText,
      });
      await Promise.all([loadData(), refreshExchangeState()]);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#ebe6f2] bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#cf5e85]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#242936]">
          登入管理錢包、掛單與配對私訊
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#7a8294]">
          查看可用餘額、凍結金額與手續費紀錄，並於配對成立後開啟私訊討論 7-11 賣貨便。
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-sm font-bold text-white hover:opacity-95"
          >
            <LogIn className="h-4 w-4" />
            登入帳號
          </button>
          <button
            type="button"
            onClick={() => loginDemo()}
            className="w-full rounded-xl border border-[#e6d5e8] bg-gradient-to-r from-[#fdf5f8] to-[#f2f5fc] py-2.5 text-xs font-semibold text-[#cf5e85]"
          >
            免註冊・一鍵體驗
          </button>
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2.5 text-xs font-medium text-[#525969]"
          >
            還沒有帳號？免費註冊開始使用
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Anonymous Demo Account Banner */}
      {!isLocalGuest && user.isAnonymous && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#dfe6f5] bg-[#f4f7fd] px-4 py-3 text-xs sm:flex-row sm:items-center">
          <div className="text-[#4b5263]">
            <strong className="text-[#4e73b8]">免註冊體驗帳號（互動展示中）：</strong>
            您已自動獲配專屬體驗帳號與不可提領之體驗折抵金，可直接掛單、出價、配對確認與私訊；若要永久保存紀錄或進行實付儲值提領，歡迎隨時註冊正式帳號。
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="shrink-0 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-1.5 text-xs font-bold text-white"
          >
            註冊正式帳號
          </button>
        </div>
      )}

      {/* Guest Read-Only Mode Banner (Fallback if anonymous auth is disabled) */}
      {isLocalGuest && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#f2d5e0] bg-[#fdf4f7] px-4 py-3 text-xs sm:flex-row sm:items-center">
          <div className="text-[#525969]">
            <strong className="text-[#cf5e85]">唯讀試玩模式：</strong>
            免註冊體驗帳號僅供瀏覽介面，無法正式掛單、確認配對或開啟私訊。註冊正式帳號並完成小額儲值後即可使用完整撮合功能。
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="shrink-0 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-1.5 text-xs font-bold text-white"
          >
            免費註冊正式帳號
          </button>
        </div>
      )}

      {/* Wallet Overview: Real Paid Balance + Frozen (+ Optional Promo/Demo Bonus only when > 0) */}
      <div
        className={`grid grid-cols-1 gap-3 ${
          wallet.bonus > 0 ? "md:grid-cols-3" : "sm:grid-cols-2"
        }`}
      >
        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#646c7d]">
              可用儲值餘額
            </span>
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setWalletModal("deposit")}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#fcebf1] px-2.5 py-1 font-semibold text-[#cf5e85] hover:bg-[#f8dce7]"
              >
                <ArrowDownToLine className="h-3 w-3" />
                儲值
              </button>
              <button
                type="button"
                onClick={() => setWalletModal("withdraw")}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#ebf1fb] px-2.5 py-1 font-semibold text-[#4e73b8] hover:bg-[#dce6f7]"
              >
                <ArrowUpFromLine className="h-3 w-3" />
                提領
              </button>
            </div>
          </div>
          <div className="font-mono text-2xl font-bold text-[#242936] tabular-nums">
            {formatTWD(wallet.available)}
          </div>
          <div className="text-[11px] text-[#8a92a4]">
            可用儲值餘額或折抵金凍結配對服務費；未使用之實付餘額可申請提領退款
          </div>
        </div>

        {wallet.bonus > 0 && (
          <div className="flex flex-col justify-between gap-2 rounded-2xl border border-[#e9dceb] bg-gradient-to-br from-[#fdf5f8] to-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#cf5e85]">
                活動／體驗折抵金（優先折抵）
              </span>
              <span className="rounded-full bg-[#fce7f0] px-2 py-0.5 text-[10px] font-bold text-[#cf5e85]">
                不可提領
              </span>
            </div>
            <div className="font-mono text-2xl font-bold text-[#cf5e85] tabular-nums">
              {formatTWD(wallet.bonus)}
            </div>
            <div className="text-[11px] text-[#7a8294]">
              僅限折抵站內配對服務費，不得提領或折換現金
            </div>
          </div>
        )}

        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#646c7d]">
              凍結金額（掛單暫凍）
            </span>
            <button
              type="button"
              onClick={() => loadData(false)}
              className="rounded-full border border-[#e6e1ee] p-1 text-[#7a8294] hover:text-[#242936]"
              title="重新整理"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="font-mono text-2xl font-bold text-[#4e73b8] tabular-nums">
            {formatTWD(wallet.frozen)}
          </div>
          <div className="text-[11px] text-[#8a92a4]">
            配對成立才正式扣款；撤單／14 天到期全額解凍退回原帳戶
          </div>
        </div>
      </div>

      {/* 7-11 MyShip Credit Verification */}
      <MyshipVerificationCard />

      {/* ±10% Price-Diff Alerts with One-Click Price Adjustment */}
      {priceDiffAlerts.length > 0 && (
        <div className="space-y-2">
          {priceDiffAlerts.map((al) => (
            <div
              key={al.id}
              className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#e9dceb] bg-gradient-to-r from-[#fdf2f6] via-white to-[#eef3fc] p-4 shadow-2xs sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3">
                {al.opponentPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={al.opponentPhoto}
                    alt="對方小卡"
                    className="h-12 w-10 rounded-lg border border-[#e6e1ee] object-cover"
                  />
                )}
                <div className="text-xs">
                  <div className="flex items-center gap-1 font-bold text-[#cf5e85]">
                    <Bell className="h-3.5 w-3.5" />
                    {al.title}
                  </div>
                  <p className="mt-0.5 text-[#525969]">{al.description}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {al.myListingId && al.suggestedPrice && (
                  <button
                    type="button"
                    onClick={() => setConfirmPriceDiff(al)}
                    className="rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                  >
                    一鍵改價為 {formatTWD(al.suggestedPrice)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await supabase
                      ?.from("user_notifications")
                      .delete()
                      .eq("id", al.id);
                    setPriceDiffAlerts((prev) =>
                      prev.filter((x) => x.id !== al.id)
                    );
                  }}
                  className="rounded-full p-1 text-[#9ca3b5] hover:text-[#242936]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-medium ${
            banner.type === "ok"
              ? "bg-[#ebf1fb] text-[#4e73b8]"
              : "bg-[#fdf2f6] text-[#cf5e85]"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-6 overflow-x-auto border-b border-[#e8e3f0] text-sm">
        {(
          [
            ["proposals", `待確認配對 / 還價（${proposals.length}）`],
            ["listings", `我的掛單（${myListings.length}）`],
            ["matches", `已配對紀錄（${matchedRecords.length}）`],
            ["favorites", `我的收藏（${favoriteCategories.length}）`],
            ["ledger", `手續費扣款紀錄（${ledger.length}）`],
          ] as [PortfolioTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`shrink-0 border-b-2 pb-3 font-semibold transition-colors ${
              activeTab === key
                ? "border-[#e58aa8] text-[#242936]"
                : "border-transparent text-[#8a92a4] hover:text-[#242936]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PENDING PROPOSALS & COUNTER OFFERS */}
      {activeTab === "proposals" && (
        <div className="space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              載入中...
            </div>
          ) : proposals.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              目前沒有待確認的配對推薦或還價。
            </div>
          ) : (
            proposals.map((p) => {
              const myTurn =
                (p.myRole === "BUY" && p.status === "PENDING_BUYER") ||
                (p.myRole === "SELL" && p.status === "PENDING_SELLER");

              const confirmBtnLabel =
                p.proposalType === "COUNTER_OFFER"
                  ? "接受還價"
                  : p.myRole === "BUY"
                    ? "確認是這張"
                    : "確認仍可出售";

              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    {p.cardFrontImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.cardFrontImage}
                        alt="實拍照片"
                        className="h-20 w-16 shrink-0 rounded-xl border border-[#e6e1ee] object-cover"
                      />
                    )}
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#fdf2f6] px-2 py-0.5 text-[10px] font-bold text-[#cf5e85]">
                          {p.proposalType === "AUTO_RECOMMEND" && "系統配對推薦"}
                          {p.proposalType === "BUY_NOW" && "買家立即購買"}
                          {p.proposalType === "I_HAVE_THIS" && "賣家回報我有這張"}
                          {p.proposalType === "COUNTER_OFFER" && "還價提案"}
                        </span>
                        <span className="font-mono font-bold text-[#242936]">
                          我的：{p.myAlias}
                        </span>
                        <span className="text-[#b0b6c6]">↔</span>
                        <span className="font-mono font-bold text-[#4e73b8]">
                          對方：{p.opponentAlias}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-[#8a92a4]">
                          <Clock className="h-3 w-3" />
                          剩餘 {hoursLeft(p.expiresAt)}
                        </span>
                      </div>
                      <div className="font-bold text-[#242936]">
                        {p.groupName} {p.memberName} · {p.albumTitle}（
                        {p.conditionTier} 級）
                      </div>
                      <div className="text-[#525969]">
                        配對價：
                        <strong className="font-mono text-[#242936]">
                          {formatTWD(p.proposedPrice)}
                        </strong>{" "}
                        × {p.quantity} 張 · 成立時手續費{" "}
                        <strong className="font-mono text-[#cf5e85]">
                          {formatTWD(p.feePerSide)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {myTurn ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmProposal(p)}
                        className="rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                      >
                        {confirmBtnLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCounteringProposal(p);
                          setCounterInput(String(p.proposedPrice));
                        }}
                        className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8]"
                      >
                        還價
                      </button>
                      <button
                        type="button"
                        onClick={() => handleProposalDecision(p.id, "REJECT")}
                        className="rounded-xl border border-[#f0d5df] bg-[#fdf4f7] px-3 py-2 text-xs font-semibold text-[#cf5e85]"
                      >
                        {p.myRole === "BUY" ? "不是這張" : "拒絕"}
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-[#f4f1f8] px-3 py-1.5 text-xs font-semibold text-[#7a8294]">
                      等待 {p.opponentAlias} 於 24 小時內確認中...
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MY ACTIVE LISTINGS (14-day expiry + 1-click renew + cancel) */}
      {activeTab === "listings" && (
        <div className="space-y-3">
          {myListings.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              目前沒有進行中的售卡單或徵卡單，
              <Link href="/" className="font-semibold text-[#4e73b8] hover:underline">
                前往小卡市集建立掛單
              </Link>
            </div>
          ) : (
            myListings.map((l) => {
              const remDays = daysLeft(l.expiresAt);
              const nearExpiry = remDays <= 2;
              return (
                <div
                  key={l.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          l.side === "BUY"
                            ? "bg-[#fcebf1] text-[#cf5e85]"
                            : "bg-[#ebf1fb] text-[#4e73b8]"
                        }`}
                      >
                        {l.side === "BUY" ? "徵卡單" : "售卡單"}
                      </span>
                      <Link
                        href={`/category/${l.categoryId}`}
                        className="font-bold text-[#242936] hover:text-[#4e73b8]"
                      >
                        {l.groupName} {l.memberName} · {l.albumTitle}
                      </Link>
                      <span className="font-mono text-[#7a8294]">
                        （{l.conditionTier === "S_OR_A" ? "S/A皆可" : `${l.conditionTier}級`}）
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#7a8294]">
                      <span>
                        掛價：
                        <strong className="font-mono text-[#242936]">
                          {formatTWD(l.price)}
                        </strong>
                      </span>
                      <span>剩餘 {l.remainingQty} 張</span>
                      <span>凍結手續費 {formatTWD(l.frozenFeeTwd)}</span>
                      <span
                        className={
                          nearExpiry ? "font-bold text-[#cf5e85]" : ""
                        }
                      >
                        剩餘效期 {remDays} 天
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRenewListing(l.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        nearExpiry
                          ? "bg-[#e58aa8] text-white"
                          : "border border-[#e2dde9] bg-[#faf9fc] text-[#4e73b8] hover:bg-[#eef3fc]"
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      一鍵續掛 (+14天)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelListing(l.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#f0d5df] bg-[#fdf4f7] px-3 py-1.5 text-xs font-semibold text-[#cf5e85]"
                    >
                      <XCircle className="h-3 w-3" />
                      撤單解凍
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: MATCHED RECORDS (Real nickname unlocked + 1-on-1 Private Chat!) */}
      {activeTab === "matches" && (
        <div className="space-y-3">
          {matchedRecords.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              尚無已成立的配對紀錄。配對成立並扣除手續費後，即可在此顯示對方暱稱並開啟私訊！
            </div>
          ) : (
            matchedRecords.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3">
                  {m.cardPhotoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.cardPhotoUrl}
                      alt="成交小卡"
                      className="h-14 w-11 rounded-lg border border-[#e6e1ee] object-cover"
                    />
                  )}
                  <div className="space-y-0.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4e73b8]" />
                      <span className="font-bold text-[#242936]">
                        {m.groupName} {m.memberName} · {m.albumTitle}（
                        {m.conditionTier} 級）
                      </span>
                    </div>
                    <div className="text-[#525969]">
                      對方暱稱：
                      <strong className="text-[#cf5e85]">
                        {m.partnerNickname}
                      </strong>{" "}
                      · 成交價{" "}
                      <strong className="font-mono">
                        {formatTWD(m.price)}
                      </strong>{" "}
                      × {m.quantity} 張 · 已扣手續費 {formatTWD(m.myFee)}
                    </div>
                    <div className="text-[11px] text-[#8a92a4]">
                      {formatDateTime(m.createdAt)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setChatMatch(m)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  開啟私訊（討論賣貨便）
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: FAVORITES (My Watchlist Categories) */}
      {activeTab === "favorites" && (
        <div className="space-y-3">
          {favoriteCategories.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              尚未收藏任何小卡分類。前往
              <Link
                href="/"
                className="mx-1 font-semibold text-[#4e73b8] hover:underline"
              >
                小卡市集
              </Link>
              點擊愛心，即可快速追蹤心儀的團體與成員分類！
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {favoriteCategories.map((cat) => {
                const label = `${cat.groupName} ${cat.memberName} · ${cat.albumTitle}`;
                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs transition-colors hover:border-[#dcd4e8]"
                  >
                    <Link
                      href={`/category/${cat.id}`}
                      className="min-w-0 flex-1 space-y-1"
                    >
                      <div className="truncate text-sm font-bold text-[#242936] hover:text-[#4e73b8]">
                        {cat.groupName} · {cat.memberName}
                      </div>
                      <div className="truncate text-xs text-[#646c7d]">
                        {cat.albumTitle}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px]">
                        <span className="text-[#4e73b8]">
                          售 {cat.sellCount ?? 0}
                          {cat.lowestSellPrice
                            ? ` (${formatTWD(cat.lowestSellPrice)})`
                            : ""}
                        </span>
                        <span className="text-[#cf5e85]">
                          徵 {cat.buyCount ?? 0}
                          {cat.highestBuyPrice
                            ? ` (${formatTWD(cat.highestBuyPrice)})`
                            : ""}
                        </span>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleWatchlist(cat.id, label)}
                      title="取消收藏"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#f2d5e0] bg-[#fdf2f6] text-[#e58aa8] transition-colors hover:bg-[#fce2ec]"
                    >
                      <Heart className="h-4 w-4 fill-[#e58aa8]" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FEE LEDGER (Requirement 5-7) */}
      {activeTab === "ledger" && (
        <div className="overflow-hidden rounded-2xl border border-[#ebe6f2] bg-white shadow-xs">
          {ledger.length === 0 ? (
            <div className="py-14 text-center text-xs text-[#8a92a4]">
              尚無手續費凍結或扣款紀錄
            </div>
          ) : (
            <div className="divide-y divide-[#f2eff7]">
              {ledger.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.kind === "DEDUCT"
                            ? "bg-[#fcebf1] text-[#cf5e85]"
                            : item.kind === "UNFREEZE"
                              ? "bg-[#ebf1fb] text-[#4e73b8]"
                              : "bg-[#f4f1f8] text-[#646c7d]"
                        }`}
                      >
                        {item.kind === "DEDUCT" && "正式扣款"}
                        {item.kind === "FREEZE" && "掛單凍結"}
                        {item.kind === "UNFREEZE" && "解凍退還"}
                      </span>
                      <span className="font-medium text-[#242936]">
                        {item.note}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#8a92a4]">
                      {formatDateTime(item.createdAt)}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      item.kind === "UNFREEZE"
                        ? "text-[#4e73b8]"
                        : "text-[#cf5e85]"
                    }`}
                  >
                    {item.kind === "UNFREEZE" ? "+" : "-"}
                    {formatTWD(item.amountTwd)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {walletModal && (
        <WalletModal
          initialMode={walletModal}
          onClose={() => {
            setWalletModal(null);
            loadData();
            refreshExchangeState();
          }}
        />
      )}

      {chatMatch && (
        <MatchChatModal match={chatMatch} onClose={() => setChatMatch(null)} />
      )}

      {confirmProposal && (
        <FeeConfirmModal
          title={
            confirmProposal.proposalType === "COUNTER_OFFER"
              ? "確認接受還價"
              : confirmProposal.myRole === "BUY"
                ? "確認是這張小卡"
                : "確認仍可出售"
          }
          subtitle={`${confirmProposal.groupName} ${confirmProposal.memberName} · ${confirmProposal.albumTitle}（${confirmProposal.opponentAlias}）`}
          price={confirmProposal.proposedPrice}
          quantity={confirmProposal.quantity}
          fee={confirmProposal.feePerSide}
          confirmLabel="同意並確認"
          confirmColor={confirmProposal.myRole === "BUY" ? "rose" : "serenity"}
          loading={acting}
          onConfirm={() =>
            handleProposalDecision(confirmProposal.id, "CONFIRM")
          }
          onClose={() => setConfirmProposal(null)}
        />
      )}

      {confirmPriceDiff && confirmPriceDiff.suggestedPrice && (
        <FeeConfirmModal
          title="確認一鍵改價"
          subtitle="改價後將立即符合對方條件並觸發配對推薦"
          price={confirmPriceDiff.suggestedPrice}
          quantity={1}
          fee={calculatePlatformFee(confirmPriceDiff.suggestedPrice)}
          confirmLabel="確認改價"
          confirmColor="rose"
          loading={acting}
          onConfirm={() => handleOneClickAdjustPrice(confirmPriceDiff)}
          onClose={() => setConfirmPriceDiff(null)}
        />
      )}

      {counteringProposal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <h3 className="text-sm font-bold text-[#242936]">
                向 {counteringProposal.opponentAlias} 再還價
              </h3>
              <button
                type="button"
                onClick={() => setCounteringProposal(null)}
                className="rounded-lg p-1 text-[#8c94a6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <input
                type="number"
                min={1}
                step={1}
                value={counterInput}
                onChange={(e) => setCounterInput(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-right font-mono text-sm font-bold text-[#242936]"
              />
              <button
                type="button"
                disabled={acting || Number(counterInput) < 1}
                onClick={() =>
                  handleProposalDecision(
                    counteringProposal.id,
                    "COUNTER",
                    Math.round(Number(counterInput))
                  )
                }
                className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 font-bold text-white"
              >
                送出還價
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
