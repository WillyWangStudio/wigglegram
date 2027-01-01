# 晃片底片相機

拍一張，或拿手機橫著掃一下，就做成會左右晃動的立體 wigglegram。可以套底片風格、細調，加上雜誌封面那樣的中文或英文字，再存成影片或 GIF。手機瀏覽器打開就能用，不用登入，也可以裝成 App。

**打開：<https://willywangstudio.github.io/wigglegram/>**

照片只在使用者自己的手機裡處理，不會上傳。每個人的底片匣只存在自己的瀏覽器裡，別人看不到，做這個網站的人也看不到。

## 裝成 App

打開網站，點右上角的「裝成 App」。Android 按「安裝」，Chrome 再問一次，答應就裝好；iPhone 會一步一步教你放到主畫面。裝好後點圖示打開，全螢幕，沒網路也能拍。不用 App Store，也不用帳號。

朋友在旁邊的話，App 右上角有 QR 碼可以讓他掃。

用 LINE 傳網址時，後面加上 `?openExternalBrowser=1`，會直接用手機的瀏覽器打開。在 LINE 自己的視窗裡，影片存不進手機。網站裡「怎麼拍」的「傳給朋友」已經幫你加好。

## 照片怎麼保護

| 做法 | 在哪裡 |
| --- | --- |
| 網頁被鎖住，只能讀自己的程式檔，連不到別的網站，送不出表單，也不能被帶去別的網址 | `site/index.html` 裡的 Content-Security-Policy、`site/js/offline.js` |
| 用過一次之後，整個網站放在手機裡，並加上更多規則（`vercel.json` 裡給網頁的每一條）。之後每次打開只問主機有沒有新版本，照片的事一個字也不會提到 | `site/sw.js` |
| 照片一進來就拿掉地點、時間和手機型號 | `site/js/media/bare.js` |
| 「不留底」：拍的東西不寫進手機，關掉就沒有。「全部清掉」：作品和設定一次刪光 | `site/js/ui/privacy.js`、`site/js/store.js` |
| 沒有廣告、追蹤、cookie，也沒有從別的網站載入的程式 | 全部 |

做不到的事也要說清楚：網站放在 GitHub Pages 上。它跟所有主機一樣，看得到、也會記下訪客的 IP 位址、瀏覽器種類和打開的時間。能進入這個 GitHub 帳號的人，就能換掉這個網站。所以帳號主人要顧好三件事：

- 帳號開兩步驟驗證。
- 帳號不要改名，也不要刪掉。舊名字之後誰都能申請，拿到的人就有這個網址，也讀得到朋友瀏覽器裡還留著的作品。
- 同一個帳號的 GitHub Pages 不要再放會收別人東西的網頁。瀏覽器把它們當成同一個網站。

## 怎麼更新

`main` 是原始檔，`gh-pages` 是網站實際送出的檔案：每一版放在自己的資料夾 `v/<版本>/`，留著最近五版，所以更新的時候正在用的人不會拿到兩版混在一起的檔案。

```sh
python3 -I tests/preload.py     # 有新增或拿掉 js 檔的時候
python3 -I tests/public.py      # 每次改 site/ 或 vercel.json 之後都要跑，不跑的話舊訪客拿不到新版
bash tests/publish.sh           # 把 site/ 放到 gh-pages，GitHub 幾分鐘內換上
node tests/address.mjs https://willywangstudio.github.io/wigglegram/   # 上線後比對：是不是跟這裡一樣
```

GitHub Pages 的規定：個人用，不做生意；每個月約 100 GB 流量。第一次用「單張」要下載約 25 MB，大約夠 4,000 個新訪客。在照片上打字時，每種字體再下載一次 1 到 2 MB。

`bash tests/all.sh` 跑全部的測試（要很久；後面加名字就只跑那幾個），照片保護的是名字以 `private`、`offline`、`gone` 開頭的那些。前面加 `PAGES=/wigglegram` 就照 GitHub Pages 的樣子測。怎麼運作寫在 `ARCHITECTURE.md`，查過的資料在 `research/notes/`。

`claude/` 是放在 Claude 裡自己用的版本，從這裡的檔案產生；`claude/widget/` 是 iPhone widget，點了用瀏覽器打開上面的公開網址。私人的連結不在這個公開的地方。

用到的別人的作品和授權：`site/licenses.txt`。
