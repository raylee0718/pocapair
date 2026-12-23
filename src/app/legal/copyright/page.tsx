import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function CopyrightPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-[#7a8294] hover:text-[#242936]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        返回小卡市集
      </Link>

      <article className="space-y-6 rounded-2xl border border-[#ebe6f2] bg-white p-6 text-sm leading-relaxed text-[#4b5263] shadow-xs sm:p-8">
        <header className="border-b border-[#f0ecf6] pb-4">
          <h1 className="text-xl font-bold text-[#242936]">
            著作權與智慧財產權聲明（Copyright Notice）
          </h1>
          <p className="mt-1 font-mono text-xs text-[#8a92a4]">
            Copyright © 2026 PocaPair. All Rights Reserved.
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">一、本平台原創內容保護</h2>
          <p>
            PocaPair 網站內所包含之介面設計、視覺排版、文字說明、Logo 標誌、系統架構與程式碼等原創內容，均受中華民國《著作權法》及相關智慧財產權法規保護。未經本平台事前書面授權，禁止任何形式之重製、改作、散布、公開傳輸、轉載或商業使用。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">二、第三方藝人、團體與商標權尊重</h2>
          <p>
            本平台為獨立開發之收藏品配對測試平台，與任何韓國演藝經紀公司、唱片發行商、偶像團體或藝人本人皆無官方隸屬、代理或合作關係。網站中為商品分類所提及之團體名稱、成員名稱與專輯名稱，其商標與相關權利均歸原權利人所有。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">三、使用者上傳圖片與內容責任</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>使用者上架小卡時所上傳之實拍照片與文字敘述，應確保為自行拍攝或已取得合法授權，不得盜用他人照片或侵害第三方智慧財產權。</li>
            <li>若權利人發現本平台有疑似侵權之用戶上傳內容，請透過下方測試聯絡信箱通知管理員，經查證後將立即下架移除。</li>
          </ul>
        </section>

        <section className="space-y-1 border-t border-[#f0ecf6] pt-4 text-xs text-[#646c7d]">
          <p>
            <strong>權利通知與聯絡窗口（測試階段）</strong>：PocaPair 專案開發團隊 ·{" "}
            <span className="font-mono">pocapair.test@gmail.com</span> · 台灣
          </p>
        </section>
      </article>
    </div>
  );
}
