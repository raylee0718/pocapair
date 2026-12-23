export interface AuthUser {
  id: string;
  email: string;
  nickname: string;
  avatarColor: string;
  createdAt: number;
  isAnonymous?: boolean;
}

export interface StoredAccount extends AuthUser {
  passwordHash: string; // MVP local mock; replaced by Supabase Auth in production
}

export interface IAuthRepository {
  getCurrentUser(): Promise<AuthUser | null>;
  login(email: string, password: string): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  register(
    email: string,
    password: string,
    nickname: string
  ): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  logout(): Promise<void>;
}

const ACCOUNTS_KEY = "pocapair_accounts_v1";
const SESSION_KEY = "pocapair_session_v1";

const AVATAR_COLORS = [
  "from-purple-500 to-fuchsia-500",
  "from-pink-500 to-rose-500",
  "from-indigo-500 to-purple-500",
  "from-sky-500 to-indigo-500",
  "from-emerald-500 to-teal-500",
];

const DEMO_ACCOUNT: StoredAccount = {
  id: "usr_demo_001",
  email: "demo@pocapair.io",
  nickname: "小卡收藏家",
  avatarColor: "from-purple-500 to-fuchsia-500",
  createdAt: 1734105600000,
  passwordHash: "demo1234",
};

function readAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [DEMO_ACCOUNT];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) {
      window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([DEMO_ACCOUNT]));
      return [DEMO_ACCOUNT];
    }
    const parsed = JSON.parse(raw) as StoredAccount[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [DEMO_ACCOUNT];
    return parsed;
  } catch {
    return [DEMO_ACCOUNT];
  }
}

function writeAccounts(accounts: StoredAccount[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function toPublicUser(acc: StoredAccount): AuthUser {
  return {
    id: acc.id,
    email: acc.email,
    nickname: acc.nickname,
    avatarColor: acc.avatarColor,
    createdAt: acc.createdAt,
  };
}

export class LocalStorageAuthRepository implements IAuthRepository {
  async getCurrentUser(): Promise<AuthUser | null> {
    if (typeof window === "undefined") return null;
    try {
      const userId = window.localStorage.getItem(SESSION_KEY);
      if (!userId) return null;
      const accounts = readAccounts();
      const found = accounts.find((a) => a.id === userId);
      return found ? toPublicUser(found) : null;
    } catch {
      return null;
    }
  }

  async login(
    email: string,
    password: string
  ): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const accounts = readAccounts();
    const found = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!found) {
      return { ok: false, error: "找不到此 Email 帳號，請先註冊或使用測試帳號登入" };
    }
    if (found.passwordHash !== password) {
      return { ok: false, error: "密碼不正確，請重新輸入" };
    }
    window.localStorage.setItem(SESSION_KEY, found.id);
    return { ok: true, user: toPublicUser(found) };
  }

  async register(
    email: string,
    password: string,
    nickname: string
  ): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = nickname.trim();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      return { ok: false, error: "請輸入有效的 Email 格式" };
    }
    if (password.length < 6) {
      return { ok: false, error: "密碼長度至少需要 6 個字元" };
    }
    if (!trimmedName) {
      return { ok: false, error: "請輸入顯示暱稱" };
    }

    const accounts = readAccounts();
    if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      return { ok: false, error: "此 Email 已被註冊，請直接登入" };
    }

    const newAcc: StoredAccount = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: normalizedEmail,
      nickname: trimmedName,
      avatarColor: AVATAR_COLORS[accounts.length % AVATAR_COLORS.length],
      createdAt: Date.now(),
      passwordHash: password,
    };

    writeAccounts([...accounts, newAcc]);
    window.localStorage.setItem(SESSION_KEY, newAcc.id);
    return { ok: true, user: toPublicUser(newAcc) };
  }

  async logout(): Promise<void> {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(SESSION_KEY);
  }
}

export const authRepository: IAuthRepository = new LocalStorageAuthRepository();
