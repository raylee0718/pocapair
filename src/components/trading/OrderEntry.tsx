"use client";

import { useEffect, useMemo, useState } from "react";
import { LogIn, PackagePlus, ShieldCheck, X, Zap } from "lucide-react";
import {
  ConditionTier,
  OrderSide,
  OrderType,
  Photocard,
} from "@/types/market";
import { useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import {
  aggregateOrderBook,
  estimateMarketOrder,
} from "@/lib/matchingEngine";
import {
  calculatePlatformFee,
  formatPrice,
  formatTWD,
} from "@/lib/fees";

interface OrderEntryProps {
  card: Photocard;
  tier: ConditionTier;
  initialSide?: OrderSide;
  selectedPriceFromBook?: number | null;
  priceSelectionTick: number;
}

export function OrderEntry({
  card,
  tier,
  initialSide = "BUY",
  selectedPriceFromBook,
  priceSelectionTick,
}: OrderEntryProps) {
  const { user, openAuthModal } = useAuth();
  const { state, placeOrder, simulateDepositCard } = useTrading();
  const pool = card.pools[tier];

  const [side, setSide] = useState<OrderSide>(initialSide);
  const [orderType, setOrderType] = useState<OrderType>("LIMIT");
  const [priceInput, setPriceInput] = useState<string>(String(pool.lastPrice));
  const [qtyInput, setQtyInput] = useState<string>("1");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const bestAsk = useMemo(
    () => aggregateOrderBook(pool.asks, "SELL", 1)[0]?.price,
    [pool.asks]
  );
  const bestBid = useMemo(
    () => aggregateOrderBook(pool.bids, "BUY", 1)[0]?.price,
    [pool.bids]
  );

  useEffect(() => {
    setPriceInput(String(pool.lastPrice));
  }, [card.sku, tier, pool.lastPrice]);

  useEffect(() => {
    if (selectedPriceFromBook && priceSelectionTick > 0) {
      setOrderType("LIMIT");
      setPriceInput(String(selectedPriceFromBook));
    }
  }, [selectedPriceFromBook, priceSelectionTick]);

  const parsedPrice = Math.max(0, Math.round(Number(priceInput) || 0));
  const parsedQty = Math.max(0, Math.floor(Number(qtyInput) || 0));

  const availableCards =
    state.inventory.find((i) => i.sku === card.sku && i.tier === tier)
      ?.available ?? 0;

  const estimation = useMemo(() => {
    if (orderType === "MARKET") {
      return estimateMarketOrder(pool, side, parsedQty);
    }
    const gross = parsedPrice * parsedQty;
    const fee = calculatePlatformFee(gross);
    return {
      fillableQty: parsedQty,
      unfilledQty: 0,
      estimatedGross: gross,
      avgPrice: parsedPrice,
      fee,
      netTotal: side === "BUY" ? gross + fee : Math.max(0, gross - fee),
    };
  }, [orderType, pool, side, parsedPrice, parsedQty]);

  const willInstantMatch =
    parsedQty > 0 &&
    (orderType === "MARKET"
      ? estimation.fillableQty > 0
      : side === "BUY"
        ? bestAsk !== undefined && parsedPrice >= bestAsk
        : bestBid !== undefined && parsedPrice <= bestBid);

  const insufficientBalance =
    Boolean(user) && estimation.fee > state.wallet.available;
  const insufficientCards =
    Boolean(user) && side === "SELL" && parsedQty > availableCards;

  const canSubmit =
    !user ||
    (parsedQty > 0 &&
      (orderType === "MARKET" ? estimation.fillableQty > 0 : parsedPrice > 0) &&
      !insufficientBalance &&
      !insufficientCards);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal("login");
      return;
    }
    if (!canSubmit) return;
    setConfirmOpen(true);
  };

  const handleConfirmExecute = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await placeOrder({
        sku: card.sku,
        tier,
        side,
        type: orderType,
        price: orderType === "LIMIT" ? parsedPrice : undefined,
        quantity: parsedQty,
      });
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
      {/* Buy (Rose Quartz) / Sell (Serenity Blue) Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f4f2f8] p-1">
        <button
          type="button"
          onClick={() => setSide("BUY")}
          className={`rounded-lg py-2 text-sm font-bold transition-colors ${
            side === "BUY"
              ? "bg-[#e58aa8] text-white shadow-xs"
              : "text-[#7a8294] hover:text-[#242936]"
          }`}
        >
          出價買進
        </button>
        <button
          type="button"
          onClick={() => setSide("SELL")}
          className={`rounded-lg py-2 text-sm font-bold transition-colors ${
            side === "SELL"
              ? "bg-[#7d9cd4] text-white shadow-xs"
              : "text-[#7a8294] hover:text-[#242936]"
          }`}
        >
          掛單賣出
        </button>
      </div>

      {/* Limit / Market Toggle */}
      <div className="mt-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-4">
          {(["LIMIT", "MARKET"] as OrderType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={`border-b-2 pb-1 font-semibold transition-colors ${
                orderType === t
                  ? "border-[#242936] text-[#242936]"
                  : "border-transparent text-[#8a92a4] hover:text-[#242936]"
              }`}
            >
              {t === "LIMIT" ? "指定出價" : "立即成交"}
            </button>
          ))}
        </div>
        <span className="rounded-full bg-[#f4f2f8] px-2 py-0.5 text-[11px] font-medium text-[#687082]">
          {tier} 級池
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {/* Price */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs text-[#687082]">
            <span>價格 (TWD)</span>
            {orderType === "LIMIT" && (
              <div className="flex gap-2 font-mono text-[11px]">
                {bestBid !== undefined && (
                  <button
                    type="button"
                    onClick={() => setPriceInput(String(bestBid))}
                    className="font-medium text-[#cf5e85] hover:underline"
                  >
                    最高買 ${formatPrice(bestBid)}
                  </button>
                )}
                {bestAsk !== undefined && (
                  <button
                    type="button"
                    onClick={() => setPriceInput(String(bestAsk))}
                    className="font-medium text-[#4e73b8] hover:underline"
                  >
                    最低賣 ${formatPrice(bestAsk)}
                  </button>
                )}
              </div>
            )}
          </div>

          {orderType === "MARKET" ? (
            <div className="flex items-center justify-between rounded-xl border border-[#e6e1ee] bg-[#faf9fc] px-3.5 py-2.5 text-xs text-[#687082]">
              <span>以最佳對手價立即配對</span>
              <span className="font-mono font-bold text-[#242936]">
                約 ${formatPrice(estimation.avgPrice)}
              </span>
            </div>
          ) : (
            <input
              type="number"
              min={1}
              step={1}
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-right font-mono text-sm font-bold text-[#242936] tabular-nums outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          )}
        </div>

        {/* Quantity */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs text-[#687082]">
            <span>張數</span>
            <div className="flex gap-1.5">
              {[1, 2, 5].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQtyInput(String(q))}
                  className="rounded-full bg-[#f4f2f8] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#525969] hover:bg-[#e8e3f2]"
                >
                  {q}張
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min={1}
            step={1}
            value={qtyInput}
            onChange={(e) => setQtyInput(e.target.value)}
            className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-right font-mono text-sm font-bold text-[#242936] tabular-nums outline-none focus:border-[#8fa8d6] focus:bg-white"
          />
        </div>

        {willInstantMatch && (
          <div className="flex items-center gap-1.5 rounded-xl bg-[#faf4f7] px-3 py-2 text-[11px] font-medium text-[#cf5e85]">
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span>送出後將立即配對成交！</span>
          </div>
        )}

        {/* Fee Summary (Fee-Only Matching: 1.5% on both sides) */}
        <div className="space-y-1.5 border-t border-[#f0ecf6] pt-3 text-xs">
          <div className="flex justify-between text-[#7a8294]">
            <span>參考成交價（私下／賣貨便結算）</span>
            <span className="font-mono font-medium text-[#242936] tabular-nums">
              {formatTWD(estimation.estimatedGross)}
            </span>
          </div>
          <div className="flex justify-between text-[#7a8294]">
            <span>配對手續費（雙方各 1.5%，最低 $10）</span>
            <span className="font-mono text-[#525969] tabular-nums">
              {formatTWD(estimation.fee)}
            </span>
          </div>
          <div className="flex justify-between pt-1 text-sm font-bold">
            <span className="text-[#242936]">平台本次僅扣手續費</span>
            <span
              className={`font-mono tabular-nums ${
                side === "BUY" ? "text-[#cf5e85]" : "text-[#4e73b8]"
              }`}
            >
              {formatTWD(estimation.fee)}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#8a92a4]">
            配對成功後系統僅扣除雙方手續費，不會代扣商品金額；商品款項請於私訊中透過賣貨便或面交結算。
          </p>
        </div>

        {user && (
          <div className="space-y-1 text-xs text-[#7a8294]">
            <div className="flex items-center justify-between">
              <span>錢包可用餘額</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  insufficientBalance ? "text-[#cf5e85]" : "text-[#242936]"
                }`}
              >
                {formatTWD(state.wallet.available)}
              </span>
            </div>
            {side === "SELL" && (
              <div className="flex items-center justify-between">
                <span>卡冊可用（{tier} 級）</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    insufficientCards ? "text-[#cf5e85]" : "text-[#242936]"
                  }`}
                >
                  {availableCards} 張
                </span>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-bold text-white shadow-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-40 ${
            !user
              ? "bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] hover:opacity-95"
              : side === "BUY"
                ? "bg-[#e58aa8] hover:opacity-95"
                : "bg-[#7d9cd4] hover:opacity-95"
          }`}
        >
          {!user ? (
            <>
              <LogIn className="h-4 w-4" />
              登入後開始出價
            </>
          ) : side === "BUY" ? (
            `確認買進 ${parsedQty || 0} 張`
          ) : (
            `確認掛賣 ${parsedQty || 0} 張`
          )}
        </button>

        {side === "SELL" && (
          <button
            type="button"
            onClick={() => simulateDepositCard(card.sku, tier)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 text-xs font-medium text-[#525969] transition-colors hover:bg-[#f2eff8]"
          >
            <PackagePlus className="h-3.5 w-3.5 text-[#7d9cd4]" />
            模擬入庫 1 張（供測試掛賣）
          </button>
        )}
      </form>

      {/* Pre-Order Fee Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#cf5e85]" />
                <h3 className="text-sm font-bold text-[#242936]">
                  確認{side === "BUY" ? "買進" : "賣出"}並扣除手續費
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 space-y-2.5 text-xs">
              <div className="rounded-xl bg-[#faf9fc] p-3">
                <div className="font-bold text-[#242936]">
                  {card.group} {card.member} · {card.name}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-[#7a8294]">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      side === "BUY"
                        ? "bg-[#fcebf1] text-[#cf5e85]"
                        : "bg-[#ebf1fb] text-[#4e73b8]"
                    }`}
                  >
                    {side === "BUY" ? "出價買進" : "掛單賣出"}
                  </span>
                  <span>{orderType === "LIMIT" ? "指定出價" : "立即成交"}</span>
                  <span>·</span>
                  <span>{tier} 級池</span>
                </div>
              </div>

              <div className="space-y-1.5 px-1">
                <div className="flex justify-between text-[#7a8294]">
                  <span>委託單價 × 張數</span>
                  <span className="font-mono font-semibold text-[#242936] tabular-nums">
                    {orderType === "LIMIT"
                      ? `${formatTWD(parsedPrice)} × ${parsedQty} 張`
                      : `約 ${formatTWD(estimation.avgPrice)} × ${parsedQty} 張`}
                  </span>
                </div>
                <div className="flex justify-between text-[#7a8294]">
                  <span>參考成交總額（私下／賣貨便結算）</span>
                  <span className="font-mono font-medium text-[#242936] tabular-nums">
                    {formatTWD(estimation.estimatedGross)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#f0ecf6] pt-2 text-sm font-bold">
                  <span className="text-[#242936]">本次扣款（僅配對手續費）</span>
                  <span
                    className={`font-mono tabular-nums ${
                      side === "BUY" ? "text-[#cf5e85]" : "text-[#4e73b8]"
                    }`}
                  >
                    {formatTWD(estimation.fee)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-[#8a92a4]">
                  <span>扣款後預估剩餘餘額</span>
                  <span className="font-mono tabular-nums">
                    {formatTWD(Math.max(0, state.wallet.available - estimation.fee))}
                  </span>
                </div>
              </div>

              <p className="rounded-xl bg-[#fdf4f7] px-3 py-2 text-[11px] leading-relaxed text-[#7a5b6a]">
                {willInstantMatch
                  ? "此筆送出後將立即配對成交，系統僅自雙方錢包扣除 1.5% 配對手續費；商品金額請於配對私訊中以賣貨便或面交結算。"
                  : "此筆掛單將先暫凍預估手續費，未成交撤單將全額退還；配對成功後再於私訊與對方確認收寄方式。"}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2.5 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8] disabled:opacity-50"
              >
                返回修改
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmExecute}
                className={`rounded-xl py-2.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 ${
                  side === "BUY" ? "bg-[#e58aa8]" : "bg-[#7d9cd4]"
                }`}
              >
                {submitting ? "送出中..." : "同意扣手續費並送出"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
