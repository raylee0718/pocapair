"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BookOrder,
  CardComment,
  ChannelEdition,
  ConditionTier,
  ExchangeState,
  NotificationItem,
  Photocard,
  PhotocardPalette,
  PriceAlert,
  ShipmentRecord,
  ToastMessage,
} from "@/types/market";
import { createInitialExchangeState } from "@/lib/mockData";
import {
  cancelUserOrder,
  executeOrder,
  PlaceOrderInput,
  simulateMarketTick,
} from "@/lib/matchingEngine";
import { exchangeRepository } from "@/lib/repository";
import { formatTWD, SHIPPING_FEE_711_TWD } from "@/lib/fees";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { fetchSupabaseExchangeState } from "@/lib/supabaseMarketLoader";

interface ShipmentRequestInput {
  sku: string;
  tier: ConditionTier;
  quantity: number;
  storeName: string;
  recipientName: string;
  phone: string;
}

export interface CreateCardListingInput {
  group: string;
  member: string;
  name: string;
  album: string;
  channel: ChannelEdition;
  tier: ConditionTier;
  askPrice: number;
  quantity: number;
  description?: string;
  shippingMethod: string;
  imageUrl?: string | null;
  images?: string[];
  palette: PhotocardPalette;
}

export type RealtimeConnectionStatus =
  | "connecting"
  | "online"
  | "reconnecting"
  | "offline";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTAINS_UUID_REGEX =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

interface TradingContextValue {
  state: ExchangeState;
  isHydrated: boolean;
  isRealtimeOnline: boolean;
  realtimeStatus: RealtimeConnectionStatus;
  isLiveMarket: boolean;
  toggleLiveMarket: () => void;
  cardsList: Photocard[];
  userOpenOrders: BookOrder[];
  activeListingCount: number;
  toasts: ToastMessage[];
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  dismissNotification: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  dismissToast: (id: string) => void;
  refreshExchangeState: () => Promise<void>;
  notifySuccess: (title: string, description?: string) => void;
  notifyChatEvent: (title: string, description: string, href?: string) => void;
  placeOrder: (input: PlaceOrderInput) => Promise<boolean> | boolean;
  cancelOrder: (orderId: string) => Promise<void> | void;
  simulateDepositCard: (sku: string, tier: ConditionTier) => Promise<void> | void;
  requestShipment: (input: ShipmentRequestInput) => Promise<boolean> | boolean;
  toggleWatchlist: (sku: string, label?: string) => Promise<void> | void;
  addPriceAlert: (
    sku: string,
    tier: ConditionTier,
    condition: "ABOVE" | "BELOW",
    targetPrice: number
  ) => Promise<void> | void;
  removePriceAlert: (alertId: string) => Promise<void> | void;
  depositFunds: (amount: number, method: string) => Promise<void> | void;
  withdrawFunds: (amount: number, bankInfo: string) => Promise<boolean> | boolean;
  createCardListing: (input: CreateCardListingInput) => Promise<string | null>;
  updateCardDetails: (input: {
    sku: string;
    description: string;
    shippingMethod: string;
    images: string[];
  }) => Promise<boolean>;
  addCardComment: (sku: string, content: string) => Promise<boolean>;
  deleteCardComment: (sku: string, commentId: string) => Promise<void>;
  resetDemoData: () => void;
}

const TradingContext = createContext<TradingContextValue | null>(null);

export function TradingProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthReady, openAuthModal } = useAuth();
  const [state, setState] = useState<ExchangeState>(() =>
    createInitialExchangeState()
  );
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [isRealtimeOnline, setIsRealtimeOnline] = useState<boolean>(
    isSupabaseConfigured && Boolean(supabase)
  );
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>(
      isSupabaseConfigured && Boolean(supabase) ? "connecting" : "offline"
    );
  // In live Supabase multi-user mode, disable fake local bot by default
  const [isLiveMarket, setIsLiveMarket] = useState<boolean>(
    !isSupabaseConfigured
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentScope = user?.id ?? "guest";
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;
  const useSupabaseRpc =
    isSupabaseConfigured && Boolean(supabase) && !isLocalGuest;
  const notifStorageKey = `pocapair_notifs_v1_${currentScope}`;

  // Load persisted notifications for active user (auto-clean legacy UUID items)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(notifStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as NotificationItem[];
        const cleaned = parsed.filter(
          (n) =>
            !CONTAINS_UUID_REGEX.test(n.title ?? "") &&
            !CONTAINS_UUID_REGEX.test(n.description ?? "")
        );
        setNotifications(cleaned);
        if (cleaned.length !== parsed.length) {
          window.localStorage.setItem(notifStorageKey, JSON.stringify(cleaned));
        }
      } else {
        setNotifications([]);
      }
    } catch {
      setNotifications([]);
    }
  }, [notifStorageKey, user]);

  const addNotification = useCallback(
    (item: Omit<NotificationItem, "id" | "read" | "createdAt">) => {
      const nextItem: NotificationItem = {
        ...item,
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        read: false,
        createdAt: Date.now(),
      };
      setNotifications((prev) => {
        const updated = [nextItem, ...prev].slice(0, 40);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(notifStorageKey, JSON.stringify(updated));
          } catch {
            // ignore
          }
        }
        return updated;
      });
    },
    [notifStorageKey]
  );

  const dismissNotification = useCallback(
    (id: string) => {
      setNotifications((prev) => {
        const updated = prev.filter((n) => n.id !== id);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(notifStorageKey, JSON.stringify(updated));
          } catch {
            // ignore
          }
        }
        return updated;
      });
    },
    [notifStorageKey]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true }));
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(notifStorageKey, JSON.stringify(updated));
        } catch {
          // ignore
        }
      }
      return updated;
    });
  }, [notifStorageKey]);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(notifStorageKey, JSON.stringify([]));
      } catch {
        // ignore
      }
    }
  }, [notifStorageKey]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const pushToast = useCallback(
    (
      toast: Omit<ToastMessage, "id">,
      notifMeta?: {
        type?: NotificationItem["type"];
        href?: string;
        skipNotification?: boolean;
      }
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);

      if (toast.type !== "error" && !notifMeta?.skipNotification) {
        addNotification({
          type:
            notifMeta?.type ??
            (toast.type === "warning"
              ? "alert"
              : toast.type === "success"
                ? "trade"
                : "order"),
          title: toast.title,
          description: toast.description,
          href: notifMeta?.href,
        });
      }
    },
    [addNotification]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notifyChatEvent = useCallback(
    (title: string, description: string, href?: string) => {
      pushToast(
        { type: "info", title, description },
        { type: "comment", href }
      );
    },
    [pushToast]
  );

  const notifySuccess = useCallback(
    (title: string, description?: string) => {
      pushToast({ type: "success", title, description });
    },
    [pushToast]
  );

  const refreshFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return false;
    const queryUserId =
      user?.id && user.id !== LOCAL_GUEST_USER_ID ? user.id : undefined;
    try {
      const remote = await fetchSupabaseExchangeState(queryUserId);
      if (remote) {
        setState(remote);
        setIsRealtimeOnline(true);
        return true;
      }
    } catch (err) {
      console.error("[PocaPair refreshFromSupabase]", err);
    }
    // Never tear down the live Realtime channel on a transient fetch failure
    return false;
  }, [user?.id]);

  // Initial load (Supabase first, graceful fallback to LocalStorage)
  useEffect(() => {
    if (!isAuthReady) return;
    let active = true;

    async function load() {
      if (isSupabaseConfigured && supabase) {
        const ok = await refreshFromSupabase();
        if (!active) return;
        if (ok) {
          setLoadedScope(currentScope);
          return;
        }
      }

      const saved = await exchangeRepository.loadState(user?.id);
      if (!active) return;
      setState(saved ?? createInitialExchangeState());
      setLoadedScope(currentScope);
    }

    load();
    return () => {
      active = false;
    };
  }, [isAuthReady, user?.id, currentScope, refreshFromSupabase]);

  // Supabase Realtime WebSocket subscription (only for authenticated real users; never leak retry state to guests!)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user || isLocalGuest) {
      setRealtimeStatus("offline");
      return;
    }

    setRealtimeStatus("connecting");
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshFromSupabase();
      }, 150);
    };

    const channel = supabase
      .channel("pocapair-live-market")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cards" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trades" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "card_pools" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "listings" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_proposals" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matched_records" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "category_watchlist" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "category_comments" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "card_comments" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trade_messages" },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (!user || row.sender_id === user.id) return;
          const senderName = (row.sender_nickname as string) || "交易對象";
          const content = (row.content as string) || "傳送了一則私訊";
          pushToast(
            {
              type: "info",
              title: `收到配對私訊 · ${senderName}`,
              description: content.slice(0, 80),
            },
            { type: "comment", href: "/portfolio" }
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "match_messages" },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (!user || row.sender_id === user.id) return;
          const senderName = (row.sender_nickname as string) || "配對對象";
          const content = (row.content as string) || "傳送了一則私訊";
          pushToast(
            {
              type: "info",
              title: `收到配對私訊 · ${senderName}`,
              description: content.slice(0, 80),
            },
            { type: "comment", href: "/portfolio" }
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "user_notifications" },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (!user || row.user_id !== user.id) return;
          pushToast(
            {
              type: row.kind === "MATCHED" ? "success" : "info",
              title: (row.title as string) || "新系統通知",
              description: (row.description as string) || undefined,
            },
            {
              type: row.kind === "PRICE_DIFF" ? "alert" : "order",
              href: (row.href as string | null) ?? "/portfolio",
            }
          );
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("online");
          setIsRealtimeOnline(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setRealtimeStatus("reconnecting");
        }
      });

    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      supabase?.removeChannel(channel);
    };
  }, [isLocalGuest, refreshFromSupabase, user, pushToast]);

  // Persist local state only when running in offline/local fallback mode
  useEffect(() => {
    if (isRealtimeOnline || loadedScope !== currentScope) return;
    exchangeRepository.saveState(state, user?.id);
  }, [state, isRealtimeOnline, loadedScope, currentScope, user?.id]);

  // Local Market Maker Bot (only when user enables it in local/demo mode)
  useEffect(() => {
    if (isRealtimeOnline || !isLiveMarket || loadedScope !== currentScope) return;
    const timer = setInterval(() => {
      setState((prev) => {
        const { nextState, triggeredAlerts } = simulateMarketTick(prev);
        if (triggeredAlerts.length > 0) {
          triggeredAlerts.forEach((alert) => {
            const card = nextState.cards[alert.sku];
            const dirLabel = alert.condition === "BELOW" ? "低於" : "突破";
            pushToast({
              type: "warning",
              title: `到價提醒觸發！${card ? card.name : alert.sku}`,
              description: `${alert.sku}（${alert.tier} 級）已${dirLabel}目標價 ${formatTWD(
                alert.targetPrice
              )}`,
            });
          });
        }
        return nextState;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [isRealtimeOnline, isLiveMarket, loadedScope, currentScope, pushToast]);

  const toggleLiveMarket = useCallback(() => {
    if (isRealtimeOnline) {
      refreshFromSupabase();
      pushToast(
        {
          type: "info",
          title: "已重新同步雲端盤面",
          description: "掛單、收藏與餘額已與伺服器同步更新",
        },
        { skipNotification: true }
      );
      return;
    }
    setIsLiveMarket((prev) => {
      const next = !prev;
      pushToast(
        {
          type: "info",
          title: next ? "已開啟盤中即時模擬" : "已暫停盤中即時模擬",
        },
        { skipNotification: true }
      );
      return next;
    });
  }, [isRealtimeOnline, refreshFromSupabase, pushToast]);

  const cardsList = useMemo(() => Object.values(state.cards), [state.cards]);

  const userOpenOrders = useMemo(() => {
    if (!user) return [];
    const orders: BookOrder[] = [];
    for (const card of Object.values(state.cards)) {
      for (const tier of ["S", "A"] as ConditionTier[]) {
        const pool = card.pools[tier];
        for (const o of pool.bids) {
          if (o.isUser && o.remainingQty > 0) orders.push(o);
        }
        for (const o of pool.asks) {
          if (o.isUser && o.remainingQty > 0) orders.push(o);
        }
      }
    }
    return orders.sort((a, b) => b.createdAt - a.createdAt);
  }, [state.cards, user]);

  const requireLogin = useCallback((): boolean => {
    if (user) return true;
    openAuthModal("login");
    pushToast({
      type: "info",
      title: "請先登入帳號",
      description: "登入後即可下單交易、儲值提領與管理電子卡冊。",
    });
    return false;
  }, [user, openAuthModal, pushToast]);

  const placeOrder = useCallback(
    async (input: PlaceOrderInput): Promise<boolean> => {
      if (!requireLogin()) return false;

      // LIVE SUPABASE ATOMIC RPC (SELECT ... FOR UPDATE)
      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("place_order_rpc", {
          p_sku: input.sku,
          p_tier: input.tier,
          p_side: input.side,
          p_order_type: input.type,
          p_price: input.price ?? 0,
          p_quantity: input.quantity,
        });

        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "下單失敗",
            description: data?.error ?? error?.message ?? "撮合系統忙碌，請重試",
          });
          return false;
        }

        await refreshFromSupabase();
        const sideLabel = input.side === "BUY" ? "買進" : "賣出";
        if (data.filledQty > 0 && data.restingQty === 0) {
          pushToast({
            type: "success",
            title: `即時撮合成功！已${sideLabel} ${data.filledQty} 張`,
            description: `${input.sku}（${input.tier} 級）均價 ${formatTWD(
              data.avgFillPrice
            )}｜手續費 ${formatTWD(data.filledFee)}`,
          });
        } else if (data.filledQty > 0 && data.restingQty > 0) {
          pushToast({
            type: "success",
            title: `部分成交 ${data.filledQty} 張，剩餘 ${data.restingQty} 張掛單中`,
            description: `成交均價 ${formatTWD(data.avgFillPrice)}`,
          });
        } else {
          pushToast({
            type: "info",
            title: `限價${sideLabel}已掛入多人共用五檔`,
            description: `${input.sku}（${input.tier} 級）${data.restingQty} 張 @ ${formatTWD(
              input.price ?? 0
            )}`,
          });
        }
        return true;
      }

      // LOCAL FALLBACK
      const result = executeOrder(state, input);
      if (!result.ok) {
        pushToast({
          type: "error",
          title: "下單失敗",
          description: result.error,
        });
        return false;
      }

      setState(result.nextState);
      const { summary } = result;
      const sideLabel = summary.side === "BUY" ? "買進" : "賣出";

      if (summary.filledQty > 0 && summary.restingQty === 0) {
        pushToast({
          type: "success",
          title: `撮合成功！已${sideLabel} ${summary.filledQty} 張`,
          description: `${summary.sku}（${summary.tier} 級）均價 ${formatTWD(
            summary.avgFillPrice
          )}｜手續費 ${formatTWD(summary.filledFee)}`,
        });
      } else if (summary.filledQty > 0 && summary.restingQty > 0) {
        pushToast({
          type: "success",
          title: `部分成交 ${summary.filledQty} 張，剩餘 ${summary.restingQty} 張掛單中`,
          description: `成交均價 ${formatTWD(summary.avgFillPrice)}`,
        });
      } else if (summary.restingQty > 0) {
        pushToast({
          type: "info",
          title: `限價${sideLabel}委託已掛入五檔`,
          description: `${summary.sku}（${summary.tier} 級）${summary.restingQty} 張 @ ${formatTWD(
            input.price ?? 0
          )}`,
        });
      }
      return true;
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, state, pushToast]
  );

  const cancelOrder = useCallback(
    async (orderId: string) => {
      if (!requireLogin()) return;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("cancel_order_rpc", {
          p_order_id: orderId,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "撤單失敗",
            description: data?.error ?? error?.message,
          });
          return;
        }
        await refreshFromSupabase();
        pushToast({
          type: "info",
          title: "已撤銷委託單",
          description:
            data.side === "BUY"
              ? `已退還凍結資金 ${formatTWD(data.refundFunds ?? 0)}`
              : `已釋放 ${data.releasedQty} 張小卡回電子卡冊`,
        });
        return;
      }

      const result = cancelUserOrder(state, orderId);
      if (!result.ok) {
        pushToast({
          type: "error",
          title: "撤單失敗",
          description: result.error,
        });
        return;
      }
      setState(result.nextState);
      const ord = result.cancelledOrder;
      pushToast({
        type: "info",
        title: "已撤銷委託單",
        description:
          ord.side === "BUY"
            ? `${ord.sku}（${ord.tier} 級）已退還凍結資金 ${formatTWD(
                ord.frozenFunds ?? 0
              )}`
            : `${ord.sku}（${ord.tier} 級）已釋放 ${ord.remainingQty} 張小卡回電子卡冊`,
      });
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, state, pushToast]
  );

  const simulateDepositCard = useCallback(
    async (sku: string, tier: ConditionTier) => {
      if (!requireLogin()) return;
      const card = state.cards[sku];

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("simulate_deposit_card_rpc", {
          p_sku: sku,
          p_tier: tier,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "模擬入庫失敗",
            description: data?.error ?? error?.message,
          });
          return;
        }
        await refreshFromSupabase();
        pushToast({
          type: "success",
          title: "模擬入庫成功 +1 張",
          description: `${card ? card.name : sku}（${tier} 級）已存入電子卡冊`,
        });
        return;
      }

      if (!card) return;
      const refPrice = card.pools[tier].lastPrice;
      setState((prev) => {
        const nextInv = prev.inventory.map((i) => ({ ...i }));
        const idx = nextInv.findIndex((i) => i.sku === sku && i.tier === tier);
        if (idx === -1) {
          nextInv.push({ sku, tier, available: 1, locked: 0, avgCost: refPrice });
        } else {
          const item = nextInv[idx];
          const prevTotal = item.available + item.locked;
          item.avgCost = Math.round(
            (item.avgCost * prevTotal + refPrice) / (prevTotal + 1)
          );
          item.available += 1;
        }
        return { ...prev, inventory: nextInv };
      });

      pushToast({
        type: "success",
        title: "模擬入庫成功 +1 張",
        description: `${card.name}（${tier} 級）已存入電子卡冊`,
      });
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, state.cards, pushToast]
  );

  const requestShipment = useCallback(
    async (input: ShipmentRequestInput): Promise<boolean> => {
      if (!requireLogin()) return false;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("request_shipment_rpc", {
          p_sku: input.sku,
          p_tier: input.tier,
          p_quantity: input.quantity,
          p_store_name: input.storeName,
          p_recipient_name: input.recipientName,
          p_phone: input.phone,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "申請寄出失敗",
            description: data?.error ?? error?.message,
          });
          return false;
        }
        await refreshFromSupabase();
        pushToast({
          type: "success",
          title: "7-11 賣貨便寄件申請已建立",
          description: `單號 ${data.shipmentId}｜取件門市：${input.storeName}`,
        });
        return true;
      }

      const invItem = state.inventory.find(
        (i) => i.sku === input.sku && i.tier === input.tier
      );
      if (!invItem || invItem.available < input.quantity) {
        pushToast({
          type: "error",
          title: "申請寄出失敗",
          description: "可用小卡張數不足",
        });
        return false;
      }
      if (state.wallet.available < SHIPPING_FEE_711_TWD) {
        pushToast({
          type: "error",
          title: "可用餘額不足支付運費",
          description: `7-11 賣貨便運費為 ${formatTWD(SHIPPING_FEE_711_TWD)}`,
        });
        return false;
      }

      const shipment: ShipmentRecord = {
        id: `SHP-711-${Date.now().toString().slice(-6)}`,
        sku: input.sku,
        tier: input.tier,
        quantity: input.quantity,
        storeName: input.storeName,
        recipientName: input.recipientName,
        phone: input.phone,
        shippingFee: SHIPPING_FEE_711_TWD,
        createdAt: Date.now(),
        status: "待出貨",
      };

      setState((prev) => ({
        ...prev,
        wallet: {
          ...prev.wallet,
          available: prev.wallet.available - SHIPPING_FEE_711_TWD,
        },
        inventory: prev.inventory
          .map((item) =>
            item.sku === input.sku && item.tier === input.tier
              ? { ...item, available: item.available - input.quantity }
              : item
          )
          .filter((i) => i.available > 0 || i.locked > 0),
        shipments: [shipment, ...prev.shipments],
      }));

      pushToast({
        type: "success",
        title: "7-11 賣貨便寄件申請已建立",
        description: `單號 ${shipment.id}｜取件門市：${input.storeName}`,
      });
      return true;
    },
    [
      requireLogin,
      useSupabaseRpc,
      refreshFromSupabase,
      state.inventory,
      state.wallet.available,
      pushToast,
    ]
  );

  const toggleWatchlist = useCallback(
    async (categoryId: string, label?: string) => {
      if (!user || isLocalGuest) {
        openAuthModal("register");
        pushToast({
          type: "info",
          title: "請先註冊正式帳號",
          description: "登入正式帳號即可永久保存收藏分類。",
        });
        return;
      }

      const card = state.cards[categoryId];
      const displayLabel =
        label || (card ? `${card.group} ${card.member} · ${card.name}` : "此分類");
      const exists = (state.watchlist ?? []).includes(categoryId);

      // Optimistic UI update so heart & count react immediately
      setState((prev) => {
        const cur = prev.watchlist ?? [];
        const next = exists
          ? cur.filter((s) => s !== categoryId)
          : [categoryId, ...cur];
        return { ...prev, watchlist: next };
      });

      if (useSupabaseRpc && supabase) {
        const { error } = exists
          ? await supabase
              .from("category_watchlist")
              .delete()
              .eq("user_id", user.id)
              .eq("category_id", categoryId)
          : await supabase
              .from("category_watchlist")
              .upsert(
                { user_id: user.id, category_id: categoryId },
                { onConflict: "user_id,category_id" }
              );

        if (error) {
          console.error("[PocaPair toggleWatchlist]", error);
          // Roll back optimistic state if DB write failed
          await refreshFromSupabase();
          pushToast({
            type: "error",
            title: "收藏更新失敗",
            description: "系統暫時無法更新收藏清單，請稍後再試",
          });
          return;
        }
      }

      pushToast(
        {
          type: "info",
          title: exists ? "已移出收藏清單" : "已加入收藏清單",
          description: displayLabel,
        },
        { skipNotification: true }
      );
    },
    [
      user,
      isLocalGuest,
      openAuthModal,
      useSupabaseRpc,
      state.cards,
      state.watchlist,
      refreshFromSupabase,
      pushToast,
    ]
  );

  const addPriceAlert = useCallback(
    async (
      sku: string,
      tier: ConditionTier,
      condition: "ABOVE" | "BELOW",
      targetPrice: number
    ) => {
      if (!requireLogin()) return;
      if (targetPrice <= 0) return;

      if (useSupabaseRpc && supabase && user) {
        await supabase.from("price_alerts").insert({
          user_id: user.id,
          sku,
          tier,
          condition,
          target_price: Math.round(targetPrice),
        });
        await refreshFromSupabase();
      } else {
        const newAlert: PriceAlert = {
          id: `ALT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          sku,
          tier,
          condition,
          targetPrice: Math.round(targetPrice),
          triggered: false,
          createdAt: Date.now(),
        };
        setState((prev) => ({
          ...prev,
          priceAlerts: [newAlert, ...(prev.priceAlerts ?? [])],
        }));
      }

      pushToast({
        type: "success",
        title: "已設定到價提醒",
        description: `${sku}（${tier} 級）${
          condition === "BELOW" ? "低於" : "高於"
        } ${formatTWD(targetPrice)} 時將通知`,
      });
    },
    [requireLogin, useSupabaseRpc, user, refreshFromSupabase, pushToast]
  );

  const removePriceAlert = useCallback(
    async (alertId: string) => {
      if (useSupabaseRpc && supabase && user) {
        await supabase
          .from("price_alerts")
          .delete()
          .eq("id", alertId)
          .eq("user_id", user.id);
        await refreshFromSupabase();
        return;
      }
      setState((prev) => ({
        ...prev,
        priceAlerts: (prev.priceAlerts ?? []).filter((a) => a.id !== alertId),
      }));
    },
    [useSupabaseRpc, user, refreshFromSupabase]
  );

  const depositFunds = useCallback(
    async (amount: number, method: string) => {
      if (!requireLogin()) return;
      const valid = Math.round(amount);
      if (valid <= 0) return;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("wallet_transfer_rpc", {
          p_mode: "deposit",
          p_amount: valid,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "儲值失敗",
            description: data?.error ?? error?.message,
          });
          return;
        }
        await refreshFromSupabase();
      } else {
        setState((prev) => ({
          ...prev,
          wallet: { ...prev.wallet, available: prev.wallet.available + valid },
        }));
      }

      pushToast({
        type: "success",
        title: `儲值成功 +${formatTWD(valid)}`,
        description: `透過 ${method} 已即時入帳`,
      });
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, pushToast]
  );

  const withdrawFunds = useCallback(
    async (amount: number, bankInfo: string): Promise<boolean> => {
      if (!requireLogin()) return false;
      const valid = Math.round(amount);
      if (valid <= 0) return false;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("wallet_transfer_rpc", {
          p_mode: "withdraw",
          p_amount: valid,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "提領失敗",
            description: data?.error ?? error?.message,
          });
          return false;
        }
        await refreshFromSupabase();
      } else {
        if (valid > state.wallet.available) {
          pushToast({
            type: "error",
            title: "提領失敗",
            description: "提領金額超過可用餘額",
          });
          return false;
        }
        setState((prev) => ({
          ...prev,
          wallet: { ...prev.wallet, available: prev.wallet.available - valid },
        }));
      }

      pushToast({
        type: "success",
        title: `提領申請已送出 -${formatTWD(valid)}`,
        description: `預計匯入：${bankInfo}`,
      });
      return true;
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, state.wallet.available, pushToast]
  );

  const createCardListing = useCallback(
    async (input: CreateCardListingInput): Promise<string | null> => {
      if (!requireLogin()) return null;

      const normalizedGroup = input.group.trim().toUpperCase();
      const normalizedMember = input.member.trim();
      // 系統自動產生唯一內部識別碼，使用者不需填寫 SKU
      const gCode = normalizedGroup.replace(/[^A-Z0-9]/g, "").slice(0, 3) || "KPP";
      const randPart = Math.random().toString(36).slice(2, 7).toUpperCase();
      const normalizedSku = `${gCode}-${randPart}`;

      if (!/^[A-Z0-9 _&.'!()-]+$/.test(normalizedGroup)) {
        pushToast({
          type: "error",
          title: "團體名稱格式錯誤",
          description: "團體名稱請統一使用英文大寫（如 PLAVE、TXT、TWICE）",
        });
        return null;
      }

      if (normalizedMember.length < 1 || normalizedMember.length > 30) {
        pushToast({
          type: "error",
          title: "成員名稱格式錯誤",
          description: "請輸入 1～30 字以內的成員中文正名",
        });
        return null;
      }

      const cleanImages = (input.images ?? []).filter(Boolean).slice(0, 3);
      const coverUrl = cleanImages[0] ?? input.imageUrl ?? null;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("create_card_listing_rpc", {
          p_sku: normalizedSku,
          p_group: normalizedGroup,
          p_member: normalizedMember,
          p_name: input.name.trim(),
          p_album: input.album.trim() || "OFFICIAL",
          p_channel: input.channel,
          p_tier: input.tier,
          p_ask_price: Math.round(input.askPrice),
          p_quantity: Math.floor(input.quantity),
          p_palette: input.palette,
          p_image_url: coverUrl,
          p_images: cleanImages,
          p_description: input.description?.trim() || null,
          p_shipping_method: input.shippingMethod,
        });

        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "上架失敗",
            description:
              data?.error ?? error?.message ?? "請確認已在 Supabase 執行最新升級 SQL",
          });
          return null;
        }

        await refreshFromSupabase();
        pushToast({
          type: "success",
          title: `上架成功！${normalizedGroup} ${normalizedMember}`,
          description: `${input.name.trim()}（${input.tier} 級）已掛賣 ${input.quantity} 張 @ ${formatTWD(
            input.askPrice
          )}`,
        });
        return normalizedSku;
      }

      // Local fallback
      if (state.cards[normalizedSku]) {
        pushToast({
          type: "error",
          title: "SKU 已存在",
          description: "請更換不同的 SKU 編號",
        });
        return null;
      }

      const now = Date.now();
      const todayIso = new Date(now).toISOString().slice(0, 10);
      const todayLabel = `${new Date(now).getMonth() + 1}/${new Date(now).getDate()}`;
      const askPrice = Math.round(input.askPrice);
      const qty = Math.floor(input.quantity);
      const otherTier: ConditionTier = input.tier === "S" ? "A" : "S";
      const otherPrice =
        input.tier === "S"
          ? Math.max(50, Math.round((askPrice * 0.78) / 10) * 10)
          : Math.round((askPrice * 1.25) / 10) * 10;

      const askOrder: BookOrder = {
        id: `ORD-LIST-${now}`,
        sku: normalizedSku,
        tier: input.tier,
        side: "SELL",
        type: "LIMIT",
        price: askPrice,
        quantity: qty,
        remainingQty: qty,
        createdAt: now,
        isUser: true,
      };

      const newCard: Photocard = {
        sku: normalizedSku,
        name: input.name.trim(),
        group: normalizedGroup,
        member: normalizedMember,
        album: input.album.trim() || "OFFICIAL",
        channel: input.channel,
        releaseYear: String(new Date(now).getFullYear()),
        rarityLabel: "新上架",
        description: input.description?.trim() || null,
        shippingMethod: input.shippingMethod,
        isOwner: true,
        imageUrl: coverUrl,
        images: cleanImages,
        palette: input.palette,
        pools: {
          S: {
            tier: "S",
            lastPrice: input.tier === "S" ? askPrice : otherPrice,
            prevClose24h: input.tier === "S" ? askPrice : otherPrice,
            volume24h: 0,
            bids: [],
            asks: input.tier === "S" ? [askOrder] : [],
            recentTrades: [],
            history: [
              {
                date: todayLabel,
                isoDate: todayIso,
                avgPrice: input.tier === "S" ? askPrice : otherPrice,
                high: input.tier === "S" ? askPrice : otherPrice,
                low: input.tier === "S" ? askPrice : otherPrice,
                volume: 0,
              },
            ],
          },
          A: {
            tier: "A",
            lastPrice: input.tier === "A" ? askPrice : otherPrice,
            prevClose24h: input.tier === "A" ? askPrice : otherPrice,
            volume24h: 0,
            bids: [],
            asks: input.tier === "A" ? [askOrder] : [],
            recentTrades: [],
            history: [
              {
                date: todayLabel,
                isoDate: todayIso,
                avgPrice: input.tier === "A" ? askPrice : otherPrice,
                high: input.tier === "A" ? askPrice : otherPrice,
                low: input.tier === "A" ? askPrice : otherPrice,
                volume: 0,
              },
            ],
          },
        },
      };
      void otherTier;

      setState((prev) => ({
        ...prev,
        cards: { [normalizedSku]: newCard, ...prev.cards },
        inventory: [
          ...prev.inventory,
          {
            sku: normalizedSku,
            tier: input.tier,
            available: 0,
            locked: qty,
            avgCost: askPrice,
          },
        ],
      }));

      pushToast({
        type: "success",
        title: `上架成功！${normalizedGroup} ${normalizedMember}`,
        description: `${input.name.trim()}（${input.tier} 級）已掛賣 ${qty} 張 @ ${formatTWD(askPrice)}`,
      });
      return normalizedSku;
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, state.cards, pushToast]
  );

  const updateCardDetails = useCallback(
    async (input: {
      sku: string;
      description: string;
      shippingMethod: string;
      images: string[];
    }): Promise<boolean> => {
      if (!requireLogin()) return false;
      const cleanImages = input.images.filter(Boolean).slice(0, 3);
      const coverUrl = cleanImages[0] ?? null;

      if (useSupabaseRpc && supabase) {
        const { data, error } = await supabase.rpc("update_card_details_rpc", {
          p_sku: input.sku,
          p_description: input.description.trim(),
          p_shipping_method: input.shippingMethod,
          p_images: cleanImages,
        });
        if (error || !data?.ok) {
          pushToast({
            type: "error",
            title: "更新商品失敗",
            description: data?.error ?? error?.message,
          });
          return false;
        }
        await refreshFromSupabase();
      } else {
        setState((prev) => {
          const existing = prev.cards[input.sku];
          if (!existing) return prev;
          return {
            ...prev,
            cards: {
              ...prev.cards,
              [input.sku]: {
                ...existing,
                description: input.description.trim(),
                shippingMethod: input.shippingMethod,
                images: cleanImages,
                imageUrl: coverUrl,
              },
            },
          };
        });
      }

      pushToast({
        type: "success",
        title: "商品資訊已更新",
        description: "賣家敘述、運送方式與實拍圖片已即時同步。",
      });
      return true;
    },
    [requireLogin, useSupabaseRpc, refreshFromSupabase, pushToast]
  );

  const addCardComment = useCallback(
    async (sku: string, content: string): Promise<boolean> => {
      if (!requireLogin()) return false;
      const trimmed = content.trim();
      if (!trimmed || !user) return false;
      const isCategoryUuid = UUID_REGEX.test(sku);

      if (useSupabaseRpc && supabase) {
        const { error } = isCategoryUuid
          ? await supabase.from("category_comments").insert({
              category_id: sku,
              user_id: user.id,
              nickname: user.nickname,
              content: trimmed,
            })
          : await supabase.from("card_comments").insert({
              sku,
              user_id: user.id,
              nickname: user.nickname,
              content: trimmed,
            });
        if (error) {
          console.error("[PocaPair addCardComment]", error);
          pushToast({
            type: "error",
            title: "留言送出失敗",
            description: "目前無法發布留言，請確認網路連線後稍後再試",
          });
          return false;
        }
        await refreshFromSupabase();
      } else {
        const newComment: CardComment = {
          id: `CMT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          sku,
          userId: user.id,
          nickname: user.nickname,
          content: trimmed,
          createdAt: Date.now(),
        };
        setState((prev) => ({
          ...prev,
          comments: {
            ...(prev.comments ?? {}),
            [sku]: [...((prev.comments ?? {})[sku] ?? []), newComment],
          },
        }));
      }

      const card = state.cards[sku];
      pushToast(
        {
          type: "info",
          title: "留言已發布",
          description: card ? `${card.group} ${card.member} · ${card.name}` : undefined,
        },
        {
          type: "comment",
          href: isCategoryUuid ? `/category/${sku}` : `/trade/${sku}`,
          skipNotification: true,
        }
      );
      return true;
    },
    [requireLogin, user, useSupabaseRpc, refreshFromSupabase, state.cards, pushToast]
  );

  const deleteCardComment = useCallback(
    async (sku: string, commentId: string) => {
      const isCategoryUuid = UUID_REGEX.test(sku);
      if (useSupabaseRpc && supabase && user) {
        const { error } = await supabase
          .from(isCategoryUuid ? "category_comments" : "card_comments")
          .delete()
          .eq("id", commentId)
          .eq("user_id", user.id);
        if (error) {
          console.error("[PocaPair deleteCardComment]", error);
          pushToast({
            type: "error",
            title: "刪除留言失敗",
            description: "無法刪除此筆留言，請稍後再試",
          });
          return;
        }
        await refreshFromSupabase();
        return;
      }
      setState((prev) => ({
        ...prev,
        comments: {
          ...(prev.comments ?? {}),
          [sku]: ((prev.comments ?? {})[sku] ?? []).filter(
            (c) => c.id !== commentId
          ),
        },
      }));
    },
    [useSupabaseRpc, user, refreshFromSupabase, pushToast]
  );

  const resetDemoData = useCallback(() => {
    if (isRealtimeOnline) {
      refreshFromSupabase();
      pushToast(
        {
          type: "info",
          title: "多人雲端模式已重新同步",
          description: "盤面、收藏與餘額已與伺服器更新為最新狀態",
        },
        { skipNotification: true }
      );
      return;
    }
    exchangeRepository.resetState(user?.id);
    setState(createInitialExchangeState());
    pushToast(
      {
        type: "info",
        title: "已重置模擬資料",
      },
      { skipNotification: true }
    );
  }, [isRealtimeOnline, refreshFromSupabase, user?.id, pushToast]);

  return (
    <TradingContext.Provider
      value={{
        state,
        isHydrated: loadedScope === currentScope,
        isRealtimeOnline,
        realtimeStatus,
        isLiveMarket: isRealtimeOnline ? true : isLiveMarket,
        toggleLiveMarket,
        cardsList,
        userOpenOrders,
        activeListingCount: state.activeListingCount ?? userOpenOrders.length,
        toasts,
        notifications,
        unreadNotificationCount,
        dismissNotification,
        markAllNotificationsRead,
        clearNotifications,
        dismissToast,
        refreshExchangeState: async () => {
          await refreshFromSupabase();
        },
        notifySuccess,
        notifyChatEvent,
        placeOrder,
        cancelOrder,
        simulateDepositCard,
        requestShipment,
        toggleWatchlist,
        addPriceAlert,
        removePriceAlert,
        depositFunds,
        withdrawFunds,
        createCardListing,
        updateCardDetails,
        addCardComment,
        deleteCardComment,
        resetDemoData,
      }}
    >
      {children}
    </TradingContext.Provider>
  );
}

export function useTrading() {
  const ctx = useContext(TradingContext);
  if (!ctx) {
    throw new Error("useTrading must be used within TradingProvider");
  }
  return ctx;
}
