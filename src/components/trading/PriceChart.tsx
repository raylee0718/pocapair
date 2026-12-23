"use client";

import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DailyPricePoint } from "@/types/market";
import { formatPrice } from "@/lib/fees";

interface PriceChartProps {
  history: DailyPricePoint[];
  isUp: boolean;
}

type RangeKey = "7D" | "1M" | "ALL";

export function PriceChart({ history, isUp }: PriceChartProps) {
  const [range, setRange] = useState<RangeKey>("1M");

  const data = useMemo(() => {
    if (range === "7D") return history.slice(-7);
    if (range === "1M") return history.slice(-30);
    return history;
  }, [history, range]);

  // Rose Quartz (#d96b92) for Up, Serenity (#5e82c4) for Down
  const strokeColor = isUp ? "#d96b92" : "#5e82c4";
  const gradientId = isUp ? "roseGradUp" : "serenityGradDown";

  const { minPrice, maxPrice } = useMemo(() => {
    if (data.length === 0) return { minPrice: 0, maxPrice: 100 };
    const prices = data.map((d) => d.avgPrice);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const pad = Math.max(20, Math.round((max - min) * 0.18));
    return {
      minPrice: Math.max(0, min - pad),
      maxPrice: max + pad,
    };
  }, [data]);

  return (
    <div className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#242936]">成交價趨勢</h3>

        <div className="flex items-center gap-0.5 rounded-full bg-[#f4f2f8] p-0.5 text-xs">
          {(["7D", "1M", "ALL"] as RangeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                range === key
                  ? "bg-white text-[#242936] shadow-xs"
                  : "text-[#7a8294] hover:text-[#242936]"
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[270px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 4, left: -16, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#f1edf7" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fill: "#8a92a4", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={18}
            />
            <YAxis
              yAxisId="price"
              domain={[minPrice, maxPrice]}
              tick={{ fill: "#8a92a4", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val: number) => `$${val}`}
            />
            <YAxis
              yAxisId="volume"
              orientation="right"
              hide
              domain={[0, (dataMax: number) => Math.max(10, dataMax * 4.5)]}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const point = payload[0].payload as DailyPricePoint;
                return (
                  <div className="rounded-xl border border-[#e6e1ee] bg-white/95 px-3 py-2.5 text-xs shadow-lg backdrop-blur-xs">
                    <div className="mb-1 font-mono text-[11px] text-[#8a92a4]">
                      {point.isoDate}
                    </div>
                    <div className="flex items-center justify-between gap-4 tabular-nums">
                      <span className="text-[#7a8294]">均價</span>
                      <span className="font-mono font-bold text-[#242936]">
                        NT$ {formatPrice(point.avgPrice)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-4 tabular-nums">
                      <span className="text-[#7a8294]">成交量</span>
                      <span className="font-mono font-semibold text-[#4e73b8]">
                        {point.volume} 張
                      </span>
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              yAxisId="volume"
              dataKey="volume"
              fill="#b8c8e8"
              fillOpacity={0.45}
              radius={[3, 3, 0, 0]}
              barSize={8}
            />
            <Area
              yAxisId="price"
              type="monotone"
              dataKey="avgPrice"
              stroke={strokeColor}
              strokeWidth={2.2}
              fill={`url(#${gradientId})`}
              activeDot={{
                r: 4.5,
                fill: strokeColor,
                stroke: "#ffffff",
                strokeWidth: 2,
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
