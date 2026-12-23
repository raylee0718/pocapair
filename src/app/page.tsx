"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { CategoryMarketGrid } from "@/components/market/CategoryMarketGrid";

export default function MarketOverviewPage() {
  const { user, isAuthReady, openAuthModal, loginDemo } = useAuth();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [enteringDemo, setEnteringDemo] = useState(false);

  const handleEnterDemo = async () => {
    if (enteringDemo) return;
    setEnteringDemo(true);
    try {
      await loginDemo();
    } finally {
      setEnteringDemo(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Guest Onboarding Welcome Banner (Dismissible) */}
      {isAuthReady && !user && !bannerDismissed && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#e9dceb] bg-gradient-to-r from-[#fdf2f6] via-white to-[#eef3fc] px-4 py-3 shadow-2xs sm:flex-row sm:items-center">
          <div className="text-xs leading-relaxed text-[#4b5263]">
            <span className="mr-1.5 inline-block rounded-full bg-[#fce7f0] px-2 py-0.5 text-[10px] font-bold text-[#cf5e85]">
              小卡雙向撮合
            </span>
            掛單不收費！點「免註冊一鍵體驗」即配發專屬體驗帳號與 NT$ 500 體驗折抵金（不可提領），可直接實測掛單、雙方確認與私訊！
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={enteringDemo}
              onClick={handleEnterDemo}
              className="rounded-full border border-[#dec7df] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#cf5e85] shadow-2xs hover:bg-[#fdf2f6] disabled:opacity-50"
            >
              {enteringDemo ? "建立體驗帳號中..." : "免註冊一鍵體驗"}
            </button>
            <button
              type="button"
              onClick={() => openAuthModal("register")}
              className="rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:opacity-95"
            >
              註冊帳號
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="關閉提示"
              className="rounded-full p-1 text-[#9ca3b5] hover:bg-white/80 hover:text-[#242936]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#242936]">
            小卡分類市集
          </h1>
          <p className="text-xs text-[#7a8294]">
            以「團體 · 成員 · 專輯／活動」分類撮合 · 系統推薦、雙方確認後才扣 1.5% 手續費
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#7a8294]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#e58aa8]" />
            玫瑰粉：徵卡（買方）
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#7d9cd4]" />
            寧靜藍：售卡（賣方）
          </span>
        </div>
      </div>

      <CategoryMarketGrid />
    </div>
  );
}
