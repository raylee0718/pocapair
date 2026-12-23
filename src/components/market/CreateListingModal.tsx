"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ImagePlus,
  Info,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import {
  AlbumEvent,
  ListingChannelOption,
  ListingConditionTier,
} from "@/types/market";
import { ACTIVE_GROUP_NAMES, ACTIVE_KPOP_GROUPS } from "@/lib/kpopGroups";
import { calculatePlatformFee, formatTWD } from "@/lib/fees";
import { trackFunnelEvent } from "@/lib/analytics";
import { validateFieldsNoContactInfo } from "@/lib/contactFilter";
import {
  createListingViaRpc,
  fetchAlbumsForGroup,
  fetchFeatureNameSuggestions,
} from "@/lib/listingService";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface CreateListingModalProps {
  initialSide?: "SELL" | "BUY";
  initialGroup?: string;
  initialMember?: string;
  initialAlbumEventId?: string;
  onClose: () => void;
  onCreated?: (categoryId: string, listingId: string) => void;
}

const POPULAR_GROUPS = [
  "PLAVE",
  "TXT",
  "TWICE",
  "AESPA",
  "IVE",
  "SEVENTEEN",
  "NEWJEANS",
  "STRAY KIDS",
  "LE SSERAFIM",
  "ZEROBASEONE",
];

const SORTED_GROUP_OPTIONS = [
  ...POPULAR_GROUPS.filter((g) => ACTIVE_GROUP_NAMES.includes(g)),
  ...ACTIVE_GROUP_NAMES.filter((g) => !POPULAR_GROUPS.includes(g)),
];

const CHANNEL_OPTIONS: ("" | ListingChannelOption)[] = [
  "",
  "專輯卡",
  "Withmuu",
  "Apple Music",
  "簽售卡",
  "其他",
];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀取圖片失敗"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("無法解析圖片格式"));
      img.onload = () => {
        const maxSide = 720;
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
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function CreateListingModal({
  initialSide = "SELL",
  initialGroup = "PLAVE",
  initialMember,
  initialAlbumEventId,
  onClose,
  onCreated,
}: CreateListingModalProps) {
  const router = useRouter();
  const { user, openAuthModal } = useAuth();
  const { refreshExchangeState, notifySuccess } = useTrading();

  const [side, setSide] = useState<"SELL" | "BUY">(initialSide);
  const [group, setGroup] = useState<string>(
    ACTIVE_KPOP_GROUPS[initialGroup] ? initialGroup : "PLAVE"
  );
  const [member, setMember] = useState<string>(() => {
    const list = ACTIVE_KPOP_GROUPS[initialGroup] ?? ACTIVE_KPOP_GROUPS["PLAVE"];
    if (initialMember && list.includes(initialMember)) return initialMember;
    return list[0] ?? "";
  });

  const [albums, setAlbums] = useState<AlbumEvent[]>([]);
  const [loadingAlbums, setLoadingAlbums] = useState(true);
  const [albumEventId, setAlbumEventId] = useState<string>(
    initialAlbumEventId ?? ""
  );

  // Three encouraged optional fields
  const [albumVersion, setAlbumVersion] = useState("");
  const [channel, setChannel] = useState<"" | ListingChannelOption>("");
  const [channelOther, setChannelOther] = useState("");
  const [featureName, setFeatureName] = useState("");
  const [featureSuggestions, setFeatureSuggestions] = useState<string[]>([]);

  // Condition, Price, Quantity
  const [conditionTier, setConditionTier] = useState<ListingConditionTier>(
    initialSide === "SELL" ? "S" : "S_OR_A"
  );
  const [price, setPrice] = useState("450");
  const [quantity, setQuantity] = useState("1");

  // Photos & Description
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [description, setDescription] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<"front" | "back" | "ref">("front");

  const memberOptions = useMemo(
    () => ACTIVE_KPOP_GROUPS[group] ?? [],
    [group]
  );

  // Switch condition default when toggling SELL / BUY
  const handleSideChange = (nextSide: "SELL" | "BUY") => {
    setSide(nextSide);
    setConditionTier(nextSide === "SELL" ? "S" : "S_OR_A");
    setError(null);
  };

  // Load albums whenever group changes
  useEffect(() => {
    let active = true;
    setLoadingAlbums(true);
    fetchAlbumsForGroup(group).then((list) => {
      if (!active) return;
      setAlbums(list);
      if (initialAlbumEventId && list.some((a) => a.id === initialAlbumEventId)) {
        setAlbumEventId(initialAlbumEventId);
      } else {
        setAlbumEventId(list[0]?.id ?? "");
      }
      setLoadingAlbums(false);
    });
    return () => {
      active = false;
    };
  }, [group, initialAlbumEventId]);

  // Load same-category feature name suggestions whenever category changes
  useEffect(() => {
    let active = true;
    if (!group || !member || !albumEventId) {
      setFeatureSuggestions([]);
      return;
    }
    fetchFeatureNameSuggestions(group, member, albumEventId).then((list) => {
      if (active) setFeatureSuggestions(list);
    });
    return () => {
      active = false;
    };
  }, [group, member, albumEventId]);

  const handleGroupChange = (nextGroup: string) => {
    setGroup(nextGroup);
    const list = ACTIVE_KPOP_GROUPS[nextGroup] ?? [];
    setMember(list[0] ?? "");
  };

  const triggerUpload = (target: "front" | "back" | "ref") => {
    uploadTargetRef.current = target;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("請選擇 JPG / PNG / WebP 圖片檔案");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("原始圖片大小請勿超過 10MB");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (uploadTargetRef.current === "front") setFrontImage(dataUrl);
      else if (uploadTargetRef.current === "back") setBackImage(dataUrl);
      else setReferenceImage(dataUrl);
    } catch {
      setError("圖片處理失敗，請更換一張圖片");
    }
  };

  const MAX_LISTING_PRICE = 100000;
  const rawPriceNum = Number(price);
  const isPriceValid =
    /^\d+$/.test(price.trim()) &&
    Number.isInteger(rawPriceNum) &&
    rawPriceNum >= 1 &&
    rawPriceNum <= MAX_LISTING_PRICE;
  const parsedPrice = isPriceValid ? rawPriceNum : 0;

  const rawQtyNum = Number(quantity);
  const isQtyValid =
    /^\d+$/.test(quantity.trim()) &&
    Number.isInteger(rawQtyNum) &&
    rawQtyNum >= 1 &&
    rawQtyNum <= 50;
  const parsedQty = isQtyValid ? rawQtyNum : 1;

  const frozenFee = isPriceValid
    ? calculatePlatformFee(parsedPrice * parsedQty)
    : null;
  const missingSellPhotos = side === "SELL" && (!frontImage || !backImage);
  const canSubmit =
    !submitting &&
    albums.length > 0 &&
    Boolean(group && member && albumEventId) &&
    isPriceValid &&
    isQtyValid &&
    !missingSellPhotos;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      onClose();
      openAuthModal("login");
      return;
    }

    if (user.id === LOCAL_GUEST_USER_ID) {
      setError("唯讀試玩帳號無法建立正式掛單，請先免費註冊正式帳號。");
      return;
    }

    if (!group || !member || !albumEventId) {
      setError("請依序從下拉選單選擇：團體 → 成員 → 專輯／活動");
      return;
    }

    if (!isPriceValid) {
      setError(`請輸入有效價格（NT$ 1 ～ NT$ ${MAX_LISTING_PRICE.toLocaleString("zh-TW")}）`);
      return;
    }

    if (!isQtyValid) {
      setError("數量須介於 1 至 50 張");
      return;
    }

    if (missingSellPhotos) {
      setError("售卡單必須上傳實拍「正面」與「背面」照片");
      return;
    }

    // Contact-info filter check (Requirement 4-3)
    const contactErr = validateFieldsNoContactInfo({
      albumVersion,
      channelOther,
      featureName,
      description,
    });
    if (contactErr) {
      setError(contactErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await createListingViaRpc({
        groupName: group,
        memberName: member,
        albumEventId,
        side,
        conditionTier,
        price: parsedPrice,
        quantity: parsedQty,
        albumVersion,
        channel,
        channelOther,
        featureName,
        frontImageUrl: side === "SELL" ? frontImage : null,
        backImageUrl: side === "SELL" ? backImage : null,
        referenceImageUrl: side === "BUY" ? referenceImage : null,
        description,
      });

      if (!res.ok) {
        setError(res.error ?? "掛單失敗，請稍後再試");
        return;
      }

      const albumTitle =
        albums.find((a) => a.id === albumEventId)?.title ?? "";
      trackFunnelEvent("LISTING_CREATED", {
        side,
        groupName: group,
        price: parsedPrice,
        quantity: parsedQty,
      });
      notifySuccess(
        side === "SELL" ? "售卡單上架成功！" : "徵卡單建立成功！",
        `${group} ${member} · ${albumTitle}（已暫凍配對服務費 ${formatTWD(
          res.frozenFee ?? frozenFee ?? 10
        )}）`
      );
      await refreshExchangeState();

      onClose();
      if (onCreated && res.categoryId && res.listingId) {
        onCreated(res.categoryId, res.listingId);
      } else if (res.categoryId) {
        router.push(`/category/${res.categoryId}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6e1ee] bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#f0ecf6] pb-3.5">
          <div>
            <h2 className="text-base font-bold text-[#242936]">
              {side === "SELL" ? "上架售卡單" : "建立徵卡單"}
            </h2>
            <p className="mt-0.5 text-xs text-[#737b8c]">
              依「團體 → 成員 → 專輯／活動」分類掛單，系統將自動為您推薦配對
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

        {/* Side Toggle (Rose Quartz for BUY / Serenity Blue for SELL) */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#f4f2f8] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => handleSideChange("SELL")}
            className={`rounded-lg py-2 transition-colors ${
              side === "SELL"
                ? "bg-[#7d9cd4] text-white shadow-xs"
                : "text-[#7a8294] hover:text-[#242936]"
            }`}
          >
            我要售卡（賣方）
          </button>
          <button
            type="button"
            onClick={() => handleSideChange("BUY")}
            className={`rounded-lg py-2 transition-colors ${
              side === "BUY"
                ? "bg-[#e58aa8] text-white shadow-xs"
                : "text-[#7a8294] hover:text-[#242936]"
            }`}
          >
            我要徵卡（買方）
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* 1. Strict 3-step Category Dropdowns */}
          <div className="space-y-3 rounded-xl border border-[#ebe6f2] bg-[#faf9fc] p-3.5">
            <div className="text-xs font-bold text-[#242936]">
              1. 選擇卡片分類（必選・固定選單）
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  團體（可搜尋）
                </label>
                <SearchableSelect
                  options={SORTED_GROUP_OPTIONS}
                  value={group}
                  onChange={handleGroupChange}
                  placeholder="選擇團體"
                  searchPlaceholder="輸入英文團名搜尋..."
                  emptyText="找不到此團體"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  成員（可搜尋中文正名）
                </label>
                <SearchableSelect
                  options={memberOptions}
                  value={member}
                  onChange={setMember}
                  placeholder="選擇成員"
                  searchPlaceholder="輸入成員中文搜尋..."
                  emptyText="找不到此成員"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                專輯／活動（由管理員統一維護）
              </label>
              {loadingAlbums ? (
                <div className="rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs text-[#9ca3b5]">
                  載入此團體的專輯／活動中...
                </div>
              ) : albums.length === 0 ? (
                <div className="rounded-xl border border-[#f2d5e0] bg-[#fdf4f7] px-3 py-2 text-xs text-[#cf5e85]">
                  此團體目前尚未建立「專輯／活動」選項，請由管理員於後台新增後再掛單。
                </div>
              ) : (
                <select
                  value={albumEventId}
                  onChange={(e) => setAlbumEventId(e.target.value)}
                  className="w-full rounded-xl border border-[#e2dde9] bg-white px-3 py-2 text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6]"
                >
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                      {a.releaseYear ? ` (${a.releaseYear})` : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* 2. Three Encouraged Optional Fields */}
          <div className="space-y-3 rounded-xl border border-[#ebe6f2] bg-white p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#242936]">
                2. 補充卡片資訊（選填，填寫越完整配對越精準）
              </span>
              <Sparkles className="h-3.5 w-3.5 text-[#cf5e85]" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  (a) 專輯版本（選填）
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={albumVersion}
                  onChange={(e) => setAlbumVersion(e.target.value)}
                  placeholder="例：A 版、B 版、Digipack"
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  (b) 通路／特典（選填）
                </label>
                <select
                  value={channel}
                  onChange={(e) =>
                    setChannel(e.target.value as "" | ListingChannelOption)
                  }
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
                >
                  <option value="">不限／未填寫</option>
                  {CHANNEL_OPTIONS.filter(Boolean).map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {channel === "其他" && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                  其他通路名稱
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={channelOther}
                  onChange={(e) => setChannelOther(e.target.value)}
                  placeholder="例：Soundwave、Ktown4u、塔店特典"
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                (c) 小卡特色名稱（選填・輸入將提示同分類常用名稱）
              </label>
              <input
                type="text"
                list="feature-name-suggestions"
                maxLength={30}
                value={featureName}
                onChange={(e) => setFeatureName(e.target.value)}
                placeholder="例：戴帽子、比愛心、眨眼自拍、貓耳"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
              <datalist id="feature-name-suggestions">
                {featureSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              {featureSuggestions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className="text-[10px] text-[#8a92a4]">同分類常用：</span>
                  {featureSuggestions.slice(0, 6).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setFeatureName(s)}
                      className="rounded-full bg-[#f4f1f8] px-2 py-0.5 text-[10px] font-medium text-[#525969] hover:bg-[#fcebf1] hover:text-[#cf5e85]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Condition, Price, Quantity */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                {side === "SELL" ? "品相等級" : "可接受品相"}
              </label>
              <select
                value={conditionTier}
                onChange={(e) =>
                  setConditionTier(e.target.value as ListingConditionTier)
                }
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-xs font-semibold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              >
                {side === "SELL" ? (
                  <>
                    <option value="S">S 級（無損）</option>
                    <option value="A">A 級（微瑕）</option>
                  </>
                ) : (
                  <>
                    <option value="S_OR_A">S 和 A 都可</option>
                    <option value="S">只接受 S 級</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                {side === "SELL" ? "售價 (TWD)" : "最高願付 (TWD)"}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_LISTING_PRICE}
                step={1}
                required
                value={price}
                onKeyDown={(e) => {
                  if (["e", "E", "+", "-", "."].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                className={`w-full rounded-xl border bg-[#faf9fc] px-2.5 py-2 text-right font-mono text-xs font-bold text-[#242936] outline-none focus:bg-white ${
                  !isPriceValid
                    ? "border-[#e58aa8] focus:border-[#cf5e85]"
                    : "border-[#e2dde9] focus:border-[#8fa8d6]"
                }`}
              />
              {!isPriceValid && (
                <p className="mt-1 text-[10px] text-[#cf5e85]">
                  請輸入 1 ～ 100,000 正整數
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525969]">
                數量（張）
              </label>
              <input
                type="number"
                min={1}
                max={50}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-2.5 py-2 text-right font-mono text-xs font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>
          </div>

          {/* 4. Photos & Description */}
          {side === "SELL" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#242936]">
                  實拍照片（售卡必填：正面＋背面）
                </span>
                <span className="text-[11px] text-[#8a92a4]">
                  切勿在照片中放置聯絡方式
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["front", "實拍正面（必填）", frontImage, setFrontImage],
                    ["back", "實拍背面（必填）", backImage, setBackImage],
                  ] as const
                ).map(([key, label, imgVal, setter]) => (
                  <div
                    key={key}
                    className="relative overflow-hidden rounded-xl border border-dashed border-[#d4cce2] bg-[#faf9fc]"
                  >
                    {imgVal ? (
                      <div className="relative h-36 w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgVal}
                          alt={label}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setter(null)}
                          className="absolute top-1.5 right-1.5 rounded-full bg-[#1f2430]/75 p-1 text-white hover:bg-[#1f2430]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => triggerUpload(key)}
                        className="flex h-36 w-full flex-col items-center justify-center gap-1 text-xs text-[#7a8294] hover:bg-[#f4f7fd] hover:text-[#4e73b8]"
                      >
                        <ImagePlus className="h-5 w-5" />
                        <span className="font-semibold">{label}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <span className="block text-xs font-bold text-[#242936]">
                參考圖（選填，幫助賣家快速確認是哪一張）
              </span>
              {referenceImage ? (
                <div className="relative h-36 w-36 overflow-hidden rounded-xl border border-[#e2dde9]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={referenceImage}
                    alt="徵卡參考圖"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setReferenceImage(null)}
                    className="absolute top-1.5 right-1.5 rounded-full bg-[#1f2430]/75 p-1 text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerUpload("ref")}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#d4cce2] bg-[#faf9fc] py-4 text-xs text-[#7a8294] hover:border-[#e58aa8] hover:text-[#cf5e85]"
                >
                  <ImagePlus className="h-4 w-4" />
                  點擊上傳徵卡參考圖（選填）
                </button>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#525969]">
              補充說明（選填，請勿填寫聯絡方式）
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                side === "SELL"
                  ? "例：卡況良好無對光瑕、附硬卡套出貨"
                  : "例：希望無明顯廠損、可走 7-11 賣貨便"
              }
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          {/* Fee Freeze Preview (Clear Formula + Who Pays + When Deducted + Cancel Policy) */}
          <div className="flex items-start gap-2 rounded-xl border border-[#ebe6f2] bg-[#faf8fc] p-3 text-[11px] text-[#525969]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4e73b8]" />
            <div className="space-y-1 leading-relaxed">
              <div className="font-semibold text-[#242936]">
                你方配對服務費預估：
                <span className="font-mono text-[#cf5e85]">
                  {frozenFee !== null ? formatTWD(frozenFee) : "—"}
                </span>
                {frozenFee !== null && parsedPrice * parsedQty * 0.015 < 10 ? (
                  <span className="ml-1 font-normal text-[#a36110]">
                    （1.5% 為 NT$ {(parsedPrice * parsedQty * 0.015).toFixed(2)}
                    ，套用最低每方 NT$ 10，買賣雙方合計 NT$ 20）
                  </span>
                ) : (
                  <span className="ml-1 font-normal text-[#7a8294]">
                    （買賣雙方各付 1.5%，最低每方 NT$ 10）
                  </span>
                )}
              </div>
              <div>
                • <strong>掛單不收費</strong>：送出時先凍結{" "}
                {frozenFee !== null ? formatTWD(frozenFee) : "對應配對服務費"}
                （若有站內折抵金將優先折抵），須雙方確認配對成立才正式扣款。
              </div>
              <div>
                • <strong>取消／過期全額退還</strong>：有效期限 14 天，撤單、到期或配對取消皆 100% 解除凍結。
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
              {error}
            </p>
          )}

          {!user ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                openAuthModal("login");
              }}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
            >
              請先登入或免費註冊正式帳號後再建立掛單
            </button>
          ) : user.id === LOCAL_GUEST_USER_ID ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                openAuthModal("register");
              }}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
            >
              唯讀試玩模式無法送出・點此註冊正式帳號
            </button>
          ) : (
            <div className="space-y-1.5">
              <button
                type="submit"
                disabled={!canSubmit}
                className={`w-full rounded-xl py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                  side === "SELL" ? "bg-[#7d9cd4]" : "bg-[#e58aa8]"
                }`}
              >
                {submitting
                  ? "建立掛單中..."
                  : side === "SELL"
                    ? "確認上架售卡單（凍結配對服務費）"
                    : "確認建立徵卡單（凍結配對服務費）"}
              </button>
              {missingSellPhotos && (
                <p className="text-center text-[11px] text-[#8a92a4]">
                  請先上傳實拍「正面」與「背面」照片，即可啟用上架按鈕
                </p>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
