"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Briefcase,
  CheckCheck,
  ChevronDown,
  LayoutGrid,
  LogOut,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { LOCAL_GUEST_USER_ID, useAuth } from "@/store/AuthContext";
import { useTrading } from "@/store/TradingContext";
import { formatTWD } from "@/lib/fees";
import { CreateListingModal } from "@/components/market/CreateListingModal";

export function Navbar() {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();
  const {
    state,
    isHydrated,
    realtimeStatus,
    toggleLiveMarket,
    activeListingCount,
    notifications,
    unreadNotificationCount,
    dismissNotification,
    markAllNotificationsRead,
    clearNotifications,
    resetDemoData,
  } = useTrading();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isMarketActive =
    pathname === "/" ||
    pathname.startsWith("/trade") ||
    pathname.startsWith("/category");
  const isPortfolioActive = pathname.startsWith("/portfolio");
  const isGuideActive = pathname.startsWith("/guide");
  const isLocalGuest = user?.id === LOCAL_GUEST_USER_ID;
  const availBalance = state.wallet.available ?? 0;
  const bonusBalance = state.wallet.bonus ?? 0;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#ebe6f2] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-[1280px] items-center justify-between px-4 sm:px-6">
          {/* Left: Rose & Serenity Wordmark + Nav */}
          <div className="flex items-center gap-7">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-7 w-5 items-center justify-center rounded-[5px] bg-gradient-to-b from-[#f4b6c9] to-[#8ea9d8] text-[10px] font-black text-white shadow-xs">
                P
              </span>
              <span className="text-[15px] font-bold tracking-tight text-[#242936]">
                PocaPair
              </span>
            </Link>

            <nav className="hidden shrink-0 items-center gap-5 text-sm md:flex">
              <Link
                href="/"
                className={`whitespace-nowrap transition-colors ${
                  isMarketActive
                    ? "font-semibold text-[#242936]"
                    : "text-[#7a8294] hover:text-[#242936]"
                }`}
              >
                小卡市集
              </Link>
              <Link
                href="/portfolio"
                className={`flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isPortfolioActive
                    ? "font-semibold text-[#242936]"
                    : "text-[#7a8294] hover:text-[#242936]"
                }`}
              >
                <span>我的卡冊</span>
                {activeListingCount > 0 && (
                  <span className="rounded-full bg-[#fce7f0] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#cf5e85]">
                    {activeListingCount}
                  </span>
                )}
              </Link>
              <Link
                href="/guide"
                className={`whitespace-nowrap transition-colors ${
                  isGuideActive
                    ? "font-semibold text-[#242936]"
                    : "text-[#7a8294] hover:text-[#242936]"
                }`}
              >
                使用說明
              </Link>
            </nav>
          </div>

          {/* Right: Create Card + Live Status + Auth */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal("login");
                  return;
                }
                if (isLocalGuest) {
                  openAuthModal("register");
                  return;
                }
                setCreateOpen(true);
              }}
              className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-[#e895b2] to-[#83a1d4] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90 md:flex"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>上架小卡</span>
            </button>

            {!user ? (
              <span
                title="目前為未登入訪客瀏覽模式"
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#ebe6f2] bg-[#faf9fc] px-2.5 py-1 text-[11px] font-medium text-[#7a8294] lg:flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#b8bfd0]" />
                訪客瀏覽
              </span>
            ) : isLocalGuest ? (
              <span
                title="唯讀試玩模式（註冊正式帳號即可掛單配對）"
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#f2d5e0] bg-[#fdf5f8] px-2.5 py-1 text-[11px] font-medium text-[#cf5e85] lg:flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#e58aa8]" />
                唯讀試玩
              </span>
            ) : (
              <button
                type="button"
                onClick={toggleLiveMarket}
                title="點擊重新同步雲端盤面"
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e6e1ee] bg-white px-2.5 py-1 text-[11px] font-medium text-[#687082] transition-colors hover:border-[#cfd6e8] lg:flex"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    realtimeStatus === "online"
                      ? "bg-[#7d9cd4]"
                      : "animate-pulse bg-[#a5bce4]"
                  }`}
                />
                {realtimeStatus === "online" ? "多人連線中" : "同步盤面中"}
              </button>
            )}

            {/* Notification Center Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setMenuOpen(false);
                }}
                title="通知中心"
                className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#e6e1ee] bg-white text-[#687082] transition-colors hover:border-[#cfd6e8] hover:text-[#242936]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e58aa8] px-1 font-mono text-[9px] font-bold text-white">
                    {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#e6e1ee] bg-white p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-[#f0ecf6] pb-2">
                    <span className="text-xs font-bold text-[#242936]">
                      通知中心（{notifications.length}）
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="inline-flex items-center gap-0.5 text-[#4e73b8] hover:underline"
                      >
                        <CheckCheck className="h-3 w-3" />
                        全部已讀
                      </button>
                      <button
                        type="button"
                        onClick={clearNotifications}
                        className="inline-flex items-center gap-0.5 text-[#8a92a4] hover:text-[#cf5e85]"
                      >
                        <Trash2 className="h-3 w-3" />
                        清空
                      </button>
                    </div>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#9ca3b5]">
                      目前沒有新通知
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
                      {notifications.map((n) => {
                        const content = (
                          <div
                            className={`group flex items-start justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors ${
                              n.read
                                ? "bg-[#faf9fc] text-[#646c7d] hover:bg-[#f2eff8]"
                                : "bg-[#fdf3f7] text-[#242936] hover:bg-[#fae8f0]"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                    n.read ? "bg-[#cfd4e0]" : "bg-[#e58aa8]"
                                  }`}
                                />
                                <span
                                  className={`truncate ${
                                    n.read ? "font-medium" : "font-semibold"
                                  }`}
                                >
                                  {n.title}
                                </span>
                              </div>
                              {n.description && (
                                <p className="mt-0.5 text-[11px] leading-snug text-[#7a8294]">
                                  {n.description}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label="關閉此通知"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                dismissNotification(n.id);
                              }}
                              className="mt-0.5 rounded-md p-0.5 text-[#9ca3b5] hover:bg-white/80 hover:text-[#cf5e85]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );

                        return n.href ? (
                          <Link
                            key={n.id}
                            href={n.href}
                            onClick={() => {
                              dismissNotification(n.id);
                              setNotifOpen(false);
                            }}
                            className="block"
                          >
                            {content}
                          </Link>
                        ) : (
                          <div
                            key={n.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => dismissNotification(n.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                dismissNotification(n.id);
                              }
                            }}
                            className="cursor-pointer"
                          >
                            {content}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {!user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-[#525969] hover:text-[#242936]"
                >
                  登入
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal("register")}
                  className="rounded-full border border-[#dcd7e6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#242936] hover:bg-[#f7f5fa]"
                >
                  註冊
                </button>
              </div>
            ) : (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-[#e6e1ee] bg-white py-1 pr-2.5 pl-1.5 transition-colors hover:border-[#d4cde0]"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#f4b8cc] to-[#8ea9d8] text-xs font-bold text-white">
                    {user.nickname.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="hidden text-left leading-tight sm:block">
                    <div className="text-xs font-semibold text-[#242936]">
                      {user.nickname}
                    </div>
                    {isLocalGuest ? (
                      <div className="text-[10px] font-semibold text-[#cf5e85]">
                        唯讀試玩
                      </div>
                    ) : !isHydrated ? (
                      <div
                        aria-label="載入餘額中"
                        className="mt-0.5 h-3 w-20 animate-pulse rounded bg-[#ebe6f2]"
                      />
                    ) : (
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#7a8294] tabular-nums">
                        <span>儲值 {formatTWD(availBalance)}</span>
                        {bonusBalance > 0 && (
                          <span className="text-[#cf5e85]">
                            · 折抵 {formatTWD(bonusBalance)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#8c94a6]" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#e6e1ee] bg-white p-1.5 shadow-xl">
                    <div className="border-b border-[#f0ecf6] px-2.5 py-2">
                      <div className="text-xs font-semibold text-[#242936]">
                        {user.nickname}
                      </div>
                      <div className="truncate text-[11px] text-[#8c94a6]">
                        {isLocalGuest
                          ? "唯讀試玩模式（僅供瀏覽）"
                          : user.isAnonymous
                            ? "免註冊體驗帳號（互動模式）"
                            : user.email}
                      </div>
                      {!isLocalGuest && (
                        <div className="mt-1.5 space-y-0.5">
                          {!isHydrated ? (
                            <div className="h-3.5 w-28 animate-pulse rounded bg-[#ebe6f2]" />
                          ) : (
                            <>
                              <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[#4e73b8] tabular-nums">
                                <span>可用儲值</span>
                                <span>{formatTWD(availBalance)}</span>
                              </div>
                              {bonusBalance > 0 && (
                                <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[#cf5e85] tabular-nums">
                                  <span>折抵金（不可提領）</span>
                                  <span>{formatTWD(bonusBalance)}</span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="py-1">
                      <Link
                        href="/portfolio"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#4b5263] hover:bg-[#f6f4fa]"
                      >
                        <Briefcase className="h-3.5 w-3.5 text-[#8c94a6]" />
                        我的電子卡冊
                      </Link>
                      {!isLocalGuest && (
                        <Link
                          href="/settings"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#4b5263] hover:bg-[#f6f4fa]"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#8c94a6]" />
                          帳號設定
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          resetDemoData();
                          setMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#4b5263] hover:bg-[#f6f4fa]"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-[#8c94a6]" />
                        重新同步盤面
                      </button>
                    </div>

                    <div className="border-t border-[#f0ecf6] pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#cf5e85] hover:bg-[#fdf2f6]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        登出
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#ebe6f2] bg-white/95 backdrop-blur-md md:hidden">
        <div className="grid h-15 grid-cols-3 items-center px-2">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              isMarketActive ? "text-[#cf5e85]" : "text-[#8a92a4]"
            }`}
          >
            <LayoutGrid className="h-5 w-5" />
            <span>小卡市集</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                openAuthModal("login");
                return;
              }
              if (isLocalGuest) {
                openAuthModal("register");
                return;
              }
              setCreateOpen(true);
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#4e73b8]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-[#e895b2] to-[#83a1d4] text-white shadow-sm">
              <Plus className="h-4.5 w-4.5" />
            </span>
          </button>

          <Link
            href="/portfolio"
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              isPortfolioActive ? "text-[#4e73b8]" : "text-[#8a92a4]"
            }`}
          >
            <div className="relative">
              <Briefcase className="h-5 w-5" />
              {activeListingCount > 0 && (
                <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e58aa8] px-1 font-mono text-[9px] font-bold text-white">
                  {activeListingCount}
                </span>
              )}
            </div>
            <span>我的卡冊</span>
          </Link>
        </div>
      </nav>

      {createOpen && <CreateListingModal onClose={() => setCreateOpen(false)} />}
    </>
  );
}
