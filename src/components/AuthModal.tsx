"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import {
  isValidEmail,
  validatePasswordStrength,
} from "@/lib/passwordPolicy";

type ModalView = "login" | "register" | "verify_email" | "forgot" | "forgot_sent";

export function AuthModal() {
  const { isAuthModalOpen, authModalMode } = useAuth();
  if (!isAuthModalOpen) return null;
  return <AuthModalDialog initialMode={authModalMode} />;
}

function AuthModalDialog({
  initialMode,
}: {
  initialMode: "login" | "register";
}) {
  const {
    authModalMode,
    openAuthModal,
    closeAuthModal,
    login,
    register,
    loginDemo,
    resendVerificationEmail,
    requestPasswordReset,
  } = useAuth();

  const [view, setView] = useState<ModalView>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Sync if caller switches authModalMode externally while dialog is already open
  useEffect(() => {
    setView(authModalMode);
    setError(null);
    setInfoMsg(null);
    setUnconfirmedEmail(null);
  }, [authModalMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const switchAuthTab = (nextMode: "login" | "register") => {
    setView(nextMode);
    setError(null);
    setInfoMsg(null);
    setUnconfirmedEmail(null);
    if (authModalMode !== nextMode) {
      openAuthModal(nextMode);
    }
  };

  const pwCheck = validatePasswordStrength(password);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;
  const canSubmitRegister =
    nickname.trim().length >= 2 &&
    nickname.trim().length <= 20 &&
    isValidEmail(email) &&
    pwCheck.isValid &&
    passwordsMatch;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setUnconfirmedEmail(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error ?? "登入失敗，請稍後再試");
        if (res.unconfirmedEmail) {
          setUnconfirmedEmail(res.unconfirmedEmail);
        }
      } else {
        setEmail("");
        setPassword("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!canSubmitRegister) {
      setError("請先完成所有欄位與密碼強度條件");
      return;
    }
    setSubmitting(true);
    try {
      const res = await register(email, password, nickname);
      if (!res.ok) {
        setError(res.error ?? "註冊失敗，請稍後再試");
      } else if (res.needsEmailConfirmation) {
        setView("verify_email");
        setResendCooldown(60);
        setPassword("");
        setConfirmPassword("");
      } else {
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        setNickname("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (targetEmail: string) => {
    if (resendCooldown > 0) return;
    setError(null);
    setInfoMsg(null);
    const res = await resendVerificationEmail(targetEmail);
    if (!res.ok) {
      setError(res.error ?? "重寄失敗，請稍後再試");
    } else {
      setInfoMsg("驗證信已重新寄出，請至信箱（含垃圾郵件匣）查收！");
      setResendCooldown(60);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) {
        setError(res.error ?? "寄送失敗，請確認 Email");
      } else {
        setView("forgot_sent");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const strengthBarColor =
    pwCheck.score <= 1
      ? "bg-[#e58aa8]"
      : pwCheck.score === 2
        ? "bg-[#e8b48a]"
        : pwCheck.score === 3
          ? "bg-[#92a8d1]"
          : "bg-[#5a84c9]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e6e1ee] bg-white p-6 shadow-2xl">
        {/* Top Header */}
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-[#242936]">
              {view === "login" && "登入 PocaPair"}
              {view === "register" && "建立新帳號"}
              {view === "verify_email" && "請驗證您的 Email"}
              {view === "forgot" && "忘記密碼"}
              {view === "forgot_sent" && "已寄出重設密碼信"}
            </h2>
            <p className="mt-0.5 text-xs text-[#737b8c]">
              {view === "login" && "登入即可上架小卡與即時出價配對"}
              {view === "register" && "建立帳號並儲值後即可開始掛單配對"}
              {view === "verify_email" && "點擊信中連結後即可完成開通"}
              {view === "forgot" && "輸入註冊 Email，我們將寄送重設連結"}
              {view === "forgot_sent" && "請前往信箱點擊連結設定新密碼"}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher (only in login / register views) */}
        {(view === "login" || view === "register") && (
          <div
            role="tablist"
            aria-label="帳號登入或註冊切換"
            className="mt-5 grid grid-cols-2 rounded-xl bg-[#f3f1f7] p-1 text-xs font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "login"}
              data-state={view === "login" ? "active" : "inactive"}
              onClick={() => switchAuthTab("login")}
              className={`rounded-lg py-1.5 transition-colors ${
                view === "login"
                  ? "bg-white font-bold text-[#242936] shadow-xs ring-1 ring-[#e6e1ee]"
                  : "text-[#737b8c] hover:text-[#242936]"
              }`}
            >
              登入
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "register"}
              data-state={view === "register" ? "active" : "inactive"}
              onClick={() => switchAuthTab("register")}
              className={`rounded-lg py-1.5 transition-colors ${
                view === "register"
                  ? "bg-white font-bold text-[#cf5e85] shadow-xs ring-1 ring-[#f2d5e0]"
                  : "text-[#737b8c] hover:text-[#242936]"
              }`}
            >
              註冊
            </button>
          </div>
        )}

        {/* VIEW 1: LOGIN */}
        {view === "login" && (
          <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[#525969]">密碼</label>
                <button
                  type="button"
                  onClick={() => {
                    setView("forgot");
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="text-[11px] font-medium text-[#4e73b8] hover:underline"
                >
                  忘記密碼？
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="請輸入密碼"
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 pr-9 pl-3 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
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
            </div>

            {error && (
              <div className="space-y-2 rounded-xl bg-[#fdf2f6] px-3 py-2.5 text-xs text-[#cf5e85]">
                <p>{error}</p>
                {unconfirmedEmail && (
                  <button
                    type="button"
                    disabled={resendCooldown > 0}
                    onClick={() => handleResend(unconfirmedEmail)}
                    className="font-semibold text-[#4e73b8] underline disabled:opacity-50"
                  >
                    {resendCooldown > 0
                      ? `重新寄送驗證信 (${resendCooldown}s)`
                      : "點此重新寄送驗證信"}
                  </button>
                )}
              </div>
            )}

            {infoMsg && (
              <p className="rounded-xl bg-[#eef3fc] px-3 py-2 text-xs text-[#4e73b8]">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "登入中..." : "登入"}
            </button>
          </form>
        )}

        {/* VIEW 2: REGISTER WITH PASSWORD POLICY */}
        {view === "register" && (
          <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                顯示暱稱（2～20 字）
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="例如：PLLI_Mina"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                設定密碼
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="至少 8 碼，含大小寫英文與數字"
                  className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] py-2 pr-9 pl-3 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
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

              {/* Password Strength Meter + Checklist */}
              {password.length > 0 && (
                <div className="mt-2 space-y-2 rounded-xl bg-[#faf9fc] p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#7a8294]">密碼強度</span>
                    <span className="font-semibold text-[#242936]">
                      {pwCheck.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div
                        key={lvl}
                        className={`h-1.5 rounded-full transition-colors ${
                          pwCheck.score >= lvl
                            ? strengthBarColor
                            : "bg-[#e9e5f0]"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1 pt-0.5 text-[11px]">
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
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                確認密碼
              </label>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="再次輸入相同密碼"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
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
              disabled={submitting || !canSubmitRegister}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? "建立帳號中..." : "建立帳號"}
            </button>
          </form>
        )}

        {/* DUAL-TRACK: 1-CLICK GUEST TEST ACCOUNT */}
        {(view === "login" || view === "register") && (
          <div className="mt-4 border-t border-[#efeaf5] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await loginDemo();
                } finally {
                  setSubmitting(false);
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e6d5e8] bg-gradient-to-r from-[#fdf5f8] to-[#f2f5fc] py-2.5 text-xs font-semibold text-[#4b5263] transition-colors hover:border-[#d9b8d4] hover:text-[#242936] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#cf5e85]" />
              免註冊・一鍵體驗（含 NT$ 500 體驗折抵金）
            </button>
          </div>
        )}

        {/* VIEW 3: EMAIL VERIFICATION SENT */}
        {view === "verify_email" && (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fcebf1] to-[#ebf1fb] text-[#4e73b8]">
              <MailCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1 text-xs leading-relaxed text-[#525969]">
              <p>我們已寄出驗證信至：</p>
              <p className="font-mono font-bold text-[#242936]">{email}</p>
              <p className="text-[#8a92a4]">
                請開啟信箱點擊驗證連結（若未收到請檢查垃圾郵件匣）。
              </p>
            </div>

            {error && (
              <p className="rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
                {error}
              </p>
            )}
            {infoMsg && (
              <p className="rounded-xl bg-[#eef3fc] px-3 py-2 text-xs text-[#4e73b8]">
                {infoMsg}
              </p>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setView("login");
                  setError(null);
                  setInfoMsg(null);
                }}
                className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-xs font-bold text-white"
              >
                我已驗證完成，前往登入
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={() => handleResend(email)}
                className="w-full rounded-xl border border-[#e2dde9] py-2 text-xs font-medium text-[#525969] hover:bg-[#f6f4fa] disabled:opacity-50"
              >
                {resendCooldown > 0
                  ? `重新寄送驗證信 (${resendCooldown}s)`
                  : "沒收到？重新寄送驗證信"}
              </button>
            </div>
          </div>
        )}

        {/* VIEW 4: FORGOT PASSWORD */}
        {view === "forgot" && (
          <form onSubmit={handleForgotSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525969]">
                註冊 Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-sm text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "寄送中..." : "寄送重設密碼連結"}
            </button>

            <button
              type="button"
              onClick={() => {
                setView("login");
                setError(null);
              }}
              className="flex w-full items-center justify-center gap-1 py-1 text-xs text-[#7a8294] hover:text-[#242936]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回登入
            </button>
          </form>
        )}

        {/* VIEW 5: FORGOT PASSWORD SENT */}
        {view === "forgot_sent" && (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ebf1fb] text-[#4e73b8]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="space-y-1 text-xs leading-relaxed text-[#525969]">
              <p>重設密碼連結已寄至：</p>
              <p className="font-mono font-bold text-[#242936]">{email}</p>
              <p className="text-[#8a92a4]">
                請點擊信中連結前往重設密碼頁面設定新密碼。
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setView("login");
                setError(null);
              }}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7c9cd4] py-2.5 text-xs font-bold text-white"
            >
              返回登入
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
