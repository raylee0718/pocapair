"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  ChevronRight,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { ChannelEdition, ConditionTier } from "@/types/market";
import { calculateChangePercent, formatPrice } from "@/lib/fees";
import { PhotocardVisual } from "@/components/PhotocardVisual";
import { CreateCardModal } from "@/components/market/CreateCardModal";

const CHANNELS: ("ALL" | ChannelEdition)[] = [
  "ALL",
  "專輯卡",
  "Withmuu",
  "Apple Music",
  "簽售卡",
];

type SortKey = "volume" | "price" | "change";

interface MarketTableProps {
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
}

export function MarketTable({
  selectedGroup,
  onSelectGroup,
}: MarketTableProps) {
  const router = useRouter();
  const { user, openAuthModal } = useAuth();
  const { state, cardsList, toggleWatchlist } = useTrading();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<string>("ALL");
  const [selectedChannel, setSelectedChannel] = useState<"ALL" | ChannelEdition>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [tierView, setTierView] = useState<ConditionTier>("S");
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortKey, setSortKey] = useState<SortKey>("volume");

  const watchlist = state.watchlist ?? [];

  const groups = useMemo(() => {
    return ["ALL", ...Array.from(new Set(cardsList.map((c) => c.group)))];
  }, [cardsList]);

  const members = useMemo(() => {
    const filtered =
      selectedGroup === "ALL"
        ? cardsList
        : cardsList.filter((c) => c.group === selectedGroup);
    return ["ALL", ...Array.from(new Set(filtered.map((c) => c.member)))];
  }, [cardsList, selectedGroup]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cardsList
      .filter((card) => {
        if (onlyWatchlist && !watchlist.includes(card.sku)) return false;
        if (selectedGroup !== "ALL" && card.group !== selectedGroup) return false;
        if (selectedMember !== "ALL" && card.member !== selectedMember) return false;
        if (selectedChannel !== "ALL" && card.channel !== selectedChannel) return false;
        if (q) {
          const hay = `${card.sku} ${card.name} ${card.group} ${card.member} ${card.album} ${card.channel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((card) => {
        const pool = card.pools[tierView];
        return {
          card,
          pool,
          bestBid: pool.bids[0]?.price ?? null,
          bestAsk: pool.asks[0]?.price ?? null,
          changePct: calculateChangePercent(pool.lastPrice, pool.prevClose24h),
          isWatched: watchlist.includes(card.sku),
        };
      })
      .sort((a, b) => {
        if (sortKey === "price") return b.pool.lastPrice - a.pool.lastPrice;
        if (sortKey === "change") return b.changePct - a.changePct;
        return b.pool.volume24h - a.pool.volume24h;
      });
  }, [
    cardsList,
    onlyWatchlist,
    watchlist,
    selectedGroup,
    selectedMember,
    selectedChannel,
    searchQuery,
    tierView,
    sortKey,
  ]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-2 lg:max-w-md">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9ca3b5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋團體、成員、小卡名稱或專輯..."
              className="w-full rounded-full border border-[#e6e1ee] bg-white py-2 pr-4 pl-10 text-sm text-[#242936] placeholder-[#9ca3b5] outline-none transition-colors focus:border-[#92a8d1]"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyWatchlist((v) => !v)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              onlyWatchlist
                ? "border-[#f2b3c8] bg-[#fcebf1] text-[#cf5e85]"
                : "border-[#e6e1ee] bg-white text-[#687082] hover:border-[#d5cde2]"
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                onlyWatchlist ? "fill-[#e58aa8] text-[#e58aa8]" : "text-[#9ca3b5]"
              }`}
            />
            收藏 ({watchlist.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedGroup}
            onChange={(e) => {
              onSelectGroup(e.target.value);
              setSelectedMember("ALL");
            }}
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-1.5 text-xs font-medium text-[#4b5263] outline-none focus:border-[#92a8d1]"
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {g === "ALL" ? "全部團體" : g}
              </option>
            ))}
          </select>

          <select
            value={selectedMember}
            onChange={(e) => setSelectedMember(e.target.value)}
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-1.5 text-xs font-medium text-[#4b5263] outline-none focus:border-[#92a8d1]"
          >
            {members.map((m) => (
              <option key={m} value={m}>
                {m === "ALL" ? "全部成員" : m}
              </option>
            ))}
          </select>

          <select
            value={selectedChannel}
            onChange={(e) =>
              setSelectedChannel(e.target.value as "ALL" | ChannelEdition)
            }
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-1.5 text-xs font-medium text-[#4b5263] outline-none focus:border-[#92a8d1]"
          >
            {CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch === "ALL" ? "全部通路" : ch}
              </option>
            ))}
          </select>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="rounded-full border border-[#e6e1ee] bg-white px-3 py-1.5 text-xs font-medium text-[#4b5263] outline-none focus:border-[#92a8d1]"
          >
            <option value="volume">熱度優先</option>
            <option value="price">價格由高到低</option>
            <option value="change">漲幅由高到低</option>
          </select>

          {/* S / A Tier Toggle */}
          <div className="flex items-center rounded-full border border-[#e6e1ee] bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTierView("S")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                tierView === "S"
                  ? "bg-[#e58aa8] text-white"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              S 級無損
            </button>
            <button
              type="button"
              onClick={() => setTierView("A")}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                tierView === "A"
                  ? "bg-[#7d9cd4] text-white"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              A 級微瑕
            </button>
          </div>

          {/* Grid / List View Switch */}
          <div className="flex items-center rounded-full border border-[#e6e1ee] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title="卡冊格狀檢視"
              className={`rounded-full p-1.5 transition-colors ${
                viewMode === "grid"
                  ? "bg-[#f2eef8] text-[#242936]"
                  : "text-[#9ca3b5] hover:text-[#4b5263]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              title="清單檢視"
              className={`rounded-full p-1.5 transition-colors ${
                viewMode === "list"
                  ? "bg-[#f2eef8] text-[#242936]"
                  : "text-[#9ca3b5] hover:text-[#4b5263]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {cardsList.length === 0 ? (
        <div className="rounded-2xl border border-[#ebe6f2] bg-white px-6 py-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#cf5e85]">
            <Plus className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[#242936]">
            封測市集尚未有人上架小卡
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[#7a8294]">
            成為第一位上架小卡的收藏家！上傳實拍圖並設定掛賣價後，所有線上測試者都能立刻看到並出價配對。
          </p>
          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthModal("login");
                return;
              }
              setCreateOpen(true);
            }}
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            立即上架第一張小卡
          </button>
          {createOpen && (
            <CreateCardModal onClose={() => setCreateOpen(false)} />
          )}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-[#ebe6f2] bg-white py-16 text-center text-sm text-[#8a92a4]">
          {onlyWatchlist
            ? "目前收藏清單中沒有符合條件的小卡"
            : "查無符合條件的小卡"}
        </div>
      ) : viewMode === "grid" ? (
        /* BOUTIQUE PHOTOCARD GALLERY GRID (Non-stock aesthetic!) */
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {rows.map(({ card, pool, bestBid, bestAsk, changePct, isWatched }) => {
            const isUp = changePct >= 0;
            return (
              <div
                key={card.sku}
                onClick={() =>
                  router.push(`/trade/${card.sku}?tier=${tierView}`)
                }
                className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#ebe6f2] bg-white shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#d5cde4] hover:shadow-md"
              >
                {/* Heart Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWatchlist(card.sku);
                  }}
                  title={isWatched ? "取消收藏" : "加入收藏"}
                  className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-[#8a92a4] shadow-xs backdrop-blur-xs transition-colors hover:text-[#cf5e85]"
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isWatched ? "fill-[#e58aa8] text-[#e58aa8]" : ""
                    }`}
                  />
                </button>

                {/* Photocard Showcase Stage */}
                <div className="relative flex items-center justify-center bg-gradient-to-b from-[#faf6f9] to-[#f2f5fb] px-4 py-5">
                  <div className="transition-transform duration-300 group-hover:scale-105">
                    <PhotocardVisual card={card} tier={tierView} size="md" />
                  </div>
                  {(() => {
                    const photoCount =
                      card.images && card.images.length > 0
                        ? card.images.length
                        : card.imageUrl
                          ? 1
                          : 0;
                    if (photoCount <= 0) return null;
                    return (
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#4b5263] shadow-2xs backdrop-blur-xs">
                        <Camera className="h-3 w-3 text-[#7d9cd4]" />
                        {photoCount} 張實拍
                      </span>
                    );
                  })()}
                </div>

                {/* Card Meta & Live Price */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold tracking-wider text-[#7a8294] uppercase">
                      <span className="truncate">{card.group}</span>
                      <span className="shrink-0 rounded-full bg-[#f4f2f8] px-1.5 py-0.5 text-[9px] text-[#687082]">
                        {card.channel}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-[#242936]">
                      {card.member} · {card.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#8a92a4]">
                      {card.album}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-[#f2eff7] pt-2.5">
                    <div className="flex items-baseline justify-between tabular-nums">
                      <span className="font-mono text-base font-extrabold text-[#242936]">
                        NT$ {formatPrice(pool.lastPrice)}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          isUp
                            ? "bg-[#fcebf1] text-[#cf5e85]"
                            : "bg-[#ebf1fb] text-[#4e73b8]"
                        }`}
                      >
                        {isUp ? "+" : ""}
                        {changePct.toFixed(1)}%
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[#cf5e85]">
                        出價 {bestBid !== null ? `$${formatPrice(bestBid)}` : "—"}
                      </span>
                      <span className="text-[#4e73b8]">
                        直購 {bestAsk !== null ? `$${formatPrice(bestAsk)}` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* COMPACT LIST VIEW */
        <div className="overflow-hidden rounded-2xl border border-[#ebe6f2] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#f0ecf6] bg-[#faf9fc] text-[11px] font-semibold text-[#8a92a4]">
                  <th className="w-10 py-3 pl-4" />
                  <th className="py-3 pr-3">小卡商品</th>
                  <th className="px-3 py-3 text-right">最新成交價</th>
                  <th className="px-3 py-3 text-right">24H 波動</th>
                  <th className="px-3 py-3 text-right">最高出價</th>
                  <th className="px-3 py-3 text-right">最低直購</th>
                  <th className="px-3 py-3 text-right">24H 成交</th>
                  <th className="w-8 py-3 pr-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eff7]">
                {rows.map(
                  ({ card, pool, bestBid, bestAsk, changePct, isWatched }) => {
                    const isUp = changePct >= 0;
                    return (
                      <tr
                        key={card.sku}
                        onClick={() =>
                          router.push(`/trade/${card.sku}?tier=${tierView}`)
                        }
                        className="group cursor-pointer transition-colors hover:bg-[#faf8fc]"
                      >
                        <td className="py-3 pl-4">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleWatchlist(card.sku);
                            }}
                            className="rounded p-1 text-[#9ca3b5] hover:text-[#cf5e85]"
                            title={isWatched ? "取消收藏" : "加入收藏"}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                isWatched ? "fill-[#e58aa8] text-[#e58aa8]" : ""
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <PhotocardVisual
                              card={card}
                              tier={tierView}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-[#242936]">
                                {card.group} {card.member} · {card.name}
                              </div>
                              <div className="mt-0.5 text-xs text-[#8a92a4]">
                                {card.album} · {card.channel}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sm font-bold text-[#242936] tabular-nums">
                          NT$ {formatPrice(pool.lastPrice)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                              isUp
                                ? "bg-[#fcebf1] text-[#cf5e85]"
                                : "bg-[#ebf1fb] text-[#4e73b8]"
                            }`}
                          >
                            {isUp ? "+" : ""}
                            {changePct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sm font-medium text-[#cf5e85] tabular-nums">
                          {bestBid !== null ? `$${formatPrice(bestBid)}` : "—"}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sm font-medium text-[#4e73b8] tabular-nums">
                          {bestAsk !== null ? `$${formatPrice(bestAsk)}` : "—"}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sm text-[#7a8294] tabular-nums">
                          {pool.volume24h} 張
                        </td>
                        <td className="py-3 pr-4 text-right text-[#b0b6c6] group-hover:text-[#4b5263]">
                          <ChevronRight className="ml-auto h-4 w-4" />
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
