"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Package,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { formatTWD } from "@/lib/fees";

export interface MatchedRecordView {
  id: string;
  categoryId: string;
  groupName: string;
  memberName: string;
  albumTitle: string;
  myRole: "BUY" | "SELL";
  partnerNickname: string;
  price: number;
  quantity: number;
  conditionTier: "S" | "A";
  cardPhotoUrl?: string | null;
  myFee: number;
  createdAt: string;
}

interface ChatMsg {
  id: string;
  senderId: string;
  senderNickname: string;
  content: string;
  createdAt: string;
}

const QUICK_PHRASES = [
  "請問 7-11 賣貨便下單連結是？",
  "我已開好 7-11 賣貨便賣場：",
  "已下單完成，再麻煩幫我包卡寄出！",
  "已寄出，再麻煩留意簡訊取貨～",
];

function renderSafeLinks(text: string) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    /^https?:\/\//i.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-0.5 break-all underline underline-offset-2 hover:opacity-80"
      >
        {part}
        <ExternalLink className="inline h-3 w-3 shrink-0" />
      </a>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export function MatchChatModal({
  match,
  onClose,
}: {
  match: MatchedRecordView;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [fulfillment, setFulfillment] = useState<string>("PENDING_SHIP");
  const [orderCode, setOrderCode] = useState("");
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase
      .from("matched_records")
      .select("fulfillment_status, myship_order_code")
      .eq("id", match.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setFulfillment((data.fulfillment_status as string) || "PENDING_SHIP");
          setOrderCode((data.myship_order_code as string) || "");
        }
      });
  }, [match.id]);

  const handleUpdateFulfillment = async (nextStatus: string) => {
    if (!supabase) return;
    setError(null);
    setStatusMsg(null);
    const { data, error: err } = await supabase.rpc(
      "update_match_fulfillment_rpc",
      {
        p_match_id: match.id,
        p_status: nextStatus,
        p_order_code: orderCode.trim() || null,
        p_dispute_reason:
          nextStatus === "DISPUTED" ? disputeReason.trim() || null : null,
      }
    );
    if (err || !data?.ok) {
      if (err) console.error("[PocaPair update_match_fulfillment_rpc]", err);
      setError(data?.error ?? "狀態更新失敗，請稍後再試");
      return;
    }
    setFulfillment(nextStatus);
    setDisputeOpen(false);
    setStatusMsg(
      nextStatus === "DISPUTED"
        ? "已送出異常／跑單申訴（含賣貨便訂單編號），管理員將於後台審查。"
        : "賣貨便履約進度已更新並留存紀錄。"
    );
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    supabase
      .from("match_messages")
      .select("id, sender_id, sender_nickname, content, created_at")
      .eq("match_id", match.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (!active || !data) return;
        setMessages(
          data.map((r) => ({
            id: r.id as string,
            senderId: r.sender_id as string,
            senderNickname: r.sender_nickname as string,
            content: r.content as string,
            createdAt: r.created_at as string,
          }))
        );
      });

    const channel = supabase
      .channel(`match-chat-${match.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "match_messages",
          filter: `match_id=eq.${match.id}`,
        },
        (payload) => {
          const r = payload.new as Record<string, unknown>;
          const msg: ChatMsg = {
            id: r.id as string,
            senderId: r.sender_id as string,
            senderNickname: r.sender_nickname as string,
            content: r.content as string,
            createdAt: r.created_at as string,
          };
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase?.removeChannel(channel);
    };
  }, [match.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !user || !supabase || sending) return;
    setSending(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from("match_messages")
        .insert({
          match_id: match.id,
          sender_id: user.id,
          sender_nickname: user.nickname,
          content,
        })
        .select("id, sender_id, sender_nickname, content, created_at")
        .single();
      if (err) {
        setError(err.message || "傳送失敗");
        return;
      }
      if (data) {
        const inserted: ChatMsg = {
          id: data.id as string,
          senderId: data.sender_id as string,
          senderNickname: data.sender_nickname as string,
          content: data.content as string,
          createdAt: data.created_at as string,
        };
        setMessages((prev) =>
          prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
        );
      }
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 p-4 backdrop-blur-xs">
      <div className="flex h-[82vh] max-h-[620px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#e6e1ee] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#f0ecf6] bg-gradient-to-r from-[#fdf5f8] to-[#f4f7fd] px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <MessageCircle className="h-4 w-4 shrink-0 text-[#cf5e85]" />
              <h2 className="truncate text-sm font-bold text-[#242936]">
                與 {match.partnerNickname} 私訊
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#646c7d]">
              {match.groupName} {match.memberName} · {match.albumTitle}（
              {match.conditionTier} 級）· {formatTWD(match.price)} ×{" "}
              {match.quantity} 張
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8c94a6] hover:bg-white/80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 border-b border-[#f2eff7] bg-[#faf9fc] px-4 py-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 text-[#525969]">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Package className="h-3.5 w-3.5 text-[#4e73b8]" />
              賣貨便進度：
              <strong className="text-[#242936]">
                {fulfillment === "PENDING_SHIP" && "待開賣場／下單"}
                {fulfillment === "ORDERED" && "買家已下單"}
                {fulfillment === "SHIPPED" && "賣家已出貨"}
                {fulfillment === "COMPLETED" && "已完成取貨"}
                {fulfillment === "DISPUTED" && "異常申訴審查中"}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setDisputeOpen((v) => !v)}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#cf5e85] hover:underline"
            >
              <AlertTriangle className="h-3 w-3" />
              異常／跑單申訴
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="填寫 7-11 賣貨便訂單編號（留存核對用）"
              className="min-w-[160px] flex-1 rounded-lg border border-[#e2dde9] bg-white px-2 py-1 font-mono text-[11px] text-[#242936] outline-none focus:border-[#8fa8d6]"
            />
            {(
              [
                ["ORDERED", "已下單"],
                ["SHIPPED", "已出貨"],
                ["COMPLETED", "已完成"],
              ] as const
            ).map(([st, lbl]) => (
              <button
                key={st}
                type="button"
                onClick={() => handleUpdateFulfillment(st)}
                className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  fulfillment === st
                    ? "bg-[#4e73b8] text-white"
                    : "border border-[#e2dde9] bg-white text-[#525969] hover:border-[#8fa8d6]"
                }`}
              >
                {fulfillment === st && <CheckCircle2 className="h-2.5 w-2.5" />}
                {lbl}
              </button>
            ))}
          </div>

          {disputeOpen && (
            <div className="space-y-1.5 rounded-xl border border-[#f2d5e0] bg-[#fdf4f7] p-2.5">
              <div className="font-semibold text-[#cf5e85]">
                提交跑單／異常申訴（須先於上方填寫賣貨便訂單編號）
              </div>
              <input
                type="text"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="簡述異常狀況（例：對方超過期限未取貨／未出貨）"
                className="w-full rounded-lg border border-[#e8c8d4] bg-white px-2.5 py-1.5 text-[11px]"
              />
              <button
                type="button"
                onClick={() => handleUpdateFulfillment("DISPUTED")}
                className="rounded-lg bg-[#cf5e85] px-3 py-1 text-[11px] font-bold text-white"
              >
                送出申訴給管理員審查
              </button>
            </div>
          )}

          {statusMsg && (
            <div className="text-[11px] font-medium text-[#4e73b8]">
              {statusMsg}
            </div>
          )}

          <div className="flex items-start gap-1.5 rounded-lg border border-[#e8e3f0] bg-white px-2.5 py-1.5 text-[10px] leading-relaxed text-[#646c7d]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4e73b8]" />
            <span>
              請優先使用 <strong>7-11 賣貨便貨到付款</strong> 並於上方留存訂單編號，切勿私下先匯款或跳轉不明連結，以保障 14 天跑單申訴權益。
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8a92a4]">
              開始與 {match.partnerNickname} 討論 7-11 賣貨便付款與寄送吧！
            </div>
          ) : (
            messages.map((m) => {
              const isMe = user?.id === m.senderId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                >
                  <div className="mb-1 px-1 text-[10px] text-[#9ca3b5]">
                    {isMe ? "我" : m.senderNickname}
                  </div>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap ${
                      isMe
                        ? "rounded-tr-sm bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] text-white"
                        : "rounded-tl-sm border border-[#ebe6f2] bg-[#faf9fc] text-[#242936]"
                    }`}
                  >
                    {renderSafeLinks(m.content)}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-[#f2eff7] bg-[#faf9fc] px-3.5 py-2">
          {QUICK_PHRASES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDraft((prev) => (prev ? `${prev} ${p}` : p))}
              className="rounded-full border border-[#e6e1ee] bg-white px-2.5 py-1 text-[11px] text-[#525969] hover:border-[#cf5e85]/40 hover:text-[#cf5e85]"
            >
              {p}
            </button>
          ))}
        </div>

        {error && (
          <div className="bg-[#fdf2f6] px-4 py-1.5 text-[11px] text-[#cf5e85]">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-[#ece7f2] bg-white px-3.5 py-3"
        >
          <input
            type="text"
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="輸入訊息或貼上 7-11 賣貨便連結..."
            className="flex-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3 py-2 text-xs text-[#242936] outline-none focus:border-[#8fa8d6] focus:bg-white"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
