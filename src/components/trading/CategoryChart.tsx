"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPrice, formatTWD } from "@/lib/fees";

export interface CategoryMatchPoint {
  id: string;
  price: number;
  quantity: number;
  conditionTier: "S" | "A";
  cardPhotoUrl?: string | null;
  createdAt: string;
}

interface CategoryChartProps {
  matches: CategoryMatchPoint[];
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

export function CategoryChart({ matches }: CategoryChartProps) {
  const lineData = useMemo(
    () =>
      matches.map((m, idx) => ({
        idx: idx + 1,
        label: formatDateShort(m.createdAt),
        fullTime: formatDateTime(m.createdAt),
        price: m.price,
        quantity: m.quantity,
        conditionTier: m.conditionTier,
        cardPhotoUrl: m.cardPhotoUrl,
      })),
    [matches]
  );

  const dailyVolumeData = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of matches) {
      const day = formatDateShort(m.createdAt);
      map.set(day, (map.get(day) ?? 0) + m.quantity);
    }
    return Array.from(map.entries()).map(([date, volume]) => ({
      date,
      volume,
    }));
  }, [matches]);

  return (
    <div className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
      <div className="mb-3 flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-bold text-[#242936]">此分類成交紀錄</h3>
          <p className="mt-0.5 text-[11px] text-[#8a92a4]">
            註：同一分類可能包含不同版本或卡面的小卡，請以每筆成交照片辨識。
          </p>
        </div>
        <span className="font-mono text-xs text-[#7a8294]">
          累積 {matches.length} 筆成交
        </span>
      </div>

      {/* Requirement 6-3: < 5 matches -> no chart, show recent list + "成交紀錄不足" */}
      {matches.length < 5 ? (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#faf9fc] px-3.5 py-2.5 text-xs text-[#7a8294]">
            成交紀錄不足（累積滿 5 筆成交後將顯示成交價折線圖與每日成交量長條圖）
          </div>

          {matches.length > 0 && (
            <div className="divide-y divide-[#f2eff7] rounded-xl border border-[#efeaf5]">
              {[...matches].reverse().map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    {m.cardPhotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.cardPhotoUrl}
                        alt="成交小卡縮圖"
                        className="h-10 w-8 rounded-md border border-[#e6e1ee] object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-8 items-center justify-center rounded-md bg-[#f4f1f8] text-[9px] text-[#9ca3b5]">
                        無圖
                      </div>
                    )}
                    <div>
                      <div className="font-mono font-bold text-[#242936]">
                        {formatTWD(m.price)}{" "}
                        <span className="font-normal text-[#7a8294]">
                          × {m.quantity} 張
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8a92a4]">
                        {formatDateTime(m.createdAt)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      m.conditionTier === "S"
                        ? "bg-[#fcebf1] text-[#cf5e85]"
                        : "bg-[#ebf1fb] text-[#4e73b8]"
                    }`}
                  >
                    {m.conditionTier} 級
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Match Price Line Chart (dot tooltip shows card photo!) */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-[#646c7d]">
              成交價折線圖（滑鼠移至圓點可檢視該筆小卡照片）
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={lineData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid stroke="#f1edf7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#8a92a4", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#8a92a4", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `$${v}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as (typeof lineData)[number];
                      return (
                        <div className="flex items-center gap-2.5 rounded-xl border border-[#e6e1ee] bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur-xs">
                          {pt.cardPhotoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pt.cardPhotoUrl}
                              alt="成交小卡"
                              className="h-14 w-11 rounded-lg border border-[#e6e1ee] object-cover"
                            />
                          )}
                          <div className="space-y-0.5">
                            <div className="font-mono text-[10px] text-[#8a92a4]">
                              {pt.fullTime}
                            </div>
                            <div className="font-mono font-bold text-[#242936]">
                              NT$ {formatPrice(pt.price)}
                            </div>
                            <div className="text-[11px] text-[#525969]">
                              {pt.conditionTier} 級 · {pt.quantity} 張
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="price"
                    stroke="#e58aa8"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#e58aa8", stroke: "#ffffff", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#cf5e85" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. Daily Volume Bar Chart */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-[#646c7d]">
              每日成交量（張）
            </div>
            <div className="h-[110px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyVolumeData}
                  margin={{ top: 4, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid stroke="#f1edf7" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#8a92a4", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#8a92a4", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} 張`, "成交量"]}
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#e6e1ee",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="volume" fill="#7d9cd4" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
