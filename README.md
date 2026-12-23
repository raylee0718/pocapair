# PocaPair — K-pop 小卡雙向撮合平台

> 以 **玫瑰粉（徵卡／買方）× 寧靜藍（售卡／賣方）** 打造的 K-pop 小卡撮合市集。掛單免費、配對前全程匿名，雙方於 24 小時內確認後才扣除配對服務費並解鎖站內私訊，串接台灣粉絲最習慣的 7-11 賣貨便完成貨到付款。

- **線上展示（Live Demo）**：https://pocapair.vercel.app

---

## 核心功能

- **結構化小卡分類與搜尋**：依「團體 → 成員（中文正名）→ 專輯／活動」建立分類，內建 46 組熱門韓團與 470+ 筆歷年專輯／演唱會選項，支援不分符號模糊搜尋。
- **雙向掛單與系統推薦配對**：
  - 賣方上架「售卡單」（強制實拍正反面、S 級無損／A 級微瑕分級）
  - 買方建立「徵卡單」（可指定可接受品相與最高願付價）
  - 支援「立即購買」、「我有這張」、雙方「還價」與 ±10% 價差提醒
- **三層防私下交易與信任機制**：
  - 配對成立前全程以匿名代號顯示，點選代號可查看「匿名信譽卡」與人工審核的 **7-11 賣貨便 90%+ 取貨率認證徽章**
  - 集中式聯絡方式過濾規則（[contactFilter.ts](src/lib/contactFilter.ts)），自動攔截 `@`、網址、LINE／IG／FB／Threads 與含符號變形的台灣手機號碼
  - 配對前僅開放三個固定補拍按鈕（背面／四角／斜光檢查刮痕），搭配照片檢舉下架流程
- **透明預扣費與成交行情**：
  - 掛單免費，掛單時預扣預估配對服務費（1.5%、每方最低 NT$ 10），撤單／逾期／拒絕全額退還
  - 以「成交價折線圖（游標移至圓點即顯示該筆小卡實拍照）＋ 每日成交量長條圖」取代傳統 K 線圖
- **配對後私訊與履約追蹤**：雙方確認配對後即時解鎖一對一私訊（Supabase Realtime），支援留存 7-11 賣貨便訂單編號與 14 天內異常／跑單申訴。
- **管理員營運後台**：維護專輯／活動清單、人工審核賣貨便取貨率截圖、處理照片檢舉、檢視即時手續費營收與每週流動性指標，並支援一鍵重置 Demo 狀態。

---

## 技術架構

- **Frontend**：Next.js 15 (App Router)、React 19、TypeScript、Tailwind CSS v4、Recharts、Lucide Icons
- **Backend / Database / Auth / Realtime**：Supabase（PostgreSQL、Row Level Security、SECURITY DEFINER RPC、Realtime、Anonymous Auth）
- **Transactional Email**：Brevo SMTP
- **Deployment**：Vercel

---

## 本機開發啟動

1. 安裝相依套件：
   ```bash
   npm install
   ```
2. 複製環境變數範本並填入你的 Supabase 專案資訊：
   ```bash
   cp .env.example .env.local
   ```
3. 啟動開發伺服器：
   ```bash
   npm run dev
   ```
4. 於瀏覽器開啟 `http://localhost:3000`。
