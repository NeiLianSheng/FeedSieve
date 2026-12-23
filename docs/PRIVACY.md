# FeedSieve Privacy Policy · 净读隐私政策

FeedSieve v1.10.0 · 2026-12-23

[English overview](../README.md) · [中文主页](../README.zh-CN.md)

## English

**Chrome Web Store build.** This build omits V2EX reward claims and includes reading tools, local tags and notes. Rule downloads are off on a fresh install. In **Sites**, you can enable AdGuard updates and network lists independently. The sections below explain what each source receives. Uninstalling the extension removes its browser storage. GitHub handles network metadata according to its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

**Built-in ad filtering.** The extension requests `declarativeNetRequest` so Chrome can block selected third-party ad resources locally. The `networkAds` switch defaults to off. Chrome stores the built-in rule with bundled ad domains and initiating domain settings. These settings also scope optional subscriptions and cover subdomains. Disabling network blocking, global filtering or **Sponsored posts** removes active network rules. FeedSieve does not receive or log individual requests. YouTube ad cards are identified locally by page structure.

**Optional uBlock Origin Lite lists** default to off. Enabling them also enables network blocking. On first use, on selection changes, during manual updates and during daily checks (including overdue checks on startup), FeedSieve queries the official release at `api.github.com/repos/uBlockOrigin/uBOL-home/releases/latest`. For a new release or selection it retrieves the catalog and selected network rule JSON from the matching version at `raw.githubusercontent.com/uBlockOrigin/uBOL-home/`. GitHub receives normal connection data including your IP address and the requested list names, which may indicate language preferences. Requests omit credentials, referrer, browsing data and personal filter settings. Only block and allow conditions for eligible requests are used. The extension excludes main-frame navigation and media requests and does not execute remote code. Network lists can affect first-party as well as third-party resources.

Local extension storage holds switches, selection, catalog, counts, version and update status. Cache Storage holds the last working compatible rules. Chrome keeps active dynamic rules locally. Turning off daily checks retains the cache and allows manual updates. Pausing filtering stops downloads. Disabling the library deletes its rules and cache, retaining your preferences. AdGuard downloads have a separate switch.

To adapt to layout changes on X, Instagram and Substack Notes, FeedSieve compares post identifiers and the arrangement of elements within cards in the current page. These structural comparisons run in memory. This automatic comparison saves no layout templates. On other sites, confirming a layout manually saves a local structural hash as described under **Page diagnostics**. FeedSieve does not upload page structures or retrain model weights.

This policy covers the FeedSieve Chrome extension maintained by [NeiLianSheng](https://github.com/NeiLianSheng/FeedSieve). **FeedSieve processes feed content on your device. The extension sends no reading data to the developer, advertisers, model providers or other third parties.**

### Video matching

On X and Instagram, FeedSieve can sample visible, playing videos using a small canvas and a temporary copy of the player's audio track. It compares brightness patterns, frequency bands and available subtitle text. Both comparisons are on by default and can be disabled under the increment settings. Optional offline speech recognition is off by default and uses only an installed browser language pack. FeedSieve does not use the microphone, upload media or transcripts, or save recordings. Balanced mode can send short excerpts to the extension's on-device model. The tab retains up to 48 fingerprints, including hashes and optional vectors, in memory for up to 30 minutes. Clear this cache in the popup or close the tab.

### V2EX reading tools

The reading tools use reply text, authors, reply numbers and thanks counts on the current page. Base64 decoding runs locally and inserts plain text into the page. The site can see that text. FeedSieve does not save decoded results or follow decoded links.

**Sites → V2EX** stores preferences in `chrome.storage.local`. Reading tools, decoding and member tags start enabled. Tags and private notes are keyed by V2EX username in this browser profile and shared across V2EX logins. The site may detect the tag button and whether an entry exists. Only the extension editor displays notes. Turning off tags keeps the entries. Delete them under **Manage member tags and notes**.

**Auto check-in (GitHub build only)** starts disabled. It uses your signed-in HTTPS session on `v2ex.com`, `www.v2ex.com` or `edge.v2ex.com` while a tab is open. The extension queues tabs locally. Each tab requests `/mission/daily` and, when eligible, `/mission/daily/redeem` only on its own origin. The browser sends session cookies to V2EX. FeedSieve does not store cookies or redemption tokens. To avoid repeat claims across the three hosts it stores the last checked UTC date, confirmed usernames and, on failure, the last failed username and timestamp locally. A check on a new day replaces that record. Incognito tabs skip tags and check-in. These features require no additional browser permissions.

### Weibo author blocklist

The blocklist ships with 72 display names and is enabled by default. Changes to the list and its switch stay in `chrome.storage.local`. Matching uses the author's display name, username and account ID from the profile link on the device. The filter makes no requests to Weibo and leaves account settings unchanged.

TXT imports are read locally. Only confirmed additions are saved. A TXT export contains the current list of names and IDs, which can reveal personal preferences. Review it before sharing.

### What the extension uses

On supported pages FeedSieve examines the page address, post text, titles, usernames, publication names, links and promotion labels. This lets it apply your filters and show what changed between reports. It can process information from signed-in pages you can already see. It does not request your Chrome browsing history, cookies, passwords or private message inboxes.

On X and Substack, FeedSieve uses visibility and time on screen to decide which items or folded notices to count in local source profiles. A visible sample may be counted after about 1.2 seconds. The comparison model, vocabulary and executable code ship with the extension. The model also processes comparison text you enter manually. Your preferences and samples help rank sources on this device.

FeedSieve runs without an account, analytics service or remote inference endpoint. The [manifest](../extension/manifest.json) requests `storage`, `contextMenus`, `alarms` and `declarativeNetRequest` and declares content scripts for all HTTP and HTTPS websites. On other websites the extension identifies a block when you right-click. If a hostname has saved rules or hides, the extension also checks candidate blocks on that host. The hostname is used as a local storage key. The general adapter skips forms and editable areas. Use **Sites → Other websites** for unlisted hosts. Custom switches override this setting. You can pause all filters or restrict access in Chrome. On those pages the scripts read feed cards, add labels and fold items. A website may detect these layout changes. Visiting a link still sends a normal request to the site.

**Page diagnostics.** On general sites, the scanner can read open shadow trees. You can include direct unsandboxed same-origin frames for the current page. That choice stays in memory and resets on a URL change, reload or pause. Diagnostic counters stay local. Highlighting and notices change the page and can be detected by it. Confirming a template stores one hash of element names and child counts under `web:<hostname>Layout` in `chrome.storage.local`. It contains no article text, page HTML, selectors or URL paths. This independent key remains after a site entry is removed. Use **Page diagnostics → Remove template** on the original host to erase it. Private windows use an in-memory template only. No additional permissions or network requests are required.

Custom sites store the hostname, optional display name, enabled state and site-specific muted words locally. Adding a URL discards the path, query and fragment. Deleting a custom site removes that entry and its muted words. Independently saved right-click rules and post IDs stay under their original hostname until you remove them. Empty storage keys can retain the hostname. Instagram filter files are parsed locally. Only recognized filter identifiers are saved after confirmation. FeedSieve never executes downloaded scripts or styles.

AdGuard updates default to **off in the Chrome Web Store build** and **on in the GitHub build**. An explicit saved choice takes precedence. When enabled, FeedSieve checks two fixed public AdGuard Base filter files at raw.githubusercontent.com upon activation if needed, daily via Chrome alarms and on startup if overdue. Manual updates use the same endpoints. GitHub receives the usual connection information including IP address. Requests omit credentials and referrer and contain no browsing data, user rules or identifiers from FeedSieve. The update stores literal element IDs, class names, domain mappings and exceptions, Instagram sponsorship labels, counts and update status locally. The extension checks page element IDs and classes against the cached lists on enabled sites. Use **Sites → AdGuard filters** to pause downloads and keep the cache, or remove the source to stop downloads and clear the cache. This setting is independent of pausing page filtering.

Choosing **Hide this post** saves the latest 500 individual hides per platform or hostname in `chrome.storage.local`. These contain post IDs or local fingerprints derived from an identifier, author, text, link or media path. Instagram uses a post shortcode when available. Reels without a permalink can use a fingerprint of the author and caption. This list contains no raw post text or links. Use **Undo hide** on a notice or **Undo all** under **Individual posts** in settings. Cards without a usable identifier keep individual hides in page memory only.

The other menu choices save rules separately for each platform or hostname in the same local storage. A rule contains the chosen author handle, selected text (up to 64 characters), external hostname, or the post text you chose as a similarity sample (up to 600 characters, including any links in the text). These data may reveal reading interests. Per platform or hostname, up to 300 rules, including at most 20 similarity samples, stay until removed. Use **Remove rule** on a notice or in settings. Right-click rules created in private windows stay in page memory only.

**Learn from filters** is enabled by default outside private windows. FeedSieve compares vectors locally using a fixed model. For up to 12 recent eligible manual hides per platform or hostname, it saves the post identifier, a 384-dimensional embedding, a comparison fingerprint and a text length in `chrome.storage.local`. These can reveal reading interests. They remain until replaced, forgotten, undone or cleared. **Forget sample** removes a sample while keeping the original hide. **Undo all** under **Individual posts** clears the selected site's hides and associated samples.

Up to 12 posts directly matched by muted words or ad rules can supply temporary examples in page memory, including text-bearing ad cards on websites with no saved rules. Reloading the page clears those examples. Direct matches may supply them again. Model predictions never become new samples. Each source can be paused under **What’s new → Learn from filters**. Pausing preserves saved manual examples. Explicit **Hide similar posts** rules operate independently.

| Location | What it holds | How to control it |
| --- | --- | --- |
| Page and worker memory | Feed text, links, recent comparisons and embeddings. A discovery snapshot can include up to 400 items from each eligible tab in the current window. | Reload the source tab to reset its temporary state. Refresh or close the discovery page to replace or discard its snapshot. |
| `chrome.storage.local` | Rules, learned manual examples, interest words, judgments, imported perspectives, trust relationships, preferences and saved source names, IDs and homepages. | Use the controls above, edit settings or remove saved sources. |
| Extension IndexedDB | **Enabled by default.** X and Substack source IDs and names, local dates, classifications, flags and fingerprints. No post body, full embedding or article URL is written here. | Open **值得订阅 → 信誉档案**. Pause with **跨天信誉**, delete one profile with **删除档案**, or erase all and pause with **清空档案**. |

Profiles reflect observed posts and folded cards. Private browsing is excluded from profile writes. The archive considers the last 90 local calendar days. Expired entries are purged on subsequent access. Stored identifiers and fingerprints may reveal interests. Treat them as personal data. Deleting one source allows future sampling. Pausing preserves existing profiles and switches suggestions to current-window samples.

**清空历史** in the popup clears recent offscreen samples for the page. It does not erase the persistent archive. The optional **导出个人判断** file contains your own author judgments, topics, reasons and dates. Review the JSON before sharing. Imported files do not authenticate their author. Avoid attaching a real export or browser profile to an issue.

### Retention, sharing and choices

Up to 200 offscreen samples per eligible tab can be reused for 30 minutes. Source profiles are limited to 320 sources, 64 observations per source and eight per source per day. Settings and saved sources persist until changed, cleared or removed with the extension. Local data is stored in your browser profile with no extra encryption layer supplied by FeedSieve. Uninstalling does not delete files you exported.

FeedSieve uses these data solely for the filtering, comparisons, source suggestions and V2EX features described here. It does not sell them, use them for advertising, train external models or assess creditworthiness. It does not upload or sync your reading history or notes. You control any exports. If you follow a link or choose to post a support request, the destination's own privacy policy applies. FeedSieve's handling of user data follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including its Limited Use requirements.

Updates appear on this page with a revised date. For questions, [open a project issue](https://github.com/NeiLianSheng/FeedSieve/issues/new). Issues are public. Omit personal information.

## 中文

**Chrome 商店版**保留 V2EX 阅读工具、本地标签和备注，不包含自动领取奖励功能。全新安装默认不下载规则。在「适用网站」可以分别开启 AdGuard 更新与网络规则订阅。下文列明各规则源会收到的信息。卸载扩展会移除其浏览器存储。GitHub 根据其[隐私声明](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)处理网络连接信息。

**内置广告过滤。** 扩展新增 `declarativeNetRequest`，供 Chrome 在本机拦截部分第三方广告资源。`networkAds` 开关默认关闭。Chrome 保存包含内置广告域名和发起域名设置的动态规则。发起域名设置也适用于可选订阅，覆盖子域名。关闭网络拦截、全局过滤或「推广广告」会移除正在生效的网络规则。净读不接收或记录单次请求。YouTube 赞助卡片在本机根据网页结构识别。

**可选的 uBlock Origin Lite 订阅**默认关闭。启用时也会打开网络拦截。首次启用、应用新选组、手动更新及每日检查时（含启动时补查），净读通过 `api.github.com/repos/uBlockOrigin/uBOL-home/releases/latest` 查询官方版本。版本或选组变化时，从 `raw.githubusercontent.com/uBlockOrigin/uBOL-home/` 对应版本下载目录和选中组的网络规则 JSON。GitHub 会收到 IP 地址等连接信息和请求的规则组名称，可能由此推断语言偏好。请求不携带凭据、来源页、浏览数据或个人过滤设置，仅使用兼容的拦截和放行条件，排除主框架导航及媒体请求，不执行远程代码。订阅规则可能同时影响第一方和第三方资源。

扩展在本机保存开关、选组、目录、数量、版本和更新状态，在 Cache Storage 缓存上次成功的兼容规则。Chrome 在本机保存生效的动态规则。关闭每日更新会保留缓存，仍可手动更新。暂停过滤会停止下载。关闭规则库会删除其规则和缓存，保留个人偏好。AdGuard 下载由独立开关控制。

为适应 X、Instagram 和 Substack 短帖的页面改版，净读会在当前页面内存中比对帖子标识和卡片内的元素位置。这种自动比对不保存模板。其他网站上主动确认的模板会在本机保存结构指纹，详见下文「页面诊断」。净读不会上传网页结构或重新训练模型权重。

本政策适用于 [NeiLianSheng 维护的净读 FeedSieve](https://github.com/NeiLianSheng/FeedSieve) Chrome 扩展。**内容分析在你的设备上进行。扩展不向开发者、广告商、模型提供方或其他第三方发送阅读数据。**

### 视频比对

在 X 和 Instagram 上，净读可以通过小尺寸画布和播放器音轨的临时副本，提取可见且正在播放的视频的亮度特征、频带特征，并读取可用字幕。画面和音轨与字幕比对默认开启，可在「内容增量」中分别关闭。可选的离线语音识别默认关闭，仅使用浏览器已安装的本地语言包。净读不使用麦克风，不上传音视频或转写文字，不保存录音录像。均衡模式可将短文本交给扩展内的本地模型处理。每个标签页在内存中最多保留 48 条指纹，包含哈希值和可选的向量，最长保留 30 分钟。可在弹窗中清空缓存或关闭标签页。

### V2EX 阅读增强

阅读增强使用当前页面已有的回复正文、作者、楼层和感谢数。Base64 解码在本机完成，结果作为纯文本插入页面，网站可以读取这些文本。净读不保存解码结果，也不会访问解码出的链接。

「适用网站 → V2EX」的偏好保存在 `chrome.storage.local`。阅读增强、自动解码、用户标签默认开启。标签和备注按 V2EX 用户名保存在当前浏览器配置中，切换登录账号后仍可使用。网站可能察觉标签按钮和标记状态。个人备注仅在扩展编辑页显示。关闭标签功能会保留记录，可在「管理用户标签和备注」中删除。

**自动签到（仅 GitHub 版）**默认关闭，仅在打开 `v2ex.com`、`www.v2ex.com` 或 `edge.v2ex.com` 的 HTTPS 标签页时运行。净读在本机安排各标签页依次检查。每个标签页只使用当前域名的登录会话请求同站的 `/mission/daily`，有可领取奖励时再请求 `/mission/daily/redeem`。浏览器向 V2EX 携带登录 Cookie，净读不保存 Cookie 或领取凭据。为避免三个域名重复领取，本机记录最近检查的 UTC 日期、已确认签到的用户名，以及最近一次失败时的用户名和时间。新一天的检查会替换旧记录。无痕窗口不显示标签，也不自动签到。以上功能无需新增浏览器权限。

### 微博作者黑名单

黑名单预置 72 个昵称，默认启用。对名单和开关的修改仅保存在 `chrome.storage.local`。过滤时在本机匹配页面提供的作者昵称、用户名和作者主页链接中的账号标识，不会向微博发送请求或更改账号设置。

导入的 TXT 文件只在本机读取，确认后仅保存新增条目。导出的 TXT 包含当前名单中的昵称、用户名和账号标识，可能反映个人偏好，分享前请先检查。

### 处理哪些信息

在支持的网站，净读读取当前页面地址、帖子文字、标题、用户名、刊物名称、链接和推广标记，用于执行过滤规则和比较消息变化。这些内容可能包含你登录网站后才能看到的信息。净读不申请 Chrome 浏览历史、Cookie、密码或私信收件箱的访问权限。

在 X 和 Substack 上，净读会检测帖子或折叠提示是否可见、停留了多久，以判断是否计入本地来源档案。可见约 1.2 秒后可能计入样本。模型、词表和运行代码随包提供。你手动输入的对照文字也由本地模型处理。推荐页结合本机偏好和样本排列候选来源。

净读无需账号，不接入统计服务或远程推理接口。[扩展清单](../extension/manifest.json)申请 `storage`、`contextMenus`、`alarms` 和 `declarativeNetRequest` 权限，并在普通 HTTP 和 HTTPS 网页上运行内容脚本。通用网页会在右击时识别内容块，已有规则或单帖屏蔽记录时会检查当前域名下的候选内容。域名用作本地存储键。通用适配器跳过表单和编辑区，未单独设置的域名由「适用网站 → 其他网站」控制，自定义开关优先。可全局暂停或在 Chrome 中限制网站访问权限。脚本在这些页面读取信息流卡片、添加标记和折叠内容。网站可能察觉布局变化。点击外链仍会正常访问对应网站。

**页面诊断** 在通用网页上可读取开放的 Shadow DOM。可主动开启本页直接嵌入的同源非沙箱框架扫描，选择仅留在内存，地址变化、刷新或暂停过滤时重置。诊断计数只在本地使用，页面可能察觉高亮和提示。确认保存模板后，净读在 `chrome.storage.local` 的 `web:<hostname>Layout` 下保存一个由标签名和子元素数量生成的哈希值，不包含文章文字、页面 HTML、选择器或网址路径。删除自定义网站会保留这个独立的键，可在原网站的「页面诊断 → 删除模板」清除。无痕窗口仅使用内存中的临时模板。无需新增权限或网络请求。

自定义网站在本机保存域名、可选显示名、启用状态和本站屏蔽词。添加网址时会丢弃路径、查询参数和片段。删除自定义网站会移除该条目和本站屏蔽词，独立保存的右键规则和单帖记录仍归原域名管理，直至单独移除。空存储键可能仍含域名。Instagram 规则文件在本机解析，确认导入后仅保存能识别的规则标识，不执行下载的脚本或样式。

AdGuard 更新在 **Chrome 商店版默认关闭**，在 **GitHub 版默认开启**，已明确保存的选择优先。开启后，在启用时按需检查、每天定时以及启动时发现更新已过期时，从 raw.githubusercontent.com 获取两个固定的公开 AdGuard 基础规则文件。手动更新也访问该地址。GitHub 会收到 IP 地址等普通连接信息。请求不携带凭据、来源页、浏览内容、用户规则或净读生成的身份标识。本机缓存元素 ID、类名、域名匹配和例外、Instagram 赞助标签、规则数量及更新时间和状态。已启用的网站会在本机按元素 ID 和类名匹配缓存规则。可在「适用网站 → AdGuard 规则」关闭更新并保留缓存，或移除规则源以停止请求并清空缓存。暂停页面过滤不会关闭更新。

选择「屏蔽这条帖子」时，净读在 `chrome.storage.local` 中按平台或域名分别保留最近 500 条帖子编号，或无编号卡片的本地指纹。指纹可由标识符、作者、正文、外链或媒体路径生成。Instagram 优先使用帖子短码，没有固定链接的 Reels 可使用作者与说明文字的指纹。单帖记录不保存原文或链接。可点击折叠条上的「撤销屏蔽」，或到设置中的「单条帖子」点击「全部撤销」。缺少可用标识的单帖只在当前页面内存中记录。

其他右键操作会在同一本机存储中按平台或域名单独保存规则。根据你的选择，规则会记录作者账号、选中文字（最多 64 字符）、外部域名，或用作相似样本的帖子正文（最多 600 字符，可能包含正文中的链接）。这些数据可能反映阅读兴趣。每个平台或域名的规则最多 300 条，其中相似样本最多 20 条，保留到主动移除为止。可在折叠条或设置中点击「撤销规则」。无痕窗口中新建的右键规则只在当前页面内存中生效。

**主动学习** 在普通窗口默认开启，无痕窗口停用。净读用固定模型在本机比较向量。每个平台或域名在 `chrome.storage.local` 保留最近 12 条有效手动屏蔽样本的帖子标识、384 维向量、特征指纹和文字长度。这些数据可能反映阅读兴趣，保留到被新样本替代、忘记、撤销或清除为止。点击「忘记样本」可删除该样本并保留原屏蔽。「单条帖子 → 全部撤销」同时清除所选网站的单帖屏蔽和对应样本。

直接命中屏蔽词或广告规则的帖子最多有 12 条作为当前页面内存中的临时样本，包括未设置规则的网站上有正文的广告卡片。刷新后清空临时样本，页面再次命中规则时可重新生成。模型推断结果不会成为新样本。两类来源可在「内容增量 → 主动学习」分别暂停，已保存的手动屏蔽样本会保留。右键「屏蔽相似内容」规则独立生效。

| 存储位置 | 内容 | 如何管理 |
| --- | --- | --- |
| 网页和后台内存 | 帖子文字、链接、临时对照和语义向量。推荐页可从当前窗口每个适用标签页汇总最多 400 条样本。 | 刷新来源页重置临时状态。刷新推荐或关闭推荐页可替换或丢弃汇总快照。 |
| `chrome.storage.local` | 规则、手动屏蔽学习样本、兴趣、个人判断、导入视角、推荐关系、偏好以及收藏来源的名称、标识和主页。 | 使用以上操作管理样本、在设置中编辑，或取消收藏。 |
| 扩展本机 IndexedDB | **默认启用。** X 和 Substack 来源标识、名称、本地日期、分类、信号和指纹。这里不写入帖子正文、完整向量或文章链接。 | 打开「值得订阅 → 信誉档案」。关闭「跨天信誉」暂停，点击「删除档案」删除单个来源，或「清空档案」全部删除并暂停。 |

档案来自浏览时看到的帖子或折叠提示，无痕窗口不写入。只计算最近 90 个自然日，过期数据在后续访问时清理。来源和指纹仍可能反映个人兴趣。删除某个来源后，再次浏览可能重新积累。暂停会保留已有档案，推荐只使用当前窗口样本。

弹窗「清空历史」仅清理当前页临时保留的屏幕外样本，长期档案需单独清除。「导出个人判断」包含本人填写的作者、话题、理由和日期，分享前请检查 JSON。导入文件没有身份认证。提交问题时请勿附上真实判断文件或浏览器配置目录。

### 保存、分享和选择

每个适用标签页最多复用 200 条移出屏幕的临时样本，比较期限为 30 分钟。长期档案最多记录 320 个来源，每个来源最多 64 条，每天最多 8 条。设置与收藏保留到你更改、清除或卸载扩展为止。数据保存在浏览器配置中，净读不另行加密。卸载不会删除你自行导出的文件。

这些数据仅用于上述信息流筛选、内容比较、来源推荐和 V2EX 功能。净读不出售数据，不用于广告、外部模型训练或信用评估，也不会上传或同步阅读历史和备注。是否对外分享导出文件由你决定。访问外链或主动提交反馈时，目标网站的隐私政策适用。净读对用户数据的处理遵守 [Chrome 网上应用店用户数据政策](https://developer.chrome.com/docs/webstore/program-policies/policies)，包括其中的有限使用要求。

政策变动会在本页更新并标明日期。如有疑问，可通过 [GitHub 项目反馈页](https://github.com/NeiLianSheng/FeedSieve/issues/new) 联系维护者。该页面公开可见，请勿提交个人信息。
