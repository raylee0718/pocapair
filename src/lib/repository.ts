import { ExchangeState } from "@/types/market";

/**
 * 抽象資料存取介面：
 * 目前 MVP 使用 LocalStorageExchangeRepository（依 userId 區隔帳號資料）；
 * 未來串接 Supabase（PostgreSQL + Realtime + Auth）時，
 * 僅需實作 SupabaseExchangeRepository 並替換 Provider 注入即可。
 */
export interface IExchangeRepository {
  loadState(userId?: string | null): Promise<ExchangeState | null>;
  saveState(state: ExchangeState, userId?: string | null): Promise<void>;
  resetState(userId?: string | null): Promise<void>;
}

const STORAGE_PREFIX = "pocapair_exchange_state_v3_beta";

function getStorageKey(userId?: string | null): string {
  return userId ? `${STORAGE_PREFIX}_${userId}` : `${STORAGE_PREFIX}_guest`;
}

export class LocalStorageExchangeRepository implements IExchangeRepository {
  async loadState(userId?: string | null): Promise<ExchangeState | null> {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(getStorageKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<ExchangeState>;
      if (!parsed || !parsed.cards || !parsed.wallet) return null;
      return {
        cards: parsed.cards,
        wallet: parsed.wallet,
        inventory: parsed.inventory ?? [],
        shipments: parsed.shipments ?? [],
        watchlist: parsed.watchlist ?? [],
        priceAlerts: parsed.priceAlerts ?? [],
        tradeHistory: parsed.tradeHistory ?? [],
        comments: parsed.comments ?? {},
      };
    } catch {
      return null;
    }
  }

  async saveState(state: ExchangeState, userId?: string | null): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
    } catch {
      // Ignore quota errors in private browsing
    }
  }

  async resetState(userId?: string | null): Promise<void> {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(getStorageKey(userId));
  }
}

export class SupabaseExchangeRepository implements IExchangeRepository {
  async loadState(): Promise<ExchangeState | null> {
    throw new Error("SupabaseExchangeRepository 尚未串接，請配置 NEXT_PUBLIC_SUPABASE_URL 與 ANON_KEY");
  }
  async saveState(): Promise<void> {
    throw new Error("SupabaseExchangeRepository 尚未串接");
  }
  async resetState(): Promise<void> {
    throw new Error("SupabaseExchangeRepository 尚未串接");
  }
}

export const exchangeRepository: IExchangeRepository =
  new LocalStorageExchangeRepository();
