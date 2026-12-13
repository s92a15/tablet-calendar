# Google 官方一鍵登入設定指南（約 2 分鐘）

透過 Google Cloud Console 建立一組公開的網頁「OAuth 用戶端編號（Client ID）」後，所有平板都可以直接點擊「使用 Google 帳號登入」同步您的 Google 日曆與 Google Tasks，不需要在個人帳號貼任何 Apps Script 程式碼。

## 步驟 1：建立免費專案並啟用 2 個 API
1. 使用您的個人 `@gmail.com` 帳號開啟 [Google Cloud Console](https://console.cloud.google.com/)。
2. 點擊上方專案選單 ➔「**新增專案**」（例如命名為 `tablet-calendar`）➔ 建立後切換至該專案。
3. 前往「**API 和服務**」➔「**程式庫**」，搜尋並分別啟用：
   - **Google Calendar API**
   - **Google Tasks API**

## 步驟 2：設定 OAuth 同意畫面
1. 前往「**API 和服務**」➔「**OAuth 同意畫面**」。
2. User Type 選擇「**外部**」➔ 建立。
3. 填寫應用程式名稱（例如 `平板電子日曆`）與使用者支援電子郵件（您的 Gmail），其餘保持預設並儲存。
4. 在「**測試使用者**」區塊點擊「**+ ADD USERS**」，加入您要在平板登入的個人 `@gmail.com` 帳號。

## 步驟 3：建立 OAuth 用戶端編號
1. 前往「**API 和服務**」➔「**憑證**」➔「**+ 建立憑證**」➔「**OAuth 用戶端 ID**」。
2. 應用程式類型選「**網頁應用程式**」。
3. 在「**已授權的 JavaScript 來源**」點擊「新增 URI」，填入：
   ```text
   https://s92a15.github.io
   ```
4. 點擊「**建立**」，複製產生的「**用戶端編號**」（格式為 `1234567890-xxxx.apps.googleusercontent.com`）。

## 步驟 4：在平板登入
1. 開啟 `https://s92a15.github.io/tablet-calendar/`。
2. 點擊右上角「**設定**」➔「**Google 官方登入**」➔ 貼上用戶端編號 ➔ 點擊「**使用 Google 帳號登入**」即可。
3. （選用）平板上也可點擊「**複製一鍵設定連結**」，之後新平板開啟該連結就會自動帶入設定。
