"use client";

import { useRef, useState } from "react";
import { ImagePlus, ShieldCheck, Trash2, X } from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";

interface MyshipVerifyModalProps {
  onClose: () => void;
  onSubmitted: () => void;
}

function compressScreenshotToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取圖片失敗"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("無法解析圖片格式"));
      img.onload = () => {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("瀏覽器不支援圖片處理"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function MyshipVerifyModal({
  onClose,
  onSubmitted,
}: MyshipVerifyModalProps) {
  const { user } = useAuth();
  const [pickupRate, setPickupRate] = useState("100");
  const [tradeCount, setTradeCount] = useState("10");
  const [phoneLast3, setPhoneLast3] = useState("");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("請上傳 JPG / PNG / WebP 格式的圖片截圖");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("原始圖片請勿超過 10MB");
      return;
    }
    try {
      const compressed = await compressScreenshotToDataUrl(file);
      if (compressed.length > 440000) {
        setError("圖片壓縮後仍偏大，請裁切截圖保留取貨率區塊後再試");
        return;
      }
      setScreenshot(compressed);
    } catch {
      setError("圖片處理失敗，請更換一張截圖");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user || !isSupabaseConfigured || !supabase) {
      setError("請先登入正式帳號後再提交認證");
      return;
    }

    const rateNum = Math.round(Number(pickupRate));
    const countNum = Math.round(Number(tradeCount));
    const cleanPhone = phoneLast3.replace(/\D/g, "");

    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      setError("取貨率請填寫 0～100 之間的整數");
      return;
    }
    if (!Number.isFinite(countNum) || countNum < 0 || countNum > 99999) {
      setError("請填寫正確的賣貨便總交易筆數");
      return;
    }
    if (cleanPhone.length !== 3) {
      setError("請填寫 3 位數手機號碼末三碼（供管理員核對截圖）");
      return;
    }
    if (!screenshot) {
      setError("請上傳 7-11 賣貨便取貨率截圖");
      return;
    }

    setSubmitting(true);
    try {
      const { error: insertErr } = await supabase
        .from("myship_verifications")
        .insert({
          user_id: user.id,
          nickname: user.nickname,
          phone_last3: cleanPhone,
          pickup_rate: rateNum,
          trade_count: countNum,
          screenshot_url: screenshot,
          status: "pending",
        });

      if (insertErr) {
        setError(insertErr.message || "提交失敗，請稍後再試");
        return;
      }

      onSubmitted();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e6e1ee] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3.5">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-[#242936]">
              <ShieldCheck className="h-4 w-4 text-[#4e73b8]" />
              申請 7-11 賣貨便信用認證
            </h2>
            <p className="mt-0.5 text-xs text-[#737b8c]">
              上傳賣貨便取貨率截圖，管理員人工核對後即發放認證徽章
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                賣貨便取貨率（%）
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                value={pickupRate}
                onChange={(e) => setPickupRate(e.target.value)}
                placeholder="例如：99"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                總交易 / 取貨筆數
              </label>
              <input
                type="number"
                min={0}
                max={99999}
                step={1}
                required
                value={tradeCount}
                onChange={(e) => setTradeCount(e.target.value)}
                placeholder="例如：25"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#525969]">
              手機號碼末三碼（核對截圖用，不會公開顯示）
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={3}
              required
              value={phoneLast3}
              onChange={(e) =>
                setPhoneLast3(e.target.value.replace(/\D/g, "").slice(0, 3))
              }
              placeholder="例如：567"
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-sm text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#525969]">
              賣貨便取貨率畫面截圖
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            {screenshot ? (
              <div className="relative overflow-hidden rounded-xl border border-[#e2dde9] bg-[#faf9fc]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshot}
                  alt="賣貨便截圖預覽"
                  className="max-h-56 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setScreenshot(null)}
                  className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#1f2430]/75 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1f2430]"
                >
                  <Trash2 className="h-3 w-3" />
                  重新選擇
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#d4cce2] bg-[#faf9fc] py-8 text-xs text-[#7a8294] transition-colors hover:border-[#8fa8d6] hover:bg-[#f4f7fd] hover:text-[#4e73b8]"
              >
                <ImagePlus className="h-6 w-6" />
                <span className="font-semibold">點擊上傳賣貨便取貨率截圖</span>
                <span className="text-[11px] text-[#9ca3b5]">
                  支援 JPG / PNG / WebP（自動壓縮，僅供管理員審核）
                </span>
              </button>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
          >
            {submitting ? "送出審核中..." : "送出截圖進行人工審核"}
          </button>
        </form>
      </div>
    </div>
  );
}
