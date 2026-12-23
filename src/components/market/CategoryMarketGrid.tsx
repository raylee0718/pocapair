"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Heart,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { CardCategory } from "@/types/market";
import {
  fetchCategoriesWithStats,
  getCachedCategoriesWithStats,
} from "@/lib/listingService";
import { formatTWD } from "@/lib/fees";
import { CreateListingModal } from "@/components/market/CreateListingModal";

type SortKey = "activity" | "lastPrice" | "lowestSell" | "highestBuy";

export function CategoryMarketGrid() {
  const { user, openAuthModal } = useAuth();
  const { state, isHydrated, toggleWatchlist } = useTrading();
  const [categories, setCategories] = useState<CardCategory[]>(
    () => getCachedCategoriesWithStats() ?? []
  );
  const [loading, setLoading] = useState(
    () => getCachedCategoriesWithStats() === null
  );
  const [selectedGroup, setSelectedGroup] = useState("ALL");
  const [selectedMember, setSelectedMember] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState<"ALL" | "S" | "A">(
    "ALL"
  );
  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("activity");
  const [sortAsc, setSortAsc] = useState(false);
  const [query, setQuery] = useState("");
  const [createSide, setCreateSide] = useState<"SELL" | "BUY" | null>(null);

  const watchlist = state.watchlist ?? [];
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;

  const handleOpenCreate = (side: "SELL" | "BUY") => {
    if (!user) {
      openAuthModal("login");
      return;
    }
    if (isLocalGuest) {
      openAuthModal("register");
      return;
    }
    setCreateSide(side);
  };

  const load = useCallback(async (silent = false) => {
    if (!silent && getCachedCategoriesWithStats() === null) {
      setLoading(true);
    }
    const list = await fetchCategoriesWithStats();
    setCategories(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(getCachedCategoriesWithStats() !== null);
  }, [load]);

  // Live Realtime refresh when listings or categories change
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const channel = supabase
      .channel("pocapair-market-grid-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "listings" },
        () => load(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "card_categories" },
        () => load(true)
      )
      .subscribe();
    return () => {
      supabase?.removeChannel(channel);
    };
  }, [load]);

  const groupOptions = useMemo(() => {
    const s = new Set(categories.map((c) => c.groupName));
    return ["ALL", ...Array.from(s).sort()];
  }, [categories]);

  const memberOptions = useMemo(() => {
    const filtered =
      selectedGroup === "ALL"
        ? categories
        : categories.filter((c) => c.groupName === selectedGroup);
    return ["ALL", ...Array.from(new Set(filtered.map((c) => c.memberName)))];
  }, [categories, selectedGroup]);

  // Base filtered set (group + member + search + favorites + price range)
  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minP = minPrice.trim() !== "" ? Number(minPrice) : null;
    const maxP = maxPrice.trim() !== "" ? Number(maxPrice) : null;
    return categories.filter((c) => {
      if (onlyFavorites && !watchlist.includes(c.id)) return false;
      if (selectedGroup !== "ALL" && c.groupName !== selectedGroup) return false;
      if (selectedMember !== "ALL" && c.memberName !== selectedMember)
        return false;
      if (conditionFilter === "S" && !c.hasConditionS) return false;
      if (conditionFilter === "A" && !c.hasConditionA) return false;
      if (minP !== null && Number.isFinite(minP)) {
        const refPrice = c.lowestSellPrice ?? c.highestBuyPrice ?? c.lastMatchPrice;
        if (refPrice === null || refPrice === undefined || refPrice < minP) return false;
      }
      if (maxP !== null && Number.isFinite(maxP)) {
        const refPrice = c.lowestSellPrice ?? c.highestBuyPrice ?? c.lastMatchPrice;
        if (refPrice === null || refPrice === undefined || refPrice > maxP) return false;
      }
      if (q) {
        const hay =
          `${c.groupName} ${c.memberName} ${c.albumTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    categories,
    onlyFavorites,
    watchlist,
    selectedGroup,
    selectedMember,
    conditionFilter,
    minPrice,
    maxPrice,
    query,
  ]);

  const activeCount = useMemo(
    () =>
      baseFiltered.filter(
        (c) => (c.sellCount ?? 0) > 0 || (c.buyCount ?? 0) > 0 || c.matchCount > 0
      ).length,
    [baseFiltered]
  );

  const visible = useMemo(() => {
    const list = onlyActive
      ? baseFiltered.filter(
          (c) =>
            (c.sellCount ?? 0) > 0 || (c.buyCount ?? 0) > 0 || c.matchCount > 0
        )
      : baseFiltered;

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortKey === "lastPrice") {
        diff = (a.lastMatchPrice ?? -1) - (b.lastMatchPrice ?? -1);
      } else if (sortKey === "lowestSell") {
        diff =
          (a.lowestSellPrice ?? Number.MAX_SAFE_INTEGER) -
          (b.lowestSellPrice ?? Number.MAX_SAFE_INTEGER);
      } else if (sortKey === "highestBuy") {
        diff = (a.highestBuyPrice ?? -1) - (b.highestBuyPrice ?? -1);
      } else {
        diff =
          (a.sellCount ?? 0) +
          (a.buyCount ?? 0) +
          a.matchCount -
          ((b.sellCount ?? 0) + (b.buyCount ?? 0) + b.matchCount);
      }
      return sortAsc ? diff : -diff;
    });
  }, [baseFiltered, onlyActive, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(key === "lowestSell");
    }
  };

  const hasFilters =
    selectedGroup !== "ALL" ||
    selectedMember !== "ALL" ||
    conditionFilter !== "ALL" ||
    query.trim().length > 0 ||
    onlyFavorites ||
    minPrice.trim().length > 0 ||
    maxPrice.trim().length > 0;

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 opacity-50" />;
    }
    return sortAsc ? (
      <ChevronUp className="h-3.5 w-3.5 text-[#cf5e85]" />
    ) : (
      <ChevronDown className="h-3.5 w-3.5 text-[#4e73b8]" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Action & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[190px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9ca3b5]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋團體、成員或專輯／活動..."
              className="w-full rounded-full border border-[#e6e1ee] bg-[#faf9fc] py-2 pr-4 pl-9 text-xs text-[#242936] placeholder-[#9ca3b5] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          <select
            value={selectedGroup}
            onChange={(e) => {
              setSelectedGroup(e.target.value);
              setSelectedMember("ALL");
            }}
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-2 text-xs font-medium text-[#4b5263] outline-none focus:border-[#8fa8d6]"
          >
            {groupOptions.map((g) => (
              <option key={g} value={g}>
                {g === "ALL" ? "全部團體" : g}
              </option>
            ))}
          </select>

          <select
            value={selectedMember}
            onChange={(e) => setSelectedMember(e.target.value)}
            aria-label="篩選成員"
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-2 text-xs font-medium text-[#4b5263] outline-none focus:border-[#8fa8d6]"
          >
            {memberOptions.map((m) => (
              <option key={m} value={m}>
                {m === "ALL" ? "全部成員" : m}
              </option>
            ))}
          </select>

          <select
            value={conditionFilter}
            onChange={(e) =>
              setConditionFilter(e.target.value as "ALL" | "S" | "A")
            }
            aria-label="篩選品相等級"
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-2 text-xs font-medium text-[#4b5263] outline-none focus:border-[#8fa8d6]"
          >
            <option value="ALL">全部品相</option>
            <option value="S">含 S 級</option>
            <option value="A">含 A 級</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyActive((v) => !v)}
            className={`rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
              onlyActive
                ? "border-[#f2b3c8] bg-[#fcebf1] text-[#cf5e85]"
                : "border-[#e6e1ee] bg-white text-[#687082]"
            }`}
          >
            {onlyActive
              ? loading
                ? "活躍分類"
                : `活躍分類 (${activeCount})`
              : loading
                ? "全部分類"
                : `全部分類 (${baseFiltered.length})`}
          </button>

          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
              onlyFavorites
                ? "border-[#f2b3c8] bg-[#fcebf1] text-[#cf5e85]"
                : "border-[#e6e1ee] bg-white text-[#687082]"
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                onlyFavorites ? "fill-[#e58aa8] text-[#e58aa8]" : ""
              }`}
            />
            {isHydrated ? `收藏 (${watchlist.length})` : "收藏"}
          </button>

          <div className="flex items-center gap-1 rounded-full border border-[#e6e1ee] bg-[#faf9fc] px-2.5 py-1 text-[11px] text-[#646c7d]">
            <span className="text-[#8a92a4]">NT$</span>
            <input
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="最低"
              aria-label="最低價格"
              className="w-14 bg-transparent font-mono text-xs text-[#242936] placeholder-[#b0b6c6] outline-none"
            />
            <span className="text-[#b0b6c6]">–</span>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="最高"
              aria-label="最高價格"
              className="w-14 bg-transparent font-mono text-xs text-[#242936] placeholder-[#b0b6c6] outline-none"
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSelectedGroup("ALL");
                setSelectedMember("ALL");
                setConditionFilter("ALL");
                setQuery("");
                setOnlyFavorites(false);
                setMinPrice("");
                setMaxPrice("");
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#7a8294] hover:text-[#242936]"
            >
              <RotateCcw className="h-3 w-3" />
              清除
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenCreate("SELL")}
            className="inline-flex items-center gap-1 rounded-full bg-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            上架售卡
          </button>
          <button
            type="button"
            onClick={() => handleOpenCreate("BUY")}
            className="inline-flex items-center gap-1 rounded-full bg-[#e58aa8] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:opacity-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            掛徵卡單
          </button>
        </div>
      </div>

      {/* Skeleton Loading State (P0-6) */}
      {loading ? (
        <div className="space-y-2 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 rounded-xl bg-[#faf9fc] p-3 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="h-12 w-9 rounded-lg bg-[#ece7f3]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 rounded bg-[#ece7f3]" />
                  <div className="h-3 w-40 rounded bg-[#f1edf7]" />
                </div>
              </div>
              <div className="h-4 w-24 rounded bg-[#ece7f3]" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-[#ebe6f2] bg-white px-6 py-14 text-center shadow-xs">
          <p className="text-sm font-semibold text-[#525969]">
            {onlyActive && baseFiltered.length > 0
              ? "篩選範圍內目前尚無進行中掛單"
              : "找不到符合條件的卡片分類"}
          </p>
          <p className="mt-1 text-xs text-[#8a92a4]">
            您可以切換「顯示全部分類」，或直接上架售卡／掛徵卡成為第一位！
          </p>
          {onlyActive && baseFiltered.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyActive(false)}
              className="mt-4 rounded-full border border-[#e2dde9] bg-[#faf9fc] px-4 py-1.5 text-xs font-semibold text-[#4e73b8] hover:bg-[#eef3fc]"
            >
              顯示全部開放分類（{baseFiltered.length}）
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile 390px-friendly Card List */}
          <div className="space-y-2.5 md:hidden">
            {visible.map((cat) => {
              const isFav = watchlist.includes(cat.id);
              return (
                <div
                  key={cat.id}
                  className="rounded-2xl border border-[#ebe6f2] bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/category/${cat.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      {cat.coverImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cat.coverImageUrl}
                          alt={cat.albumTitle}
                          className="h-12 w-9 shrink-0 rounded-lg border border-[#e6e1ee] object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#8a92a4]">
                          <ImageIcon className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#f4f1f8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4e73b8]">
                            {cat.groupName}
                          </span>
                          <span className="truncate text-xs font-bold text-[#242936]">
                            {cat.memberName}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#7a8294]">
                          {cat.albumTitle}
                        </div>
                      </div>
                    </Link>

                    <button
                      type="button"
                      aria-label="收藏此分類"
                      onClick={() => {
                        if (!user || isLocalGuest) {
                          openAuthModal("register");
                          return;
                        }
                        toggleWatchlist(
                          cat.id,
                          `${cat.groupName} ${cat.memberName} · ${cat.albumTitle}`
                        );
                      }}
                      className="rounded-full p-1.5 text-[#9ca3b5] hover:bg-[#fcebf1] hover:text-[#cf5e85]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isFav ? "fill-[#e58aa8] text-[#e58aa8]" : ""
                        }`}
                      />
                    </button>
                  </div>

                  <Link
                    href={`/category/${cat.id}`}
                    className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#faf9fc] px-3 py-2 text-[11px]"
                  >
                    <div>
                      <div className="text-[10px] text-[#8a92a4]">最低售價</div>
                      <div className="font-mono font-bold text-[#4e73b8]">
                        {cat.lowestSellPrice != null
                          ? formatTWD(cat.lowestSellPrice)
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#8a92a4]">最高願付</div>
                      <div className="font-mono font-bold text-[#cf5e85]">
                        {cat.highestBuyPrice != null
                          ? formatTWD(cat.highestBuyPrice)
                          : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#8a92a4]">掛單</div>
                      <div className="font-semibold text-[#242936]">
                        <span className="text-[#4e73b8]">售{cat.sellCount ?? 0}</span>
                        {" / "}
                        <span className="text-[#cf5e85]">徵{cat.buyCount ?? 0}</span>
                      </div>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-[#ebe6f2] bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#f0ecf6] bg-[#faf9fc] text-[#8a92a4]">
                    <th className="py-3 pr-3 pl-5">分類（團體 · 成員 · 專輯／活動）</th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("lastPrice")}
                        className={`inline-flex items-center gap-1 hover:text-[#242936] ${
                          sortKey === "lastPrice" ? "font-bold text-[#242936]" : ""
                        }`}
                      >
                        最近成交價
                        {renderSortIcon("lastPrice")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("lowestSell")}
                        className={`inline-flex items-center gap-1 hover:text-[#242936] ${
                          sortKey === "lowestSell" ? "font-bold text-[#242936]" : ""
                        }`}
                      >
                        最低售價（售卡）
                        {renderSortIcon("lowestSell")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("highestBuy")}
                        className={`inline-flex items-center gap-1 hover:text-[#242936] ${
                          sortKey === "highestBuy" ? "font-bold text-[#242936]" : ""
                        }`}
                      >
                        最高願付（徵卡）
                        {renderSortIcon("highestBuy")}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleSort("activity")}
                        className={`inline-flex items-center gap-1 hover:text-[#242936] ${
                          sortKey === "activity" ? "font-bold text-[#242936]" : ""
                        }`}
                      >
                        進行中掛單
                        {renderSortIcon("activity")}
                      </button>
                    </th>
                    <th className="py-3 pr-4 pl-2 text-right">收藏</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-[#f2eff7]">
                {visible.map((cat) => {
                  const isFav = watchlist.includes(cat.id);
                  return (
                    <tr
                      key={cat.id}
                      className="group transition-colors hover:bg-[#faf8fc]"
                    >
                      <td className="py-3.5 pr-3 pl-5">
                        <Link
                          href={`/category/${cat.id}`}
                          className="flex items-center gap-3"
                        >
                          {cat.coverImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cat.coverImageUrl}
                              alt={cat.albumTitle}
                              className="h-12 w-9 shrink-0 rounded-lg border border-[#e6e1ee] object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#8a92a4]">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-[#f4f1f8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4e73b8]">
                                {cat.groupName}
                              </span>
                              <span className="font-bold text-[#242936] group-hover:text-[#cf5e85]">
                                {cat.memberName}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#7a8294]">
                              {cat.albumTitle}
                            </div>
                          </div>
                        </Link>
                      </td>

                      <td className="px-3 py-3.5 text-right font-mono font-bold text-[#242936] tabular-nums">
                        {cat.lastMatchPrice !== null
                          ? formatTWD(cat.lastMatchPrice)
                          : "—"}
                      </td>

                      <td className="px-3 py-3.5 text-right font-mono font-semibold text-[#4e73b8] tabular-nums">
                        {cat.lowestSellPrice != null
                          ? formatTWD(cat.lowestSellPrice)
                          : "—"}
                      </td>

                      <td className="px-3 py-3.5 text-right font-mono font-semibold text-[#cf5e85] tabular-nums">
                        {cat.highestBuyPrice != null
                          ? formatTWD(cat.highestBuyPrice)
                          : "—"}
                      </td>

                      <td className="px-3 py-3.5 text-center">
                        {(cat.sellCount ?? 0) === 0 && (cat.buyCount ?? 0) === 0 ? (
                          <Link
                            href={`/category/${cat.id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-0.5 text-[11px] font-medium text-[#646c7d] hover:border-[#8fa8d6] hover:text-[#4e73b8]"
                          >
                            徵求中 · 訂閱到價提醒
                          </Link>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className="rounded-full bg-[#ebf1fb] px-2 py-0.5 font-semibold text-[#4e73b8]">
                              售 {cat.sellCount ?? 0}
                            </span>
                            <span className="rounded-full bg-[#fcebf1] px-2 py-0.5 font-semibold text-[#cf5e85]">
                              徵 {cat.buyCount ?? 0}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 pr-4 pl-2 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="收藏此分類"
                            onClick={() => {
                              if (!user) {
                                openAuthModal("register");
                                return;
                              }
                              toggleWatchlist(
                                cat.id,
                                `${cat.groupName} ${cat.memberName} · ${cat.albumTitle}`
                              );
                            }}
                            className="rounded-full p-1 text-[#9ca3b5] hover:bg-[#fcebf1] hover:text-[#cf5e85]"
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                isFav ? "fill-[#e58aa8] text-[#e58aa8]" : ""
                              }`}
                            />
                          </button>
                          <Link
                            href={`/category/${cat.id}`}
                            className="inline-flex items-center text-[#9ca3b5] group-hover:text-[#242936]"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {createSide && (
        <CreateListingModal
          initialSide={createSide}
          onClose={() => setCreateSide(null)}
          onCreated={() => {
            setCreateSide(null);
            load();
          }}
        />
      )}
    </div>
  );
}
