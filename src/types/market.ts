export type ConditionTier = "S" | "A";

export type OrderSide = "BUY" | "SELL";

export type OrderType = "LIMIT" | "MARKET";

export type ChannelEdition = "專輯卡" | "Withmuu" | "Apple Music" | "簽售卡";

export type OrderStatus = "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED";

export interface BookOrder {
  id: string;
  sku: string;
  tier: ConditionTier;
  side: OrderSide;
  type: OrderType;
  price: number; // TWD
  quantity: number;
  remainingQty: number;
  createdAt: number; // epoch ms (for time priority)
  isUser: boolean;
  /** For user BUY limit orders: exact TWD frozen for the remaining unfilled qty + fee */
  frozenFunds?: number;
}

export interface OrderBookLevel {
  price: number;
  quantity: number;
  orderCount: number;
  hasUserOrder: boolean;
}

export interface TradeRecord {
  id: string;
  sku: string;
  tier: ConditionTier;
  price: number;
  quantity: number;
  takerSide: OrderSide;
  timestamp: number;
  isUserInvolved: boolean;
}

export interface DailyPricePoint {
  date: string; // e.g. "11/15"
  isoDate: string; // e.g. "2026-11-15"
  avgPrice: number;
  high: number;
  low: number;
  volume: number;
}

export interface TierPool {
  tier: ConditionTier;
  lastPrice: number;
  prevClose24h: number;
  volume24h: number;
  bids: BookOrder[]; // sorted price DESC, createdAt ASC
  asks: BookOrder[]; // sorted price ASC, createdAt ASC
  recentTrades: TradeRecord[]; // newest first
  history: DailyPricePoint[]; // 30 days chronological
}

export interface PhotocardPalette {
  bgFrom: string;
  bgVia: string;
  bgTo: string;
  accent: string;
  badge: string;
}

export interface CardComment {
  id: string;
  sku: string;
  userId?: string | null;
  isMine?: boolean;
  nickname: string;
  content: string;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  type: "trade" | "order" | "alert" | "comment" | "system";
  title: string;
  description?: string;
  href?: string;
  read: boolean;
  createdAt: number;
}

export interface Photocard {
  sku: string; // internal unique ID
  name: string;
  group: string;
  member: string;
  album: string;
  channel: ChannelEdition;
  releaseYear: string;
  rarityLabel: string;
  description?: string | null;
  shippingMethod?: string | null;
  isOwner?: boolean;
  imageUrl?: string | null;
  /** Up to 3 photos: [正面, 背面, 對光] */
  images?: string[];
  palette: PhotocardPalette;
  pools: Record<ConditionTier, TierPool>;
}

export interface InventoryItem {
  sku: string;
  tier: ConditionTier;
  available: number;
  locked: number; // locked in open SELL orders
  avgCost: number; // weighted average purchase cost (TWD)
}

export interface ShipmentRecord {
  id: string;
  sku: string;
  tier: ConditionTier;
  quantity: number;
  storeName: string;
  recipientName: string;
  phone: string;
  shippingFee: number;
  createdAt: number;
  status: "待出貨" | "已寄出";
}

export interface UserTradeHistoryItem {
  id: string;
  sku: string;
  tier: ConditionTier;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  avgPrice: number;
  grossAmount: number;
  fee: number;
  /** Realized P&L (TWD) for SELL fills */
  realizedPnl?: number;
  timestamp: number;
}

export interface PriceAlert {
  id: string;
  sku: string;
  tier: ConditionTier;
  condition: "ABOVE" | "BELOW";
  targetPrice: number;
  triggered: boolean;
  createdAt: number;
}

export interface WalletState {
  available: number;
  bonus?: number;
  frozen: number;
}

export interface ExchangeState {
  cards: Record<string, Photocard>;
  wallet: WalletState;
  inventory: InventoryItem[];
  shipments: ShipmentRecord[];
  watchlist: string[]; // Category IDs
  priceAlerts: PriceAlert[];
  tradeHistory: UserTradeHistoryItem[];
  comments: Record<string, CardComment[]>; // keyed by sku or category_id
  activeListingCount?: number;
}

export interface ToastMessage {
  id: string;
  type: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
}

// ===== 新版分類撮合架構（需求一～八） =====

export type ListingChannelOption =
  | "專輯卡"
  | "Withmuu"
  | "Apple Music"
  | "簽售卡"
  | "其他";

export type ListingConditionTier = "S" | "A" | "S_OR_A";

export interface AlbumEvent {
  id: string;
  groupName: string;
  title: string;
  releaseYear?: string | null;
  isActive: boolean;
}

export interface CardCategory {
  id: string;
  groupName: string;
  memberName: string;
  albumEventId: string;
  albumTitle: string;
  lastMatchPrice: number | null;
  matchCount: number;
  sellCount?: number;
  buyCount?: number;
  lowestSellPrice?: number | null;
  highestBuyPrice?: number | null;
  coverImageUrl?: string | null;
  hasConditionS?: boolean;
  hasConditionA?: boolean;
}

export interface ListingExtraPhoto {
  url: string;
  tag: "BACK" | "CORNERS" | "GLARE" | "OTHER";
  createdAt: string;
}

export interface MarketListing {
  id: string;
  categoryId: string;
  groupName: string;
  memberName: string;
  albumEventId: string;
  albumTitle: string;
  userAlias: string;
  isMine: boolean;
  side: OrderSide;
  albumVersion?: string | null;
  channel?: ListingChannelOption | null;
  channelOther?: string | null;
  featureName?: string | null;
  conditionTier: ListingConditionTier;
  price: number;
  quantity: number;
  remainingQty: number;
  frontImageUrl?: string | null;
  backImageUrl?: string | null;
  extraImages: ListingExtraPhoto[];
  referenceImageUrl?: string | null;
  description?: string | null;
  frozenFeeTwd: number;
  status: "ACTIVE" | "MATCHED" | "CANCELLED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  userMyshipVerified: boolean;
  userMyshipPickupRate?: number | null;
  userMatchCount?: number;
  hasPendingProposal?: boolean;
  isDemo?: boolean;
}

export interface FeeLedgerItem {
  id: string;
  listingId?: string | null;
  kind: "FREEZE" | "UNFREEZE" | "DEDUCT";
  amountTwd: number;
  note: string;
  createdAt: string;
}
