"use client";

import { useState } from "react";
import { Bell, Trash2, X } from "lucide-react";
import { ConditionTier, Photocard } from "@/types/market";
import { useTrading } from "@/store/TradingContext";
import { formatPrice, formatTWD } from "@/lib/fees";

interface PriceAlertModalProps {
  card: Photocard;
  tier: ConditionTier;
  onClose: () => void;
}

export function PriceAlertModal({ card, tier, onClose }: PriceAlertModalProps) {
  const { state, addPriceAlert, removePriceAlert } = useTrading();
  const currentPrice = card.pools[tier].lastPrice;

  const [condition, setCondition] = useState<"BELOW" | "ABOVE">("BELOW");
  const [targetPrice, setTargetPrice] = useState<string>(
    String(Math.max(50, currentPrice - 50))
  );

  const cardAlerts = (state.priceAlerts ?? []).filter(
    (a) => a.sku === card.sku && a.tier === tier
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(targetPrice) || 0);
    if (num <= 0) return;
    addPriceAlert(card.sku, tier, condition, num);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f0ecf6] pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#e58aa8]" />
            <h3 className="text-sm font-bold text-[#242936]">
              到價提醒 · {card.member}（{tier} 級）
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-[#7a8294]">
          目前最新價：
          <span className="font-mono font-bold text-[#242936]">
            NT$ {formatPrice(currentPrice)}
          </span>
        </p>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f3f1f7] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCondition("BELOW")}
              className={`rounded-lg py-2 transition-colors ${
                condition === "BELOW"
                  ? "bg-white text-[#242936] shadow-xs"
                  : "text-[#7a8294]"
              }`}
            >
              低於目標價 (≤)
            </button>
            <button
              type="button"
              onClick={() => setCondition("ABOVE")}
              className={`rounded-lg py-2 transition-colors ${
                condition === "ABOVE"
                  ? "bg-white text-[#242936] shadow-xs"
                  : "text-[#7a8294]"
              }`}
            >
              高於目標價 (≥)
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#525969]">
              目標價格 (TWD)
            </label>
            <input
              type="number"
              min={1}
              step={1}
              required
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-right font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-xs font-bold text-white hover:opacity-95"
          >
            新增到價提醒
          </button>
        </form>

        {cardAlerts.length > 0 && (
          <div className="mt-4 space-y-1.5 border-t border-[#f0ecf6] pt-3">
            <div className="text-[11px] font-medium text-[#8a92a4]">
              已設定的提醒
            </div>
            {cardAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between rounded-xl bg-[#faf9fc] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={
                      alert.triggered
                        ? "text-[#9ca3b5] line-through"
                        : "text-[#242936]"
                    }
                  >
                    {alert.condition === "BELOW" ? "低於" : "高於"}{" "}
                    <span className="font-mono font-bold">
                      {formatTWD(alert.targetPrice)}
                    </span>
                  </span>
                  {alert.triggered && (
                    <span className="rounded-full bg-[#fcebf1] px-1.5 py-0.5 text-[10px] font-semibold text-[#cf5e85]">
                      已觸發
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removePriceAlert(alert.id)}
                  className="text-[#9ca3b5] hover:text-[#cf5e85]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
