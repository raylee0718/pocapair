import {
  BookOrder,
  ConditionTier,
  ExchangeState,
  InventoryItem,
  OrderBookLevel,
  OrderSide,
  OrderType,
  PriceAlert,
  TierPool,
  TradeRecord,
  UserTradeHistoryItem,
} from "@/types/market";
import { calculatePlatformFee } from "@/lib/fees";

export interface PlaceOrderInput {
  sku: string;
  tier: ConditionTier;
  side: OrderSide;
  type: OrderType;
  price?: number; // required for LIMIT
  quantity: number;
}

export interface OrderExecutionSummary {
  orderId: string;
  sku: string;
  tier: ConditionTier;
  side: OrderSide;
  type: OrderType;
  requestedQty: number;
  filledQty: number;
  restingQty: number;
  avgFillPrice: number;
  filledGross: number;
  filledFee: number;
  frozenFunds: number;
}

export type MatchResult =
  | { ok: true; nextState: ExchangeState; summary: OrderExecutionSummary }
  | { ok: false; error: string };

/**
 * 將委託簿依價格聚合為五檔報價（賣方由低到高 Ask 1~5；買方由高到低 Bid 1~5）
 */
export function aggregateOrderBook(
  orders: BookOrder[],
  side: OrderSide,
  maxLevels = 5
): OrderBookLevel[] {
  const map = new Map<number, OrderBookLevel>();
  for (const order of orders) {
    if (order.remainingQty <= 0) continue;
    const existing = map.get(order.price);
    if (existing) {
      existing.quantity += order.remainingQty;
      existing.orderCount += 1;
      if (order.isUser) existing.hasUserOrder = true;
    } else {
      map.set(order.price, {
        price: order.price,
        quantity: order.remainingQty,
        orderCount: 1,
        hasUserOrder: order.isUser,
      });
    }
  }
  const levels = Array.from(map.values());
  if (side === "SELL") {
    levels.sort((a, b) => a.price - b.price);
  } else {
    levels.sort((a, b) => b.price - a.price);
  }
  return levels.slice(0, maxLevels);
}

export interface MarketEstimate {
  fillableQty: number;
  unfilledQty: number;
  estimatedGross: number;
  avgPrice: number;
  fee: number;
  netTotal: number;
}

/**
 * 市價單即時試搓：掃描對手盤計算預估成交均價、金額與手續費
 */
export function estimateMarketOrder(
  pool: TierPool,
  side: OrderSide,
  quantity: number
): MarketEstimate {
  if (quantity <= 0) {
    return {
      fillableQty: 0,
      unfilledQty: 0,
      estimatedGross: 0,
      avgPrice: 0,
      fee: 0,
      netTotal: 0,
    };
  }

  const book =
    side === "BUY"
      ? [...pool.asks].sort((a, b) => a.price - b.price || a.createdAt - b.createdAt)
      : [...pool.bids].sort((a, b) => b.price - a.price || a.createdAt - b.createdAt);

  let remaining = quantity;
  let filled = 0;
  let gross = 0;

  for (const order of book) {
    if (remaining <= 0) break;
    if (order.remainingQty <= 0) continue;
    const take = Math.min(remaining, order.remainingQty);
    gross += take * order.price;
    filled += take;
    remaining -= take;
  }

  const fee = calculatePlatformFee(gross);
  const netTotal = side === "BUY" ? gross + fee : Math.max(0, gross - fee);

  return {
    fillableQty: filled,
    unfilledQty: Math.max(0, quantity - filled),
    estimatedGross: gross,
    avgPrice: filled > 0 ? Math.round(gross / filled) : 0,
    fee,
    netTotal,
  };
}

function upsertInventory(
  inventory: InventoryItem[],
  sku: string,
  tier: ConditionTier,
  deltaAvailable: number,
  deltaLocked: number,
  purchaseUnitPrice?: number
): InventoryItem[] {
  const next = inventory.map((item) => ({ ...item }));
  const idx = next.findIndex((i) => i.sku === sku && i.tier === tier);

  if (idx === -1) {
    if (deltaAvailable > 0 || deltaLocked > 0) {
      next.push({
        sku,
        tier,
        available: Math.max(0, deltaAvailable),
        locked: Math.max(0, deltaLocked),
        avgCost: purchaseUnitPrice ?? 0,
      });
    }
    return next;
  }

  const item = next[idx];
  const prevTotal = item.available + item.locked;
  if (deltaAvailable > 0 && purchaseUnitPrice !== undefined) {
    const newTotal = prevTotal + deltaAvailable;
    item.avgCost =
      newTotal > 0
        ? Math.round(
            (item.avgCost * prevTotal + purchaseUnitPrice * deltaAvailable) /
              newTotal
          )
        : purchaseUnitPrice;
  }
  item.available = Math.max(0, item.available + deltaAvailable);
  item.locked = Math.max(0, item.locked + deltaLocked);

  if (item.available === 0 && item.locked === 0) {
    next.splice(idx, 1);
  }
  return next;
}

/**
 * 價格優先、時間優先自動撮合引擎 (Price-Time Priority Matching Engine)
 */
export function executeOrder(
  state: ExchangeState,
  input: PlaceOrderInput
): MatchResult {
  const card = state.cards[input.sku];
  if (!card) {
    return { ok: false, error: "找不到指定的小卡 SKU" };
  }

  const quantity = Math.floor(input.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: "請輸入大於 0 的張數" };
  }

  const limitPrice =
    input.type === "LIMIT" ? Math.round(input.price ?? 0) : undefined;
  if (input.type === "LIMIT" && (!limitPrice || limitPrice <= 0)) {
    return { ok: false, error: "限價單必須輸入有效的委託價格" };
  }

  const sourcePool = card.pools[input.tier];

  // Deep clone mutable slices
  const bids = sourcePool.bids
    .map((o) => ({ ...o }))
    .sort((a, b) => b.price - a.price || a.createdAt - b.createdAt);
  const asks = sourcePool.asks
    .map((o) => ({ ...o }))
    .sort((a, b) => a.price - b.price || a.createdAt - b.createdAt);
  const recentTrades = [...sourcePool.recentTrades];
  const history = sourcePool.history.map((h) => ({ ...h }));
  const wallet = { ...state.wallet };
  let inventory = state.inventory.map((i) => ({ ...i }));

  // Pre-flight checks
  if (input.side === "SELL") {
    const invItem = inventory.find(
      (i) => i.sku === input.sku && i.tier === input.tier
    );
    const availableCards = invItem?.available ?? 0;
    if (availableCards < quantity) {
      return {
        ok: false,
        error: `電子卡冊中 ${input.sku}（${input.tier} 級）可用張數不足（現有 ${availableCards} 張，欲賣出 ${quantity} 張）`,
      };
    }
    if (input.type === "MARKET" && bids.length === 0) {
      return { ok: false, error: "目前買方五檔無掛單，無法執行市價賣出" };
    }
  } else {
    if (input.type === "MARKET" && asks.length === 0) {
      return { ok: false, error: "目前賣方五檔無掛單，無法執行市價買進" };
    }
  }

  // Dry-run matching for BUY balance validation before mutating wallet/inventory
  const oppositeBook = input.side === "BUY" ? asks : bids;
  let simRemaining = quantity;
  let simFilledGross = 0;

  for (const maker of oppositeBook) {
    if (simRemaining <= 0) break;
    if (maker.remainingQty <= 0) continue;
    const priceMatches =
      input.type === "MARKET" ||
      (input.side === "BUY"
        ? (limitPrice as number) >= maker.price
        : (limitPrice as number) <= maker.price);
    if (!priceMatches) break;

    const fillQty = Math.min(simRemaining, maker.remainingQty);
    simFilledGross += fillQty * maker.price;
    simRemaining -= fillQty;
  }

  // Fee-only balance validation for BOTH BUY & SELL (platform never transfers card purchase price)
  const simFilledFee = calculatePlatformFee(simFilledGross);
  const simRestingGross =
    input.type === "LIMIT" && simRemaining > 0
      ? simRemaining * (limitPrice as number)
      : 0;
  const simRestingFee = calculatePlatformFee(simRestingGross);
  const totalFeeRequired = simFilledFee + simRestingFee;

  if (wallet.available < totalFeeRequired) {
    return {
      ok: false,
      error: `可用餘額不足支付配對手續費！本次預估手續費 NT$ ${totalFeeRequired.toLocaleString("zh-TW")}，目前可用餘額 NT$ ${wallet.available.toLocaleString("zh-TW")}`,
    };
  }

  // Execute actual matching loop (Price-Time Priority)
  const now = Date.now();
  const orderId = `ORD-${now}-${Math.floor(Math.random() * 10000)}`;
  let remainingQty = quantity;
  let filledQty = 0;
  let filledGross = 0;
  let lastFillPrice = sourcePool.lastPrice;
  const newTrades: TradeRecord[] = [];

  for (let i = 0; i < oppositeBook.length && remainingQty > 0; i++) {
    const maker = oppositeBook[i];
    if (maker.remainingQty <= 0) continue;

    const canMatch =
      input.type === "MARKET" ||
      (input.side === "BUY"
        ? (limitPrice as number) >= maker.price
        : (limitPrice as number) <= maker.price);

    if (!canMatch) break;

    const fillQty = Math.min(remainingQty, maker.remainingQty);
    const execPrice = maker.price;
    const fillAmount = fillQty * execPrice;

    // Settle maker if maker is also the current user (FEE-ONLY)
    if (maker.isUser) {
      const makerFee = calculatePlatformFee(fillAmount);
      const prevFrozen = maker.frozenFunds ?? 0;
      const releaseRatio = fillQty / maker.remainingQty;
      const releasedFrozen = Math.round(prevFrozen * releaseRatio);
      maker.frozenFunds = Math.max(0, prevFrozen - releasedFrozen);
      wallet.frozen = Math.max(0, wallet.frozen - releasedFrozen);
      wallet.available = Math.max(0, wallet.available + releasedFrozen - makerFee);

      if (maker.side === "SELL") {
        inventory = upsertInventory(inventory, input.sku, input.tier, 0, -fillQty);
      } else {
        inventory = upsertInventory(
          inventory,
          input.sku,
          input.tier,
          fillQty,
          0,
          execPrice
        );
      }
    }

    maker.remainingQty -= fillQty;
    remainingQty -= fillQty;
    filledQty += fillQty;
    filledGross += fillAmount;
    lastFillPrice = execPrice;

    newTrades.push({
      id: `TRD-${now}-${i}-${Math.floor(Math.random() * 1000)}`,
      sku: input.sku,
      tier: input.tier,
      price: execPrice,
      quantity: fillQty,
      takerSide: input.side,
      timestamp: now + i,
      isUserInvolved: true,
    });
  }

  // Clean out fully filled maker orders
  const cleanedAsks = asks.filter((o) => o.remainingQty > 0);
  const cleanedBids = bids.filter((o) => o.remainingQty > 0);

  // Capture pre-trade average cost for SELL realized P&L calculation
  const preSellAvgCost =
    input.side === "SELL"
      ? (state.inventory.find((i) => i.sku === input.sku && i.tier === input.tier)
          ?.avgCost ?? 0)
      : 0;

  // Settle taker's filled portion
  const filledFee = calculatePlatformFee(filledGross);
  const avgFillPrice = filledQty > 0 ? Math.round(filledGross / filledQty) : 0;
  const nextTradeHistory: UserTradeHistoryItem[] = [...(state.tradeHistory ?? [])];

  if (filledQty > 0) {
    // Fee-only settlement: platform ONLY deducts matching fee from wallet
    wallet.available = Math.max(0, wallet.available - filledFee);

    if (input.side === "BUY") {
      inventory = upsertInventory(
        inventory,
        input.sku,
        input.tier,
        filledQty,
        0,
        avgFillPrice
      );
      nextTradeHistory.unshift({
        id: `HIST-${now}-${Math.floor(Math.random() * 1000)}`,
        sku: input.sku,
        tier: input.tier,
        side: "BUY",
        type: input.type,
        quantity: filledQty,
        avgPrice: avgFillPrice,
        grossAmount: filledGross,
        fee: filledFee,
        timestamp: now,
      });
    } else {
      const netProceeds = Math.max(0, filledGross - filledFee);
      const realizedPnl = netProceeds - preSellAvgCost * filledQty;
      inventory = upsertInventory(inventory, input.sku, input.tier, -filledQty, 0);
      nextTradeHistory.unshift({
        id: `HIST-${now}-${Math.floor(Math.random() * 1000)}`,
        sku: input.sku,
        tier: input.tier,
        side: "SELL",
        type: input.type,
        quantity: filledQty,
        avgPrice: avgFillPrice,
        grossAmount: filledGross,
        fee: filledFee,
        realizedPnl,
        timestamp: now,
      });
    }
  }

  // Rest remaining quantity in Order Book if LIMIT order (freeze ONLY estimated matching fee)
  let restingQty = 0;
  let frozenFunds = 0;

  if (remainingQty > 0 && input.type === "LIMIT") {
    restingQty = remainingQty;
    const restingPrice = limitPrice as number;
    const restGross = restingQty * restingPrice;
    frozenFunds = calculatePlatformFee(restGross);
    wallet.available = Math.max(0, wallet.available - frozenFunds);
    wallet.frozen += frozenFunds;

    if (input.side === "BUY") {
      cleanedBids.push({
        id: orderId,
        sku: input.sku,
        tier: input.tier,
        side: "BUY",
        type: "LIMIT",
        price: restingPrice,
        quantity,
        remainingQty: restingQty,
        createdAt: now,
        isUser: true,
        frozenFunds,
      });
      cleanedBids.sort((a, b) => b.price - a.price || a.createdAt - b.createdAt);
    } else {
      // Lock unsold cards in inventory
      inventory = upsertInventory(
        inventory,
        input.sku,
        input.tier,
        -restingQty,
        restingQty
      );

      cleanedAsks.push({
        id: orderId,
        sku: input.sku,
        tier: input.tier,
        side: "SELL",
        type: "LIMIT",
        price: restingPrice,
        quantity,
        remainingQty: restingQty,
        createdAt: now,
        isUser: true,
        frozenFunds,
      });
      cleanedAsks.sort((a, b) => a.price - b.price || a.createdAt - b.createdAt);
    }
  }

  // Update market stats & daily history if any fill occurred
  let nextVolume24h = sourcePool.volume24h;
  if (filledQty > 0) {
    nextVolume24h += filledQty;
    if (history.length > 0) {
      const today = history[history.length - 1];
      const totalDayVol = today.volume + filledQty;
      today.avgPrice = Math.round(
        (today.avgPrice * today.volume + filledGross) / totalDayVol
      );
      today.high = Math.max(today.high, lastFillPrice);
      today.low = Math.min(today.low, lastFillPrice);
      today.volume = totalDayVol;
    }
  }

  const nextPool: TierPool = {
    ...sourcePool,
    lastPrice: filledQty > 0 ? lastFillPrice : sourcePool.lastPrice,
    volume24h: nextVolume24h,
    bids: cleanedBids,
    asks: cleanedAsks,
    recentTrades: [...newTrades.reverse(), ...recentTrades].slice(0, 40),
    history,
  };

  const nextState: ExchangeState = {
    ...state,
    wallet,
    inventory,
    tradeHistory: nextTradeHistory.slice(0, 100),
    cards: {
      ...state.cards,
      [input.sku]: {
        ...card,
        pools: {
          ...card.pools,
          [input.tier]: nextPool,
        },
      },
    },
  };

  return {
    ok: true,
    nextState,
    summary: {
      orderId,
      sku: input.sku,
      tier: input.tier,
      side: input.side,
      type: input.type,
      requestedQty: quantity,
      filledQty,
      restingQty,
      avgFillPrice,
      filledGross,
      filledFee,
      frozenFunds,
    },
  };
}

/**
 * 撤銷使用者尚未成交的限價委託，並退還凍結資金或鎖定卡片
 */
export function cancelUserOrder(
  state: ExchangeState,
  orderId: string
): { ok: true; nextState: ExchangeState; cancelledOrder: BookOrder } | { ok: false; error: string } {
  const wallet = { ...state.wallet };
  let inventory = state.inventory.map((i) => ({ ...i }));
  let foundOrder: BookOrder | null = null;
  let targetSku = "";
  let targetTier: ConditionTier = "S";

  for (const card of Object.values(state.cards)) {
    for (const tier of ["S", "A"] as ConditionTier[]) {
      const pool = card.pools[tier];
      const inBid = pool.bids.find((o) => o.id === orderId && o.isUser);
      if (inBid) {
        foundOrder = inBid;
        targetSku = card.sku;
        targetTier = tier;
        break;
      }
      const inAsk = pool.asks.find((o) => o.id === orderId && o.isUser);
      if (inAsk) {
        foundOrder = inAsk;
        targetSku = card.sku;
        targetTier = tier;
        break;
      }
    }
    if (foundOrder) break;
  }

  if (!foundOrder) {
    return { ok: false, error: "找不到該筆委託單或已全數成交" };
  }

  const targetCard = state.cards[targetSku];
  const targetPool = targetCard.pools[targetTier];

  const nextBids =
    foundOrder.side === "BUY"
      ? targetPool.bids.filter((o) => o.id !== orderId)
      : targetPool.bids;
  const nextAsks =
    foundOrder.side === "SELL"
      ? targetPool.asks.filter((o) => o.id !== orderId)
      : targetPool.asks;

  const refund = foundOrder.frozenFunds ?? 0;
  if (refund > 0) {
    wallet.frozen = Math.max(0, wallet.frozen - refund);
    wallet.available += refund;
  }

  if (foundOrder.side === "SELL") {
    inventory = upsertInventory(
      inventory,
      targetSku,
      targetTier,
      foundOrder.remainingQty,
      -foundOrder.remainingQty
    );
  }

  const nextState: ExchangeState = {
    ...state,
    wallet,
    inventory,
    cards: {
      ...state.cards,
      [targetSku]: {
        ...targetCard,
        pools: {
          ...targetCard.pools,
          [targetTier]: {
            ...targetPool,
            bids: nextBids,
            asks: nextAsks,
          },
        },
      },
    },
  };

  return { ok: true, nextState, cancelledOrder: foundOrder };
}

/**
 * 即時盤中活躍模擬（Market Maker Bot）：
 * 隨機挑選 1 張小卡模擬自然買賣波動與流動性補充，並檢查是否觸發使用者的到價提醒。
 */
export function simulateMarketTick(state: ExchangeState): {
  nextState: ExchangeState;
  triggeredAlerts: PriceAlert[];
} {
  const skus = Object.keys(state.cards);
  if (skus.length === 0) return { nextState: state, triggeredAlerts: [] };

  const pickedSku = skus[Math.floor(Math.random() * skus.length)];
  const pickedTier: ConditionTier = Math.random() > 0.35 ? "S" : "A";
  const card = state.cards[pickedSku];
  const pool = card.pools[pickedTier];

  const tick = pool.lastPrice >= 1500 ? 50 : pool.lastPrice >= 500 ? 10 : 5;
  const direction = Math.random() > 0.48 ? 1 : -1;
  const minFloor = Math.max(tick * 4, Math.round(pool.prevClose24h * 0.85));
  const maxCeil = Math.round(pool.prevClose24h * 1.18);
  const nextPrice = Math.min(
    maxCeil,
    Math.max(minFloor, pool.lastPrice + direction * tick)
  );
  const tradeQty = 1 + Math.floor(Math.random() * 2);
  const now = Date.now();

  // Gently adjust non-user market-maker quotes around nextPrice
  const userBids = pool.bids.filter((o) => o.isUser);
  const userAsks = pool.asks.filter((o) => o.isUser);

  const mkBids: BookOrder[] = [];
  const mkAsks: BookOrder[] = [];
  for (let level = 1; level <= 5; level++) {
    const bidPrice = Math.max(tick, nextPrice - level * tick);
    const askPrice = nextPrice + level * tick;
    mkBids.push({
      id: `MK-BOT-B-${pickedSku}-${pickedTier}-${level}`,
      sku: pickedSku,
      tier: pickedTier,
      side: "BUY",
      type: "LIMIT",
      price: bidPrice,
      quantity: 2 + ((level + Math.floor(now / 1000)) % 6),
      remainingQty: 2 + ((level + Math.floor(now / 1000)) % 6),
      createdAt: now - level * 1000,
      isUser: false,
    });
    mkAsks.push({
      id: `MK-BOT-A-${pickedSku}-${pickedTier}-${level}`,
      sku: pickedSku,
      tier: pickedTier,
      side: "SELL",
      type: "LIMIT",
      price: askPrice,
      quantity: 2 + ((level * 2 + Math.floor(now / 1000)) % 6),
      remainingQty: 2 + ((level * 2 + Math.floor(now / 1000)) % 6),
      createdAt: now - level * 1000,
      isUser: false,
    });
  }

  const nextBids = [...userBids, ...mkBids].sort(
    (a, b) => b.price - a.price || a.createdAt - b.createdAt
  );
  const nextAsks = [...userAsks, ...mkAsks].sort(
    (a, b) => a.price - b.price || a.createdAt - b.createdAt
  );

  const botTrade: TradeRecord = {
    id: `TRD-BOT-${now}-${Math.floor(Math.random() * 1000)}`,
    sku: pickedSku,
    tier: pickedTier,
    price: nextPrice,
    quantity: tradeQty,
    takerSide: direction > 0 ? "BUY" : "SELL",
    timestamp: now,
    isUserInvolved: false,
  };

  const nextHistory = pool.history.map((h) => ({ ...h }));
  if (nextHistory.length > 0) {
    const today = nextHistory[nextHistory.length - 1];
    today.avgPrice = nextPrice;
    today.high = Math.max(today.high, nextPrice);
    today.low = Math.min(today.low, nextPrice);
    today.volume += tradeQty;
  }

  // Check price alerts
  const triggeredAlerts: PriceAlert[] = [];
  const nextAlerts = (state.priceAlerts ?? []).map((alert) => {
    if (alert.triggered) return alert;
    if (alert.sku !== pickedSku || alert.tier !== pickedTier) return alert;
    const hit =
      (alert.condition === "BELOW" && nextPrice <= alert.targetPrice) ||
      (alert.condition === "ABOVE" && nextPrice >= alert.targetPrice);
    if (hit) {
      const updated = { ...alert, triggered: true };
      triggeredAlerts.push(updated);
      return updated;
    }
    return alert;
  });

  const nextState: ExchangeState = {
    ...state,
    priceAlerts: nextAlerts,
    cards: {
      ...state.cards,
      [pickedSku]: {
        ...card,
        pools: {
          ...card.pools,
          [pickedTier]: {
            ...pool,
            lastPrice: nextPrice,
            volume24h: pool.volume24h + tradeQty,
            bids: nextBids,
            asks: nextAsks,
            recentTrades: [botTrade, ...pool.recentTrades].slice(0, 40),
            history: nextHistory,
          },
        },
      },
    },
  };

  return { nextState, triggeredAlerts };
}

