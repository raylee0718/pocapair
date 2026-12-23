"use client";

import { TradeRecord } from "@/types/market";
import { formatPrice } from "@/lib/fees";

interface RecentTradesProps {
  trades: TradeRecord[];
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function RecentTrades({ trades }: RecentTradesProps) {
  return (
    <div className="rounded-2xl border border-[#ebe6f2] bg-white p-4 shadow-xs">
      <div className="grid grid-cols-3 border-b border-[#f0ecf6] pb-1.5 text-[11px] font-medium text-[#8a92a4]">
        <span>成交時間</span>
        <span className="text-right">成交價 (TWD)</span>
        <span className="text-right">張數</span>
      </div>

      <div className="mt-1.5 max-h-[340px] space-y-1 overflow-y-auto pr-1">
        {trades.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#9ca3b5]">
            尚無成交紀錄
          </div>
        ) : (
          trades.slice(0, 18).map((trade) => {
            const isBuyTaker = trade.takerSide === "BUY";
            return (
              <div
                key={trade.id}
                className={`grid grid-cols-3 items-center rounded-lg px-2 py-1.5 text-xs tabular-nums ${
                  trade.isUserInvolved ? "bg-[#faf5f9]" : ""
                }`}
              >
                <span className="flex items-center gap-1.5 font-mono text-[#7a8294]">
                  {formatTime(trade.timestamp)}
                  {trade.isUserInvolved && (
                    <span className="rounded-full bg-[#fce7f0] px-1.5 text-[9px] font-bold text-[#cf5e85]">
                      我
                    </span>
                  )}
                </span>
                <span
                  className={`text-right font-mono font-semibold ${
                    isBuyTaker ? "text-[#cf5e85]" : "text-[#4e73b8]"
                  }`}
                >
                  {formatPrice(trade.price)}
                </span>
                <span className="text-right font-mono text-[#4b5263]">
                  {trade.quantity} 張
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
