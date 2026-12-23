"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { User as SupabaseUser } from "@supabase/supabase-js";
import { authRepository, AuthUser } from "@/lib/authRepository";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { trackFunnelEvent } from "@/lib/analytics";
import {
  isValidEmail,
  validatePasswordStrength,
} from "@/lib/passwordPolicy";
import { validateNoContactInfo } from "@/lib/contactFilter";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
  unconfirmedEmail?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthReady: boolean;
  isAuthModalOpen: boolean;
  authModalMode: "login" | "register";
  openAuthModal: (mode?: "login" | "register") => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  register: (
    email: string,
    password: string,
    nickname: string
  ) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const LOCAL_GUEST_USER_ID = "guest_tester_local";
const LOCAL_GUEST_SESSION_KEY = "pocapair_local_guest_v1";

function createLocalGuestUser(): AuthUser {
  return {
    id: LOCAL_GUEST_USER_ID,
    email: "guest@pocapair.io",
    nickname: "體驗測試帳號",
    avatarColor: "from-[#f4b8cc] to-[#8ea9d8]",
    createdAt: Date.now(),
  };
}

function readStoredLocalGuest(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_GUEST_SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function mapSupabaseUser(u: SupabaseUser): AuthUser {
  const email = u.email ?? "";
  const isAnon = Boolean(u.is_anonymous || !email);
  const metaName =
    (u.user_metadata?.nickname as string | undefined) ||
    (u.user_metadata?.full_name as string | undefined) ||
    (u.user_metadata?.name as string | undefined);
  const nickname =
    metaName ||
    (isAnon ? `體驗收藏家_${u.id.slice(0, 4).toUpperCase()}` : email.split("@")[0]) ||
    "收藏家";
  return {
    id: u.id,
    email: email || "",
    nickname,
    avatarColor: "from-[#f4b8cc] to-[#8ea9d8]",
    createdAt: new Date(u.created_at).getTime(),
    isAnonymous: isAnon,
  };
}

function translateAuthError(message: string, code?: string): string {
  const lower = message.toLowerCase();
  const errCode = (code ?? "").toLowerCase();

  if (
    errCode === "invalid_credentials" ||
    lower.includes("invalid login credentials")
  ) {
    return "Email 或密碼不正確，請重新確認";
  }
  if (
    errCode === "email_not_confirmed" ||
    lower.includes("email not confirmed")
  ) {
    return "您的 Email 尚未完成驗證，請先至信箱點擊驗證連結";
  }
  if (
    errCode === "user_already_exists" ||
    lower.includes("user already registered") ||
    lower.includes("already been registered")
  ) {
    return "此 Email 已經註冊過，請直接登入或使用「忘記密碼」";
  }
  if (
    errCode === "over_email_send_rate_limit" ||
    lower.includes("email rate limit exceeded")
  ) {
    return "系統目前寄信配額已達上限，請稍候一段時間後再試，或聯繫管理員協助";
  }
  if (errCode === "email_address_not_authorized") {
    return "目前寄信服務尚未開放寄送至此信箱網域，請聯繫管理員完成 SMTP 設定";
  }
  if (lower.includes("for security purposes")) {
    return "同一信箱寄信過於頻繁，請稍候 60 秒後再試";
  }
  if (
    errCode === "over_request_rate_limit" ||
    lower.includes("rate limit")
  ) {
    return "操作請求過於頻繁，請稍後幾分鐘再試";
  }
  if (lower.includes("password should be at least")) {
    return "密碼強度不足，請符合至少 8 字元並含大小寫英文與數字";
  }
  return message;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "register">(
    "login"
  );

  useEffect(() => {
    let active = true;

    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      client.auth.getSession().then(({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          client.realtime.setAuth(data.session.access_token);
          setUser(mapSupabaseUser(data.session.user));
        } else {
          setUser(readStoredLocalGuest());
        }
        setIsAuthReady(true);
      });

      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        if (session?.user) {
          client.realtime.setAuth(session.access_token);
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(LOCAL_GUEST_SESSION_KEY);
          }
          setUser(mapSupabaseUser(session.user));
        } else {
          setUser(readStoredLocalGuest());
        }
        setIsAuthReady(true);
      });

      return () => {
        active = false;
        subscription.unsubscribe();
      };
    }

    authRepository.getCurrentUser().then((u) => {
      if (!active) return;
      setUser(u);
      setIsAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const openAuthModal = useCallback((mode: "login" | "register" = "login") => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        return { ok: false, error: "請輸入正確的 Email 格式" };
      }

      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          const isUnconfirmed = error.message
            .toLowerCase()
            .includes("email not confirmed");
          return {
            ok: false,
            error: translateAuthError(error.message, error.code),
            unconfirmedEmail: isUnconfirmed ? cleanEmail : undefined,
          };
        }
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
          setIsAuthModalOpen(false);
        }
        return { ok: true };
      }

      const res = await authRepository.login(cleanEmail, password);
      if (!res.ok) return { ok: false, error: res.error };
      setUser(res.user);
      setIsAuthModalOpen(false);
      return { ok: true };
    },
    []
  );

  const register = useCallback(
    async (
      email: string,
      password: string,
      nickname: string
    ): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanNickname = nickname.trim();

      if (cleanNickname.length < 2 || cleanNickname.length > 20) {
        return { ok: false, error: "暱稱長度需介於 2 到 20 個字元之間" };
      }
      const contactErr = validateNoContactInfo(cleanNickname);
      if (contactErr) {
        return { ok: false, error: contactErr };
      }
      if (!isValidEmail(cleanEmail)) {
        return { ok: false, error: "請輸入有效的 Email 地址" };
      }
      const pwCheck = validatePasswordStrength(password);
      if (!pwCheck.isValid) {
        return {
          ok: false,
          error: "密碼須至少 8 碼，且同時包含大寫英文、小寫英文與數字",
        };
      }

      if (isSupabaseConfigured && supabase) {
        const redirectTo =
          typeof window !== "undefined" ? window.location.origin : undefined;
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: { nickname: cleanNickname },
          },
        });
        if (error) {
          if (
            error.status === 429 ||
            error.code === "over_email_send_rate_limit" ||
            error.code === "over_request_rate_limit"
          ) {
            trackFunnelEvent("AUTH_RATE_LIMIT", {
              code: error.code ?? "rate_limit",
            });
          }
          return { ok: false, error: translateAuthError(error.message, error.code) };
        }
        // Supabase returns empty identities array if email is already registered when confirm-email is enabled
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            ok: false,
            error: "此 Email 已被註冊，請直接登入或點選「忘記密碼」",
          };
        }

        if (data.session?.user) {
          trackFunnelEvent("REGISTER_SUCCESS", { confirmedImmediately: true });
          setUser(mapSupabaseUser(data.session.user));
          setIsAuthModalOpen(false);
          return { ok: true };
        }

        // Email confirmation required!
        trackFunnelEvent("REGISTER_SUCCESS", { confirmedImmediately: false });
        return {
          ok: true,
          needsEmailConfirmation: true,
        };
      }

      const res = await authRepository.register(
        cleanEmail,
        password,
        cleanNickname
      );
      if (!res.ok) return { ok: false, error: res.error };
      setUser(res.user);
      setIsAuthModalOpen(false);
      return { ok: true };
    },
    []
  );

  const resendVerificationEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured || !supabase) {
        return { ok: false, error: "目前為離線模式，無須寄送驗證信" };
      }
      const redirectTo =
        typeof window !== "undefined" ? window.location.origin : undefined;
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: redirectTo },
      });
      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }
      return { ok: true };
    },
    []
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        return { ok: false, error: "請輸入有效的 Email 地址" };
      }
      if (!isSupabaseConfigured || !supabase) {
        return { ok: false, error: "離線模式不支援寄送重設密碼信件" };
      }
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/reset-password`
          : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });
      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }
      return { ok: true };
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      const pwCheck = validatePasswordStrength(newPassword);
      if (!pwCheck.isValid) {
        return {
          ok: false,
          error: "新密碼須至少 8 碼，且同時包含大寫英文、小寫英文與數字",
        };
      }
      if (!isSupabaseConfigured || !supabase) {
        return { ok: false, error: "離線模式無法重設密碼" };
      }
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }
      return { ok: true };
    },
    []
  );

  const loginDemo = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        const tag = Math.random().toString(36).slice(2, 6).toUpperCase();
        const { data, error } = await supabase.auth.signInAnonymously({
          options: { data: { nickname: `體驗收藏家_${tag}` } },
        });
        if (!error && data.user) {
          if (data.session?.access_token) {
            supabase.realtime.setAuth(data.session.access_token);
          }
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(LOCAL_GUEST_SESSION_KEY);
          }
          setUser(mapSupabaseUser(data.user));
          setIsAuthModalOpen(false);
          return;
        }
      } catch {
        // Fallback to local guest session below
      }
    }

    const guest = createLocalGuestUser();
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          LOCAL_GUEST_SESSION_KEY,
          JSON.stringify(guest)
        );
      } catch {
        // ignore
      }
    }
    setUser(guest);
    setIsAuthModalOpen(false);
  }, []);

  const logout = useCallback(async () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_GUEST_SESSION_KEY);
    }
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      setUser(null);
      return;
    }
    await authRepository.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthReady,
        isAuthModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        resendVerificationEmail,
        requestPasswordReset,
        updatePassword,
        loginDemo,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
