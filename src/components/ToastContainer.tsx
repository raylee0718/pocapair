"use client";

import { useTrading } from "@/store/TradingContext";
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";

export function ToastContainer() {
  const { toasts, dismissToast } = useTrading();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5">
      {toasts.map((toast) => {
        const styles = {
          success: {
            border: "border-[#b7ccf0] bg-white/95",
            icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-[#4e73b8]" />,
          },
          info: {
            border: "border-[#e6e1ee] bg-white/95",
            icon: <Info className="h-5 w-5 shrink-0 text-[#7d9cd4]" />,
          },
          warning: {
            border: "border-[#f4b8cc] bg-white/95",
            icon: <AlertTriangle className="h-5 w-5 shrink-0 text-[#cf5e85]" />,
          },
          error: {
            border: "border-[#f2a6be] bg-[#fff8fa]/95",
            icon: <XCircle className="h-5 w-5 shrink-0 text-[#cf5e85]" />,
          },
        }[toast.type];

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-lg backdrop-blur-md ${styles.border}`}
          >
            {styles.icon}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[#242936]">
                {toast.title}
              </div>
              {toast.description && (
                <div className="mt-0.5 text-xs leading-relaxed text-[#687082]">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-[#8c94a6] hover:bg-[#f4f2f8] hover:text-[#242936]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
