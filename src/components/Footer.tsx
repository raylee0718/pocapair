import Link from "next/link";

export function Footer() {
  return (
    <footer className="mb-16 border-t border-[#ebe6f2]/80 bg-white/50 py-4 text-[11px] text-[#9ca3b5] md:mb-0">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <span className="font-mono text-[10px]">
          Copyright © 2026 PocaPair. All Rights Reserved.
        </span>
        <div className="flex items-center gap-3">
          <Link
            href="/legal/privacy"
            className="transition-colors hover:text-[#525969]"
          >
            隱私權政策
          </Link>
          <span className="text-[#dcd7e6]">·</span>
          <Link
            href="/legal/terms"
            className="transition-colors hover:text-[#525969]"
          >
            服務條款
          </Link>
          <span className="text-[#dcd7e6]">·</span>
          <Link
            href="/legal/copyright"
            className="transition-colors hover:text-[#525969]"
          >
            著作權聲明
          </Link>
        </div>
      </div>
    </footer>
  );
}
