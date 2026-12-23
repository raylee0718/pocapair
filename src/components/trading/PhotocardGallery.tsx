"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { ConditionTier, Photocard } from "@/types/market";
import { PhotocardVisual } from "@/components/PhotocardVisual";

interface PhotocardGalleryProps {
  card: Photocard;
  tier: ConditionTier;
}

const PHOTO_LABELS = ["正面", "背面", "對光"];

export function PhotocardGallery({ card, tier }: PhotocardGalleryProps) {
  const photos =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
        ? [card.imageUrl]
        : [];

  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center">
        <PhotocardVisual card={card} tier={tier} size="md" />
      </div>
    );
  }

  const currentSrc = photos[Math.min(activeIdx, photos.length - 1)];

  return (
    <>
      <div className="flex flex-col items-center gap-2">
        {/* Main Image Frame */}
        <div
          onClick={() => setLightboxOpen(true)}
          className="group relative h-44 w-30 cursor-zoom-in overflow-hidden rounded-xl border border-[#e6e1ee] bg-[#faf9fc] shadow-xs"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentSrc}
            alt={`${card.group} ${card.member} ${PHOTO_LABELS[activeIdx] ?? ""}`}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="absolute top-1.5 left-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
            {PHOTO_LABELS[activeIdx] ?? `圖 ${activeIdx + 1}`}
          </span>
          <span className="absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/85 text-[#242936] opacity-0 shadow-xs transition-opacity group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Thumbnails Switcher if > 1 photo */}
        {photos.length > 1 && (
          <div className="flex items-center gap-1.5">
            {photos.map((src, idx) => (
              <button
                key={`${idx}-${src.slice(0, 24)}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative h-10 w-7 overflow-hidden rounded-md border-2 transition-all ${
                  activeIdx === idx
                    ? "border-[#e58aa8] shadow-xs"
                    : "border-transparent opacity-65 hover:opacity-100"
                }`}
                title={PHOTO_LABELS[idx] ?? `圖 ${idx + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={PHOTO_LABELS[idx] ?? ""}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[88vh] max-w-md flex-col items-center"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute -top-10 right-0 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-black shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentSrc}
                alt="小卡放大檢視"
                className="max-h-[76vh] w-auto object-contain"
              />

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIdx((i) => (i - 1 + photos.length) % photos.length)
                    }
                    className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/75"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i + 1) % photos.length)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/75"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-white/90">
              <span className="rounded-full bg-white/15 px-3 py-1 font-medium">
                {PHOTO_LABELS[activeIdx] ?? `圖 ${activeIdx + 1}`}（
                {activeIdx + 1} / {photos.length}）
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
