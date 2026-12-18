# Privacy and permissions · 隐私与权限

[English overview](../README.md) · [中文主页](../README.zh-CN.md)

## English

FeedSieve runs without an account, analytics service or remote inference endpoint. The [manifest](../extension/manifest.json) requests `storage` and declares content scripts for specific HTTPS sites. On those pages the scripts read feed cards, add labels and fold items. A website may detect these layout changes. Visiting a link still sends a normal request to the site.

| Location | What it holds | How to control it |
| --- | --- | --- |
| Page and worker memory | Feed text, links, recent comparisons and embeddings. A discovery snapshot can include up to 400 items from each eligible tab in the current window. | Reload the source tab to reset its temporary state. Refresh or close the discovery page to replace or discard its snapshot. |
| `chrome.storage.local` | Rules, interest words, judgments, imported perspectives, trust relationships, preferences and saved source names, IDs and homepages. | Edit them in settings or remove saved sources. |
| Extension IndexedDB | **Enabled by default.** X and Substack source IDs and names, local dates, classifications, flags and fingerprints. No post body, full embedding or article URL is written here. | Open **值得订阅 → 信誉档案**. Pause with **跨天信誉**, delete one profile with **删除档案**, or erase all and pause with **清空档案**. |

Profiles reflect observed posts and folded cards. Private browsing is excluded from profile writes. The archive considers the last 90 local calendar days. Expired entries are purged on subsequent access. Stored identifiers and fingerprints may reveal interests. Treat them as personal data. Deleting one source allows future sampling. Pausing preserves existing profiles and switches suggestions to current-window samples.

**清空历史** in the popup clears recent offscreen samples for the page. It does not erase the persistent archive. The optional **导出个人判断** file contains your own author judgments, topics, reasons and dates. Review the JSON before sharing. Imported files do not authenticate their author. Avoid attaching a real export or browser profile to an issue.

## 中文

净读无需账号，不接入统计服务或远程推理接口。[扩展清单](../extension/manifest.json)申请 `storage` 权限，并列出可以运行内容脚本的 HTTPS 网站。脚本在这些页面读取信息流卡片、添加标记和折叠内容。网站可能察觉布局变化。点击外链仍会正常访问对应网站。

| 存储位置 | 内容 | 如何管理 |
| --- | --- | --- |
| 网页和后台内存 | 帖子文字、链接、临时对照和语义向量。推荐页可从当前窗口每个适用标签页汇总最多 400 条样本。 | 刷新来源页重置临时状态。刷新推荐或关闭推荐页可替换或丢弃汇总快照。 |
| `chrome.storage.local` | 规则、兴趣、个人判断、导入视角、推荐关系、偏好以及收藏来源的名称、标识和主页。 | 在设置中编辑，或取消收藏。 |
| 扩展本机 IndexedDB | **默认启用。** X 和 Substack 来源标识、名称、本地日期、分类、信号和指纹。这里不写入帖子正文、完整向量或文章链接。 | 打开「值得订阅 → 信誉档案」。关闭「跨天信誉」暂停，点击「删除档案」删除单个来源，或「清空档案」全部删除并暂停。 |

档案来自浏览时看到的帖子或折叠提示，无痕窗口不写入。只计算最近 90 个自然日，过期数据在后续访问时清理。来源和指纹仍可能反映个人兴趣。删除某个来源后，再次浏览可能重新积累。暂停会保留已有档案，推荐只使用当前窗口样本。

弹窗「清空历史」仅清理当前页临时保留的屏幕外样本，长期档案需单独清除。「导出个人判断」包含本人填写的作者、话题、理由和日期，分享前请检查 JSON。导入文件没有身份认证。提交问题时请勿附上真实判断文件或浏览器配置目录。
