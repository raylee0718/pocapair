import { ExchangeState } from "@/types/market";

/**
 * 封測空白初始狀態：
 * 每位新會員與模擬測試帳號預設給予 NT$ 500 測試金。
 */
export function createInitialExchangeState(): ExchangeState {
  return {
    cards: {},
    wallet: {
      available: 500,
      frozen: 0,
    },
    inventory: [],
    shipments: [],
    watchlist: [],
    priceAlerts: [],
    tradeHistory: [],
    comments: {},
  };
}
