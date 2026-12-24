# 2～4 人私人桌

最後留下的玩家獲勝。每人只能看到自己的五顆骰子，先手隨機，之後依入座順序提高喊點或質疑，1 點沒有特殊效果。達到喊點時質疑者輸。首輪隨機先手，後續由上一輪輸家先喊。第一手 33 秒，之後每手 30 秒，逾時輸掉該輪。6 秒開骰動畫後自動繼續，第二瓶毒藥使該玩家出局，下一位先喊。出局者可留桌觀戰，無法看到未揭露的私骰。「再玩一局」回到原房，來賓再準備，房主再開局。

## 同一個區域網路

在主機完成 README 的建置，以下使用 PowerShell 和 Node.js 24。用 ipconfig 找到主機在可信任區網的 IPv4 位址，替換範例。

```powershell
node build.mjs
node server/test.mjs
$env:HOST = '192.168.1.175'
node server/local.mjs
```

所有裝置都用主機印出的 HTTP 網址開啟。不要直接開檔案或在第二台輸入 localhost。主機按「多人連線」輸入暱稱並建房，分享八碼房號，其餘玩家填暱稱與房號加入。點房號可複製或選取文字。所有來賓都準備後由房主開始。測試同一台電腦可使用多個獨立新分頁，複製現有分頁可能會一併複製座位。

預設僅監聽 127.0.0.1，PORT 預設 8787。請勿把未加密的區網服務轉發到網際網路。來賓連不到時確認主機防火牆、無線基地台裝置隔離和 VPN 設定。前景執行時按 Ctrl+C 結束。服務重啟會清除所有房間。主機改版後須重新建置並重啟。

## 房間與隱私

- 本機使用 [ws 8.23.4](https://www.npmjs.com/package/ws/v/8.23.4)（[MIT](../server/vendor/ws/LICENSE)）。只有首頁與 /rooms/八碼房號 的 WebSocket，限制同來源。單人模式仍可離線。
- 第一個訊息為 create、join 或 resume，附上分頁專屬的隨機憑證，房間僅保留摘要。每桌最多四席，開始後只允許原座重連。重新整理使用 sessionStorage 接回原座，重連時倒數繼續。點房號可返回房間資訊，大廳或結算時離桌會釋放座位並清除準備。對戰中主動離桌視為放棄接回，該座輪到時快速逾時。大廳或結算可由第一位在線玩家移除離線座位。大廳及結算最多保留 15 分鐘，本機所有人都斷線後最多保留兩分鐘。
- 後續 ready、start、raise、challenge、leave、reset 都帶有 rev，同階段同輪可同時準備。伺服器產生骰子、驗證輪次、套用 Rust/Wasm 規則，分別回傳私人狀態。只有開骰及結算可看到全桌點數。動畫、視角和聲音由各分頁自行播放。
- 驗收時確認開骰前網路訊息僅有 mine、第五人被拒、重新整理後骰面不變。試一次真喊與一次虛報，核對各端輸贏、再戰歸零及離桌返回單人。node server/test.mjs 可單獨驗證規則和逾時。

## Cloudflare 公開站

[開啟遊戲](https://liam652.com/)。Pages 靜態網頁與 Worker 入口共用 latch-duel.cloudflare-easeful573.workers.dev 房間服務，無須設定 LATCH_SERVER。每個房號對應一個 SQLite Durable Object，管理 WebSocket、狀態及倒數。

在已登入 Cloudflare 的環境從根目錄執行以下指令。換網域時同步修改 server/wrangler.toml 的 PAGES_ORIGIN，不加結尾斜線。

```sh
node build.mjs
node server/test.mjs
wrangler deploy --config server/wrangler.toml
wrangler pages deploy dist --project-name latch-liam652-git --branch master
```

發布後驗收四個獨立分頁建房與加入、第五人被拒、重新整理、逐輪淘汰、勝負及再戰。公開網址可供任何人建房，房號只限制入座。多人推廣前應設定流量限制並監控帳戶用量。
