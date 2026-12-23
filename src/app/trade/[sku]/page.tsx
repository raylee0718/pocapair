"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Heart,
  MessageCircle,
  Pencil,
  Truck,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { ConditionTier, OrderSide, UserTradeHistoryItem } from "@/types/market";
import { calculateChangePercent, formatPrice, formatTWD } from "@/lib/fees";
import { PhotocardVisual } from "@/components/PhotocardVisual";
import { PhotocardGallery } from "@/components/trading/PhotocardGallery";
import { ProductQA } from "@/components/trading/ProductQA";
import { PriceChart } from "@/components/trading/PriceChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { RecentTrades } from "@/components/trading/RecentTrades";
import { OrderEntry } from "@/components/trading/OrderEntry";
import { PriceAlertModal } from "@/components/trading/PriceAlertModal";
import { EditCardModal } from "@/components/trading/EditCardModal";
import { TradeChatModal } from "@/components/trading/TradeChatModal";

export default function TradingDeskPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  const { sku } = use(params);
  const searchParams = useSearchParams();
  const initialTierParam = searchParams.get("tier") === "A" ? "A" : "S";
  const initialSideParam: OrderSide =
    searchParams.get("side") === "SELL" ? "SELL" : "BUY";

  const { user } = useAuth();
  const { state, userOpenOrders, cancelOrder, toggleWatchlist } = useTrading();
  const [tier, setTier] = useState<ConditionTier>(initialTierParam);
  const [centerTab, setCenterTab] = useState<"book" | "trades">("book");
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [chatTrade, setChatTrade] = useState<UserTradeHistoryItem | null>(null);
  const [selectedPriceFromBook, setSelectedPriceFromBook] = useState<
    number | null
  >(null);
  const [priceSelectionTick, setPriceSelectionTick] = useState(0);

  const card = state.cards[sku];
  const isWatched = (state.watchlist ?? []).includes(sku);
  const activeAlertCount = (state.priceAlerts ?? []).filter(
    (a) => a.sku === sku && a.tier === tier && !a.triggered
  ).length;

  const matchedTradesForCard = useMemo(
    () =>
      user
        ? (state.tradeHistory ?? []).filter((t) => t.sku === sku)
        : [],
    [state.tradeHistory, sku, user]
  );

  const cardOpenOrders = useMemo(
    () => userOpenOrders.filter((o) => o.sku === sku && o.tier === tier),
    [userOpenOrders, sku, tier]
  );

  if (!card) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-[#7a8294]">找不到小卡 SKU：{sku}</p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#4e73b8] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          返回小卡市集
        </Link>
      </div>
    );
  }

  const pool = card.pools[tier];
  const changePct = calculateChangePercent(pool.lastPrice, pool.prevClose24h);
  const changeDiff = pool.lastPrice - pool.prevClose24h;
  const isUp = changePct >= 0;

  const handleSelectPrice = (price: number) => {
    setSelectedPriceFromBook(price);
    setPriceSelectionTick((n) => n + 1);
  };

  return (
    <div className="space-y-5">
      {/* Top Boutique Card Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs lg:flex-row lg:items-center">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e6e1ee] text-[#7a8294] transition-colors hover:bg-[#f6f4fa] hover:text-[#242936]"
            title="返回小卡市集"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <PhotocardVisual card={card} tier={tier} size="sm" />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-bold text-[#242936]">
                {card.group} {card.member} · {card.name}
              </h1>
              <span className="rounded-full bg-[#f4f2f8] px-2 py-0.5 text-[11px] font-medium text-[#687082]">
                {card.channel}
              </span>
              <span className="text-xs text-[#8a92a4]">{card.album}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-3 tabular-nums">
              <span
                className={`font-mono text-2xl font-extrabold ${
                  isUp ? "text-[#cf5e85]" : "text-[#4e73b8]"
                }`}
              >
                NT$ {formatPrice(pool.lastPrice)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${
                  isUp
                    ? "bg-[#fcebf1] text-[#cf5e85]"
                    : "bg-[#ebf1fb] text-[#4e73b8]"
                }`}
              >
                {changeDiff >= 0 ? "+" : ""}
                {formatPrice(changeDiff)} ({isUp ? "+" : ""}
                {changePct.toFixed(1)}%)
              </span>
              <span className="text-xs text-[#8a92a4]">
                24H 成交 {pool.volume24h} 張
              </span>
            </div>
          </div>
        </div>

        {/* Watchlist + Alert + S/A Pool Switcher */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => toggleWatchlist(card.sku)}
            title={isWatched ? "取消收藏" : "加入收藏"}
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              isWatched
                ? "border-[#f2b3c8] bg-[#fcebf1] text-[#cf5e85]"
                : "border-[#e6e1ee] bg-white text-[#8a92a4] hover:border-[#d5cde4]"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${isWatched ? "fill-[#e58aa8]" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => setAlertModalOpen(true)}
            title="設定到價提醒"
            className="flex h-9 items-center gap-1.5 rounded-full border border-[#e6e1ee] bg-white px-3 text-xs font-medium text-[#525969] transition-colors hover:border-[#d5cde4]"
          >
            <Bell className="h-3.5 w-3.5 text-[#e58aa8]" />
            <span>提醒</span>
            {activeAlertCount > 0 && (
              <span className="rounded-full bg-[#fcebf1] px-1.5 font-mono text-[10px] font-bold text-[#cf5e85]">
                {activeAlertCount}
              </span>
            )}
          </button>

          <div className="flex items-center rounded-full border border-[#e6e1ee] bg-[#f7f5fa] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTier("S")}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                tier === "S"
                  ? "bg-[#e58aa8] text-white shadow-xs"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              S 級無損 · ${formatPrice(card.pools.S.lastPrice)}
            </button>
            <button
              type="button"
              onClick={() => setTier("A")}
              className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                tier === "A"
                  ? "bg-[#7d9cd4] text-white shadow-xs"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              A 級微瑕 · ${formatPrice(card.pools.A.lastPrice)}
            </button>
          </div>
        </div>
      </div>

      {/* Matched-Trade Private Chat Banner (ONLY appears after matching!) */}
      {matchedTradesForCard.length > 0 && (
        <div className="flex flex-col items-start justify-between gap-2.5 rounded-2xl border border-[#e6d5e8] bg-gradient-to-r from-[#fdf2f6] via-white to-[#eef3fc] px-4 py-3 shadow-2xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs text-[#4b5263]">
            <MessageCircle className="h-4 w-4 shrink-0 text-[#cf5e85]" />
            <span>
              你已配對成功此小卡（共 {matchedTradesForCard.length}{" "}
              筆成交），可開啟私訊與對方討論面交、寄件或賣貨便連結。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setChatTrade(matchedTradesForCard[0])}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:opacity-95"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            私訊討論收寄 / 賣貨便
          </button>
        </div>
      )}

      {/* Main 3-Column Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left (5 cols): Product Info + Seller Notes + Chart + Active Orders */}
        <div className="space-y-4 xl:col-span-5">
          {/* 商品資訊與賣家文字敘述 */}
          <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="flex justify-center sm:justify-start">
                <PhotocardGallery card={card} tier={tier} />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#faf9fc] p-2.5">
                  <div>
                    <span className="text-[#8a92a4]">團體名稱</span>
                    <div className="mt-0.5 font-mono font-bold text-[#242936]">
                      {card.group}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#8a92a4]">藝人 / 成員</span>
                    <div className="mt-0.5 font-mono font-bold text-[#242936]">
                      {card.member}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#8a92a4]">專輯 / 通路</span>
                    <div className="mt-0.5 font-medium text-[#3f4656]">
                      {card.album} · {card.channel}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#8a92a4]">運送方式</span>
                    <div className="mt-0.5 flex items-center gap-1 font-medium text-[#4e73b8]">
                      <Truck className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {card.shippingMethod || "7-11 賣貨便（NT$ 38）"}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#687082]">
                      賣家商品敘述
                    </span>
                    {user && card.isOwner && (
                      <button
                        type="button"
                        onClick={() => setEditModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#f4f2f8] px-2.5 py-0.5 text-[11px] font-medium text-[#4e73b8] transition-colors hover:bg-[#e8eef9]"
                      >
                        <Pencil className="h-3 w-3" />
                        編輯敘述 / 補圖
                      </button>
                    )}
                  </div>
                  <p className="leading-relaxed text-[#4b5263]">
                    {card.description ||
                      `官方正版 ${card.group} ${card.member} 小卡，出貨均附硬卡套與紙板防折包裝。`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <PriceChart history={pool.history} isUp={isUp} />

          <ProductQA sku={card.sku} />

          {cardOpenOrders.length > 0 && (
            <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#242936]">
                  目前掛單（{cardOpenOrders.length}）
                </span>
                <Link
                  href="/portfolio"
                  className="text-[#4e73b8] hover:underline"
                >
                  全部委託 →
                </Link>
              </div>
              <div className="space-y-2">
                {cardOpenOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl bg-[#faf9fc] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          ord.side === "BUY"
                            ? "bg-[#fcebf1] text-[#cf5e85]"
                            : "bg-[#ebf1fb] text-[#4e73b8]"
                        }`}
                      >
                        {ord.side === "BUY" ? "買" : "賣"}
                      </span>
                      <span className="font-mono font-bold text-[#242936]">
                        {formatTWD(ord.price)}
                      </span>
                      <span className="text-[#7a8294]">
                        {ord.remainingQty}/{ord.quantity} 張
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => cancelOrder(ord.id)}
                      className="inline-flex items-center gap-1 text-[#8a92a4] hover:text-[#cf5e85]"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      撤單
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center (4 cols): Order Book / Recent Trades */}
        <div className="xl:col-span-4">
          <div className="mb-2 flex items-center gap-1 rounded-full border border-[#ebe6f2] bg-white p-1 text-xs shadow-xs">
            <button
              type="button"
              onClick={() => setCenterTab("book")}
              className={`flex-1 rounded-full py-1.5 font-semibold transition-colors ${
                centerTab === "book"
                  ? "bg-[#f4f2f8] text-[#242936]"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              買賣報價
            </button>
            <button
              type="button"
              onClick={() => setCenterTab("trades")}
              className={`flex-1 rounded-full py-1.5 font-semibold transition-colors ${
                centerTab === "trades"
                  ? "bg-[#f4f2f8] text-[#242936]"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              最近成交（{pool.recentTrades.length}）
            </button>
          </div>

          {centerTab === "book" ? (
            <OrderBook pool={pool} onSelectPrice={handleSelectPrice} />
          ) : (
            <RecentTrades trades={pool.recentTrades} />
          )}
        </div>

        {/* Right (3 cols): Order Entry */}
        <div className="xl:col-span-3">
          <OrderEntry
            card={card}
            tier={tier}
            initialSide={initialSideParam}
            selectedPriceFromBook={selectedPriceFromBook}
            priceSelectionTick={priceSelectionTick}
          />
        </div>
      </div>

      {alertModalOpen && (
        <PriceAlertModal
          card={card}
          tier={tier}
          onClose={() => setAlertModalOpen(false)}
        />
      )}

      {editModalOpen && (
        <EditCardModal card={card} onClose={() => setEditModalOpen(false)} />
      )}

      {chatTrade && (
        <TradeChatModal
          trade={chatTrade}
          card={card}
          onClose={() => setChatTrade(null)}
        />
      )}
    </div>
  );
}
