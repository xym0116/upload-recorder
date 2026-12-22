# upload-recorder

分組用 GitHub 做專案時，自動記錄每個人每次上傳（push）了什麼，寫在 README 最下面的表格。

| Last updated | GitHub account | Summary |
| --- | --- | --- |
| 2026-12-23 14:05 (UTC+8) | [xym0116](https://github.com/xym0116) | Add fire alarm; Fix door |
| 2026-12-23 13:40 (UTC+8) | 組員A | [feature/cat] Cat runs away from fire |
| 2026-12-23 12:10 (UTC+8) | [xym0116](https://github.com/xym0116) | Merged PR #5: Add the briefing room |

（上面是範例，真正的紀錄在這份 README 的最下面。）

## 怎麼用在自己的專案

在專案裡新增一個檔案 `.github/workflows/upload-recorder.yml`，內容如下，push 上去就開始記錄：

```yaml
name: Record uploads

on:
  push:
    branches: ['**']

permissions:
  contents: write

jobs:
  record:
    uses: xym0116/upload-recorder/.github/workflows/record.yml@main
```

想改設定時，在最後加上 `with:`（不加就用預設值）：

```yaml
    uses: xym0116/upload-recorder/.github/workflows/record.yml@main
    with:
      max-rows: 100              # 表格保留幾筆（預設 50）
      readme-path: README.md     # 寫進哪個檔案
      time-zone: Asia/Taipei     # 時區
      time-zone-label: UTC+8     # 時間後面顯示的文字
```

如果專案的 Settings → Actions → General → Workflow permissions 是「Read repository contents」，要改成 **Read and write permissions**，機器人才能寫 README。

## 會記錄什麼

- **Last updated**：上傳的時間（台灣時間）
- **GitHub account**：把東西 push 上去的帳號（在網頁按 Merge pull request 的話，就是按 Merge 的人）
- **Summary**：這次上傳的 commit 標題，用分號串起來
  - 不是 main 的分支，前面會加分支名稱，例如 `[feature/cat] ...`
  - 在網頁合併 PR 只寫一行 `Merged PR #5: 標題`（PR 裡的 commit 上傳到分支時已經記過了）
  - 自動產生的「Merge branch ...」和合併時一起帶進來的別人的 commit 不會重複記

所有分支的上傳都會記錄，但**只寫進 main（預設分支）的 README**，工作分支不會被機器人加 commit，所以不會害你 Pull 時衝突、PR 合併後也還能按 Delete branch。

表格放在 README 最下面兩行看不見的標記之間（`<!-- upload-recorder:start -->` 和 `<!-- upload-recorder:end -->`），機器人只改這中間，README 其他內容不會動。README 還沒有這兩行時，會自動在最下面加一段「Upload records」。最新的在最上面，只保留最新 50 筆。

不會記錄：刪除分支、機器人自己的上傳、只有自動合併訊息的上傳。

## 檔案

| 檔案 | 作用 |
| --- | --- |
| `.github/workflows/record.yml` | 給其他專案呼叫的流程（reusable workflow） |
| `scripts/record.js` | 讀這次 push 的資料，把一列加進 README 的表格 |
| `.github/workflows/upload-recorder.yml` | 這個倉庫自己也用它記錄 |

小提醒：主分支（main）會多出機器人的紀錄 commit，所以在 main 上 push 之前，GitHub Desktop 有時會要你先 Pull，這是正常的。

## Upload records

<!-- upload-recorder:start -->
| Last updated | GitHub account | Summary |
| --- | --- | --- |
| 2026-12-23 05:32 (UTC+8) | [xym0116](https://github.com/xym0116) | Remove real account link from README example |
| 2026-12-23 05:31 (UTC+8) | [xym0116](https://github.com/xym0116) | [test/race3] Race test 3 |
| 2026-12-23 05:30 (UTC+8) | [xym0116](https://github.com/xym0116) | [test/race2] Race test 2 |
| 2026-12-23 05:30 (UTC+8) | [xym0116](https://github.com/xym0116) | [test/pr] Test commit one; Test a\|b two |
| 2026-12-23 05:30 (UTC+8) | [xym0116](https://github.com/xym0116) | Add upload recorder |
<!-- upload-recorder:end -->
