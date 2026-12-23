"use client";

import { useRef, useState } from "react";
import { ImagePlus, Save, Trash2, X } from "lucide-react";
import { Photocard } from "@/types/market";
import { useTrading } from "@/store/TradingContext";

interface EditCardModalProps {
  card: Photocard;
  onClose: () => void;
}

const SHIPPING_OPTIONS = [
  "7-11 賣貨便（NT$ 38）",
  "全家好賣+（NT$ 39）",
  "郵局掛號（NT$ 40）",
  "雙北捷運面交",
  "平台電子卡冊寄放（0 運費）",
];

const SLOT_LABELS = ["正面封面", "背面實拍", "對光檢視"];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取圖片失敗"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("圖片格式不支援"));
      img.onload = () => {
        const maxW = 440;
        const maxH = 680;
        let { width, height } = img;
        const ratio = Math.min(maxW / width, maxH / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("瀏覽器不支援圖片處理"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function EditCardModal({ card, onClose }: EditCardModalProps) {
  const { updateCardDetails } = useTrading();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingPhotos =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
        ? [card.imageUrl]
        : [];

  const [photoSlots, setPhotoSlots] = useState<(string | null)[]>([
    existingPhotos[0] ?? null,
    existingPhotos[1] ?? null,
    existingPhotos[2] ?? null,
  ]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [shippingMethod, setShippingMethod] = useState(
    card.shippingMethod || SHIPPING_OPTIONS[0]
  );
  const [description, setDescription] = useState(card.description || "");
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const triggerUpload = (slotIdx: number) => {
    setActiveSlot(slotIdx);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    if (!file.type.startsWith("image/")) {
      setImageError("請選擇圖片檔案（JPG / PNG / WebP）");
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoSlots((prev) => {
        const next = [...prev];
        next[activeSlot] = compressed;
        return next;
      });
    } catch {
      setImageError("圖片處理失敗，請更換一張圖片");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const validImages = photoSlots.filter((x): x is string => Boolean(x));
      const ok = await updateCardDetails({
        sku: card.sku,
        description,
        shippingMethod,
        images: validImages,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#242936]">
              編輯商品敘述與實拍圖
            </h3>
            <p className="mt-0.5 text-[11px] text-[#7a8294]">
              {card.group} {card.member} · {card.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {/* 3-slot Photo Editor */}
          <div>
            <label className="mb-1.5 block font-semibold text-[#525969]">
              補傳 / 更新實拍圖片（正面 / 背面 / 對光）
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="grid grid-cols-3 gap-2.5">
              {SLOT_LABELS.map((label, idx) => {
                const src = photoSlots[idx];
                return (
                  <div key={label} className="flex flex-col">
                    {src ? (
                      <div className="relative aspect-[55/80] w-full overflow-hidden rounded-xl border border-[#e2dde9] bg-[#faf9fc]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={label}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/55 px-2 py-1 text-[10px] text-white backdrop-blur-xs">
                          <span>{label}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoSlots((prev) => {
                                const next = [...prev];
                                next[idx] = null;
                                return next;
                              })
                            }
                            className="rounded p-0.5 hover:bg-white/20"
                            title="移除圖片"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => triggerUpload(idx)}
                        className="flex aspect-[55/80] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#d2cce0] bg-[#faf9fc] text-[#7a8294] transition-colors hover:border-[#8fa8d6] hover:bg-[#f4f6fc]"
                      >
                        <ImagePlus className="h-4 w-4 text-[#7d9cd4]" />
                        <span className="text-[11px] font-medium">{label}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {imageError && (
              <p className="mt-1 text-[11px] text-[#cf5e85]">{imageError}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#525969]">
              運送方式
            </label>
            <select
              value={shippingMethod}
              onChange={(e) => setShippingMethod(e.target.value)}
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            >
              {SHIPPING_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#525969]">
              賣家文字敘述
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="補充對光卡況、包裝方式或出貨時間..."
              className="w-full resize-none rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-xs leading-relaxed text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e2dde9] px-4 py-2 text-xs font-semibold text-[#525969] hover:bg-[#f6f4fa]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "儲存中..." : "儲存更新"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
