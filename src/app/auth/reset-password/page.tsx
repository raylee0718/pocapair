"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { validatePasswordStrength } from "@/lib/passwordPolicy";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pwCheck = validatePasswordStrength(password);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;
  const canSubmit = pwCheck.isValid && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) {
        setError(res.error ?? "重設密碼失敗，請重新申請重設連結");
      } else {
        setDone(true);
        setTimeout(() => {
          router.push("/");
        }, 2000);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto my-12 max-w-sm rounded-2xl border border-[#ebe6f2] bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ebf1fb] text-[#4e73b8]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#242936]">密碼已更新成功</h1>
        <p className="mt-1.5 text-xs text-[#7a8294]">
          正在為您導向小卡市集，您現在可以使用新密碼登入。
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-5 py-2.5 text-xs font-bold text-white"
        >
          立即前往小卡市集
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto my-10 max-w-sm rounded-2xl border border-[#ebe6f2] bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#4e73b8]">
          <KeyRound className="h-4.5 w-4.5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-[#242936]">設定新密碼</h1>
          <p className="text-xs text-[#7a8294]">請輸入符合安全條件的新密碼</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 text-xs">
        <div>
          <label className="mb-1 block font-medium text-[#525969]">新密碼</label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 8 碼，含大小寫英文與數字"
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 pr-9 pl-3 text-sm text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#9ca3b5] hover:text-[#242936]"
              tabIndex={-1}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-[#faf9fc] p-2.5 text-[11px]">
            {[
              { ok: pwCheck.minLength, text: "至少 8 個字元" },
              { ok: pwCheck.hasUpper, text: "含大寫英文 (A-Z)" },
              { ok: pwCheck.hasLower, text: "含小寫英文 (a-z)" },
              { ok: pwCheck.hasNumber, text: "含數字 (0-9)" },
            ].map((rule) => (
              <div
                key={rule.text}
                className={`flex items-center gap-1 ${
                  rule.ok ? "font-medium text-[#4e73b8]" : "text-[#9ca3b5]"
                }`}
              >
                <Check className="h-3 w-3 shrink-0" />
                <span>{rule.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block font-medium text-[#525969]">
            確認新密碼
          </label>
          <input
            type={showPassword ? "text" : "password"}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="再次輸入新密碼"
            className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
          />
          {confirmPassword.length > 0 && !passwordsMatch && (
            <p className="mt-1 text-[11px] text-[#cf5e85]">
              兩次輸入的密碼不一致
            </p>
          )}
        </div>

        {error && (
          <p className="rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || !canSubmit}
          className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-45"
        >
          {submitting ? "更新中..." : "確認更新密碼"}
        </button>
      </form>
    </div>
  );
}
