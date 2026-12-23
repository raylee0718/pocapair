/**
 * 聯絡方式過濾設定檔（集中管理，方便日後增修）
 * 適用欄位：暱稱、掛單說明、小卡特色名稱、參考圖說明、通路「其他」文字、公開問答留言
 */

export const CONTACT_BLOCK_MESSAGE =
  "請勿填寫聯絡方式，配對成立後即可私訊";

export interface ContactRule {
  id: string;
  label: string;
  pattern: RegExp;
}

export const CONTACT_FILTER_RULES: ContactRule[] = [
  {
    id: "at_symbol",
    label: "@ 符號或帳號標記",
    pattern: /@|＠/,
  },
  {
    id: "url",
    label: "網址連結",
    pattern:
      /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|tw|cc|io|me|ly|gl|gg|app|site|shop|store|link|be)\b)/i,
  },
  {
    id: "line",
    label: "LINE / 賴",
    pattern: /(?:\bline\b|line\s*id|加\s*line|賴\s*id|加賴|私賴|給賴)/i,
  },
  {
    id: "instagram_threads",
    label: "IG / Instagram / 脆 / Threads",
    pattern:
      /(?:\big\b|instagram|insta\b|threads|小盒子|私\s*ig|加\s*ig|脆帳號|私脆|看脆)/i,
  },
  {
    id: "facebook",
    label: "FB / 臉書 / Messenger",
    pattern: /(?:\bfb\b|facebook|臉書|messenger|私訊臉書)/i,
  },
  {
    id: "taiwan_mobile",
    label: "手機號碼（09 開頭 10 碼含符號變形）",
    // Matches 09 followed by 8 digits with optional spaces/dashes/dots/slashes/underscores between digits
    pattern: /0[\s\-._/()]*9(?:[\s\-._/()]*\d){8}/,
  },
];

/**
 * 檢查單一文字欄位是否包含疑似聯絡方式
 * 若違規回傳統一提示訊息，否則回傳 null
 */
export function validateNoContactInfo(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  for (const rule of CONTACT_FILTER_RULES) {
    if (rule.pattern.test(trimmed)) {
      return CONTACT_BLOCK_MESSAGE;
    }
  }
  return null;
}

/**
 * 批次檢查多個欄位，回傳第一個違規提示訊息或 null
 */
export function validateFieldsNoContactInfo(
  fields: Record<string, string | null | undefined>
): string | null {
  for (const val of Object.values(fields)) {
    const err = validateNoContactInfo(val);
    if (err) return err;
  }
  return null;
}
