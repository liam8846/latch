<div align="center">

# LATCH · 吹牛骰子

**五顆骰子，兩瓶毒藥。你敢相信上一個人的喊點嗎？**

[進入酒館](https://liam652.com/)　·　[如何遊玩](#如何遊玩)　·　[本機啟動](#本機啟動)　·　[技術架構](#技術架構)　·　[目錄導覽](#目錄導覽)　·　[部署與驗收](#部署與驗收)

![Latch 第一人稱實機畫面，玩家掀起骰盅，在燭光下與赤狐、夜鴉和灰狼對局](docs/table.jpg)

Rust 2024　×　WebAssembly　×　Three.js　｜　單人離線　·　2–4 人私人桌

</div>

## 如何遊玩

| 一個人練習 | 邀朋友開桌 |
| :--- | :--- |
| 開啟遊戲直接與赤狐、夜鴉、灰狼對戰。重新整理就能重開。 | 按「多人連線」，輸入暱稱並建房。複製邀請連結給朋友，他們只需填暱稱加入，也可手動輸入八碼房號。所有來賓準備好後，由房主開局。 |

1. **看骰。** 每人五骰。按空白鍵或點自己的骰盅切換偷看與蓋骰，點數不會改變。
2. **喊點。** 喊「四顆六點」代表全桌至少有四顆六。下一位可喊「五顆一點」，因為數量更高。數量相同時只能提高點數，1 點沒有萬用效果。
3. **質疑。** 不信就開骰。剛好四顆六也算喊中，質疑者喝藥。只有三顆六時，喊點的人喝藥。
4. **留到最後。** 輸家下一輪先喊，喝第二瓶就出局，改由下一位先喊。線上出局後可留桌觀戰，結算後可在原房再玩一局。

拖曳轉頭，按「俯視」看清骰面，按「入座」復位。單人可重播開骰或直接下一輪，多人開骰後 6 秒自動繼續。音樂與音效各自開關，切換分頁後只恢復環境音效。系統啟用減少動態效果時略過演出，無 WebGL 時改用平面牌桌。

> **酒館今日的多人牌桌暫時客滿。**<br>
> 確認每日額度耗盡時，畫面會提示下一次台灣時間上午 08:00。一般斷線會先嘗試接回原座，連續三次失敗後可手動重試或切換到單人。切換會放棄原座位，伺服器倒數仍會繼續。若尚未入桌，則回到原本的單人局。

## 本機啟動

已驗證 Rust 1.100.1、Node.js 24.24.0 與 wasm-bindgen CLI 0.2.130。從儲存庫根目錄執行，前兩行只需在首次設定時執行。

~~~sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked --root target/tools
node build.mjs
node server/local.mjs
~~~

開啟 [本機酒館](http://127.0.0.1:8787/)。測試多人時開兩個獨立新分頁，避免複製分頁時連座位憑證也一起複製。改完程式後重新建置並重啟服務，本機房間會清空。跨裝置請見[區網設定](docs/duel.md#同一個區域網路)。

只玩單人時，建置後直接開啟 `dist/index.html` 即可。Wasm、圖像、音樂、音效與前端函式庫都嵌在這一個檔案裡。

## 技術架構

**同一套 Rust 規則，兩個執行位置。** 單人由瀏覽器執行，多人由房間服務判定。開骰前，每個分頁只能收到自己的骰面和公開桌況。

~~~mermaid
flowchart TB
    Pages["Cloudflare Pages · dist/index.html"] --> UI
    subgraph Browser["玩家瀏覽器"]
        UI["操作介面 · game.js"] <-->|單人動作與結果| Local["Rust / Wasm · AI 與規則"]
        UI --> View["Three.js · cannon-es · 音效"]
        UI <--> Client["online.js · 邀請與重連"]
    end
    Client <-->|WebSocket| Worker["Worker · 來源檢查與限流"]
    Worker <--> Room["Durable Object · 每個房號一桌"]
    Room <-->|驗證動作與結算| Core["Rust / Wasm · 共用規則"]
    Room <--> DB[("SQLite · 房間狀態")]
~~~

| 技術棧 | 主要職責 | 程式入口 |
| :--- | :--- | :--- |
| Rust 2024 · wasm-bindgen | 發骰、合法喊點、質疑、淘汰與 AI 決策。AI 只讀自己的骰子和公開資訊。 | [lib.rs](src/lib.rs) |
| HTML · CSS · JavaScript | 操作、視角、分頁狀態、單人流程與平面備援 | [game.js](web/game.js) |
| [Three.js 0.160.0](web/vendor/LICENSE) | 第一人稱鏡頭、酒館光影、手部與對手動作 | [scene.js](web/scene.js) |
| [cannon-es 0.20.0](web/vendor/cannon/LICENSE) | 以 1/120 秒步長預先模擬骰子碰撞軌跡，依最終朝向配置 Rust 決定的骰面 | [physics.js](web/physics.js) |
| Sound · MP3 | 配樂 *Last Call*、搖盅、碰撞、開骰、喝藥與環境聲。碰撞速度決定音量，位置決定左右聲道。 | [audio.js](web/audio.js) |
| WebSocket · sessionStorage | 邀請、同分頁續接、動作重送與各座視角同步 | [online.js](web/online.js) |
| Workers · Durable Objects | 管理房間、計時、座位與私人快照。本機改用 Node.js 與 [ws](server/vendor/ws/LICENSE) 執行相同房間邏輯。 | [worker.mjs](server/worker.mjs) · [room.mjs](server/room.mjs) |

## 目錄導覽

~~~text
latch/
├── src/                    Rust 遊戲核心
│   ├── lib.rs              單人與多人共用規則、Wasm 介面
│   └── tests.rs            規則邊界與固定種子重播
├── web/                    瀏覽器原始碼與素材
│   ├── index.html          介面範本，建置時注入程式與素材
│   ├── game.js             單人流程與畫面更新
│   ├── online.js           多人大廳、邀請與斷線處理
│   ├── scene.js            3D 場景與鏡頭
│   ├── hands.js            第一人稱手部演出
│   ├── characters.js       對手角色
│   ├── patrons.js          酒館與座位演出
│   ├── physics.js          擲骰軌跡與碰撞
│   ├── audio.js            音效播放與排程
│   └── vendor/             Three.js、cannon-es 與授權
├── server/                 多人房間服務
│   ├── room.mjs            指令驗證、逾時與各座可見資料
│   ├── local.mjs           本機 HTTP 與 WebSocket 入口
│   ├── worker.mjs          雲端入口與 DiceRoom
│   ├── wrangler.toml       預覽及正式環境設定
│   └── test*.mjs           房間與 workerd 整合測試
├── sound/                  配樂及 game/ 動作音效
├── docs/                   連線、部署與驗收紀錄
├── Cargo.toml              Rust 套件與發行設定
├── Cargo.lock              鎖定 Rust 相依版本
├── build.mjs               編譯 Wasm、內嵌素材與檢查產物
├── test-physics.mjs        檢查堆疊、邊界與骰面
├── target/web/             建置產生的 Wasm 與服務端綁定
└── dist/index.html         建置產生的完整遊戲
~~~

## 部署與驗收

**先建置，再測試。** 房間測試會載入 `target/web/` 的共用規則。Rust 測試包含 250 組種子的完整對局重播。

~~~sh
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets
cargo test --locked --doc
cargo check --locked --target wasm32-unknown-unknown
node build.mjs
node test-physics.mjs
node server/test.mjs
~~~

| 環境 | 靜態入口 | 房間服務 |
| :--- | :--- | :--- |
| 本機 | [127.0.0.1:8787](http://127.0.0.1:8787/) | Node.js 記憶體房間 |
| 預覽 | [m6-preview](https://m6-preview.latch-liam652-git.pages.dev/) | `latch-duel-preview` |
| 正式 | [liam652.com](https://liam652.com/) | `latch-duel` |

Pages 只上傳 `dist/`，建置會拒絕超過 25 MiB 的單檔。多人功能另部署 Worker。請依[發布指令](docs/duel.md#cloudflare-公開站)先更新預覽環境，在固定預覽網址測試邀請、滿房、續接、淘汰、再戰與單人切換，通過後再發布正式站。預覽與正式房間互相隔離。

自架時需同步設定 [Worker 允許的來源](server/wrangler.toml) 與[前端連線位置](web/online.js)，也可以在建置時用 `LATCH_SERVER` 指定服務的 HTTPS 來源。邀請連結只含房號，請只分享給要入桌的朋友。

---

[回到酒館](https://liam652.com/)　·　[開發規範](AGENTS.md)　·　[私人桌操作與部署](docs/duel.md)　·　[斷線重連與防作弊驗證](docs/m5.md)
