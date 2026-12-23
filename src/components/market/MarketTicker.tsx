"use client";

import Link from "next/link";
import { useTrading } from "@/store/TradingContext";
import { calculateChangePercent, formatPrice } from "@/lib/fees";

export function MarketTicker() {
  const { cardsList } = useTrading();
  if (cardsList.length === 0) return null;

  const metrics = cardsList.map((card) => {
    const pool = card.pools.S;
    const changePct = calculateChangePercent(pool.lastPrice, pool.prevClose24h);
    return {
      card,
      lastPrice: pool.lastPrice,
      changePct,
      volume24h: pool.volume24h + card.pools.A.volume24h,
    };
  });

  const topVolume = [...metrics].sort((a, b) => b.volume24h - a.volume24h)[0];
  const topGainer = [...metrics].sort((a, b) => b.changePct - a.changePct)[0];
  const topLoser = [...metrics].sort((a, b) => a.changePct - b.changePct)[0];

  const items = [
    topVolume && {
      label: "今日最熱交易",
      card: topVolume.card,
      value: `${topVolume.volume24h} 張`,
      sub: `NT$ ${formatPrice(topVolume.lastPrice)}`,
      pillBg: "bg-[#f4f1f8] text-[#4b5263]",
    },
    topGainer && {
      label: "漲幅焦點",
      card: topGainer.card,
      value: `${topGainer.changePct >= 0 ? "+" : ""}${topGainer.changePct.toFixed(1)}%`,
      sub: `NT$ ${formatPrice(topGainer.lastPrice)}`,
      pillBg: "bg-[#fcebf1] text-[#cf5e85]",
    },
    topLoser && {
      label: "撿漏焦點",
      card: topLoser.card,
      value: `${topLoser.changePct >= 0 ? "+" : ""}${topLoser.changePct.toFixed(1)}%`,
      sub: `NT$ ${formatPrice(topLoser.lastPrice)}`,
      pillBg: "bg-[#ebf1fb] text-[#4e73b8]",
    },
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.label}
          href={`/trade/${item.card.sku}`}
          className="flex items-center justify-between rounded-2xl border border-[#ebe6f2] bg-white px-4 py-3.5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#d8d0e4] hover:shadow-sm"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#8a92a4]">
              {item.label}
            </div>
            <div className="mt-0.5 truncate text-sm font-semibold text-[#242936]">
              {item.card.group} {item.card.member}
              <span className="ml-1.5 font-normal text-[#7a8294]">
                {item.card.name}
              </span>
            </div>
          </div>
          <div className="ml-3 shrink-0 text-right tabular-nums">
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${item.pillBg}`}
            >
              {item.value}
            </span>
            <div className="mt-0.5 font-mono text-[11px] text-[#8a92a4]">
              {item.sub}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
