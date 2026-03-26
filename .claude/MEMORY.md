# 專案記憶

## 使用者偏好
- 開發環境：`file:///` 直接開啟 `src/index.html`，必須支援
- 部署：GitHub Actions → S3 + CloudFront
- 語言：繁體中文
- 不使用打包工具（webpack/vite），純 CDN + 原生模組
- 版權為 i3data.tw

## 已知陷阱
- `const` 宣告不會掛到 `window` → 動態載入需用 `(0, eval)(name)` 取得組件
- `file://` 不支援 Web Worker / Service Worker → 需偵測 protocol 降級
- `deploy.yml` 的 `sed` 替換 `__BUILD_VERSION__` 必須在 `terser` 壓縮前執行
- pinyin-pro@3.28.0 有 UMD build，tiny-pinyin 沒有（404）
- PDF 中文字型用 Noto Sans TC + fontkit，需 module-level cache 避免重複下載

## 文件索引
- `CLAUDE.md` — 專案總覽
- `docs/new-hire.md` — 新人帳號申請工具文件
