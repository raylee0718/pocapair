"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  CheckCircle2,
  X,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { formatTWD } from "@/lib/fees";

interface WalletModalProps {
  initialMode?: "deposit" | "withdraw";
  onClose: () => void;
}

interface BoundBankAccount {
  bankName: string;
  accountNumber: string;
  holderName: string;
}

const BANK_OPTIONS = [
  "中國信託商業銀行 (822)",
  "國泰世華商業銀行 (013)",
  "台新國際商業銀行 (812)",
  "玉山商業銀行 (808)",
  "台北富邦商業銀行 (012)",
  "中華郵政 (700)",
  "臺灣銀行 (004)",
  "永豐商業銀行 (807)",
  "LINE Bank 連線銀行 (824)",
];

const BOUND_BANK_KEY = "pocapair_bound_bank_v1";

function maskAccount(acc: string): string {
  const digits = acc.replace(/\D/g, "");
  if (digits.length <= 5) return digits;
  return `****-${digits.slice(-5)}`;
}

export function WalletModal({
  initialMode = "deposit",
  onClose,
}: WalletModalProps) {
  const { user, openAuthModal } = useAuth();
  const { state, depositFunds, withdrawFunds } = useTrading();
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;
  const [mode, setMode] = useState<"deposit" | "withdraw">(initialMode);
  const [amount, setAmount] = useState<string>("100");
  const [boundBank, setBoundBank] = useState<BoundBankAccount | null>(null);
  const [editingBank, setEditingBank] = useState(false);

  // Bank binding form state
  const [bankName, setBankName] = useState(BANK_OPTIONS[0]);
  const [accountNumber, setAccountNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [bankError, setBankError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(BOUND_BANK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BoundBankAccount;
        if (parsed?.bankName && parsed?.accountNumber) {
          setBoundBank(parsed);
          setBankName(parsed.bankName);
          setAccountNumber(parsed.accountNumber);
          setHolderName(parsed.holderName);
          return;
        }
      }
      setEditingBank(true);
    } catch {
      setEditingBank(true);
    }
  }, []);

  const handleSaveBank = (e: React.FormEvent) => {
    e.preventDefault();
    setBankError(null);
    const digits = accountNumber.replace(/\D/g, "");
    if (digits.length < 5 || digits.length > 16) {
      setBankError("請輸入 5～16 碼有效銀行帳號（測試可輸入任意 5 碼以上數字）");
      return;
    }
    if (holderName.trim().length < 2) {
      setBankError("請輸入戶名（至少 2 字）");
      return;
    }
    const next: BoundBankAccount = {
      bankName,
      accountNumber: digits,
      holderName: holderName.trim(),
    };
    setBoundBank(next);
    setEditingBank(false);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(BOUND_BANK_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  };

  const handleUnbindBank = () => {
    setBoundBank(null);
    setAccountNumber("");
    setHolderName("");
    setEditingBank(true);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(BOUND_BANK_KEY);
      } catch {
        // ignore
      }
    }
  };

  const parsedAmount = Math.max(0, Math.round(Number(amount) || 0));
  const overBalance =
    mode === "withdraw" && parsedAmount > state.wallet.available;
  const underMin = parsedAmount < 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boundBank || underMin || overBalance) return;
    const bankLabel = `${boundBank.bankName} ${maskAccount(
      boundBank.accountNumber
    )}`;
    if (mode === "deposit") {
      await depositFunds(parsedAmount, bankLabel);
      onClose();
    } else {
      const ok = await withdrawFunds(parsedAmount, bankLabel);
      if (ok) onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e6e1ee] bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f0ecf6] pb-3">
          <h3 className="text-sm font-bold text-[#242936]">
            綁定銀行 · 小額儲值與提領
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step 1: Bound Bank Account Section (Bind once, reusable, unbindable) */}
        <div className="mt-3.5 rounded-xl border border-[#ebe6f2] bg-[#faf9fc] p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-[#242936]">
              <Building2 className="h-3.5 w-3.5 text-[#7d9cd4]" />
              步驟 1｜綁定銀行帳戶（僅需綁定一次）
            </span>
            {boundBank && !editingBank && (
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditingBank(true)}
                  className="font-medium text-[#4e73b8] hover:underline"
                >
                  更換
                </button>
                <button
                  type="button"
                  onClick={handleUnbindBank}
                  className="font-medium text-[#8a92a4] hover:text-[#cf5e85]"
                >
                  解除綁定
                </button>
              </div>
            )}
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-[#7a8294]">
            完成一次綁定後，日後小額儲值與提領退款皆沿用此帳戶，無須每筆重填；綁定用途為確保儲值與退款同為本人帳戶。
          </p>

          {boundBank && !editingBank ? (
            <div className="mt-2 flex items-center justify-between rounded-lg bg-white px-3 py-2">
              <div>
                <div className="font-semibold text-[#242936]">
                  {boundBank.bankName}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#7a8294]">
                  {maskAccount(boundBank.accountNumber)} · {boundBank.holderName}
                </div>
              </div>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4e73b8]" />
            </div>
          ) : (
            <form onSubmit={handleSaveBank} className="mt-2.5 space-y-2.5">
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full rounded-lg border border-[#e2dde9] bg-white px-2.5 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6]"
              >
                {BANK_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) =>
                    setAccountNumber(e.target.value.replace(/[^0-9-]/g, ""))
                  }
                  placeholder="銀行帳號（5～16碼）"
                  className="w-full rounded-lg border border-[#e2dde9] bg-white px-2.5 py-1.5 font-mono text-xs text-[#242936] outline-none focus:border-[#8fa8d6]"
                />
                <input
                  type="text"
                  required
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  placeholder="戶名（如王小明）"
                  className="w-full rounded-lg border border-[#e2dde9] bg-white px-2.5 py-1.5 text-xs text-[#242936] outline-none focus:border-[#8fa8d6]"
                />
              </div>
              {bankError && (
                <p className="text-[11px] text-[#cf5e85]">{bankError}</p>
              )}
              <div className="flex items-center justify-end gap-2">
                {boundBank && (
                  <button
                    type="button"
                    onClick={() => setEditingBank(false)}
                    className="rounded-lg px-2.5 py-1 text-[11px] text-[#7a8294] hover:bg-white"
                  >
                    取消
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-[#7d9cd4] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95"
                >
                  確認綁定銀行
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Step 2: Deposit / Withdraw Switch */}
        <div className="mt-4">
          <div className="mb-1.5 text-[11px] font-semibold text-[#525969]">
            步驟 2｜選擇小額儲值或提領退款
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f3f1f7] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("deposit")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-colors ${
              mode === "deposit"
                ? "bg-white text-[#242936] shadow-xs"
                : "text-[#7a8294]"
            }`}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            小額儲值
          </button>
          <button
            type="button"
            onClick={() => setMode("withdraw")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-colors ${
              mode === "withdraw"
                ? "bg-white text-[#242936] shadow-xs"
                : "text-[#7a8294]"
            }`}
          >
            <ArrowUpFromLine className="h-3.5 w-3.5" />
            提領至銀行
          </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          <div className="space-y-1 rounded-xl border border-[#f0ecf6] bg-[#faf9fc] px-3 py-2">
            <div className="flex items-center justify-between text-[#7a8294]">
              <span>可用儲值餘額（可提領）</span>
              <span className="font-mono font-bold text-[#242936] tabular-nums">
                {formatTWD(state.wallet.available)}
              </span>
            </div>
            {(state.wallet.bonus ?? 0) > 0 && (
              <div className="flex items-center justify-between text-[#cf5e85]">
                <span>活動／體驗折抵金（僅折抵服務費・不可提領）</span>
                <span className="font-mono font-bold tabular-nums">
                  {formatTWD(state.wallet.bonus ?? 0)}
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[#7a8294]">
              <span>
                {mode === "deposit"
                  ? "儲值金額 (最低 $100)"
                  : "提領金額 (最低 $100)"}
              </span>
            </div>
            {/* 小額儲值快捷鍵：100 / 200 / 500 / 1000 / 5000 */}
            <div className="mb-2 flex flex-wrap gap-1.5">
              {[100, 200, 500, 1000, 5000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(val))}
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    Number(amount) === val
                      ? "bg-[#fcebf1] text-[#cf5e85] ring-1 ring-[#f2b3c8]"
                      : "bg-[#f4f2f8] text-[#525969] hover:bg-[#e8e3f2]"
                  }`}
                >
                  +${val.toLocaleString()}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={100}
              step={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2.5 text-right font-mono text-sm font-bold text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
            />
          </div>

          {!boundBank && (
            <p className="text-[11px] text-[#cf5e85]">
              請先於上方完成綁定銀行帳戶，即可進行小額儲值或提領
            </p>
          )}
          {overBalance && (
            <p className="text-[11px] text-[#cf5e85]">
              提領金額不可超過目前可用餘額
            </p>
          )}

          <div className="space-y-1 rounded-xl bg-[#faf9fc] px-3 py-2.5 text-[11px] leading-relaxed text-[#646c7d]">
            <p>
              • 配對服務費：買賣雙方<strong>各付成交金額 1.5%（每方最低 NT$ 10）</strong>，配對成立才正式扣款。
            </p>
            <p>
              • 提領作業：未使用之實付儲值餘額可提領至綁定台灣銀行帳戶，審核與匯款約需 <strong>7～14 個工作天</strong>（跨行匯費 NT$ 15）。
            </p>
            <Link
              href="/guide"
              onClick={onClose}
              className="inline-block font-semibold text-[#4e73b8] underline"
            >
              查看完整使用說明、交易保障與退款規則 →
            </Link>
          </div>

          {isLocalGuest || user?.isAnonymous ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                openAuthModal("register");
              }}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-xs font-bold text-white"
            >
              {user?.isAnonymous
                ? "體驗帳號已配發 NT$ 500 折抵金可直接掛單・正式儲值提領請註冊帳號"
                : "唯讀試玩模式無法儲值提領・點此註冊正式帳號"}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!boundBank || editingBank || underMin || overBalance}
              className="w-full rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {mode === "deposit"
                ? `從綁定銀行儲值 ${formatTWD(parsedAmount)}`
                : `申請提領 ${formatTWD(parsedAmount)}`}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
