# 每日記帳（iPhone PWA）

專為 **iPhone Safari** 設計的簡約離線記帳應用程式，介面採用繁體中文（書面語）、港幣 `HK$` 與淺色紙感設計。所有記帳資料僅儲存在手機本機 `localStorage`，無須登入、私隱優先。

## 功能特色

- **快速記帳**：點擊底部中央「＋」按鈕開啟抽屜面板，內建自訂數字鍵盤、8 大日常分類、5 種香港常用付款方式（現金、八達通、信用卡、轉數快 FPS、電子錢包）、日期選擇與備註。
- **每日／每月總覽**：即時統計本月總支出、今日支出、本月日均與筆數，按日期由新到舊分組並顯示當日小計。
- **篩選與搜尋**：支援切換「本月／今日」、分類篩選、付款方式篩選與關鍵字搜尋。
- **一鍵編輯與復原刪除**：點擊任一紀錄即可修改；刪除後提供 4 秒內一鍵「復原」。
- **本機備份與匯出**：支援匯出 JSON 完整備份、匯出 CSV 試算表（含 UTF-8 BOM，Excel／Numbers 不亂碼），以及匯入 JSON（可選合併去重或覆蓋）。
- **離線可用**：內建 Service Worker，加入主畫面後即使無網絡仍可正常記帳。

## 放到 iPhone 上使用（免費 HTTPS 部署）

由於 PWA 的離線快取與「加入主畫面」需要 **HTTPS 網址**，你可以選擇以下其中一種免費方式將 `daily-expense-app` 資料夾放上網：

### 方法一：Netlify Drop（最快，免寫程式）
1. 打開 [Netlify Drop](https://app.netlify.com/drop) 並登入免費帳號。
2. 將整個 `daily-expense-app` 資料夾直接拖放到網頁中。
3. 約 10 秒內會取得一個專屬 `https://xxxx.netlify.app` 網址。

### 方法二：Cloudflare Pages
1. 登入 Cloudflare Dashboard → **Workers & Pages** → **Upload assets**。
2. 上傳 `daily-expense-app` 資料夾並部署，即可獲得免費 `https://*.pages.dev` 網址。

### 方法三：GitHub Pages
1. 建立一個新的 GitHub Repository，上傳 `daily-expense-app` 資料夾內的檔案（注意讓 `index.html` 在根目錄）。
2. 到 **Settings → Pages**，Source 選擇 `Deploy from a branch`（`main` / `/ (root)`）。
3. 稍候數分鐘即可用 `https://你的帳號.github.io/專案名/` 開啟（本 App 已全面使用相對路徑，完全相容）。

## 在 iPhone 加入主畫面

1. 用 iPhone **Safari** 開啟上述 HTTPS 網址。
2. 點擊底部工具列中間的 **分享** 圖示（方格向上箭頭）。
3. 向下滑動並點選 **「加入主畫面」**。
4. 確認名稱為 `每日記帳`，按右上角 **「新增」**。

完成後桌面就會出現專屬松綠色帳本圖示，點擊即可全螢幕離線使用！

## 本機備份提醒

所有資料儲存在你的 iPhone 本機，若日後清除 Safari 網站資料或更換新機，資料不會自動同步。建議每月到 **「設定」→「匯出 JSON 完整備份」** 儲存到「檔案」App 或 iCloud Drive。

## 開發測試

```bash
# 執行核心邏輯單元測試
node --test tests/utils.test.mjs
```
