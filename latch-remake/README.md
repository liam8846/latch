# Latch · 老宅玄關

Latch 重製版的第一間可玩房間。老宅的岸門已落閂，值班人員留下的物品仍散落在玄關。

## 運行

以 **Godot 4.7.2 Standard** 開啟 `project.godot`，按 F6 執行玄關場景，或按 F5 執行專案。WASD 移動，滑鼠或方向鍵環顧，E 互動，Esc 暫停或關閉閱讀介面。

安裝同版本的 Standard 匯出模板後，可用 Node.js 22 以上版本建置網頁。

```powershell
node scripts/build-web.mjs 'C:\path\to\Godot_v4.7.2-stable_win64_console.exe'
node scripts/serve-web.mjs
```

以瀏覽器開啟 <http://127.0.0.1:4177/>。Cloudflare Pages 的靜態目錄為 `dist/`。`index.wasm` 已預壓縮，使用 `_headers` 的 MIME 與 gzip 設定。建置會檢查 25 MiB 單檔限制。

## 材質與場景

六組木料與牆面候選中，選了規律但不搶線索的人字拼地板、筆觸較低對比的粉牆、適合做護牆的深木，以及只用在掛鐘和機關嵌板的煙燻胡桃木。地板和牆面依實際空間比例平鋪，材質各自使用法線、粗糙度與環境遮蔽。黃銅用不均勻氧化和較亮的磨損面區分，地毯使用原創的靛青羊毛紋樣。

入口、掛鐘、門片、拉桿與窗邊座椅都可在 `scenes/foyer.tscn` 編輯。掛鐘的兩支指針和鐘擺、拉桿、門鉸鏈各自有節點。謎題規則在 `scripts/foyer_puzzle.gd`。

四套外部材質與兩件擺設皆為 CC0 1.0。字體採 OFL 1.1，引擎採 MIT。逐項來源及聲明在 `licenses/`，建置時一併收錄。

## 驗證

```powershell
godot --headless --path . --editor --import
godot --headless --path . --script tests/foyer_test.gd
```

測試涵蓋掛鐘提交、四支拉桿的排列、錯序重設、各線索的互動射線、熄燈顯示、門碰撞、步行通關和重新開始。
