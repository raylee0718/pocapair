"use client";

import { useMemo } from "react";
import { useTrading } from "@/store/TradingContext";
import { calculateChangePercent, formatPrice } from "@/lib/fees";

interface GroupIndexBarProps {
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
}

export function GroupIndexBar({
  selectedGroup,
  onSelectGroup,
}: GroupIndexBarProps) {
  const { cardsList } = useTrading();

  const groupIndices = useMemo(() => {
    const map = new Map<
      string,
      { sumLast: number; sumPrev: number; count: number }
    >();
    for (const card of cardsList) {
      const pool = card.pools.S;
      const cur = map.get(card.group) ?? { sumLast: 0, sumPrev: 0, count: 0 };
      cur.sumLast += pool.lastPrice;
      cur.sumPrev += pool.prevClose24h;
      cur.count += 1;
      map.set(card.group, cur);
    }

    return Array.from(map.entries()).map(([group, agg]) => {
      const avgLast = Math.round(agg.sumLast / agg.count);
      const avgPrev = Math.round(agg.sumPrev / agg.count);
      const changePct = calculateChangePercent(avgLast, avgPrev);
      return { group, avgLast, changePct };
    });
  }, [cardsList]);

  if (groupIndices.length === 0) return null;

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      <span className="shrink-0 text-xs font-medium text-[#8a92a4]">
        團體熱度
      </span>
      {groupIndices.map((idx) => {
        const isActive = selectedGroup === idx.group;
        const isUp = idx.changePct >= 0;
        return (
          <button
            key={idx.group}
            type="button"
            onClick={() => onSelectGroup(isActive ? "ALL" : idx.group)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-all ${
              isActive
                ? "border-transparent bg-gradient-to-r from-[#e895b2] to-[#83a1d4] text-white shadow-xs"
                : "border-[#e8e3f0] bg-white text-[#4b5263] hover:border-[#cfd6e8]"
            }`}
          >
            <span className="font-semibold tracking-wide">{idx.group}</span>
            <span
              className={`font-mono tabular-nums ${
                isActive ? "text-white/85" : "text-[#8a92a4]"
              }`}
            >
              ${formatPrice(idx.avgLast)}
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                isActive
                  ? "text-white"
                  : isUp
                    ? "text-[#cf5e85]"
                    : "text-[#4e73b8]"
              }`}
            >
              {isUp ? "+" : ""}
              {idx.changePct.toFixed(1)}%
            </span>
          </button>
        );
      })}
    </div>
  );
}
