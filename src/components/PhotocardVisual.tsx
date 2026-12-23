"use client";

import { Photocard, ConditionTier } from "@/types/market";

interface PhotocardVisualProps {
  card: Photocard;
  tier?: ConditionTier;
  size?: "sm" | "md" | "lg";
}

/**
 * 55x85mm 實體小卡比例元件：
 * 若有上傳實體圖片（card.imageUrl）則直接高解析呈現照片；否則顯示柔和霧面印刷版型
 */
export function PhotocardVisual({
  card,
  tier,
  size = "md",
}: PhotocardVisualProps) {
  const { palette } = card;

  if (size === "sm") {
    if (card.imageUrl) {
      return (
        <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-[5px] border border-[#e6e1ee] bg-[#f4f2f8] shadow-2xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.imageUrl}
            alt={`${card.group} ${card.member}`}
            className="h-full w-full object-cover"
          />
          {tier && (
            <span className="absolute right-0.5 bottom-0.5 rounded bg-black/55 px-0.5 text-[6px] font-bold text-white">
              {tier}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        className="relative flex h-12 w-8 shrink-0 flex-col justify-between overflow-hidden rounded-[5px] border border-white/40 p-1 shadow-2xs"
        style={{
          background: `linear-gradient(160deg, ${palette.bgFrom}, ${palette.bgVia})`,
        }}
      >
        <span className="text-[6px] font-bold tracking-wider text-white/85 uppercase">
          {card.group.slice(0, 3)}
        </span>
        <span className="text-[10px] font-extrabold tracking-tight text-white">
          {card.member.slice(0, 2).toUpperCase()}
        </span>
        <span className="text-[6px] font-semibold text-white/80">
          {tier ?? "PC"}
        </span>
      </div>
    );
  }

  const dimensions =
    size === "lg"
      ? "h-60 w-40 rounded-xl"
      : "h-40 w-27 rounded-xl";

  if (card.imageUrl) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-[#e6e1ee] bg-[#f4f2f8] shadow-sm ${dimensions}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.imageUrl}
          alt={`${card.group} ${card.member} ${card.name}`}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent p-2">
          <div className="flex items-center justify-between text-[9px] font-semibold text-white">
            <span className="truncate">{card.member}</span>
            {tier && (
              <span className="rounded bg-white/25 px-1 py-0.5 text-[8px] font-bold backdrop-blur-xs">
                {tier}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden border border-white/40 shadow-sm ${
        size === "lg" ? "p-3.5" : "p-2.5"
      } ${dimensions}`}
      style={{
        background: `linear-gradient(160deg, ${palette.bgFrom} 0%, ${palette.bgVia} 58%, ${palette.bgTo} 100%)`,
      }}
    >
      <div className="flex items-center justify-between text-[9px] font-bold tracking-wider text-white/90 uppercase">
        <span>{palette.badge}</span>
        {tier && (
          <span className="rounded-md bg-white/25 px-1.5 py-0.5 text-[8px] font-bold text-white backdrop-blur-xs">
            {tier}
          </span>
        )}
      </div>

      <div className="my-auto">
        <div className="text-[9px] font-semibold tracking-[0.18em] text-white/80 uppercase">
          {card.group}
        </div>
        <div className="mt-0.5 text-base font-extrabold tracking-tight text-white drop-shadow-2xs">
          {card.member}
        </div>
        {size === "lg" && (
          <div className="mt-1 text-[11px] leading-snug text-white/85">
            {card.album}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-white/25 pt-1.5 text-[8px] font-medium text-white/85">
        <span className="truncate">{card.channel}</span>
        <span>{card.releaseYear}</span>
      </div>
    </div>
  );
}
