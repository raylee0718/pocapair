"use client";

import { ShieldCheck, X } from "lucide-react";
import { formatTWD } from "@/lib/fees";

interface FeeConfirmModalProps {
  title: string;
  subtitle?: string;
  price: number;
  quantity: number;
  fee: number;
  confirmLabel: string;
  confirmColor?: "rose" | "serenity";
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function FeeConfirmModal({
  title,
  subtitle,
  price,
  quantity,
  fee,
  confirmLabel,
  confirmColor = "rose",
  loading = false,
  onConfirm,
  onClose,
}: FeeConfirmModalProps) {
  const gross = price * quantity;
  const rawPctFee = gross * 0.015;
  const hitMinimum = gross > 0 && rawPctFee < 10;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#cf5e85]" />
            <h3 className="text-sm font-bold text-[#242936]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 space-y-3 text-xs">
          {subtitle && (
            <p className="font-semibold text-[#242936]">{subtitle}</p>
          )}

          <div className="space-y-1.5 rounded-xl bg-[#faf9fc] p-3">
            <div className="flex justify-between text-[#7a8294]">
              <span>參考成交價 × 數量</span>
              <span className="font-mono font-semibold text-[#242936]">
                {formatTWD(price)} × {quantity} 張
              </span>
            </div>
            <div className="flex justify-between text-[#7a8294]">
              <span>1.5% 試算金額</span>
              <span className="font-mono text-[#525969]">
                NT$ {rawPctFee.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#ece7f3] pt-2 text-sm font-bold">
              <span className="text-[#242936]">你方配對服務費</span>
              <span
                className={`font-mono ${
                  confirmColor === "rose" ? "text-[#cf5e85]" : "text-[#4e73b8]"
                }`}
              >
                {formatTWD(fee)}
              </span>
            </div>
            {hitMinimum && (
              <div className="rounded-lg bg-[#fff7eb] px-2.5 py-1.5 text-[11px] font-medium text-[#a36110]">
                未滿最低門檻，已套用每方最低 NT$ 10（買賣雙方各付 NT$ 10，合計 NT$ 20）。
              </div>
            )}
          </div>

          <p className="rounded-xl bg-[#fdf4f7] px-3 py-2.5 text-xs font-semibold leading-relaxed text-[#cf5e85]">
            確認後若配對成立，將扣除你方配對服務費 {formatTWD(fee)}（優先折抵贈送體驗金）。
          </p>
          <ul className="space-y-1 pl-4 text-[11px] leading-relaxed text-[#7a8294] list-disc">
            <li>
              <strong>誰付多少</strong>：買賣雙方各自支付 {formatTWD(fee)}，貨款不經平台、改於私訊以 7-11 賣貨便結算。
            </li>
            <li>
              <strong>何時扣款</strong>：僅於雙方皆確認、配對成立並解鎖私訊時正式扣除。
            </li>
            <li>
              <strong>取消怎麼辦</strong>：對方拒絕或超過 24 小時未確認，配對自動取消且完全不扣費。
            </li>
          </ul>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2.5 text-xs font-semibold text-[#525969] hover:bg-[#f2eff8] disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rounded-xl py-2.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 ${
              confirmColor === "rose" ? "bg-[#e58aa8]" : "bg-[#7d9cd4]"
            }`}
          >
            {loading ? "處理中..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
