執行部署流程：

1. 執行 `git status` 和 `git diff --stat` 檢查變更
2. 將所有變更加入 staging
3. 建立 commit，格式為：
   ```
   類型: 簡短描述

   Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>
   ```
   類型：feat, fix, refactor, chore, docs
4. 執行 `git push origin main`

Push 後 GitHub Actions 會自動壓縮並部署到 S3。
