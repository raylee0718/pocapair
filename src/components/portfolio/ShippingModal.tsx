"use client";

import { useState } from "react";
import { Package, Store, Truck, X } from "lucide-react";
import { ConditionTier, Photocard } from "@/types/market";
import { formatTWD, SHIPPING_FEE_711_TWD } from "@/lib/fees";
import { useTrading } from "@/store/TradingContext";
import { PhotocardVisual } from "@/components/PhotocardVisual";

interface ShippingModalProps {
  card: Photocard;
  tier: ConditionTier;
  maxQty: number;
  onClose: () => void;
}

const PRESET_STORES = [
  "7-11 信義松仁門市（台北市信義區）",
  "7-11 西門漢中門市（台北市萬華區）",
  "7-11 逢甲福星門市（台中市西屯區）",
  "7-11 巨蛋博愛門市（高雄市左營區）",
];

export function ShippingModal({
  card,
  tier,
  maxQty,
  onClose,
}: ShippingModalProps) {
  const { state, requestShipment } = useTrading();
  const [quantity, setQuantity] = useState(1);
  const [storeName, setStoreName] = useState(PRESET_STORES[0]);
  const [recipientName, setRecipientName] = useState("王小明");
  const [phone, setPhone] = useState("0912-345-678");

  const insufficientFee = state.wallet.available < SHIPPING_FEE_711_TWD;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await requestShipment({
      sku: card.sku,
      tier,
      quantity,
      storeName: storeName.trim(),
      recipientName: recipientName.trim(),
      phone: phone.trim(),
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f0ecf6] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ebf1fb] text-[#4e73b8]">
              <Truck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#242936]">
                申請實體寄出（7-11 賣貨便）
              </h3>
              <p className="text-[11px] text-[#7a8294]">
                硬卡套 + 紙板防折包裝，運費 NT$ {SHIPPING_FEE_711_TWD}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#ebe6f2] bg-[#faf9fc] p-3">
          <PhotocardVisual card={card} tier={tier} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#4e73b8]">
              {card.group} · {tier} 級
            </div>
            <div className="truncate text-sm font-semibold text-[#242936]">
              {card.group} {card.member} — {card.name}
            </div>
            <div className="text-xs text-[#7a8294]">可寄出張數：{maxQty} 張</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-[#525969]">寄出張數</label>
            <input
              type="number"
              min={1}
              max={maxQty}
              value={quantity}
              onChange={(e) =>
                setQuantity(
                  Math.max(1, Math.min(maxQty, Number(e.target.value) || 1))
                )
              }
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-[#525969]">
              <Store className="h-3.5 w-3.5" />
              7-11 取件門市
            </label>
            <select
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] outline-none focus:border-[#8fa8d6]"
            >
              {PRESET_STORES.map((store) => (
                <option key={store} value={store}>
                  {store}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[#525969]">收件人姓名</label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#525969]">手機號碼</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 font-mono text-sm text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#f4f6fc] px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[#525969]">
              <Package className="h-4 w-4 text-[#4e73b8]" />
              7-11 賣貨便運費（由錢包扣除）
            </span>
            <span className="font-mono text-sm font-bold text-[#4e73b8]">
              {formatTWD(SHIPPING_FEE_711_TWD)}
            </span>
          </div>

          {insufficientFee && (
            <p className="text-xs text-[#cf5e85]">
              錢包可用餘額不足（需至少 {formatTWD(SHIPPING_FEE_711_TWD)}）
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e2dde9] px-4 py-2 text-xs font-semibold text-[#525969] hover:bg-[#f6f4fa]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={insufficientFee}
              className="rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-40"
            >
              確認寄出（NT$ 38）
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
