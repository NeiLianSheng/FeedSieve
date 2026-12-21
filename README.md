<p align="center"><img src="extension/icons/mark.svg" width="78" alt="FeedSieve"></p>

<h1 align="center">FeedSieve · 净读</h1>
<p align="center"><strong>Less noise. More signal.</strong></p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/INSTALL.md">Installation</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="LICENSE">MIT</a></p>

FeedSieve is a Chrome extension that groups repeated posts, flags meaningful changes, and helps you decide whom to follow on X and Substack. It runs locally, including the multilingual model.

**[Download FeedSieve v1.9.1 for Chrome](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.9.1/FeedSieve-1.9.1-chrome.zip)** · [Release notes](https://github.com/NeiLianSheng/FeedSieve/releases/tag/v1.9.1) · [SHA-256 checksums](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.9.1/FeedSieve-1.9.1-SHA256SUMS.txt)

**What changed since I last read this?** Imagine a laptop launch appears in your feed in two languages. Both posts claim 30% longer battery life. A third reports 40%. FeedSieve can fold the translation and leave the changed number visible for review.

<p align="center"><img src="docs/images/semantic-feed.png" width="550" alt="Simulated X feed. Repeated translations are folded and a changed battery-life figure remains visible."></p>

## What’s new in v1.9.1

- Weibo author filters now cover Super Topic bylines and desktop search results. Reload open Weibo tabs to apply the fix. Existing blocklists are preserved. No new Chrome permissions are required.

### Changes in v1.9.0

- **Weibo author blocklist.** The desktop feed now matches display names, usernames and profile IDs. The list starts enabled with 72 entries. Review or disable it under **Filter rules**.
- **TXT files.** Export your list or preview and merge a [UTF-8 rule file](docs/weibo-blocklist.txt). Existing entries and your switch setting are preserved. No new Chrome permissions are required.

### Changes in v1.8.0

- **Site controls.** Right-click posts on Instagram and other websites. Add, rename, disable or remove custom hosts and edit their muted words.
- **Local learning.** FeedSieve uses examples to find similar posts. Review or remove examples in settings. The bundled model weights stay unchanged. Substack counts now exclude inactive feed views.
- **Layout changes.** When the usual text field disappears on X, Instagram or Substack Notes, FeedSieve looks for a single body in the same position in at least two distinct posts with stable identifiers. It rechecks the layout on each scan and skips ambiguous matches. A redesign that removes recognizable cards or identifiers may still need an extension update.

**Upgrading from v1.7.2** expands access to ordinary HTTP and HTTPS pages and adds `alarms` for daily AdGuard filter updates. Updates are on by default. You can pause them or remove the integration under **Sites**. [Read the privacy policy](docs/PRIVACY.md).

## How to read the popup count

The popup updates as posts load, disappear, expand or collapse. You can keep typing a muted word while the numbers change.

**2 collapsed out of 16** means two of the 16 posts currently loaded on the page are folded. A manually hidden post and a keyword match each count once. Expanding either one drops the count to one. As you scroll, sites such as X may remove older posts, so both numbers can go down.

<details>
<summary>See the popup on a simulated 16-post feed</summary>

![FeedSieve popup showing two collapsed posts out of sixteen](docs/images/counts-en.png)

</details>

The popup subscribes to changes only while open.

## Right-click filters on any website

Refresh open tabs after upgrading. Chrome’s internal pages, the Web Store and content inside frames are outside this feature.

On Instagram, right-click a photo, caption or Reel. Elsewhere, try an article, paragraph, list item, link or image. Use **Settings → Posts hidden by right-click** to select a platform or hostname and undo a rule. **Sites → Other websites** controls the general adapter. It checks a clicked block and applies saved rules for that hostname to up to 600 candidate blocks per pass. Forms and editors are excluded. Some pages expose too little information to identify an author, caption or external domain.

### Custom sites

Open **Settings → Sites → Add site**. Paste a URL or hostname, optionally name the site and enter one muted word per line. You can edit, switch off or delete a site, or test its words in the post preview. Built-in platforms keep their existing controls.

Adding `https://forum.example/news` covers every page on `forum.example`. Paths and query strings are discarded. Add subdomains separately. Custom switches override **Other websites**. The global pause always wins. Changing or removing a host keeps its existing right-click rules on the original host. Removed hosts use **Other websites** again.

### AdGuard filters across websites

**Settings → Sites → AdGuard filters** checks the [generic](https://github.com/AdguardTeam/AdguardFilters/blob/master/BaseFilter/sections/general_elemhide.txt) and [site-specific](https://github.com/AdguardTeam/AdguardFilters/blob/master/BaseFilter/sections/specific.txt) sections of AdGuard Base daily. All enabled sites use literal class names, IDs and corresponding domain exceptions. Instagram also uses multilingual sponsorship labels. Complex selectors, scripts and network filtering are unsupported. Turn off Sponsored posts to disable matching. Pausing updates keeps cached filters. Removing AdGuard clears downloaded rules and stops requests until you re-enable it. Personal rules remain separate.

### Manual Instagram imports

- Right-click a home feed image, video or caption and choose **FeedSieve → Hide this post**. If the extension icon shows `!`, reload the page and check Chrome site access.
- In **Settings → Filter rules → Posts hidden by right-click**, select Instagram and expand **Import Instagram filters**. Preview the suggested posts filter, paste rules or load the [example TXT file](docs/instagram-filters.txt). Review new, duplicate and skipped counts before importing.
- Only recognized suggestion labels, sponsorship labels and ad redirects are converted to reversible local filters. Imported scripts, styles, regular expressions and network rules never run. Posts without recognizable labels may need manual hiding.

### V2EX reading tools

At the top of a topic's replies, FeedSieve lists up to three visible replies with the most thanks on the current page. Click an entry or a quoted excerpt to jump to the original reply. Use your browser's Back button to return. For replies starting with `@username #number`, FeedSieve checks both the author and the reply number. A username alone gets a preview only when it matches a single earlier reply on this page. Filtered replies stay out of previews while folded.

Choose **Show full reply** to expand a long reply. Direct links to a reply open it in full. These tools are on by default. Inspired by [V2EX Polish](https://github.com/coolpace/V2EX_Polish).

Under **Settings → Sites → V2EX**, you can switch the reading tools and the following features on or off independently of your filters. The V2EX filters, reading tools and tags apply to `v2ex.com`, `www.v2ex.com` and `edge.v2ex.com`. All three support auto check-in over HTTPS. Once a tab confirms a check-in, other tabs skip that account for the rest of the UTC day.

- **Decode Base64 automatically** is on by default. Decoded UTF-8 text appears below topics and replies. The original stays intact. Click **Decoded Base64** to collapse the result.
- **Member tags and private notes** are on by default. Click **+ Tag** beside an author in a list, topic or reply to open the extension editor. Tags appear beside usernames. Only the editor shows notes. Expand **Manage member tags and notes** to edit or delete entries.
- **V2EX auto check-in** is off by default. Enable it to claim your daily reward when you visit V2EX while signed in. An open tab also checks after the next UTC day begins. With no V2EX tabs open, the check waits until your next visit. If check-in is unconfirmed, review [daily missions](https://www.v2ex.com/mission/daily). Incognito windows skip member tags and auto check-in.

### Weibo author blocklist

Under **Settings → Filter rules → Weibo author blocklist**, expand **Manage list** to add or remove display names or usernames. The leading `@` is optional. The filter starts enabled with 72 display names. Turning it off keeps the list and leaves right-click rules in effect.

Use **Export TXT filters** to save your current list or edit the [preset TXT file](docs/weibo-blocklist.txt). Use UTF-8 text up to 1 MB with one display name, `@username` or numeric UID per line. Choose **Import TXT filters**, review the additions and counts of duplicates and skipped lines, then select **Confirm import**. Only new entries are added. The switch stays unchanged. Review your preferences before sharing the file.

Weibo desktop feeds, profiles and search results (`s.weibo.com`) share the Weibo switch and rules. Regular and Super Topic posts match the main author's full display name, username or UID from byline links, regardless of case. Mentions, quoted authors and search profile cards do not trigger author filters. Keep words, preferred authors and the main post on detail pages remain protected. Reload open Weibo and search tabs after updating.

## Right-click actions

Right-click a post on X / Twitter and open **FeedSieve**. For example, if several accounts keep promoting the same shop, right-click the shop link and choose **Block this domain**. Other posts from those accounts stay visible unless another rule matches. These actions affect your local view. They leave your account and follows unchanged.

| Action | How it works |
| --- | --- |
| Hide this post | Fold this post. Use **Show** for a temporary look. Eligible text also provides a sample when learning is enabled. |
| Mute this author | Match the identified author handle or display name. Some sites do not expose a stable handle. |
| Mute selected text | Select up to 64 characters in the main post before right-clicking. Matching is case-insensitive. |
| Hide similar posts | Save up to 600 characters locally. The model can match translations and paraphrases on any site. Text matching continues when inference is off. |
| Block this domain | Right-click an external link or a post with one external domain. The www prefix is ignored. Other subdomains match separately. Short links are never fetched. |

**Remove rule** on a notice rechecks every affected post. You can also remove rules in **Posts hidden by right-click** in settings. **Individual posts → Undo all** clears that site's individual hides and their learned samples. Keep words, preferred authors and the main post on detail pages take priority over broader rules.

### Learn from filters

**What’s new → Learn from filters** has two independent switches, both enabled by default. The bundled multilingual MiniLM compares text vectors on device. Its weights stay fixed. Samples are separate for each platform or hostname.

- **Posts I hide** keeps vectors and fingerprints for the latest 12 eligible hides. Undoing the hide deletes its sample. Learning starts with new actions because previously saved IDs contain no post text.
- **Muted words and ads** uses up to 12 direct matches on this page, including text-bearing cards matched by AdGuard. Standalone ad slots, image-only posts and model predictions never teach the filter.

For example, hiding a flight cancellation in Chinese can also fold its English translation. Balanced requires a similarity of at least 0.90 and Eco requires 0.94. Detected changes in numbers, links or negation prevent a learned match. Choose **Why?** to see the score or **Forget sample** to stop using an example while keeping the original hide. **Label only** previews matches. **Text only** stops automatic inference. Direct rules still apply.

**Upgrading from v1.5.0?** Chrome now uses the `contextMenus` permission for these actions. This release also recognizes newer X timeline layouts and labeled carousel ads. It handles posts in a thread separately and keeps quoted text out of main-post keyword matching.

FeedSieve remembers up to 500 individual hides and 300 rules per platform or hostname on this device. Up to 20 of those rules can be similarity samples. Choosing **Hide similar posts** saves the selected post’s text locally, separately from source history. [Manage your data](docs/PRIVACY.md)

## English and Simplified Chinese

FeedSieve follows Chrome’s display language. Chinese locales use Simplified Chinese, and other locales use English. Use the **globe** in the popup or the **Language** menu in settings or Discover to switch. Choose **Browser default** to follow Chrome again.

Your choice stays in this browser. Feed labels and explanations update in open tabs without clearing the comparison history. Posts, keywords and personal notes stay in their original language.

<details>
<summary>Preview the English settings and language selector</summary>

![FeedSieve filter rules with English selected in the sidebar](docs/images/settings-en.png)

</details>

## Try it in a minute

1. Extract `FeedSieve-1.9.1-chrome.zip` to a permanent folder, or use the source directory.
2. Open `chrome://extensions/` in desktop Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select [`extension/`](extension/), the folder containing `manifest.json`. Keep it in place.
4. Refresh open tabs. In the extension popup, go to **All rules** → **What’s new** → **Cross-language** to [compare two sample posts](docs/images/compare-en.png).

**Upgrading?** Copy the new `extension/` contents, including `_locales/` and `local/`, into your existing extension folder. Select **Reload** in Chrome and refresh feed tabs. Keep the original installation path to preserve local data.

No build, API key or separate model download is required. The offline assets take about 130 MiB on disk. See the [installation guide](docs/INSTALL.md) for updates, lower-memory settings and troubleshooting.

## What it does

| Where | What you can do |
| --- | --- |
| X / Twitter and Substack | Compare paraphrases and translations. Inspect differences in figures, sources and follow-ups. Expand any folded post. |
| X accounts, Substack publications and Notes authors | Open **Discover** to review suggestions, inspect sample links and save sources locally. |
| All supported feeds | Filter labeled promotions, engagement bait and spam. Add personal rules for authors, topics or keywords. |

Other supported feeds include Instagram, Reddit, Weibo, Zhihu, Baidu Tieba, V2EX and Hacker News. Substack coverage includes `substack.com`, its subdomains and [four listed custom domains](docs/INSTALL.md). FeedSieve uses the cards and excerpts already in the page. Site redesigns and truncated posts can affect results.

## How a source earns a recommendation

A new source can appear based on the current window. Once a source has samples on two days, its history takes over. A historical recommendation needs at least three distinct retained items across at least two days, plus recent supporting signals. The score combines the share of retained items, supporting material, new information, topic preferences and a trust path you configure.

- **Trust is scoped.** Each platform has its own graph. Only the shortest qualifying path counts, up to three hops. Removing a connection changes the next calculation.
- **Older evidence fades.** The default weight halves every 14 days. Reopening the same post gives it no extra vote while its fingerprint remains in the archive.
- **You decide.** Scores reflect your reading sample. They cannot verify a claim, measure an author's expertise or predict the value of a paid subscription. FeedSieve never follows, pays or subscribes on your behalf.

[View a sample profile](docs/images/profiles.png) · [Read the scoring rules](docs/RANKING.md) · [See the discovery page](docs/images/discover-en.png)

## Local data and performance

**History is enabled by default.** The local archive holds source names, identifiers, dates, classification signals and fingerprints. It excludes post bodies, article URLs and full embeddings. Review up to 90 days of samples in **Discover → Profiles**. Turn off **Source history** to pause, or choose **Clear history** to erase and pause. [Data and permissions](docs/PRIVACY.md)

A shared worker loads the model on demand. **Eco** limits feed inference to visible posts. Similarity samples share the same inference queue and vector cache. **Text only** skips automatic model inference. The reputation archive reuses existing results. [Resource limits and measurements](docs/RANKING.md)

## Develop

The extension uses Manifest V3, plain JavaScript and a bundled WebAssembly runtime. Run `npm test` with Node.js 22 or newer for asset checks and unit tests. No dependency installation is needed for that command. See [Contributing](CONTRIBUTING.md) for browser tests, source layout and packaging.

## License

Original FeedSieve code and documentation use the [MIT License](LICENSE). The bundled MiniLM model, tokenizer data and ONNX Runtime files have [separate terms and notices](THIRD_PARTY_NOTICES.md).
