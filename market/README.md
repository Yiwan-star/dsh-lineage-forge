# 逻辑谱系 · 推演台插件源（DSH 插件市场索引）

这是一份 **DSH 插件市场索引（format 1）**，不是一个独立软件：DSH 从索引 URL 读取插件列表，
「插件 → 发现」按它渲染卡片并在你点「安装」时执行真正的安装。索引是纯 JSON，任何静态文件服务都能托管。

```
market/
├── index.json            # format 1 索引：标题 / 分类 / 标签 / 插件条目 / 版本与来源
├── icon.svg              # 索引里 icon 字段的相对引用（解析成索引同源 URL）
├── serve.mjs             # 本地静态服务器（开发用，默认 127.0.0.1:8823）
├── validate-index.mjs    # 用官方校验器 @deepseek-ai/dsh-plugin-market-index 校验索引
└── prepare-publish.ps1   # 把插件包改成公开发布形态并 npm pack（不自动发布）
```

## 已被验证的事实

- `validate-index.mjs` 用的是 DSH 自带的官方校验器（`parseMarketIndex` / `marketInstallTarget`），
  `index.json` 校验通过：相对 `icon` 被解析成 `http://127.0.0.1:8823/icon.svg`，
  安装参数是 `dsh-lineage-forge@0.6.1`。
- 本机「插件 → 发现 → 索引源」添加 `http://127.0.0.1:8823/index.json` 后，
  卡片正常渲染：索引标题做页头、`metadata.categories` 变成筛选行、`labels` 变成标签、
  `publishTimestamp` 变成「2026年12月12日」。
- 需要先启用官方市场 bundle：`@deepseek-ai/dsh-experimental-plugin-market-bundle`
  （含 `dsh-plugin-market` 服务 + `dsh-client-ui-plugin-market` 的 Discover 页，以及 `plugin_market` 智能体工具）。

## 本地起索引（现在就能用）

```powershell
cd E:\杂项\lineage-forge-plugin\market
node serve.mjs 8823 .
# 然后：插件 → 发现 → 索引源 → 添加 http://127.0.0.1:8823/index.json
```

改完 `index.json` 不用重启服务（服务器 `cache-control: no-store`），在「发现」页点刷新即可。

## 索引里的关键约束（踩过才知道）

| 约束 | 说明 |
|---|---|
| `format` | 必须是 `1` |
| `title` / `description` | 本地化文本，写成对象时**必须含 `en`**（`{"en": "...", "zh": "..."}`） |
| `plugins[].name` | 必须是合法 npm 包名，且不能重复 |
| `versions[].version` | 精确 SemVer，同一插件内不能重复 |
| `versions[].publishTimestamp` | 整数 Unix 秒，`[0, 10^11)` |
| `versions[].source` | `{"type":"npm","registry"?}` 或 `{"type":"git","url","commit"<40位小写hex>,"path"?}` —— **没有 tarball/zip 来源** |
| `metadata.category` / `labels` | 必须先在该索引的 `metadata.categories` / `metadata.labels` 里声明 id，否则校验失败 |
| `icon` | `data:`（≤32 KiB）或 https/索引同源 URL；相对路径按索引 URL 解析 |
| 索引 URL 本身 | 必须是绝对 http(s) URL、无凭据无片段；DSH 给索引源 15 秒超时 |

## 把插件真正发布出去（三条路，选一条）

### A. npm（推荐，索引写法最简单）

`prepare-publish.ps1` 会把包改成可公开发布的形态并打包，**不会**替你发布：

```powershell
cd E:\杂项\lineage-forge-plugin\market
./prepare-publish.ps1                       # 产出 dist\dsh-lineage-forge-0.6.1.tgz
npm login                                   # 需要你自己的 npm 账号
npm publish .\dist\dsh-lineage-forge-0.6.1.tgz --access public
```

发布后 `index.json` 里的 `{"type":"npm"}` 就能被真正安装。注意包名一旦公开发布就是永久的。

### B. Git（不依赖 npm 账号）

把仓库推上去，然后：

```json
"source": { "type": "git", "url": "https://github.com/<user>/<repo>", "commit": "<40 位 commit SHA>" }
```

`commit` 必须是已存在的 40 位小写 hex；`url` 必须是规范 https 仓库地址（不能是 tarball）。
DSH 安装时会走 `git+https://...git#<commit>`。

### C. 只想自己用

跳过索引，直接 `插件 → 已安装 → 添加插件` 指向本地路径（本机现在就是这么装的：
`@local/lineage-forge`，`link:E:\杂项\lineage-forge-plugin`）。这条路和市场索引互不影响，
但**同一个包名不要既有 link 安装又有市场安装**，否则按包名去重会互相顶掉。

## 托管到公网

索引是静态 JSON，丢到 GitHub Pages / Cloudflare Pages / 任意对象存储都行。两点经验：

- DSH 给索引源 15 秒，GitHub Pages 在国内网络偶尔超过；索引放 npm（jsdelivr：`https://cdn.jsdelivr.net/npm/<pkg>/index.json`）通常最快。
- 公网索引要让 `icon` 用 https 或与索引同源的相对路径，否则校验不过。

## 加进别人的索引（让别人也能搜到）

社区索引是纯 JSON + 一个 PR，例如 `dsh-plugin-catalog`（`https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`）
把条目加进它的 `plugins[]` 数组、版本 `source` 写 npm 即可。注意：
**索引能列出你，不代表能装你** —— 安装永远回到 `source` 指向的 npm 包或 git 仓库。
