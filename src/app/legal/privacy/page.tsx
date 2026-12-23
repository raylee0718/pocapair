import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicyPage() {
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
            隱私權政策（Privacy Policy）
          </h1>
          <p className="mt-1 text-xs text-[#8a92a4]">
            最後更新日期：2026 年 12 月 · 依據中華民國《個人資料保護法》第 8 條制定
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">一、資料蒐集目的</h2>
          <p>
            PocaPair（以下簡稱「本平台」）為提供 K-pop 小卡收藏展示、即時出價配對、電子卡冊管理、商品問答留言及通知中心等服務，於您註冊或使用本平台功能時蒐集必要之個人資料。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">二、蒐集之個人資料類別</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>會員帳號資料</strong>：電子郵件信箱（Email）、顯示暱稱，以及經單向加鹽雜湊（bcrypt）加密保護之密碼（本平台與管理員均無法查閱明文密碼）。
            </li>
            <li>
              <strong>平台互動與交易資料</strong>：您主動上架之小卡資訊與實拍圖片、掛單與配對成交紀錄、自選清單、到價提醒及公開留言內容。
            </li>
            <li>
              <strong>驗證與爭議審核資料</strong>：您主動上傳之 7-11 賣貨便取貨率截圖、配對後回報之賣貨便訂單編號與異常申訴紀錄。
            </li>
            <li>
              <strong>技術與 Cookies 資料</strong>：為維持登入狀態（Session Token）及本地介面偏好所使用之必要瀏覽器儲存（Cookies / LocalStorage）。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            三、利用期間、地區、對象及方式
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>利用期間</strong>：自您註冊成為本平台會員之日起，至您主動要求刪除帳號或本平台停止營運之日止。
            </li>
            <li>
              <strong>利用地區</strong>：本平台營運地區（台灣）及雲端資料庫／部署服務供應商（Supabase、Vercel）所在地。
            </li>
            <li>
              <strong>利用對象與方式</strong>：僅供本平台系統運作與資料庫權限控管（Row Level Security）使用，絕不將您的 Email 或私密資料出售、出租或任意揭露予第三方。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            四、您的個人資料權利（個資法第 3 條）
          </h2>
          <p>
            您得隨時就本平台所保有之個人資料，行使以下權利：查詢或請求閱覽、請求製給複製本、請求補充或更正、請求停止蒐集／處理／利用，以及請求刪除帳號與相關資料。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">五、政策修訂與聯絡窗口（測試階段）</h2>
          <p>
            本平台得因應法規變更或服務調整修訂本隱私權政策，修訂後內容將公告於本頁面。如欲行使個資查詢、更正或刪除帳號等權利，請聯繫測試用窗口：
            <strong>PocaPair 專案開發團隊</strong>（聯絡信箱：
            <span className="font-mono">pocapair.test@gmail.com</span>，地區：台灣）。
          </p>
        </section>
      </article>
    </div>
  );
}
