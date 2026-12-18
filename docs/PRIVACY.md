# FeedSieve Privacy Policy · 净读隐私政策

Effective 2026-12-18 · 生效日期 2026 年 12 月 18 日

[English overview](../README.md) · [中文主页](../README.zh-CN.md)

## English

This policy covers the FeedSieve Chrome extension maintained by [NeiLianSheng](https://github.com/NeiLianSheng/FeedSieve). **FeedSieve processes feed content on your device. The extension sends no reading data to the developer, advertisers, model providers or other third parties.**

### What the extension uses

On supported pages FeedSieve examines the page address, post text, titles, usernames, publication names, links and promotion labels. This lets it apply your filters and show what changed between reports. It can process information from signed-in pages you can already see. It does not request your Chrome browsing history, cookies, passwords or private message inboxes.

On X and Substack, FeedSieve uses visibility and time on screen to decide which items or folded notices to count in local source profiles. A visible sample may be counted after about 1.2 seconds. The comparison model, vocabulary and executable code ship with the extension. The model also processes comparison text you enter manually. Your preferences and samples help rank sources on this device.

FeedSieve runs without an account, analytics service or remote inference endpoint. The [manifest](../extension/manifest.json) requests `storage` and `contextMenus` and declares content scripts for specific HTTPS sites. On those pages the scripts read feed cards, add labels and fold items. A website may detect these layout changes. Visiting a link still sends a normal request to the site.

On X / Twitter, choosing **Hide this post** saves the latest 500 individual hides in `chrome.storage.local`. These contain post IDs or local fingerprints derived from the author, text and destination without query parameters. This list contains no raw post text or links. Use **Undo hide** on a notice or **Undo all** under **Individual posts** in settings. Cards without a usable identifier keep individual hides in page memory only.

The other menu choices save X-specific rules separately in the same local storage. A rule contains the chosen author handle, selected text (up to 64 characters), external hostname, or the post text you chose as a similarity sample (up to 600 characters, including any links in the text). These data may reveal reading interests. Up to 300 rules, including at most 20 similarity samples, stay until removed. Use **Remove rule** on a notice or in settings. Right-click rules created in private windows stay in page memory only.

| Location | What it holds | How to control it |
| --- | --- | --- |
| Page and worker memory | Feed text, links, recent comparisons and embeddings. A discovery snapshot can include up to 400 items from each eligible tab in the current window. | Reload the source tab to reset its temporary state. Refresh or close the discovery page to replace or discard its snapshot. |
| `chrome.storage.local` | Rules, interest words, judgments, imported perspectives, trust relationships, preferences and saved source names, IDs and homepages. | Edit them in settings or remove saved sources. |
| Extension IndexedDB | **Enabled by default.** X and Substack source IDs and names, local dates, classifications, flags and fingerprints. No post body, full embedding or article URL is written here. | Open **值得订阅 → 信誉档案**. Pause with **跨天信誉**, delete one profile with **删除档案**, or erase all and pause with **清空档案**. |

Profiles reflect observed posts and folded cards. Private browsing is excluded from profile writes. The archive considers the last 90 local calendar days. Expired entries are purged on subsequent access. Stored identifiers and fingerprints may reveal interests. Treat them as personal data. Deleting one source allows future sampling. Pausing preserves existing profiles and switches suggestions to current-window samples.

**清空历史** in the popup clears recent offscreen samples for the page. It does not erase the persistent archive. The optional **导出个人判断** file contains your own author judgments, topics, reasons and dates. Review the JSON before sharing. Imported files do not authenticate their author. Avoid attaching a real export or browser profile to an issue.

### Retention, sharing and choices

Up to 200 offscreen samples per eligible tab can be reused for 30 minutes. Source profiles are limited to 320 sources, 64 observations per source and eight per source per day. Settings and saved sources persist until changed, cleared or removed with the extension. Local data is stored in your browser profile with no extra encryption layer supplied by FeedSieve. Uninstalling does not delete files you exported.

FeedSieve uses these data solely for the filtering, comparisons and source suggestions described here. It does not sell them, use them for advertising, train external models or assess creditworthiness. It does not upload or sync them. You control any exports. If you follow a link or choose to post a support request, the destination's own privacy policy applies. FeedSieve's handling of user data follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including its Limited Use requirements.

Updates appear on this page with a revised date. For questions, [open a project issue](https://github.com/NeiLianSheng/FeedSieve/issues/new). Issues are public. Omit personal information.

## 中文

本政策适用于 [NeiLianSheng 维护的净读 FeedSieve](https://github.com/NeiLianSheng/FeedSieve) Chrome 扩展。**内容分析在你的设备上进行。扩展不向开发者、广告商、模型提供方或其他第三方发送阅读数据。**

### 处理哪些信息

在支持的网站，净读读取当前页面地址、帖子文字、标题、用户名、刊物名称、链接和推广标记，用于执行过滤规则和比较消息变化。这些内容可能包含你登录网站后才能看到的信息。净读不申请 Chrome 浏览历史、Cookie、密码或私信收件箱的访问权限。

在 X 和 Substack 上，净读会检测帖子或折叠提示是否可见、停留了多久，以判断是否计入本地来源档案。可见约 1.2 秒后可能计入样本。模型、词表和运行代码随包提供。你手动输入的对照文字也由本地模型处理。推荐页结合本机偏好和样本排列候选来源。

净读无需账号，不接入统计服务或远程推理接口。[扩展清单](../extension/manifest.json)申请 `storage` 和 `contextMenus` 权限，并列出可以运行内容脚本的 HTTPS 网站。脚本在这些页面读取信息流卡片、添加标记和折叠内容。网站可能察觉布局变化。点击外链仍会正常访问对应网站。

在 X / Twitter 上选择「屏蔽这条帖子」时，净读在 `chrome.storage.local` 中保留最近 500 条帖子编号，或无编号卡片的本地指纹。指纹由作者、正文和去除查询参数的目标地址生成。单帖记录不保存原文或链接。可点击折叠条上的「撤销屏蔽」，或到设置中的「单条帖子」点击「全部撤销」。缺少可用标识的单帖只在当前页面内存中记录。

其他右键操作会在同一本机存储中单独保存 X 专用规则。根据你的选择，规则会记录作者账号、选中文字（最多 64 字符）、外部域名，或用作相似样本的帖子正文（最多 600 字符，可能包含正文中的链接）。这些数据可能反映阅读兴趣。规则最多 300 条，其中相似样本最多 20 条，保留到主动移除为止。可在折叠条或设置中点击「撤销规则」。无痕窗口中新建的右键规则只在当前页面内存中生效。

| 存储位置 | 内容 | 如何管理 |
| --- | --- | --- |
| 网页和后台内存 | 帖子文字、链接、临时对照和语义向量。推荐页可从当前窗口每个适用标签页汇总最多 400 条样本。 | 刷新来源页重置临时状态。刷新推荐或关闭推荐页可替换或丢弃汇总快照。 |
| `chrome.storage.local` | 规则、兴趣、个人判断、导入视角、推荐关系、偏好以及收藏来源的名称、标识和主页。 | 在设置中编辑，或取消收藏。 |
| 扩展本机 IndexedDB | **默认启用。** X 和 Substack 来源标识、名称、本地日期、分类、信号和指纹。这里不写入帖子正文、完整向量或文章链接。 | 打开「值得订阅 → 信誉档案」。关闭「跨天信誉」暂停，点击「删除档案」删除单个来源，或「清空档案」全部删除并暂停。 |

档案来自浏览时看到的帖子或折叠提示，无痕窗口不写入。只计算最近 90 个自然日，过期数据在后续访问时清理。来源和指纹仍可能反映个人兴趣。删除某个来源后，再次浏览可能重新积累。暂停会保留已有档案，推荐只使用当前窗口样本。

弹窗「清空历史」仅清理当前页临时保留的屏幕外样本，长期档案需单独清除。「导出个人判断」包含本人填写的作者、话题、理由和日期，分享前请检查 JSON。导入文件没有身份认证。提交问题时请勿附上真实判断文件或浏览器配置目录。

### 保存、分享和选择

每个适用标签页最多复用 200 条移出屏幕的临时样本，比较期限为 30 分钟。长期档案最多记录 320 个来源，每个来源最多 64 条，每天最多 8 条。设置与收藏保留到你更改、清除或卸载扩展为止。数据保存在浏览器配置中，净读不另行加密。卸载不会删除你自行导出的文件。

这些数据仅用于上述信息流筛选、内容比较和来源推荐。净读不出售数据，不用于广告、外部模型训练或信用评估，也不会将其上传或同步。是否对外分享导出文件由你决定。访问外链或主动提交反馈时，目标网站的隐私政策适用。净读对用户数据的处理遵守 [Chrome 网上应用店用户数据政策](https://developer.chrome.com/docs/webstore/program-policies/policies)，包括其中的有限使用要求。

政策变动会在本页更新并标明日期。如有疑问，可通过 [GitHub 项目反馈页](https://github.com/NeiLianSheng/FeedSieve/issues/new) 联系维护者。该页面公开可见，请勿提交个人信息。
