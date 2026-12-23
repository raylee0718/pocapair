"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, MessageCircle, Send, ShieldCheck, X } from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { Photocard, UserTradeHistoryItem } from "@/types/market";
import { formatTWD } from "@/lib/fees";

interface ChatMessage {
  id: string;
  senderId: string;
  senderNickname: string;
  content: string;
  createdAt: number;
}

interface TradeChatModalProps {
  trade: UserTradeHistoryItem;
  card?: Photocard;
  onClose: () => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const QUICK_PHRASES = [
  "請問賣貨便下單連結是？",
  "我已開好 7-11 賣貨便賣場：",
  "可以私下面交嗎？地點在：",
  "已下單完成，再麻煩幫我包卡寄出！",
];

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

function renderTextWithSafeLinks(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 break-all underline underline-offset-2 hover:opacity-80"
        >
          {part}
          <ExternalLink className="inline h-3 w-3 shrink-0" />
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function TradeChatModal({ trade, card, onClose }: TradeChatModalProps) {
  const { user } = useAuth();
  const { notifyChatEvent } = useTrading();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const useSupabaseChat = useMemo(
    () =>
      Boolean(
        isSupabaseConfigured &&
          supabase &&
          user &&
          user.id !== LOCAL_GUEST_USER_ID &&
          UUID_REGEX.test(trade.id)
      ),
    [user, trade.id]
  );

  const localStorageKey = `pocapair_trade_chat_v1_${trade.id}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    async function loadMessages() {
      if (useSupabaseChat && supabase) {
        const { data, error: fetchErr } = await supabase
          .from("trade_messages")
          .select("id, sender_id, sender_nickname, content, created_at")
          .eq("trade_id", trade.id)
          .order("created_at", { ascending: true });

        if (!active) return;
        if (fetchErr) {
          setError("無法載入私訊紀錄，請稍後再試");
        } else {
          setMessages(
            (data ?? []).map((row) => ({
              id: row.id as string,
              senderId: row.sender_id as string,
              senderNickname: row.sender_nickname as string,
              content: row.content as string,
              createdAt: new Date(row.created_at as string).getTime(),
            }))
          );
        }
        setLoading(false);
        return;
      }

      // Local guest / simulated trade chat
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(localStorageKey);
          if (raw) {
            setMessages(JSON.parse(raw) as ChatMessage[]);
          } else {
            setMessages([]);
          }
        } catch {
          setMessages([]);
        }
      }
      setLoading(false);
    }

    loadMessages();

    if (!useSupabaseChat || !supabase) {
      return () => {
        active = false;
      };
    }

    const channel = supabase
      .channel(`trade-chat-${trade.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "trade_messages",
          filter: `trade_id=eq.${trade.id}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const incoming: ChatMessage = {
            id: row.id as string,
            senderId: row.sender_id as string,
            senderNickname: row.sender_nickname as string,
            content: row.content as string,
            createdAt: new Date(row.created_at as string).getTime(),
          };
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase?.removeChannel(channel);
    };
  }, [useSupabaseChat, trade.id, localStorageKey]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !user || sending) return;

    setError(null);
    setSending(true);
    try {
      if (useSupabaseChat && supabase) {
        const { data, error: insertErr } = await supabase
          .from("trade_messages")
          .insert({
            trade_id: trade.id,
            sender_id: user.id,
            sender_nickname: user.nickname,
            content,
          })
          .select("id, sender_id, sender_nickname, content, created_at")
          .single();

        if (insertErr) {
          setError(insertErr.message || "訊息傳送失敗，請稍後再試");
          return;
        }
        if (data) {
          const inserted: ChatMessage = {
            id: data.id as string,
            senderId: data.sender_id as string,
            senderNickname: data.sender_nickname as string,
            content: data.content as string,
            createdAt: new Date(data.created_at as string).getTime(),
          };
          setMessages((prev) =>
            prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
          );
        }
      } else {
        const localMsg: ChatMessage = {
          id: `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: user.id,
          senderNickname: user.nickname,
          content,
          createdAt: Date.now(),
        };
        setMessages((prev) => {
          const next = [...prev, localMsg];
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(localStorageKey, JSON.stringify(next));
            } catch {
              // ignore
            }
          }
          return next;
        });
        notifyChatEvent(
          "已傳送配對私訊",
          content.slice(0, 80),
          `/trade/${trade.sku}?tier=${trade.tier}`
        );
      }
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  const title = card
    ? `${card.group} ${card.member} · ${card.name}`
    : trade.sku;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/40 p-4 backdrop-blur-xs">
      <div className="flex h-[82vh] max-h-[640px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#e6e1ee] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#f0ecf6] bg-gradient-to-r from-[#fdf5f8] to-[#f4f7fd] px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <MessageCircle className="h-4 w-4 shrink-0 text-[#cf5e85]" />
              <h2 className="truncate text-sm font-bold text-[#242936]">
                配對交易私訊
              </h2>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  trade.side === "BUY"
                    ? "bg-[#fcebf1] text-[#cf5e85]"
                    : "bg-[#ebf1fb] text-[#4e73b8]"
                }`}
              >
                {trade.side === "BUY" ? "你是買家" : "你是賣家"}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#646c7d]">
              {title}（{trade.tier} 級）· {formatTWD(trade.avgPrice)} ×{" "}
              {trade.quantity} 張
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-white/80 hover:text-[#242936]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Privacy Notice */}
        <div className="flex items-center gap-1.5 border-b border-[#f2eff7] bg-[#faf9fc] px-4 py-2 text-[11px] text-[#7a8294]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#4e73b8]" />
          <span>
            僅限此筆配對成功的買賣雙方可見，可討論面交、寄件方式或貼上賣貨便連結。
          </span>
        </div>

        {/* Messages Area */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-[#9ca3b5]">
              載入訊息中...
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-xs font-semibold text-[#525969]">
                恭喜配對成功！開始討論取貨與寄件細節吧
              </p>
              <p className="mt-1 text-[11px] text-[#8a92a4]">
                可點選下方快捷句，或直接貼上 7-11 賣貨便賣場連結（連結將自動可點擊）。
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = user?.id === msg.senderId;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                >
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[10px] text-[#9ca3b5]">
                    <span className="font-semibold text-[#646c7d]">
                      {isMe ? "我" : msg.senderNickname}
                    </span>
                    <span className="font-mono">{formatTime(msg.createdAt)}</span>
                  </div>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                      isMe
                        ? "rounded-tr-sm bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] text-white"
                        : "rounded-tl-sm border border-[#ebe6f2] bg-[#faf9fc] text-[#242936]"
                    }`}
                  >
                    {renderTextWithSafeLinks(msg.content)}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Quick-Reply Phrases */}
        <div className="flex flex-wrap gap-1.5 border-t border-[#f2eff7] bg-[#faf9fc] px-3.5 py-2">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => setDraft((prev) => (prev ? `${prev} ${phrase}` : phrase))}
              className="rounded-full border border-[#e6e1ee] bg-white px-2.5 py-1 text-[11px] text-[#525969] transition-colors hover:border-[#cf5e85]/40 hover:text-[#cf5e85]"
            >
              {phrase}
            </button>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="bg-[#fdf2f6] px-4 py-1.5 text-[11px] text-[#cf5e85]">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-[#ece7f2] bg-white px-3.5 py-3"
        >
          <input
            type="text"
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="輸入訊息或貼上賣貨便連結..."
            className="flex-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936] placeholder-[#a8afc0] outline-none focus:border-[#8fa8d6] focus:bg-white"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-40"
            aria-label="傳送訊息"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
