import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Sans_TC } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/store/AuthContext";
import { TradingProvider } from "@/store/TradingContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ToastContainer } from "@/components/ToastContainer";
import { AuthModal } from "@/components/AuthModal";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const notoSansTC = Noto_Sans_TC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-tc",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PocaPair — K-pop 小卡收藏與即時配對平台",
  description:
    "玫瑰石英粉與寧靜藍配色的 K-pop 小卡即時配對平台：透明報價、S/A 卡況分池與 1.5% 低手續費撮合。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${inter.variable} ${jetbrainsMono.variable} ${notoSansTC.variable}`}
    >
      <body
        className="min-h-screen text-[#242936] antialiased selection:bg-[#f7cac9]/60 selection:text-[#242936]"
        style={{
          fontFamily:
            "var(--font-inter), var(--font-noto-tc), -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <AuthProvider>
          <TradingProvider>
            <div className="flex min-h-screen flex-col">
              <Navbar />
              <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-10 sm:px-6">
                {children}
              </main>
              <Footer />
            </div>
            <AuthModal />
            <ToastContainer />
          </TradingProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
