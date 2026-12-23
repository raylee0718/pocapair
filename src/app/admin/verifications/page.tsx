"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Disc3,
  Flag,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  X,
  XCircle,
  ZoomIn,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { ACTIVE_GROUP_NAMES } from "@/lib/kpopGroups";
import { formatPrice, formatTWD } from "@/lib/fees";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface AdminVerificationItem {
  id: string;
  user_id: string;
  nickname: string;
  phone_last3: string;
  pickup_rate: number;
  trade_count: number;
  screenshot_url: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface AdminAlbumItem {
  id: string;
  group_name: string;
  title: string;
  release_year: string | null;
  is_active: boolean;
}

interface AdminPhotoReportItem {
  id: string;
  listing_id: string;
  image_slot: string;
  image_url: string;
  reason: string;
  status: "PENDING" | "REMOVED" | "DISMISSED";
  admin_note: string | null;
  created_at: string;
}

interface AdminRevenueTrade {
  id: string;
  sku: string;
  group_name: string;
  member_name: string;
  card_name: string;
  tier: string;
  price: number;
  quantity: number;
  gross_amount: number;
  fee_sides: number;
  platform_fee: number;
  created_at: string;
}

interface AdminRevenueSummary {
  totalFeeTwd: number;
  todayFeeTwd: number;
  totalTrades: number;
  todayTrades: number;
  totalGmvTwd: number;
  recentTrades: AdminRevenueTrade[];
}

interface AdminLiquiditySummary {
  listingsLast7d: number;
  activeRealListings: number;
  matchSuccessRate: number | null;
  proposalsClosed: number;
  proposalsConfirmed: number;
  realMatches7d: number;
  realMatchesTotal: number;
  uniqueTraders: number;
  repeatTraders: number;
  repeatRate: number | null;
  activePriceAlerts: number;
}

type AdminSection = "albums" | "verifications" | "reports" | "revenue";
type StatusFilter = "pending" | "approved" | "rejected" | "all";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

export default function AdminDashboardPage() {
  const { user, isAuthReady, openAuthModal } = useAuth();
  const { refreshExchangeState, clearNotifications } = useTrading();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [section, setSection] = useState<AdminSection>("albums");
  const [albums, setAlbums] = useState<AdminAlbumItem[]>([]);
  const [verifications, setVerifications] = useState<AdminVerificationItem[]>(
    []
  );
  const [reports, setReports] = useState<AdminPhotoReportItem[]>([]);
  const [revenue, setRevenue] = useState<AdminRevenueSummary | null>(null);
  const [liquidity, setLiquidity] = useState<AdminLiquiditySummary | null>(null);

  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  // New Album / Event form
  const [newAlbumGroup, setNewAlbumGroup] = useState("PLAVE");
  const [newAlbumTitle, setNewAlbumTitle] = useState("");
  const [newAlbumYear, setNewAlbumYear] = useState("2025");

  const loadData = useCallback(async () => {
    if (
      !user ||
      user.id === LOCAL_GUEST_USER_ID ||
      !isSupabaseConfigured ||
      !supabase
    ) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data: prof } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    const adminFlag = Boolean(prof?.is_admin);
    setIsAdmin(adminFlag);
    if (!adminFlag) {
      setLoading(false);
      return;
    }

    const [albRes, verRes, repRes, revRes, liqRes] = await Promise.all([
      supabase
        .from("albums_events")
        .select("*")
        .order("group_name", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("myship_verifications")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("photo_reports")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.rpc("get_admin_revenue_summary_rpc"),
      supabase.rpc("get_admin_liquidity_summary_rpc"),
    ]);

    setAlbums((albRes.data ?? []) as AdminAlbumItem[]);
    setVerifications((verRes.data ?? []) as AdminVerificationItem[]);
    setReports((repRes.data ?? []) as AdminPhotoReportItem[]);
    if (liqRes.data?.ok) {
      setLiquidity(liqRes.data as AdminLiquiditySummary);
    }
    if (revRes.data?.ok) {
      setRevenue({
        totalFeeTwd: revRes.data.totalFeeTwd ?? 0,
        todayFeeTwd: revRes.data.todayFeeTwd ?? 0,
        totalTrades: revRes.data.totalTrades ?? 0,
        todayTrades: revRes.data.todayTrades ?? 0,
        totalGmvTwd: revRes.data.totalGmvTwd ?? 0,
        recentTrades: (revRes.data.recentTrades ?? []) as AdminRevenueTrade[],
      });
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (isAuthReady) loadData();
  }, [isAuthReady, loadData]);

  // Realtime auto-refresh for admin revenue, MyShip verifications & photo reports
  useEffect(() => {
    if (!isAdmin || !isSupabaseConfigured || !supabase) return;
    const channel = supabase
      .channel("pocapair-admin-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matched_records" },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "myship_verifications" },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "photo_reports" },
        () => loadData()
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [isAdmin, loadData]);

  const handleAddAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !newAlbumTitle.trim()) return;
    setBannerMsg(null);
    const { data, error } = await supabase.rpc("admin_upsert_album_event_rpc", {
      p_group_name: newAlbumGroup,
      p_title: newAlbumTitle.trim(),
      p_release_year: newAlbumYear.trim() || null,
    });
    if (error || !data?.ok) {
      setBannerMsg(data?.error ?? error?.message ?? "新增失敗");
      return;
    }
    setNewAlbumTitle("");
    setBannerMsg(`已新增「${newAlbumGroup} · ${newAlbumTitle.trim()}」`);
    await loadData();
  };

  const handleToggleAlbum = async (alb: AdminAlbumItem) => {
    if (!supabase) return;
    await supabase.rpc("admin_upsert_album_event_rpc", {
      p_group_name: alb.group_name,
      p_title: alb.title,
      p_release_year: alb.release_year,
      p_id: alb.id,
      p_is_active: !alb.is_active,
    });
    await loadData();
  };

  const handleVerifyDecision = async (
    id: string,
    decision: "approved" | "rejected"
  ) => {
    if (!supabase || actingId) return;
    setActingId(id);
    setBannerMsg(null);
    try {
      const { data, error } = await supabase.rpc(
        "review_myship_verification_rpc",
        {
          p_verification_id: id,
          p_decision: decision,
          p_admin_note: notes[id]?.trim() || null,
        }
      );
      if (error || !data?.ok) {
        setBannerMsg(data?.error ?? error?.message ?? "審核失敗");
        return;
      }
      setBannerMsg(
        decision === "approved"
          ? "已通過賣貨便驗證，會員徽章已即時顯示！"
          : "已退回該筆申請。"
      );
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleReportDecision = async (
    id: string,
    decision: "REMOVED" | "DISMISSED"
  ) => {
    if (!supabase || actingId) return;
    setActingId(id);
    setBannerMsg(null);
    try {
      const { data, error } = await supabase.rpc(
        "admin_review_photo_report_rpc",
        {
          p_report_id: id,
          p_decision: decision,
          p_admin_note: notes[id]?.trim() || null,
        }
      );
      if (error || !data?.ok) {
        setBannerMsg(data?.error ?? error?.message ?? "處理檢舉失敗");
        return;
      }
      setBannerMsg(
        decision === "REMOVED"
          ? "已下架違規照片並自動通知上傳者！"
          : "已駁回該筆檢舉。"
      );
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleResetDemoState = async () => {
    if (!supabase || resettingDemo) return;
    setResettingDemo(true);
    setBannerMsg(null);
    try {
      const { data, error } = await supabase.rpc("admin_reset_demo_state_rpc");
      if (error || !data?.ok) {
        setBannerMsg(data?.error ?? error?.message ?? "重置 Demo 狀態失敗");
        return;
      }
      setShowResetModal(false);
      clearNotifications();
      await Promise.all([loadData(), refreshExchangeState()]);
      setBannerMsg(
        `已重置 Demo 狀態！清除 ${data.cancelledListings ?? 0} 筆測試掛單、${data.archivedMatches ?? 0} 筆測試成交，帳號折抵金已回復 NT$ 500（13 個熱門示範市集已保留）。`
      );
    } finally {
      setResettingDemo(false);
    }
  };

  if (!isAuthReady || loading) {
    return (
      <div className="py-20 text-center text-sm text-[#8a92a4]">
        載入管理員後台中...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto my-14 max-w-md rounded-2xl border border-[#ebe6f2] bg-white p-8 text-center shadow-xs">
        <Lock className="mx-auto h-8 w-8 text-[#cf5e85]" />
        <h1 className="mt-3 text-base font-bold text-[#242936]">
          PocaPair 管理員後台
        </h1>
        <button
          type="button"
          onClick={() => openAuthModal("login")}
          className="mt-5 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-5 py-2.5 text-xs font-bold text-white"
        >
          登入帳號
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto my-14 max-w-md rounded-2xl border border-[#ebe6f2] bg-white p-8 text-center shadow-xs">
        <Lock className="mx-auto h-8 w-8 text-[#cf5e85]" />
        <h1 className="mt-3 text-base font-bold text-[#242936]">權限不足</h1>
        <p className="mt-1 text-xs text-[#7a8294]">此頁面僅限平台管理員存取。</p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#4e73b8] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回小卡市集
        </Link>
      </div>
    );
  }

  const pendingVerCount = verifications.filter(
    (v) => v.status === "pending"
  ).length;
  const pendingRepCount = reports.filter((r) => r.status === "PENDING").length;
  const filteredVer =
    filter === "all"
      ? verifications
      : verifications.filter((v) => v.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/portfolio"
            className="inline-flex items-center gap-1 text-xs text-[#7a8294] hover:text-[#242936]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回個人頁
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-lg font-bold text-[#242936]">
            <ShieldCheck className="h-5 w-5 text-[#4e73b8]" />
            PocaPair 管理員後台
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowResetModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#f2c8d6] bg-[#fff7fa] px-3.5 py-2 text-xs font-semibold text-[#c14d76] transition hover:bg-[#fceaf1]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置 Demo 狀態
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e2dde9] bg-white px-3.5 py-2 text-xs font-medium text-[#525969] hover:bg-[#f7f5fa]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新整理
          </button>
        </div>
      </div>

      {/* 4 Tabs */}
      <div className="flex items-center gap-5 overflow-x-auto border-b border-[#e8e3f0] text-sm">
        <button
          type="button"
          onClick={() => setSection("albums")}
          className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 font-semibold ${
            section === "albums"
              ? "border-[#7d9cd4] text-[#242936]"
              : "border-transparent text-[#8a92a4]"
          }`}
        >
          <Disc3 className="h-4 w-4 text-[#4e73b8]" />
          專輯／活動維護（{albums.length}）
        </button>
        <button
          type="button"
          onClick={() => setSection("verifications")}
          className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 font-semibold ${
            section === "verifications"
              ? "border-[#e58aa8] text-[#242936]"
              : "border-transparent text-[#8a92a4]"
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-[#cf5e85]" />
          賣貨便取貨率審核
          {pendingVerCount > 0 && (
            <span className="rounded-full bg-[#fce7f0] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#cf5e85]">
              {pendingVerCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection("reports")}
          className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 font-semibold ${
            section === "reports"
              ? "border-[#cf5e85] text-[#242936]"
              : "border-transparent text-[#8a92a4]"
          }`}
        >
          <Flag className="h-4 w-4 text-[#cf5e85]" />
          照片檢舉處理
          {pendingRepCount > 0 && (
            <span className="rounded-full bg-[#fce7f0] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#cf5e85]">
              {pendingRepCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection("revenue")}
          className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-3 font-semibold ${
            section === "revenue"
              ? "border-[#4e73b8] text-[#242936]"
              : "border-transparent text-[#8a92a4]"
          }`}
        >
          <Coins className="h-4 w-4 text-[#4e73b8]" />
          平台手續費營收
        </button>
      </div>

      {bannerMsg && (
        <div className="rounded-xl bg-[#ebf1fb] px-4 py-2.5 text-xs font-medium text-[#4e73b8]">
          {bannerMsg}
        </div>
      )}

      {/* TAB 1: ALBUMS / EVENTS MANAGEMENT */}
      {section === "albums" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddAlbum}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:grid-cols-12"
          >
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                團體（可搜尋）
              </label>
              <SearchableSelect
                options={ACTIVE_GROUP_NAMES}
                value={newAlbumGroup}
                onChange={setNewAlbumGroup}
                placeholder="選擇團體"
                searchPlaceholder="輸入團名搜尋..."
                emptyText="找不到此團體"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                專輯／活動名稱
              </label>
              <input
                type="text"
                required
                value={newAlbumTitle}
                onChange={(e) => setNewAlbumTitle(e.target.value)}
                placeholder="例：ASTERUM : 134-1、2025 世界巡演周邊"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                年份（選填）
              </label>
              <input
                type="text"
                maxLength={4}
                value={newAlbumYear}
                onChange={(e) => setNewAlbumYear(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-xs text-[#242936]"
              />
            </div>
            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                新增選項
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#ebe6f2] bg-white shadow-xs">
            <div className="divide-y divide-[#f2eff7]">
              {albums.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#f4f1f8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#4e73b8]">
                      {a.group_name}
                    </span>
                    <span className="font-semibold text-[#242936]">
                      {a.title}
                    </span>
                    {a.release_year && (
                      <span className="font-mono text-[#8a92a4]">
                        ({a.release_year})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAlbum(a)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      a.is_active
                        ? "bg-[#ebf1fb] text-[#4e73b8]"
                        : "bg-[#f4f1f8] text-[#8a92a4]"
                    }`}
                  >
                    {a.is_active ? "啟用中" : "已停用"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MYSHIP VERIFICATIONS (>= 90% PASS) */}
      {section === "verifications" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["pending", `待審核 (${pendingVerCount})`],
                  [
                    "approved",
                    `已通過 (${verifications.filter((i) => i.status === "approved").length})`,
                  ],
                  [
                    "rejected",
                    `已退回 (${verifications.filter((i) => i.status === "rejected").length})`,
                  ],
                  ["all", `全部 (${verifications.length})`],
                ] as [StatusFilter, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-full px-3.5 py-1.5 font-semibold ${
                    filter === k
                      ? "bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] text-white"
                      : "border border-[#e6e1ee] bg-white text-[#646c7d]"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-semibold text-[#4e73b8]">
              驗證門檻：賣貨便取貨率達 90% 以上方可通過
            </span>
          </div>

          {filteredVer.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              目前沒有符合條件的賣貨便驗證申請
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredVer.map((item) => {
                const meets90 = item.pickup_rate >= 90;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:flex-row"
                  >
                    <button
                      type="button"
                      onClick={() => setZoomImg(item.screenshot_url)}
                      className="group relative h-48 w-full shrink-0 overflow-hidden rounded-xl border border-[#e6e1ee] bg-[#faf9fc] sm:w-40"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.screenshot_url}
                        alt="賣貨便截圖"
                        className="h-full w-full object-contain"
                      />
                      <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-[#1f2430]/75 px-2 py-0.5 text-[10px] text-white">
                        <ZoomIn className="h-3 w-3" />
                        放大
                      </span>
                    </button>

                    <div className="flex flex-1 flex-col justify-between gap-2.5 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#242936]">
                            {item.nickname}
                          </span>
                          <span className="font-mono text-[11px] text-[#8a92a4]">
                            {formatDateTime(item.created_at)}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#faf9fc] p-2 text-center">
                          <div>
                            <div className="text-[10px] text-[#8a92a4]">取貨率</div>
                            <div
                              className={`font-mono font-bold ${
                                meets90 ? "text-[#4e73b8]" : "text-[#cf5e85]"
                              }`}
                            >
                              {item.pickup_rate}%
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#8a92a4]">交易筆數</div>
                            <div className="font-mono font-bold text-[#242936]">
                              {item.trade_count}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#8a92a4]">手機末3碼</div>
                            <div className="font-mono font-bold text-[#cf5e85]">
                              {item.phone_last3}
                            </div>
                          </div>
                        </div>
                        {!meets90 && (
                          <p className="text-[11px] font-semibold text-[#cf5e85]">
                            未達 90% 驗證門檻，請退回此申請。
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 border-t border-[#f2eff7] pt-2">
                        <input
                          type="text"
                          value={notes[item.id] ?? ""}
                          onChange={(e) =>
                            setNotes((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="審核備註 / 退回原因（選填）"
                          className="w-full rounded-lg border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-1.5 text-xs"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={!meets90 || actingId === item.id}
                            onClick={() =>
                              handleVerifyDecision(item.id, "approved")
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#4e73b8] py-2 font-bold text-white disabled:opacity-40"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            通過驗證
                          </button>
                          <button
                            type="button"
                            disabled={actingId === item.id}
                            onClick={() =>
                              handleVerifyDecision(item.id, "rejected")
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e8c8d4] bg-[#fdf2f6] py-2 font-bold text-[#cf5e85]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            退回
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PHOTO REPORTS */}
      {section === "reports" && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white py-14 text-center text-xs text-[#8a92a4]">
              目前沒有照片檢舉紀錄
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-4 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs sm:flex-row"
                >
                  <button
                    type="button"
                    onClick={() => setZoomImg(rep.image_url)}
                    className="h-40 w-full shrink-0 overflow-hidden rounded-xl border border-[#e6e1ee] bg-[#faf9fc] sm:w-36"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={rep.image_url}
                      alt="被檢舉照片"
                      className="h-full w-full object-contain"
                    />
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-2 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-[#fdf2f6] px-2 py-0.5 text-[10px] font-bold text-[#cf5e85]">
                          {rep.status === "PENDING" && "待處理"}
                          {rep.status === "REMOVED" && "已下架"}
                          {rep.status === "DISMISSED" && "已駁回"}
                        </span>
                        <span className="font-mono text-[11px] text-[#8a92a4]">
                          {formatDateTime(rep.created_at)}
                        </span>
                      </div>
                      <div className="font-bold text-[#242936]">
                        檢舉原因：{rep.reason}
                      </div>
                      <div className="text-[11px] text-[#8a92a4]">
                        圖片位置：{rep.image_slot}
                      </div>
                    </div>

                    {rep.status === "PENDING" && (
                      <div className="space-y-2 border-t border-[#f2eff7] pt-2">
                        <input
                          type="text"
                          value={notes[rep.id] ?? ""}
                          onChange={(e) =>
                            setNotes((prev) => ({
                              ...prev,
                              [rep.id]: e.target.value,
                            }))
                          }
                          placeholder="下架通知說明（選填）"
                          className="w-full rounded-lg border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-1.5 text-xs"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={actingId === rep.id}
                            onClick={() =>
                              handleReportDecision(rep.id, "REMOVED")
                            }
                            className="rounded-xl bg-[#cf5e85] py-2 font-bold text-white"
                          >
                            下架照片並通知
                          </button>
                          <button
                            type="button"
                            disabled={actingId === rep.id}
                            onClick={() =>
                              handleReportDecision(rep.id, "DISMISSED")
                            }
                            className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 font-semibold text-[#525969]"
                          >
                            無違規・駁回
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PLATFORM FEE REVENUE */}
      {section === "revenue" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e9dceb] bg-gradient-to-br from-[#fdf4f7] to-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-[#7a8294]">
                <span>累積手續費營收</span>
                <Coins className="h-4 w-4 text-[#cf5e85]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-[#cf5e85]">
                {formatTWD(revenue?.totalFeeTwd ?? 0)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#dfe6f5] bg-gradient-to-br from-[#f3f7fd] to-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-[#7a8294]">
                <span>今日手續費營收</span>
                <TrendingUp className="h-4 w-4 text-[#4e73b8]" />
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-[#4e73b8]">
                {formatTWD(revenue?.todayFeeTwd ?? 0)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
              <div className="text-xs text-[#7a8294]">累積撮合筆數</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#242936]">
                {revenue?.totalTrades ?? 0} 筆
              </div>
            </div>
            <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
              <div className="text-xs text-[#7a8294]">累積參考成交額</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#242936]">
                {formatTWD(revenue?.totalGmvTwd ?? 0)}
              </div>
            </div>
          </div>

          {/* P0-5: Weekly Liquidity & Retention Metrics */}
          {liquidity && (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#242936]">
                  市場流動性與留存指標（不含示範掛單）
                </h3>
                <span className="text-[11px] text-[#8a92a4]">
                  目前進行中真實掛單：{liquidity.activeRealListings} 筆 · 到價訂閱：{liquidity.activePriceAlerts} 筆
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl bg-[#faf9fc] p-3">
                  <div className="text-[11px] text-[#7a8294]">近 7 天新增掛單</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#242936]">
                    {liquidity.listingsLast7d} 筆
                  </div>
                </div>
                <div className="rounded-xl bg-[#faf9fc] p-3">
                  <div className="text-[11px] text-[#7a8294]">配對確認成功率</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#4e73b8]">
                    {liquidity.matchSuccessRate !== null
                      ? `${liquidity.matchSuccessRate}%`
                      : "—"}
                  </div>
                  <div className="text-[10px] text-[#8a92a4]">
                    {liquidity.proposalsConfirmed} / {liquidity.proposalsClosed} 筆已結案提案
                  </div>
                </div>
                <div className="rounded-xl bg-[#faf9fc] p-3">
                  <div className="text-[11px] text-[#7a8294]">近 7 天真實成交</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#cf5e85]">
                    {liquidity.realMatches7d} 筆
                  </div>
                  <div className="text-[10px] text-[#8a92a4]">
                    累計 {liquidity.realMatchesTotal} 筆
                  </div>
                </div>
                <div className="rounded-xl bg-[#faf9fc] p-3">
                  <div className="text-[11px] text-[#7a8294]">會員回購／複交易率</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#242936]">
                    {liquidity.repeatRate !== null
                      ? `${liquidity.repeatRate}%`
                      : "—"}
                  </div>
                  <div className="text-[10px] text-[#8a92a4]">
                    {liquidity.repeatTraders} / {liquidity.uniqueTraders} 位成交會員
                  </div>
                </div>
              </div>
            </div>
          )}

          {revenue && revenue.recentTrades.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#ebe6f2] bg-white shadow-xs">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#f0ecf6] bg-[#faf9fc] text-[#8a92a4]">
                    <th className="py-3 pr-3 pl-4">時間</th>
                    <th className="px-3 py-3">商品</th>
                    <th className="px-3 py-3 text-right">成交價</th>
                    <th className="py-3 pr-4 pl-3 text-right">實收手續費</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2eff7]">
                  {revenue.recentTrades.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 pl-4 font-mono text-[#7a8294]">
                        {formatDateTime(t.created_at)}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[#242936]">
                        {t.group_name} {t.member_name} · {t.card_name}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        ${formatPrice(t.price)} × {t.quantity}
                      </td>
                      <td className="py-2.5 pr-4 pl-3 text-right font-mono font-bold text-[#cf5e85]">
                        +{formatTWD(t.platform_fee)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Demo Reset Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/55 p-4 backdrop-blur-xs"
          onClick={() => !resettingDemo && setShowResetModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#ebe6f2] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fce7f0] text-[#cf5e85]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-[#242936]">
                  確認重置 Demo 狀態？
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#646d82]">
                  按下確認後，系統會立刻執行以下動作：
                </p>
                <ul className="mt-2 space-y-1 text-xs text-[#525969]">
                  <li>• 清除所有真實測試掛單、待確認配對、測試成交與手續費營收（歸零）</li>
                  <li>• 清空通知紀錄與非示範留言，讓 IZ*ONE 等彩排分類恢復空白</li>
                  <li>• 重設所有帳號餘額（管理員儲值 NT$ 1,000＋折抵 NT$ 500；買家與一般帳號折抵 NT$ 500、凍結 NT$ 0）</li>
                  <li className="font-semibold text-[#4e73b8]">
                    • 完整保留 13 個熱門團體示範市集與 63 筆歷史行情走勢圖
                  </li>
                </ul>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={resettingDemo}
                onClick={() => setShowResetModal(false)}
                className="rounded-xl border border-[#e2dde9] bg-white px-4 py-2 text-xs font-semibold text-[#525969] hover:bg-[#f7f5fa] disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={resettingDemo}
                onClick={handleResetDemoState}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#cf5e85] px-4 py-2 text-xs font-bold text-white hover:bg-[#b84c73] disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${resettingDemo ? "animate-spin" : ""}`} />
                {resettingDemo ? "重置中..." : "確認重置"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Zoom */}
      {zoomImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomImg(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="absolute top-4 right-4 rounded-full bg-white/90 p-2 text-[#242936]"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomImg}
            alt="放大檢視"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
