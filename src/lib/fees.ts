export const FEE_RATE = 0.015; // 1.5% (買賣雙方各收 1.5%)
export const MIN_FEE_TWD = 10; // NT$ 10 minimum
export const SHIPPING_FEE_711_TWD = 38; // 7-11 賣貨便運費 NT$ 38

/**
 * 計算平台撮合手續費：配對成功買賣雙方各收 1.5%，最低 NT$ 10（金額為 0 時為 0）
 */
export function calculatePlatformFee(grossAmount: number): number {
  if (grossAmount <= 0) return 0;
  return Math.max(MIN_FEE_TWD, Math.round(grossAmount * FEE_RATE));
}

export function formatTWD(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString("zh-TW")}`;
}

export function formatPrice(price: number): string {
  return Math.round(price).toLocaleString("zh-TW");
}

export function calculateChangePercent(lastPrice: number, prevClose: number): number {
  if (prevClose <= 0) return 0;
  return ((lastPrice - prevClose) / prevClose) * 100;
}
