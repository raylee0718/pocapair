"use client";

import { useMemo } from "react";
import { TierPool } from "@/types/market";
import { aggregateOrderBook } from "@/lib/matchingEngine";
import { calculateChangePercent, formatPrice } from "@/lib/fees";

interface OrderBookProps {
  pool: TierPool;
  onSelectPrice: (price: number) => void;
}

export function OrderBook({ pool, onSelectPrice }: OrderBookProps) {
  const askLevels = useMemo(
    () => aggregateOrderBook(pool.asks, "SELL", 5),
    [pool.asks]
  );
  const bidLevels = useMemo(
    () => aggregateOrderBook(pool.bids, "BUY", 5),
    [pool.bids]
  );

  const displayAsks = useMemo(() => [...askLevels].reverse(), [askLevels]);

  const maxQty = useMemo(() => {
    const all = [...askLevels, ...bidLevels].map((l) => l.quantity);
    return Math.max(1, ...all);
  }, [askLevels, bidLevels]);

  const changePct = calculateChangePercent(pool.lastPrice, pool.prevClose24h);
  const isUp = changePct >= 0;
  const bestAsk = askLevels[0]?.price;
  const bestBid = bidLevels[0]?.price;
  const spread =
    bestAsk !== undefined && bestBid !== undefined ? bestAsk - bestBid : null;

  return (
    <div className="flex flex-col rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
      <div className="mb-2 flex items-center justify-between text-[11px] text-[#8a92a4]">
        <span>點擊任一價格帶入出價</span>
        <span className="font-mono">TWD / 張</span>
      </div>

      <div className="grid grid-cols-3 border-b border-[#f0ecf6] pb-1.5 text-[11px] font-medium text-[#8a92a4]">
        <span>檔位</span>
        <span className="text-right">報價</span>
        <span className="text-right">張數</span>
      </div>

      {/* Asks (Serenity Blue) */}
      <div className="mt-1.5 space-y-1">
        {displayAsks.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#9ca3b5]">
            目前無賣方掛單
          </div>
        ) : (
          displayAsks.map((level, idx) => {
            const rank = displayAsks.length - idx;
            const depthPct = Math.min(100, (level.quantity / maxQty) * 100);

            return (
              <button
                key={`ask-${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price)}
                className="group relative grid w-full grid-cols-3 items-center overflow-hidden rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-[#f4f6fc]"
              >
                <div
                  className="pointer-events-none absolute top-0 right-0 bottom-0 bg-[#92a8d1]/22 transition-all duration-300"
                  style={{ width: `${depthPct}%` }}
                />
                <span className="relative z-10 flex items-center gap-1.5 text-left font-medium text-[#7a8294]">
                  <span>賣 {rank}</span>
                  {level.hasUserOrder && (
                    <span className="rounded-full bg-[#e8eef9] px-1.5 text-[9px] font-bold text-[#4e73b8]">
                      我
                    </span>
                  )}
                </span>
                <span className="relative z-10 text-right font-mono font-bold text-[#4e73b8] tabular-nums group-hover:underline">
                  {formatPrice(level.price)}
                </span>
                <span className="relative z-10 text-right font-mono font-semibold text-[#3f4656] tabular-nums">
                  {level.quantity}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Mid Banner */}
      <div className="my-2.5 flex items-center justify-between rounded-xl bg-gradient-to-r from-[#fdf3f7] to-[#f2f6fc] px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-mono text-base font-extrabold tabular-nums ${
              isUp ? "text-[#cf5e85]" : "text-[#4e73b8]"
            }`}
          >
            NT$ {formatPrice(pool.lastPrice)}
          </span>
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              isUp ? "text-[#cf5e85]" : "text-[#4e73b8]"
            }`}
          >
            {isUp ? "+" : ""}
            {changePct.toFixed(1)}%
          </span>
        </div>
        <div className="text-right text-[11px] text-[#7a8294]">
          價差{" "}
          <span className="font-mono font-semibold text-[#242936] tabular-nums">
            {spread !== null ? `$${formatPrice(spread)}` : "—"}
          </span>
        </div>
      </div>

      {/* Bids (Rose Quartz) */}
      <div className="space-y-1">
        {bidLevels.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#9ca3b5]">
            目前無買方出價
          </div>
        ) : (
          bidLevels.map((level, idx) => {
            const rank = idx + 1;
            const depthPct = Math.min(100, (level.quantity / maxQty) * 100);

            return (
              <button
                key={`bid-${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price)}
                className="group relative grid w-full grid-cols-3 items-center overflow-hidden rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-[#fdf3f7]"
              >
                <div
                  className="pointer-events-none absolute top-0 right-0 bottom-0 bg-[#f7cac9]/40 transition-all duration-300"
                  style={{ width: `${depthPct}%` }}
                />
                <span className="relative z-10 flex items-center gap-1.5 text-left font-medium text-[#7a8294]">
                  <span>買 {rank}</span>
                  {level.hasUserOrder && (
                    <span className="rounded-full bg-[#fce7f0] px-1.5 text-[9px] font-bold text-[#cf5e85]">
                      我
                    </span>
                  )}
                </span>
                <span className="relative z-10 text-right font-mono font-bold text-[#cf5e85] tabular-nums group-hover:underline">
                  {formatPrice(level.price)}
                </span>
                <span className="relative z-10 text-right font-mono font-semibold text-[#3f4656] tabular-nums">
                  {level.quantity}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
