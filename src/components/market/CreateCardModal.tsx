"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import {
  ChannelEdition,
  ConditionTier,
  PhotocardPalette,
} from "@/types/market";
import { useTrading } from "@/store/TradingContext";
import { useAuth } from "@/store/AuthContext";
import { ACTIVE_GROUP_NAMES, ACTIVE_KPOP_GROUPS } from "@/lib/kpopGroups";

interface CreateCardModalProps {
  onClose: () => void;
}

const SHIPPING_OPTIONS = [
  "7-11 賣貨便（NT$ 38）",
  "全家好賣+（NT$ 39）",
  "郵局掛號（NT$ 40）",
  "雙北捷運面交",
  "平台電子卡冊寄放（0 運費）",
];

const CHANNELS: ChannelEdition[] = ["專輯卡", "Withmuu", "Apple Music", "簽售卡"];

const PALETTE_PRESETS: { label: string; palette: PhotocardPalette }[] = [
  {
    label: "玫瑰粉",
    palette: {
      bgFrom: "#f7cac9",
      bgVia: "#e58fb0",
      bgTo: "#c89bc4",
      accent: "#d65a85",
      badge: "NEW",
    },
  },
  {
    label: "寧靜藍",
    palette: {
      bgFrom: "#b3c7ea",
      bgVia: "#82a0d8",
      bgTo: "#6384c2",
      accent: "#5b7fc0",
      badge: "NEW",
    },
  },
  {
    label: "粉藍漸層",
    palette: {
      bgFrom: "#f7cac9",
      bgVia: "#d4b4d8",
      bgTo: "#92a8d1",
      accent: "#7b93c9",
      badge: "NEW",
    },
  },
  {
    label: "香芋紫",
    palette: {
      bgFrom: "#dfd1f0",
      bgVia: "#baa3de",
      bgTo: "#92a8d1",
      accent: "#8f79bf",
      badge: "NEW",
    },
  },
];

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

export function CreateCardModal({ onClose }: CreateCardModalProps) {
  const router = useRouter();
  const { user, openAuthModal } = useAuth();
  const { createCardListing } = useTrading();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [groupFilter, setGroupFilter] = useState<string>("");
  const [groupChoice, setGroupChoice] = useState<string>("PLAVE");
  const [customGroup, setCustomGroup] = useState<string>("");
  const [memberChoice, setMemberChoice] = useState<string>("藝俊");
  const [customMember, setCustomMember] = useState<string>("");
  const [name, setName] = useState("");
  const [album, setAlbum] = useState("");
  const [channel, setChannel] = useState<ChannelEdition>("專輯卡");
  const [shippingMethod, setShippingMethod] = useState<string>(
    SHIPPING_OPTIONS[0]
  );
  const [description, setDescription] = useState("");
  const [tier, setTier] = useState<ConditionTier>("S");
  const [askPrice, setAskPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [paletteIdx, setPaletteIdx] = useState(2);
  // 3 photo slots: [0: 正面封面, 1: 背面實拍, 2: 對光檢視]
  const [photoSlots, setPhotoSlots] = useState<(string | null)[]>([
    null,
    null,
    null,
  ]);
  const [activeUploadSlot, setActiveUploadSlot] = useState<number>(0);
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const SLOT_LABELS = ["正面封面", "背面實拍", "對光檢視"];
  const hasAnyPhoto = photoSlots.some(Boolean);

  const filteredGroups = useMemo(() => {
    const q = groupFilter.trim().toUpperCase();
    if (!q) return ACTIVE_GROUP_NAMES;
    return ACTIVE_GROUP_NAMES.filter((g) => g.includes(q));
  }, [groupFilter]);

  const availableMembers =
    groupChoice !== "__CUSTOM__" ? ACTIVE_KPOP_GROUPS[groupChoice] ?? [] : [];

  const effectiveGroup =
    groupChoice === "__CUSTOM__" ? customGroup : groupChoice;
  const effectiveMember =
    groupChoice === "__CUSTOM__" || memberChoice === "__CUSTOM__"
      ? customMember
      : memberChoice;

  const handleGroupSelectChange = (val: string) => {
    setGroupChoice(val);
    if (val === "__CUSTOM__") {
      setMemberChoice("__CUSTOM__");
    } else {
      const list = ACTIVE_KPOP_GROUPS[val] ?? [];
      setMemberChoice(list[0] ?? "__CUSTOM__");
    }
  };

  const triggerSlotUpload = (slotIdx: number) => {
    setActiveUploadSlot(slotIdx);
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
    if (file.size > 10 * 1024 * 1024) {
      setImageError("圖片大小請勿超過 10MB");
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoSlots((prev) => {
        const next = [...prev];
        next[activeUploadSlot] = compressed;
        return next;
      });
    } catch {
      setImageError("圖片處理失敗，請更換一張圖片");
    }
  };

  const removeSlotPhoto = (slotIdx: number) => {
    setPhotoSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onClose();
      openAuthModal("login");
      return;
    }

    setSubmitting(true);
    try {
      const selectedPreset = PALETTE_PRESETS[paletteIdx];
      const badgeText =
        channel === "簽售卡"
          ? "FANSIGN"
          : channel === "Withmuu"
            ? "WM POB"
            : channel === "Apple Music"
              ? "APPLE MUSIC"
              : "ALBUM";

      const validImages = photoSlots.filter((x): x is string => Boolean(x));

      const createdId = await createCardListing({
        group: effectiveGroup,
        member: effectiveMember,
        name,
        album,
        channel,
        tier,
        askPrice: Math.max(10, Math.round(Number(askPrice) || 0)),
        quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
        description,
        shippingMethod,
        imageUrl: validImages[0] ?? null,
        images: validImages,
        palette: { ...selectedPreset.palette, badge: badgeText },
      });

      if (createdId) {
        onClose();
        router.push(`/trade/${createdId}?tier=${tier}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6e1ec] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#efecf4] pb-3.5">
          <div>
            <h2 className="text-base font-bold text-[#242936]">上架新小卡</h2>
            <p className="mt-0.5 text-xs text-[#737b8c]">
              選擇商品資訊並填寫賣家敘述，上架後即時開放出價配對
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
          {/* 1. 多圖上傳（正面 / 背面 / 對光，最多 3 張） */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="font-semibold text-[#525969]">
                小卡實拍圖片（最多 3 張：正面 / 背面 / 對光）
              </label>
              <span className="text-[11px] text-[#8a92a4]">
                {photoSlots.filter(Boolean).length}/3 張
              </span>
            </div>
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
                  <div
                    key={label}
                    className="relative flex flex-col items-center"
                  >
                    {src ? (
                      <div className="group relative aspect-[55/80] w-full overflow-hidden rounded-xl border border-[#e2dde9] bg-[#faf9fc]">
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
                            onClick={() => removeSlotPhoto(idx)}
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
                        onClick={() => triggerSlotUpload(idx)}
                        className="flex aspect-[55/80] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#d2cce0] bg-[#faf9fc] text-[#7a8294] transition-colors hover:border-[#8fa8d6] hover:bg-[#f4f6fc] hover:text-[#242936]"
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
              <p className="mt-1.5 text-[11px] text-[#cf5e85]">{imageError}</p>
            )}
          </div>

          {/* 2. 商品資訊（下拉式：團體、藝人、運送方式、通路） */}
          <div className="space-y-3 rounded-xl border border-[#efecf5] bg-[#faf9fc] p-3.5">
            <div className="text-[11px] font-bold tracking-wide text-[#687082]">
              商品資訊（團體維持英文大寫 · 成員採用中文正名）
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  團體名稱 *（{ACTIVE_GROUP_NAMES.length} 團可選）
                </label>
                <input
                  type="text"
                  value={groupFilter}
                  onChange={(e) => {
                    const nextQ = e.target.value.toUpperCase();
                    setGroupFilter(nextQ);
                    const match = ACTIVE_GROUP_NAMES.find((g) =>
                      g.includes(nextQ.trim())
                    );
                    if (match && nextQ.trim()) {
                      handleGroupSelectChange(match);
                    }
                  }}
                  placeholder="快速篩選團名（如 BTS, IVE...）"
                  className="mb-1.5 w-full rounded-lg border border-[#e6e1ee] bg-white px-2.5 py-1 text-[11px] text-[#242936] uppercase placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6]"
                />
                <select
                  value={groupChoice}
                  onChange={(e) => handleGroupSelectChange(e.target.value)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 font-mono text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6]"
                >
                  {filteredGroups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                  <option value="__CUSTOM__">＋ 自行輸入其他團體</option>
                </select>
                {groupChoice === "__CUSTOM__" && (
                  <input
                    type="text"
                    required
                    value={customGroup}
                    onChange={(e) =>
                      setCustomGroup(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9 _&.'!()-]/g, "")
                      )
                    }
                    placeholder="輸入英文大寫團名"
                    className="mt-1.5 w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#242936] uppercase outline-none focus:border-[#8fa8d6]"
                  />
                )}
              </div>

              <div className="flex flex-col justify-end">
                <label className="mb-1 block font-medium text-[#525969]">
                  藝人 / 成員（中文正名）*
                </label>
                {groupChoice === "__CUSTOM__" ? (
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={customMember}
                    onChange={(e) => setCustomMember(e.target.value)}
                    placeholder="輸入成員中文正名"
                    className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6]"
                  />
                ) : (
                  <>
                    <select
                      value={memberChoice}
                      onChange={(e) => setMemberChoice(e.target.value)}
                      className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6]"
                    >
                      {availableMembers.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      <option value="__CUSTOM__">＋ 自行輸入其他成員</option>
                    </select>
                    {memberChoice === "__CUSTOM__" && (
                      <input
                        type="text"
                        required
                        maxLength={30}
                        value={customMember}
                        onChange={(e) => setCustomMember(e.target.value)}
                        placeholder="輸入成員中文正名"
                        className="mt-1.5 w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-1.5 text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6]"
                      />
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  小卡名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：貝雷帽自拍卡"
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6]"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  專輯 / 活動名稱
                </label>
                <input
                  type="text"
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  placeholder="例如：ASTERUM : 134-1"
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  通路版本
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ChannelEdition)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6]"
                >
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#525969]">
                  運送方式 *
                </label>
                <select
                  value={shippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6]"
                >
                  {SHIPPING_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. 賣家文字敘述 */}
          <div>
            <label className="mb-1 block font-semibold text-[#525969]">
              賣家文字敘述（卡況說明、包裝方式等）
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="例如：對光無明顯刮痕、附硬卡套＋紙板＋氣泡袋出貨，下單後 24 小時內寄出..."
              className="w-full resize-none rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-xs leading-relaxed text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          {/* 4. 卡況與價格張數 */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block font-medium text-[#525969]">
                卡況分級
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f3f1f7] p-1">
                {(["S", "A"] as ConditionTier[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTier(t)}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                      tier === t
                        ? "bg-white text-[#242936] shadow-xs"
                        : "text-[#737b8c]"
                    }`}
                  >
                    {t} 級
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#525969]">
                掛賣價 (TWD) *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={askPrice}
                onChange={(e) => setAskPrice(e.target.value)}
                placeholder="自訂價格"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-right font-mono text-sm font-bold text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#525969]">
                張數 *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-right font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>
          </div>

          {!hasAnyPhoto && (
            <div className="flex items-center justify-between rounded-xl bg-[#faf9fc] px-3 py-2">
              <span className="font-medium text-[#687082]">無圖時預設卡面色系</span>
              <div className="flex items-center gap-2">
                {PALETTE_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPaletteIdx(idx)}
                    title={preset.label}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      paletteIdx === idx
                        ? "scale-110 border-[#242936]"
                        : "border-transparent"
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${preset.palette.bgFrom}, ${preset.palette.bgTo})`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[#f7f5fa] px-3 py-2 text-[11px] text-[#687082]">
            配對成交時平台將向買賣雙方各收取 <strong>1.5%</strong> 手續費（最低 NT$ 10）。
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? "上架中..." : "確認上架並掛賣"}
          </button>
        </form>
      </div>
    </div>
  );
}
