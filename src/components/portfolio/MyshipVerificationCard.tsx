"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { MyshipVerifyModal } from "@/components/portfolio/MyshipVerifyModal";

interface VerificationRow {
  id: string;
  pickup_rate: number;
  trade_count: number;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  created_at: string;
}

interface ProfileVerifyState {
  is_admin: boolean;
  myship_verified: boolean;
  myship_pickup_rate: number | null;
  myship_trade_count: number | null;
}

export function MyshipVerificationCard() {
  const { user, openAuthModal } = useAuth();
  const [profile, setProfile] = useState<ProfileVerifyState | null>(null);
  const [latest, setLatest] = useState<VerificationRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;

  const loadStatus = useCallback(async () => {
    if (!user || isLocalGuest || !isSupabaseConfigured || !supabase) return;

    const [profRes, verRes] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "is_admin, myship_verified, myship_pickup_rate, myship_trade_count"
        )
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("myship_verifications")
        .select("id, pickup_rate, trade_count, status, admin_note, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (profRes.data) {
      setProfile(profRes.data as ProfileVerifyState);
    }
    if (verRes.data) {
      setLatest(verRes.data as VerificationRow);
    } else {
      setLatest(null);
    }
  }, [user, isLocalGuest]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  if (!user) return null;

  const isVerified = Boolean(profile?.myship_verified);
  const isPending = latest?.status === "pending";
  const isRejected = latest?.status === "rejected" && !isVerified;

  return (
    <>
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#242936]">
              7-11 賣貨便信用認證
            </span>

            {isVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf1fb] px-2.5 py-0.5 text-[11px] font-bold text-[#4e73b8]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已認證 · 取貨率 {profile?.myship_pickup_rate ?? 100}%（
                {profile?.myship_trade_count ?? 0} 筆）
              </span>
            )}

            {!isVerified && isPending && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf2f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#cf5e85]">
                <Clock className="h-3 w-3" />
                人工審核中（填報 {latest.pickup_rate}% · {latest.trade_count}{" "}
                筆）
              </span>
            )}

            {isRejected && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf2f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#cf5e85]">
                <ShieldAlert className="h-3 w-3" />
                未通過，可重新提交
              </span>
            )}
          </div>

          <p className="text-xs text-[#7a8294]">
            {isVerified
              ? "您的賣貨便取貨率已由管理員核對完成，可提升交易雙方信任度。"
              : isPending
                ? "管理員將於後台核對您的賣貨便截圖，通過後自動顯示認證徽章。"
                : isRejected && latest?.admin_note
                  ? `退回原因：${latest.admin_note}`
                  : "免實名證件，上傳 7-11 賣貨便取貨率截圖經人工審核後即可獲得信用徽章。"}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {profile?.is_admin && (
            <Link
              href="/admin/verifications"
              className="inline-flex items-center gap-1 rounded-full border border-[#cfd6e8] bg-[#f4f7fd] px-3.5 py-2 text-xs font-semibold text-[#4e73b8] hover:bg-[#e8effc]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              管理員審核後台
            </Link>
          )}

          {!isVerified && !isPending && (
            <button
              type="button"
              onClick={() => {
                if (isLocalGuest) {
                  openAuthModal("register");
                  return;
                }
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:opacity-95"
            >
              <Upload className="h-3.5 w-3.5" />
              {isLocalGuest
                ? "註冊正式帳號以申請"
                : isRejected
                  ? "重新上傳截圖"
                  : "上傳截圖申請認證"}
            </button>
          )}
        </div>
      </div>

      {modalOpen && (
        <MyshipVerifyModal
          onClose={() => setModalOpen(false)}
          onSubmitted={loadStatus}
        />
      )}
    </>
  );
}
