"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { validateNoContactInfo } from "@/lib/contactFilter";

export default function SettingsPage() {
  const { user, openAuthModal } = useAuth();
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;

  const [nickname, setNickname] = useState("");
  const [nickSaving, setNickSaving] = useState(false);
  const [nickMsg, setNickMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (user?.nickname) {
      setNickname(user.nickname);
    }
  }, [user?.nickname]);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    setNickMsg(null);
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      setNickMsg({ type: "err", text: "暱稱長度須介於 2 至 24 個字元。" });
      return;
    }
    const contactErr = validateNoContactInfo(trimmed);
    if (contactErr) {
      setNickMsg({ type: "err", text: contactErr });
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setNickMsg({ type: "err", text: "尚未連線至伺服器，請稍後再試。" });
      return;
    }

    setNickSaving(true);
    try {
      const { data, error } = await supabase.rpc("update_my_nickname_rpc", {
        p_nickname: trimmed,
      });
      if (error || !data?.ok) {
        if (error) console.error("[PocaPair updateNickname]", error);
        setNickMsg({
          type: "err",
          text: data?.error ?? "更新暱稱失敗，請稍後再試。",
        });
        return;
      }
      await supabase.auth.updateUser({ data: { nickname: trimmed } });
      setNickMsg({
        type: "ok",
        text: "暱稱已更新！重新整理後將套用於所有頁面。",
      });
    } finally {
      setNickSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 8) {
      setPwMsg({ type: "err", text: "新密碼至少須 8 個字元。" });
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwMsg({ type: "err", text: "新密碼須同時包含英文字母與數字。" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "err", text: "兩次輸入的新密碼不一致。" });
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setPwMsg({ type: "err", text: "尚未連線至伺服器，請稍後再試。" });
      return;
    }

    setPwSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        console.error("[PocaPair changePassword]", error);
        setPwMsg({
          type: "err",
          text: "密碼變更失敗，請確認登入狀態或稍後再試。",
        });
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg({ type: "ok", text: "密碼已更新成功！" });
    } finally {
      setPwSaving(false);
    }
  };

  if (!user || isLocalGuest) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#ebe6f2] bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#cf5e85]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#242936]">
          登入正式帳號以管理設定
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#7a8294]">
          帳號設定僅供正式註冊會員修改暱稱、變更密碼與查看信譽紀錄。
        </p>
        <button
          type="button"
          onClick={() => openAuthModal(user ? "register" : "login")}
          className="mt-6 w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-sm font-bold text-white hover:opacity-95"
        >
          {user ? "免費註冊正式帳號" : "登入帳號"}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/portfolio"
          className="inline-flex items-center gap-1.5 text-xs text-[#7a8294] hover:text-[#242936]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回我的卡冊
        </Link>
        <span className="font-mono text-xs text-[#8a92a4]">
          {user.isAnonymous ? "免註冊體驗帳號" : user.email}
        </span>
      </div>

      <h1 className="text-xl font-bold text-[#242936]">帳號與安全設定</h1>

      {/* 1. Nickname */}
      <section className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-[#4e73b8]" />
          <h2 className="text-sm font-bold text-[#242936]">修改顯示暱稱</h2>
        </div>
        <p className="mt-1 text-xs text-[#7a8294]">
          配對成立並解鎖私訊後，系統才會向交易對象顯示此暱稱；切勿於暱稱填入 LINE、IG、電話等外部聯絡方式。
        </p>

        <form onSubmit={handleSaveNickname} className="mt-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              minLength={2}
              maxLength={24}
              required
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="輸入 2～24 字暱稱"
              className="flex-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2 text-xs font-medium text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
            <button
              type="submit"
              disabled={nickSaving}
              className="shrink-0 rounded-xl bg-[#7d9cd4] px-5 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              {nickSaving ? "儲存中..." : "儲存暱稱"}
            </button>
          </div>
          {nickMsg && (
            <p
              className={`rounded-xl px-3 py-2 text-xs ${
                nickMsg.type === "ok"
                  ? "bg-[#ebf1fb] text-[#4e73b8]"
                  : "bg-[#fdf2f6] text-[#cf5e85]"
              }`}
            >
              {nickMsg.text}
            </p>
          )}
        </form>
      </section>

      {/* 2. Password */}
      <section className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#cf5e85]" />
          <h2 className="text-sm font-bold text-[#242936]">變更登入密碼</h2>
        </div>
        <p className="mt-1 text-xs text-[#7a8294]">
          密碼須至少 8 碼，並同時包含英文字母與數字。
        </p>

        <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="輸入新密碼（至少 8 碼英數混合）"
              className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="再次確認新密碼"
              className="rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={pwSaving}
            className="rounded-xl bg-[#e58aa8] px-5 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
          >
            {pwSaving ? "更新中..." : "更新密碼"}
          </button>
          {pwMsg && (
            <p
              className={`rounded-xl px-3 py-2 text-xs ${
                pwMsg.type === "ok"
                  ? "bg-[#ebf1fb] text-[#4e73b8]"
                  : "bg-[#fdf2f6] text-[#cf5e85]"
              }`}
            >
              {pwMsg.text}
            </p>
          )}
        </form>
      </section>

      {/* 3. Trust & Records */}
      <section className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#4e73b8]" />
          <h2 className="text-sm font-bold text-[#242936]">
            信譽驗證與成交紀錄
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#7a8294]">
          您可於「我的卡冊」上傳 7-11 賣貨便取貨率截圖（90% 以上即獲發驗證徽章），並檢視所有已成立配對紀錄與手續費明細。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/portfolio"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#ebf1fb] px-4 py-1.5 text-xs font-semibold text-[#4e73b8] hover:bg-[#dce6f7]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            前往賣貨便驗證與配對紀錄
          </Link>
          <Link
            href="/guide"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e1ee] bg-white px-4 py-1.5 text-xs font-semibold text-[#525969] hover:bg-[#faf9fc]"
          >
            查看信譽與交易保障規則
          </Link>
        </div>
      </section>

      {/* 4. Account Deletion */}
      <section className="rounded-2xl border border-[#f2d5e0] bg-[#fdf7f9] p-5">
        <div className="flex items-center gap-2">
          <Trash2 className="h-4 w-4 text-[#cf5e85]" />
          <h2 className="text-sm font-bold text-[#cf5e85]">申請刪除帳號</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#646c7d]">
          刪除帳號前請先至「我的卡冊」撤銷所有進行中掛單，並申請提領剩餘之實付儲值餘額。完成後請以註冊信箱寄信至{" "}
          <span className="font-mono font-semibold text-[#242936]">
            pocapair.test@gmail.com
          </span>
          ，管理員將於 3 個工作天內協助刪除帳號與個人資料（依據台灣《個人資料保護法》第 3 條）。
        </p>
      </section>
    </div>
  );
}
