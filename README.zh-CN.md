<p align="center"><img src="extension/icons/mark.svg" width="78" alt="FeedSieve"></p>

<h1 align="center">FeedSieve · 净读</h1>
<p align="center"><strong>少一点噪音，多一点认知增量。</strong></p>
<p align="center"><a href="README.md">English</a> · 简体中文 · <a href="docs/INSTALL.zh-CN.md">安装指南</a> · <a href="docs/PRIVACY.md">隐私说明</a> · <a href="LICENSE">MIT 协议</a></p>

净读是一款运行在本机的 Chrome 扩展。它能折叠重复消息、标出值得留意的变化，并根据你看过的内容，推荐值得长期关注的 X 作者和 Substack 刊物。

**[下载 FeedSieve v1.5.0 Chrome 安装包](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.5.0/FeedSieve-1.5.0-chrome.zip)** · [更新说明与校验文件](https://github.com/NeiLianSheng/FeedSieve/releases/tag/v1.5.0)

**这条消息比上一条多说了什么？** 比如，你先看到一条新电脑续航提高 30% 的中文消息，又刷到它的英文转述。第三条把数字改成了 40%。净读可以折叠第二条，保留第三条并标出数字变化，方便你核对原文。

<p align="center"><img src="docs/images/semantic-feed.png" width="550" alt="模拟 X 信息流中，重复译文已折叠，续航数字有变化的帖子仍然保留。"></p>

## v1.5.0 新功能 · 中英文界面

净读默认跟随 Chrome 的显示语言。中文环境使用简体中文，其他环境使用英文。点击弹窗右上角的**地球图标**，或在设置页和「值得订阅」中选择「界面语言」，即可手动切换。选择「跟随浏览器」可恢复自动选择。

语言偏好保存在当前浏览器。已打开的网页会同步更新折叠提示和判断理由，保留比对历史。原帖、关键词和个人判断保持原文。本次升级没有新增权限。

<details>
<summary>查看中文设置页和语言选择器</summary>

![净读过滤规则页面，左侧栏可选择界面语言](docs/images/settings-zh.png)

</details>

## 一分钟上手

1. 将 `FeedSieve-1.5.0-chrome.zip` 完整解压到准备长期保留的文件夹，也可以直接克隆仓库。
2. 用桌面版 Chrome 打开 `chrome://extensions/`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选中直接包含 `manifest.json` 的 [`extension/`](extension/) 文件夹。请保留该目录。
4. 刷新已经打开的页面。点击插件图标，进入「全部规则 → 内容增量 → 跨语言」，试试中英文转述示例。

**从 v1.4.0 升级**时，将新版 `extension/` 中的内容复制到原安装目录，包含 `_locales/` 和 `local/`。在 Chrome 扩展管理页点击「重新加载」，再刷新网站标签页。保留原安装路径和已安装的扩展，以免丢失本地数据。

无需构建、注册或 API 密钥。离线模型和运行时已随仓库提供，约占 130 MiB 磁盘空间。升级、节能设置和常见问题见[安装指南](docs/INSTALL.zh-CN.md)。

## 可以用在哪些地方

| 使用场景 | 功能 |
| --- | --- |
| X / Twitter 和 Substack 信息流 | 比较转述、译文和后续消息，提示数字、来源及观点变化。每条折叠内容都可以展开复核。 |
| X 账号、Substack 刊物和 Notes 作者 | 打开「值得订阅」，查看候选来源、代表文章和推荐理由，在本机收藏。 |
| 全部支持的网站 | 过滤推广标记、诱导互动和营销引流内容，按作者、话题或关键词设置个人规则。 |

通用过滤还支持 Reddit、微博、知乎、百度贴吧、V2EX 和 Hacker News。Substack 覆盖主站、子域名和[四个独立域名](docs/INSTALL.zh-CN.md)。插件只分析页面中能识别的卡片和摘要，网页改版、正文截断都可能影响识别。

## 为什么一个来源值得订阅

第一天可以按当前窗口的样本推荐。某个来源有两天记录后，改用跨天评分。要获得跨天推荐，至少需要在两个不同日期累计看到 3 条不同的保留内容，并且近期仍有足够的资料、增量、兴趣或信任线索。

- **信任有范围。** 两个平台分别建链，按话题匹配，最多追溯三层。只取满足条件的最短路径，撤销关系后下次重新计算。
- **旧记录会衰减。** 默认每 14 天权重减半。只要去重指纹仍在，重复打开同一条帖子就不会多计一票。
- **订阅由你决定。** 信誉分反映你的阅读样本，无法核实事实、判断作者资质或保证付费价值。插件不会代为关注、订阅或付款。

[查看模拟信誉档案](docs/images/profiles.png) · [评分规则和测试数据](docs/RANKING.md) · [精选刊物界面](docs/images/discover.png)

## 隐私与资源占用

**跨天信誉默认开启。** 本地档案保存来源名称、标识、日期、分类信号和指纹，不保存帖子正文、文章链接或完整语义向量。进入「值得订阅 → 信誉档案」可查看近 90 天内的记录。关闭「跨天信誉」可暂停，选择「清空档案」会删除并暂停。[数据与权限说明](docs/PRIVACY.md)

扩展按需加载共享模型。选择「节能」只对可见内容进行推理，选择「仅文字规则」可停用自动模型推理。档案复用已有结果，不会单独调用模型。[容量限制与实测开销](docs/RANKING.md)

## 参与开发

扩展使用 Manifest V3、原生 JavaScript 和内置 WebAssembly 运行时。使用 Node.js 22 或更高版本，在仓库根目录运行 `npm test` 即可检查离线资源和执行单元测试，无需预装依赖。浏览器测试、源码结构和打包方式见[贡献指南](CONTRIBUTING.md)。

## 开源协议

FeedSieve 原创代码和文档采用 [MIT 协议](LICENSE)。随附的 MiniLM 模型、分词数据和 ONNX Runtime 文件分别遵循[第三方许可和声明](THIRD_PARTY_NOTICES.md)。
