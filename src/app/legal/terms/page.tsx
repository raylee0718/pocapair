import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function TermsOfServicePage() {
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
            服務條款（Terms of Service）
          </h1>
          <p className="mt-1 text-xs text-[#8a92a4]">
            最後更新日期：2026 年 12 月 · 使用 PocaPair 即表示您同意以下條款
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            一、平台定位與免責聲明
          </h2>
          <p>
            PocaPair 為 K-pop 小卡雙向撮合資訊平台，僅提供買賣雙方掛單、配對推薦與配對後站內私訊服務。本平台<strong>不經手任何商品貨款，亦不保證買賣雙方線下交易履行</strong>；所有商品品質、付款、寄送及售後糾紛均由買賣雙方自行協商處理。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            二、配對服務費與儲值凍結規則
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>掛單不收費</strong>；於買賣雙方確認配對成立並解鎖私訊時，平台將向買賣雙方各收取成交參考金額之{" "}
              <strong>1.5%</strong> 作為<strong>配對服務費</strong>（每方最低 NT$ 10；未滿 NT$ 667 之交易雙方合計為 NT$ 20）。
            </li>
            <li>
              使用者掛單前須確認帳戶（實付儲值餘額＋贈送體驗金）足以支付該筆配對服務費；掛單時系統將先行<strong>凍結</strong>對應金額，並優先折抵贈送體驗金。
            </li>
            <li>
              若使用者主動撤單、掛單到期自動下架或配對取消，系統將立即<strong>解除凍結</strong>並退回原帳戶，不收取任何費用。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            三、配對確認與掛單有效期限
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              配對須經買賣<strong>雙方皆完成確認</strong>方始成立；任一方於{" "}
              <strong>24 小時</strong>內未確認或拒絕，該筆配對將自動取消，且雙方均不收取配對服務費。
            </li>
            <li>
              每筆售卡單與徵卡單之有效期限為 <strong>14 天</strong>，到期前 2 天系統將通知提醒，使用者可一鍵續掛延長 14 天；逾期未續掛將自動下架並解除凍結。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            四、禁止預先交換聯絡方式與照片規範
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              配對成立前，禁止於任何文字欄位（包含暱稱、掛單說明、特色名稱、通路文字、問答區）或上傳之照片中留下任何外部聯絡方式（如 LINE、IG、Threads、FB、網址、電話號碼等）。
            </li>
            <li>
              違規經檢舉或系統查核屬實者，本平台得逕行下架違規內容、照片或對帳號予以停權處分。
            </li>
            <li>
              配對成立並扣除配對服務費後，雙方將開放站內私訊聯繫，並自行透過{" "}
              <strong>7-11 賣貨便</strong>完成商品付款與寄送，亦可於私訊頁填報賣貨便訂單編號留存履約進度。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            五、品相分級、實拍要求與賣貨便取貨率驗證
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              本平台卡片品相分為 <strong>S 級（無損）</strong> 與{" "}
              <strong>A 級（微瑕）</strong>；賣方上架售卡時須附上實拍正面與背面照片，以供買方辨識確認。
            </li>
            <li>
              使用者可申請「7-11 賣貨便取貨率驗證」，上傳取貨率截圖經管理員人工審核，取貨率達{" "}
              <strong>90% 以上</strong>者將核發驗證徽章，顯示於個人頁與掛單旁。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            六、實付儲值金與贈送體驗金規則
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>實付儲值餘額</strong>：會員就帳戶內尚未凍結、且屬自行實付儲值之可用餘額，得向本平台申請退還至本人名下之台灣銀行帳戶。退款作業時間為申請後 <strong>7 至 14 個工作天</strong>，跨行轉帳手續費（NT$ 15）由申請人負擔並自退款金額中扣除。
            </li>
            <li>
              <strong>活動折抵金</strong>：若會員參與平台行銷活動或專案補償獲得之站內折抵金，僅限折抵站內配對服務費，<strong>不得申請提領、轉讓或折換現金</strong>；扣款時系統將優先折抵。
            </li>
            <li>
              <strong>免註冊體驗帳號</strong>：展示測試期間提供之免註冊臨時體驗帳號，其內附之體驗折抵金僅供站內折抵配對服務費使用，不得提領、轉讓或折現；正式對外營運後將恢復為正式註冊制。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            七、配對服務費退還與跑單申訴規則
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              本平台收取之費用為<strong>配對服務費</strong>（而非代收貨款手續費）。配對經買賣雙方確認成立、扣款並開放站內私訊後，即視為平台資訊媒合服務已履行完畢，<strong>原則上不予退還</strong>。
            </li>
            <li>
              <strong>可核對之跑單專案補償</strong>：若雙方已於站內私訊回報 7-11 賣貨便訂單編號，而交易對象發生無故棄單、未依約出貨或逾期未取貨等情事，受害方得於配對成立後{" "}
              <strong>14 天內</strong>於私訊頁提交異常申訴（附賣貨便訂單編號與異常說明）；經管理員核對屬實者，平台將專案退還受害方該筆配對服務費至<strong>站內體驗金</strong>，並對違規方記點、撤銷賣貨便認證徽章或停權處分。
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#242936]">
            八、準據法與管轄法院
          </h2>
          <p>
            本條款之解釋與適用，以及因使用本平台所生之任何爭議，均以
            <strong>中華民國（台灣）法律</strong>為準據法，並同意以
            <strong>臺灣臺北地方法院</strong>為第一審管轄法院。
          </p>
        </section>

        <section className="space-y-2 border-t border-[#f0ecf6] pt-4">
          <h2 className="text-sm font-bold text-[#242936]">
            九、營運主體與聯絡資訊（測試階段）
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-xs text-[#646c7d]">
            <li>
              <strong>營運主體</strong>：PocaPair 專案開發團隊（目前為展示與測試版本，尚未對外正式商業收費）
            </li>
            <li>
              <strong>測試用聯絡信箱</strong>：pocapair.test@gmail.com
            </li>
            <li>
              <strong>服務地區</strong>：台灣（中華民國）
            </li>
          </ul>
        </section>
      </article>
    </div>
  );
}
