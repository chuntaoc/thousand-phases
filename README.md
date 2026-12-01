# 千變萬相：精靈鍛造學園
**Thousand Phases: Spirit Forge Academy**

工程材料 CT3309301 第 9 章「相圖」總複習養成遊戲。陪一位合金精靈走完大學四年（138 旬），用溫度、成分、時間與冷卻速率鍛鍊出 50 種結局。

NTUST CEE AEML 國立臺灣科技大學營建工程系先進工程材料研究實驗室

## 第一版（v0.1）內容

- 三條路線：Fe–Fe₃C（搭檔：墨 C）、Cu–Ni（搭檔：霓 Ni）、Pb–Sn（搭檔：錫安 Sn），共 34 個結局可取得；Cu–Zn、Cu–Ag、Mg–Pb 的 16 個結局在圖鑑中標示「下一版開放」。
- 相圖引擎（Rule 1–3、槓桿原理、微構成分、蕊心偏析與均質化、麻田散鐵／變韌鐵的第 10 章預告），以講義例題自動測試。
- 相圖命盤、程式生成金相（面積 = 體積分率）、預言之泉、期中期末考、校慶三大賽、冰雪祭、暑期實習、隨機事件、微結構相簿 23 格、二周目傳承、三格存檔與存檔碼。
- 立繪為暫代圖；背景音樂在 `public/assets/bgm/` 放入 OpenArt 生成的 MP3 後會自動使用，缺檔時改用程式合成。

## 本機開發

```bash
npm install
npm run dev          # 開發伺服器
npm test             # 引擎與整局模擬測試
npm run build        # 產出 dist/（部署用）
npm run build:single # 產出 dist-single/index.html（單一檔案試玩版）
```

## 部署到 GitHub Pages

1. 在 GitHub 建立儲存庫 `chuntaoc/thousand-phases`，把本資料夾推上 `main`。
2. 儲存庫 Settings → Pages → Source 選 **GitHub Actions**。
3. 之後每次推送，`.github/workflows/deploy.yml` 會先跑測試，通過才部署到 `https://chuntaoc.github.io/thousand-phases/`。

## 嵌入 Blogger

在 Blogger 文章切換到「HTML 檢視」，貼上：

```html
<iframe src="https://chuntaoc.github.io/thousand-phases/"
        style="width:100%;height:860px;border:0;border-radius:12px"
        allow="autoplay; fullscreen" allowfullscreen loading="lazy"
        title="千變萬相：精靈鍛造學園"></iframe>
```

## 遊玩資料（教學研究）

預設開啟、不跳同意視窗；標題畫面與設定頁有一行說明與關閉開關。姓名、暱稱與完整生日只存在玩家瀏覽器，不會上傳。
接收端：依 `docs/telemetry-apps-script.gs` 建立 Google Apps Script，再把網址填入 `src/game/telemetry.ts` 的 `ENDPOINT`。

## 授權

程式碼 MIT；美術與遊戲文字 CC BY-NC 4.0（見 `LICENSE`）。
背景音樂：Music generated with Suno（`public/assets/bgm/`），不適用 CC BY-NC。
