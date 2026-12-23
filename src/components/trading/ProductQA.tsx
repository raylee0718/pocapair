"use client";

import { useState } from "react";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { validateNoContactInfo } from "@/lib/contactFilter";

interface ProductQAProps {
  sku: string;
}

const QUICK_QUESTIONS = [
  "請問對光有明顯廠損或壓痕嗎？",
  "請問出貨會附硬卡套嗎？",
  "請問多久內可以寄出？",
];

function formatCommentTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

export function ProductQA({ sku }: ProductQAProps) {
  const { user, openAuthModal } = useAuth();
  const { state, addCardComment, deleteCardComment } = useTrading();
  const [content, setContent] = useState("");
  const [contactError, setContactError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const comments = (state.comments ?? {})[sku] ?? [];
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;

  const submitMessage = async (rawText: string) => {
    setContactError(null);
    if (!user) {
      openAuthModal("login");
      return;
    }
    if (isLocalGuest) {
      setContactError("唯讀試玩模式無法發表公開留言，請先免費註冊正式帳號。");
      return;
    }
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const err = validateNoContactInfo(trimmed);
    if (err) {
      setContactError(err);
      return;
    }
    setSubmitting(true);
    try {
      const ok = await addCardComment(sku, trimmed);
      if (ok) setContent("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage(content);
  };

  const handleQuickQuestion = async (q: string) => {
    if (submitting) return;
    setContent(q);
    await submitMessage(q);
  };

  return (
    <div className="rounded-2xl border border-[#ebe6f2] bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-[#7d9cd4]" />
          <h3 className="text-sm font-bold text-[#242936]">
            商品問答與對光詢問（{comments.length}）
          </h3>
        </div>
        <span className="text-[11px] text-[#8a92a4]">公開留言 · 即時同步</span>
      </div>

      {/* Quick Question Chips (one-click submit for logged-in users) */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={submitting}
            onClick={() => handleQuickQuestion(q)}
            className="rounded-full border border-[#e6e1ee] bg-[#faf9fc] px-2.5 py-1 text-[11px] text-[#687082] transition-colors hover:border-[#cfd6e8] hover:text-[#242936] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Comment Input */}
      <form onSubmit={handleSubmit} className="mb-4 flex gap-2">
        <input
          type="text"
          maxLength={300}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={
            user
              ? "詢問卡況、對光或運送細節..."
              : "登入後即可留言詢問卡況或對光..."
          }
          className="flex-1 rounded-xl border border-[#e2dde9] bg-[#faf9fc] px-3.5 py-2 text-xs text-[#242936] placeholder-[#9ca3b5] outline-none focus:border-[#8fa8d6] focus:bg-white"
        />
        <button
          type="submit"
          disabled={submitting || (Boolean(user) && !content.trim())}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-opacity hover:opacity-95 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{user ? "送出" : "登入留言"}</span>
        </button>
      </form>
      {contactError && (
        <p className="mb-3 rounded-xl bg-[#fdf2f6] px-3 py-2 text-xs text-[#cf5e85]">
          {contactError}
        </p>
      )}

      {/* Comments List */}
      {comments.length === 0 ? (
        <div className="rounded-xl bg-[#faf9fc] py-6 text-center text-xs text-[#9ca3b5]">
          目前還沒有留言，成為第一個詢問對光或卡況的收藏家吧！
        </div>
      ) : (
        <div className="max-h-[260px] space-y-2.5 overflow-y-auto pr-1">
          {comments.map((cmt) => {
            const isOwner = Boolean(
              cmt.isMine || (user && cmt.userId === user.id)
            );
            return (
              <div
                key={cmt.id}
                className="rounded-xl border border-[#f0ecf6] bg-[#faf9fc] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#f4b8cc] to-[#8ea9d8] text-[10px] font-bold text-white">
                      {cmt.nickname.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="font-semibold text-[#242936]">
                      {cmt.nickname}
                    </span>
                    <span className="font-mono text-[10px] text-[#9ca3b5]">
                      {formatCommentTime(cmt.createdAt)}
                    </span>
                  </div>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => deleteCardComment(sku, cmt.id)}
                      className="text-[#9ca3b5] hover:text-[#cf5e85]"
                      title="刪除留言"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1.5 pl-7 leading-relaxed text-[#4b5263]">
                  {cmt.content}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
