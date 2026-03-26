# i3 帳號管理 專案規範

## 專案簡介

**i3 帳號管理** — 多工具 SPA，使用 Vue 3 CDN，純前端無後端、無打包工具，直接 `file:///` 開啟 `src/index.html` 即可開發。

## 架構

```
┌──────────────────────────────────────────────────────┐
│  🛠 i3 帳號管理                                       │
├──────────────────────────────────────────────────────┤
│      （新人帳號申請 / 員工離職申請 工具組件）           │
├──────────────────────────────────────────────────────┤
│  ©2026 i3data.tw                                     │
└──────────────────────────────────────────────────────┘
```

## 工具說明

### 新人入職
四步驟表單：選擇單位 → 填寫基本資料 → 選擇申請項目 → 完成（PDF 下載 + 寄送提醒）

詳細文件：[docs/new-hire.md](docs/new-hire.md)

### 員工離職
四步驟表單：選擇單位 → 填寫基本資料 → 回收項目 + 信箱處理 → 完成（PDF 下載 + 寄送提醒）

詳細文件：[docs/offboarding.md](docs/offboarding.md)

## 專案結構

```
src/
├── index.html              # 主入口
├── app.js                  # 主應用邏輯（動態載入）
├── sw.js                   # Service Worker（僅 HTTPS）
├── shared/
│   ├── page.css            # 頁面佈局
│   └── common.css          # 共用樣式、CSS 變數
├── tools/new-hire/         # 新人入職工具（.js + .css）
└── tools/offboarding/      # 員工離職工具（.js + .css）
docs/                       # 文件
.github/workflows/deploy.yml  # CI/CD
```

## 技術棧

- Vue 3 CDN（Composition API）— 純 CSS（Grid/Flexbox）— CSS 變數
- pdf-lib — @pdf-lib/fontkit — pinyin-pro — Noto Sans TC

## 常見修改指引

| 需求 | 修改位置 |
|------|----------|
| 修改部門列表 | `tools/new-hire/new-hire.js` 或 `tools/offboarding/offboarding.js` departments |
| 修改入職申請項目 | `tools/new-hire/new-hire.js` accounts reactive + items |
| 修改離職回收項目 | `tools/offboarding/offboarding.js` accounts reactive + items |
| 修改入職 PDF 版面 | `tools/new-hire/new-hire.js` generatePdf() |
| 修改離職 PDF 版面 | `tools/offboarding/offboarding.js` generatePdf() |
| 修改頁面佈局樣式 | `shared/page.css` |
| 修改共用按鈕樣式 | `shared/common.css` `.btn-*` |
| CI/CD 部署流程 | `.github/workflows/deploy.yml` |

## 開發注意事項

1. **Vue 初始化閃爍** — 使用 `v-cloak` 搭配 `[v-cloak] { display: none }` 解決
2. **觸控裝置** — 使用 `@media (hover: none)` 判斷並調整 UI
3. **CSS 變數** — 所有顏色、間距定義在 `shared/common.css` 的 `:root`
4. **無登入機制** — 此專案為公開工具，不需要驗證

## 專案記憶

見 [.claude/MEMORY.md](.claude/MEMORY.md) — 跨 session 共用的已知陷阱、偏好、文件索引。
