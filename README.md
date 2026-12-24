# Latch · 吹牛骰子

依下方步驟建置後，開啟 `dist/index.html` 與三名 AI 對戰。單人遊戲使用本機記憶體，重新整理會重新開始。

**[2～4 人私人桌](https://liam652.com/)**　建置後執行 `node server/local.mjs`，用 2～4 個獨立分頁開啟 http://127.0.0.1:8787/ 。每人按「多人連線」並填入暱稱。房主建房後分享八碼房號，所有來賓加入並按「準備好了」，房主按「開始對戰」。開骰後 6 秒自動繼續。跨裝置請用[區網啟動或 Cloudflare 部署說明](docs/duel.md)。

每名在場玩家固定五骰，1 點只算自己。喊點表示全桌至少有指定數量的某一點數。輪到你時可以增加數量、同數量提高點數，或質疑上一位。質疑時開骰，剛好達標也算喊中。輸家喝一瓶毒藥並先喊，累計兩瓶出局，改由下一位開始。你出局或成為最後一位玩家時結束。

每輪開始自動搖盅並掀起查看。點玩家的骰盅、按空白鍵或用「蓋骰／偷看」切換，點數不變。質疑後完整揭盅，若對手落敗，鏡頭會轉向他喝藥的動作。按「重播開骰」可再看一次，按「下一輪」直接繼續。右上「音樂」可播放及暫停 Sound 生成的原創配樂 Last Call。

右上「音效」控制動作聲和環境聲，預設關閉。第一輪尚未喊點時開啟會重播同一次搖盅，結算時開啟會重播開骰。切到其他分頁會停止音效，回到遊戲只恢復環境聲。音樂獨立控制。

Sound 生成的五組聲音經剪輯、音量調整及環境音循環接合後存於 `sound/game/`，建置只嵌入 MP3。碰撞聲取自物理模擬的接觸事件，每次擲骰最多播放五次，依撞擊速度調整音量並依位置左右分配。

預設為第一人稱。拖曳可轉頭，按「俯視」看清頂面，再按「入座」復位。三名對手、桌椅、酒瓶和木樑使用 Three.js 0.160.0（[MIT 授權](web/vendor/LICENSE)）建模。角色肖像作為頭部與服裝的表面貼圖。遠景使用原創酒館環景圖，不支援 WebGL 時顯示平面版。系統開啟減少動態效果時會略過動作。配樂使用 sound/LastCall.mp3，發布時僅需 dist/。

每手五顆骰子透過 [cannon-es 0.20.0](web/vendor/cannon/LICENSE) 以 1/120 秒步長預先模擬剛體與托盤邊界、桌面及其他骰子的碰撞。Rust 決定點數，顯示前依模擬的最終朝向配置六面，播放過程保持不變。模擬若出現堆疊或斜骰，會重新取樣。執行 `node test-physics.mjs` 可驗證碰撞、邊界和最終頂面。

## 建置與預覽

已使用 Rust 1.100.1、Node.js 24.24.0、wasm-bindgen 0.2.130。從專案根目錄執行。

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked --root target/tools
node build.mjs
```

以瀏覽器開啟產物，或執行以下本機 HTTP 預覽並前往 http://127.0.0.1:8080/ 。

```sh
node -e "require('node:http').createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');require('node:fs').createReadStream('dist/index.html').pipe(res)}).listen(8080,'127.0.0.1')"
```

Cloudflare Pages 可直接上傳建好的 dist 內容。Wasm 內嵌於 HTML，不另請求模組檔。

## 驗證

執行 AGENTS.md 的 Rust 檢查。測試含 250 組種子的完整對局重播。手動確認增減數量、同數量加點、質疑開骰、首次失利仍有五骰、第二次淘汰與再玩一局。AI 決策只接收自己的骰子、公共喊點與剩餘骰數。多人桌的私骰與結算由房間服務管理。
