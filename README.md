# 家庭旅行手帳 v3.0

[選擇旅程](https://kuoyuan111.github.io/jeju-2026-itinerary/) · [建立新旅程](https://kuoyuan111.github.io/jeju-2026-itinerary/#create-trip) · [下載 AI 樣版包](https://kuoyuan111.github.io/jeju-2026-itinerary/travel-starter.zip) · [AI 操作指引](AI-START.md)

這套靜態網站沿用澳門版的手機介面和每日時間軸。每趟行程的封面左上角有「旅程首頁」，可以回到全部行程。右上角的「切換城市」可直接選另一趟，接續上次瀏覽的日期和方案。往下滑時也能按日期列旁的「換旅程」。每次出遊都有自己的網址、帳本、收藏、日記和備份。

| 旅程 | 用途 |
| --- | --- |
| [澳門五天四夜](https://kuoyuan111.github.io/jeju-2026-itinerary/macao-2027/#home) | 保留四套方案、十張手繪圖卡、完整家庭工具與原有網址。[直接看第 4 天雙館版](https://kuoyuan111.github.io/jeju-2026-itinerary/macao-2027/#d4~dual) |
| [濟州島八天七夜](https://kuoyuan111.github.io/jeju-2026-itinerary/jeju-2026/#home) | 把原行程套入澳門版設計。含 45 項安排、15 張中韓地名卡、[第 4 天雨備](https://kuoyuan111.github.io/jeju-2026-itinerary/jeju-2026/#d4~rain) 和第 6 天輕鬆版。 |
| [濟州島原版](https://kuoyuan111.github.io/jeju-2026-itinerary/jeju-2026-original/) | 保留原有編輯、同步、舊分享連結和 [PNG 長圖](jeju-2026-itinerary.png)。新版使用原始靜態行程，原版的私人修改沒有自動複製到新版。 |

## 出發前準備離線版

1. 連網開啟[首頁](https://kuoyuan111.github.io/jeju-2026-itinerary/)，在「離線行程」選要帶走的旅程，按「存到離線」。首頁會列出每趟大小。
2. 等到首頁顯示「首頁可離線」、需要的旅程都顯示「已備妥」。進入該趟，按「檢查離線版」，再實際斷網重開一次。
3. 可從瀏覽器將首頁或特定旅程加入主畫面。若從主畫面開啟後顯示另一個狀態，請連網後在該入口再確認一次。
4. 天氣、即時底圖、外部連結與舊版同步需要網路。已儲存的行程、名稱卡、方位圖、圖冊與本機紀錄可離線使用。若瀏覽器移除快取，可連網按「修復」或重新下載。

| 檔案 | 用途 |
| --- | --- |
| `dist/site/travel-starter.zip` | 可以交給 AI，只有虛構行程和樣版。 |
| `dist/family-offline.zip` | 執行 `npm run export:offline` 後產生，含家庭版文字和圖片，僅供自用。完整解壓後開啟最外層的 `index.html`。這個壓縮檔不放上 Pages。 |
| 私人備份碼或文字檔 | 包含手動輸入的紀錄，請自行保管。匯入前會提示取代範圍，日記可選擇是否備份。 |

## 換城市的範例 Prompt

在[首頁的「建立新旅程」](https://kuoyuan111.github.io/jeju-2026-itinerary/#create-trip)可以先改文字再複製。已經有專案可直接把下方一段交給 AI。若沒有專案，請一併提供[樣版 ZIP](https://kuoyuan111.github.io/jeju-2026-itinerary/travel-starter.zip)。包內只有程式、指南、規格與兩份虛構旅程。

<!-- city-prompts:start -->

### 新增城市 · 大阪自由行

```text
請用這份澳門版家庭旅行手帳，新增「大阪」五天四夜行程（osaka-2028-spring）。2028/04/03 出發，兩大一小從台北出發，以電車和步行為主。住宿地區暫定難波，每天排一個主要活動，保留午休與雨天備案。使用 Asia/Tokyo、JPY，換算幣別 TWD。

先讀 AI-START.md 和行程資料規格。以我提供的資料為準，保留原旅程、網址與本機紀錄，使用新的旅程 ID。在 drafts 建立草稿，把新旅程加入本機首頁預覽。依目的地核對時區、跨日航班、幣別、交通、營業時間、座標與價格，附官方來源及查核日期。無法確認的標「待確認」，不知道時刻就只填時段。請勿放入訂位碼、護照、電話、健康資料或金鑰。只使用有權使用的圖片，缺圖就套用內建插畫。
完成後建置並檢查首頁切換、手機版、方案、離線圖卡及日曆，提供預覽入口、變更檔案和待確認清單。先不發布。
我的行程或已確認事項（可附去識別化的文字、表格或檔案）
【在此貼上，沒有可留空】
```

### 換城市 · 澳門改成福岡

```text
請沿用澳門版的版面、功能與每天的行程節奏，另建「福岡」四天三夜（fukuoka-2028）。2028/05/12 出發，兩大一小，住博多站周邊，搭地鐵和巴士。保留每日時間軸、集合卡、離線圖冊、地圖、預算、記帳、行前清單、雨備與行事曆。請依福岡重新安排每天的景點、餐食、休息、回飯店路線和日文地名。改用 Asia/Tokyo、JPY、TWD 與當地地圖。不要帶入澳門的飯店、航班、票價、接駁、景點、家人個資或私人提醒。

先讀 AI-START.md 和行程資料規格。以我提供的資料為準，保留原旅程、網址與本機紀錄，使用新的旅程 ID。在 drafts 建立草稿，把新旅程加入本機首頁預覽。依目的地核對時區、跨日航班、幣別、交通、營業時間、座標與價格，附官方來源及查核日期。無法確認的標「待確認」，不知道時刻就只填時段。請勿放入訂位碼、護照、電話、健康資料或金鑰。只使用有權使用的圖片，缺圖就套用內建插畫。
完成後建置並檢查首頁切換、手機版、方案、離線圖卡及日曆，提供預覽入口、變更檔案和待確認清單。先不發布。
我的行程或已確認事項（可附去識別化的文字、表格或檔案）
【在此貼上，沒有可留空】
```

### 同城再訪 · 濟州島改期再去

```text
請參考我提供的濟州島舊行程，為 2028/10/14 出發的六天五夜自駕再訪另建 jeju-2028-autumn。保留喜歡的景點和慢遊節奏，重新檢查週末公休、渡輪、還車時間、秋季天候及韓文地名。原班機、訂房與票券均不沿用。使用 Asia/Seoul、KRW、TWD 與 NAVER 地圖。沒有舊資料時先列出需補的項目。

先讀 AI-START.md 和行程資料規格。以我提供的資料為準，保留原旅程、網址與本機紀錄，使用新的旅程 ID。在 drafts 建立草稿，把新旅程加入本機首頁預覽。依目的地核對時區、跨日航班、幣別、交通、營業時間、座標與價格，附官方來源及查核日期。無法確認的標「待確認」，不知道時刻就只填時段。請勿放入訂位碼、護照、電話、健康資料或金鑰。只使用有權使用的圖片，缺圖就套用內建插畫。
完成後建置並檢查首頁切換、手機版、方案、離線圖卡及日曆，提供預覽入口、變更檔案和待確認清單。先不發布。
我的行程或已確認事項（可附去識別化的文字、表格或檔案）
【在此貼上，沒有可留空】
```

<!-- city-prompts:end -->

## 在電腦上新增行程

使用 Node.js 24。在原專案根目錄執行下列指令。

```sh
npm ci
npm run build
npm run trip:new -- --id fukuoka-2028 --city 福岡 --start 2028-05-12 --days 4 --zone Asia/Tokyo --currency JPY --mode 大眾運輸 --art city
```

填好 `drafts/fukuoka-2028.json`，再執行下面兩個指令。

```sh
npm run trip:check -- fukuoka-2028
npm run trip:preview -- fukuoka-2028
```

開啟 `dist/preview/fukuoka-2028/index.html` 試看三趟旅程。正式收錄時執行 `npm run trip:add -- fukuoka-2028`，再執行 `npm run build`。草稿不會跟著正式網站發布。之後請改 `trips/fukuoka-2028.json`，保留原本的旅程 ID。完整欄位、時區、地名來源和出發前檢查請見 [AI-START.md](AI-START.md)。

## 維護位置

| 路徑 | 用途 |
| --- | --- |
| [trips](trips) | 每趟行程一份 JSON，圖片可放在同名子資料夾。 |
| [travel](travel) | 共用設計、排程、地圖、金額、圖冊、時區、備份、切換與靜態網站建置。 |
| [macao-2027](macao-2027) | 澳門專屬章節、插圖、家庭工具和歷史資料相容處理。 |
| [jeju-2026-original](jeju-2026-original) | 濟州舊版的原始 HTML，沿用根目錄的舊資料及 [assets](assets) 圖檔。 |
| [tools](tools) | 新旅程與預覽工具、樣版打包。調整 [Prompt 來源](travel/prompts.mjs) 後執行 `node tools/sync-prompts.mjs`。 |
| `dist/site/` | 自動產生的網站。直接開啟 `index.html` 可離線查看。勿直接修改產物。 |
| [tests](tests) | 資料驗證、共用功能、範例、畫面和離線回歸測試。 |

## 開發與檢查

```sh
npx playwright install chromium
npm test
npm run preview
```

`npm test` 會執行 `npm run check`、行程頁與首頁、離線安裝、澳門及原版濟州的完整回歸測試。`npm run preview` 僅在本機 `http://127.0.0.1:3456/` 提供驗證後的網站。若要跨引擎測試，執行 `npx playwright install chromium webkit firefox` 後再執行 `npm run test:browsers`。這項測試會先下載兩趟旅程，再停掉測試伺服器檢查離線切換。

`CHROMIUM_PATH` 可指定本機瀏覽器執行檔。`npm run export:png` 只更新濟州原版長圖。調整原版時請同步檢查 [圖片參照](validate-assets.mjs)、[資料](itinerary-data.json) 和 [同步功能](test-jeju.mjs)。部署流程見 [GitHub Pages workflow](.github/workflows/deploy-pages.yml)。

## 發布與回復

合併至 `main` 後，GitHub Actions 會以 Node.js 24 安裝鎖定版本、核對資料與發布檔案，並執行 Chromium 離線測試。只有通過驗證的 `dist/site` 會上傳。請核對 Actions 的 commit、首頁版本、兩個目的地與舊濟州入口。若需要回復，透過新的回復提交重新建置及發布，保留原始歷史和各趟儲存鍵。

每一趟以資料和程式產生不同的離線版本。更新時須所有必要檔案都成功取得且內容吻合，才會取代同一路徑的舊快取。重遊同一城市請新增 ID，避免改動之前那趟的行程或帳本。

## 隱私和使用範圍

網站和原始碼可能公開。已收錄旅程的文字與圖片屬於網站內容。新旅程請僅放入適合公開的資料。帳目、訂位備忘和日記使用目前瀏覽器的本機儲存，清除網站資料、換裝置或改用不同檔案都可能無法取回。私人備份沒有加密，請自行保管。
