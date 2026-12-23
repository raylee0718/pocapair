import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  HelpCircle,
  MessageCircle,
  ShieldCheck,
  Wallet,
} from "lucide-react";

export default function GuideAndProtectionPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-[#7a8294] hover:text-[#242936]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        返回小卡分類市集
      </Link>

      <div className="rounded-2xl border border-[#ebe6f2] bg-white p-6 shadow-xs sm:p-8">
        <header className="border-b border-[#f0ecf6] pb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf2f6] px-3 py-1 text-[11px] font-bold text-[#cf5e85]">
            <HelpCircle className="h-3.5 w-3.5" />
            新手指南與交易保障
          </div>
          <h1 className="mt-2.5 text-xl font-bold text-[#242936]">
            PocaPair 使用說明、收費透明表與交易保障
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#7a8294]">
            PocaPair 為 K-pop 小卡雙向撮合資訊平台，採「掛單免費、雙方確認才扣配對服務費、配對後走 7-11 賣貨便」模式。
          </p>
        </header>

        <div className="mt-6 space-y-7 text-sm leading-relaxed text-[#4b5263]">
          {/* 1. How Matching Works */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#242936]">
              <CheckCircle2 className="h-4 w-4 text-[#4e73b8]" />
              一、如何掛單與配對？（5 步驟）
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-xs sm:text-sm">
              <li>
                <strong>登入或免註冊一鍵體驗</strong>：正式會員儲值配對服務費準備金（NT$ 100 起）即可掛單；展示階段亦開放「免註冊一鍵體驗」領取不可提領之體驗折抵金進行互動測試。
              </li>
              <li>
                <strong>依固定分類掛單（掛單不收費）</strong>：依序選擇「團體 → 成員（中文正名）→ 專輯／活動」建立售卡單（必傳正反面實拍）或徵卡單（選填參考圖）。系統僅暫時凍結預估配對服務費。
              </li>
              <li>
                <strong>防導外撮合</strong>：配對前一律以系統匿名代號顯示，禁止留任何聯絡方式。系統會自動推薦符合條件的掛單，或於價差 ±10% 內提醒一鍵改價；也可使用「立即購買」、「我有這張」、「還價」或固定選項請求補拍。
              </li>
              <li>
                <strong>雙方 24 小時內確認</strong>：買賣雙方都按下確認後配對才正式成立，並從凍結金額中扣除配對服務費。若任一方拒絕或逾時未確認，自動取消且<strong>完全不扣費</strong>。
              </li>
              <li>
                <strong>解鎖私訊走 7-11 賣貨便</strong>：配對成立後立即顯示對方真實暱稱並開放一對一私訊，雙方自行交換賣貨便連結並回報訂單編號完成收寄。
              </li>
            </ol>
          </section>

          {/* 2. Transparent Fee Examples */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#242936]">
              <Coins className="h-4 w-4 text-[#cf5e85]" />
              二、配對服務費怎麼算？（公開試算範例）
            </h2>
            <p className="text-xs sm:text-sm">
              平台收取的是<strong>「配對服務費」</strong>（不代收商品貨款），買賣雙方各付成交參考額之{" "}
              <strong>1.5%</strong>，每方最低 <strong>NT$ 10</strong>：
            </p>
            <div className="overflow-x-auto rounded-xl border border-[#ebe6f2]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#f0ecf6] bg-[#faf9fc] text-[#7a8294]">
                    <th className="px-4 py-2.5">參考成交額</th>
                    <th className="px-4 py-2.5">1.5% 原始試算</th>
                    <th className="px-4 py-2.5">買方支付</th>
                    <th className="px-4 py-2.5">賣方支付</th>
                    <th className="px-4 py-2.5">說明</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2eff7] font-mono">
                  <tr>
                    <td className="px-4 py-2.5 font-bold text-[#242936]">NT$ 450</td>
                    <td className="px-4 py-2.5 text-[#7a8294]">NT$ 6.75</td>
                    <td className="px-4 py-2.5 font-bold text-[#cf5e85]">NT$ 10</td>
                    <td className="px-4 py-2.5 font-bold text-[#4e73b8]">NT$ 10</td>
                    <td className="px-4 py-2.5 font-sans text-[#7a8294]">未滿 $10，套用最低每方 $10</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-bold text-[#242936]">NT$ 1,000</td>
                    <td className="px-4 py-2.5 text-[#7a8294]">NT$ 15.00</td>
                    <td className="px-4 py-2.5 font-bold text-[#cf5e85]">NT$ 15</td>
                    <td className="px-4 py-2.5 font-bold text-[#4e73b8]">NT$ 15</td>
                    <td className="px-4 py-2.5 font-sans text-[#7a8294]">依 1.5% 計算</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#7a8294]">
              ※ 掛單有效期為 14 天，撤單、到期下架或配對取消，凍結金額皆 100% 退還原帳戶。
            </p>
          </section>

          {/* 3. Wallet & Refund Rules */}
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#242936]">
              <Wallet className="h-4 w-4 text-[#4e73b8]" />
              三、儲值金用途與提領規則
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-xs sm:text-sm">
              <li>
                <strong>實付儲值餘額</strong>：用於支付配對服務費；尚未凍結之未使用實付餘額，隨時可申請提領退回本人名下台灣銀行帳戶（約 7～14 工作天，跨行匯費 NT$ 15 由申請人負擔）。
              </li>
              <li>
                <strong>活動／補償折抵金</strong>：僅限折抵站內配對服務費（扣費時優先折抵），不得提領或折現。
              </li>
            </ul>
          </section>

          {/* 4. Trade Protection & Dispute */}
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#242936]">
              <ShieldCheck className="h-4 w-4 text-[#cf5e85]" />
              四、交易保障、假卡與跑單爭議處理
            </h2>
            <div className="space-y-2 rounded-xl border border-[#f2d5e0] bg-[#fdf5f8] p-4 text-xs sm:text-sm">
              <p>
                <strong>1. 事前把關（賣貨便取貨率 ≥ 90% 驗證＋實拍補拍）</strong>：買家可優先選擇帶有「賣貨便 90%+」驗證徽章的交易對象，並於確認前使用固定按鈕要求補拍背面、四角與斜光照片。
              </p>
              <p>
                <strong>2. 事中留存（站內回報賣貨便單號）</strong>：配對成立後，請務必於站內私訊填寫「7-11 賣貨便訂單編號」並更新「已下單 → 已出貨 → 已完成」進度，作為雙方履約憑證。
              </p>
              <p>
                <strong>3. 事後申訴與專案補償</strong>：若對方無故跑單、未出貨、逾期未取貨，或收到與實拍明顯不符之假卡／嚴重瑕疵，受害方請於配對成立後 <strong>14 天內</strong>在私訊頁點選「異常／跑單申訴」提交賣貨便訂單編號與異常說明。管理員核對屬實後，將<strong>全額退還受害方該筆配對服務費至站內折抵金</strong>，並對違規方撤銷賣貨便認證徽章、記點或永久停權。
              </p>
            </div>
          </section>

          {/* 5. Trust Score Calculation */}
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#242936]">
              <CheckCircle2 className="h-4 w-4 text-[#4e73b8]" />
              五、匿名信譽分計算方式
            </h2>
            <p className="text-xs leading-relaxed text-[#525969] sm:text-sm">
              為避免配對成立前私下導外交易，市集僅顯示賣家／買家的匿名代號（如 <code className="font-mono text-[#242936]">賣家 #1250</code>）。點擊任一代號即可開啟「匿名信譽摘要」，信譽分採透明規則計算：
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-[#525969] sm:text-sm">
              <li>
                <strong>基礎分 80 分</strong>（尚未有成交紀錄且未完成賣貨便認證之帳號將誠實標示為「新手會員」）。
              </li>
              <li>
                <strong>賣貨便取貨率認證加權（最高 +12 分）</strong>：通過管理員人工審核取貨率 ≥ 90% 者依取貨率加分。
              </li>
              <li>
                <strong>站內成交紀錄加權（最高 +8 分）</strong>：每完成 1 筆正式配對加 2 分。
              </li>
              <li>
                <strong>異常違約扣分（每次 −15 分）</strong>：若遭對方申訴跑單或寄錯卡經查證屬實，將扣減信譽分並視情節撤銷認證徽章或停權。
              </li>
            </ul>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0ecf6] pt-4 text-xs">
            <div className="flex items-center gap-3 text-[#7a8294]">
              <Link href="/legal/terms" className="font-semibold text-[#4e73b8] hover:underline">
                閱讀完整服務條款
              </Link>
              <span>·</span>
              <Link href="/legal/privacy" className="hover:underline">
                隱私權政策
              </Link>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#e58aa8] to-[#7d9cd4] px-4 py-2 font-bold text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              立即前往小卡分類市集
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
