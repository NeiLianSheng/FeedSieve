<p align="center"><img src="extension/icons/mark.svg" width="78" alt="FeedSieve"></p>

<h1 align="center">FeedSieve · 净读</h1>
<p align="center"><strong>Less noise. More signal.</strong></p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/INSTALL.md">Installation</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="LICENSE">MIT</a></p>

FeedSieve is a Chrome extension that groups repeated posts, flags meaningful changes, and helps you decide whom to follow on X and Substack. It runs locally, including the multilingual model.

**[Download FeedSieve v1.7.2 for Chrome](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.7.2/FeedSieve-1.7.2-chrome.zip)** · [Release notes](https://github.com/NeiLianSheng/FeedSieve/releases/tag/v1.7.2) · [SHA-256 checksums](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.7.2/FeedSieve-1.7.2-SHA256SUMS.txt)

**What changed since I last read this?** Imagine a laptop launch appears in your feed in two languages. Both posts claim 30% longer battery life. A third reports 40%. FeedSieve can fold the translation and leave the changed number visible for review.

<p align="center"><img src="docs/images/semantic-feed.png" width="550" alt="Simulated X feed. Repeated translations are folded and a changed battery-life figure remains visible."></p>

## What’s new in v1.7.2

- **Substack** now matches muted words in newer article previews, video titles and Notes. When a Note links to an article, FeedSieve keeps the Note’s own text and author separate from the preview.
- **Zhihu** filters additional sponsored cards in the home feed. A discussion that mentions ads stays visible unless it matches another rule.
- **Baidu Tieba** recognizes threads and standalone ads in the redesigned list. It checks each card again when the site reuses it as you scroll.

This update keeps the same permissions, site access and local storage fields as v1.7.1.

## How to read the popup count

The popup updates as posts load, disappear, expand or collapse. You can keep typing a muted word while the numbers change.

**2 collapsed out of 16** means two of the 16 posts currently loaded on the page are folded. A manually hidden post and a keyword match each count once. Expanding either one drops the count to one. As you scroll, sites such as X may remove older posts, so both numbers can go down.

<details>
<summary>See the popup on a simulated 16-post feed</summary>

![FeedSieve popup showing two collapsed posts out of sixteen](docs/images/counts-en.png)

</details>

The popup subscribes to changes only while open.

## Right-click filters on X

Right-click a post on X / Twitter and open **FeedSieve**. For example, if several accounts keep promoting the same shop, right-click the shop link and choose **Block this domain**. Other posts from those accounts stay visible unless another rule matches. These actions only filter your local X feed. They leave your account and follows unchanged.

| Action | How it works |
| --- | --- |
| Hide this post | Fold just this post. Use **Show** for a temporary look. |
| Mute this author | Match the main post's handle. Quoted authors are unaffected. |
| Mute selected text | Select up to 64 characters in the main post before right-clicking. Matching is case-insensitive. |
| Hide similar posts | Save the post text as a local sample of up to 600 characters. Semantic matching can find translations. Text matching continues when inference is off. |
| Block this domain | Right-click an external link or a post with one external domain. The www prefix is ignored. Other subdomains match separately. Short links are never fetched. |

**Remove rule** on a notice rechecks every affected post. You can also remove rules in **Posts hidden by right-click** in settings. **Individual posts → Undo all** clears only individual hides. Keep words, preferred authors and the main post on detail pages take priority over broader rules.

**Upgrading from v1.5.0?** Chrome now uses the `contextMenus` permission for these actions. Site access is unchanged. This release also recognizes newer X timeline layouts and labeled carousel ads. It handles posts in a thread separately and keeps quoted text out of main-post keyword matching.

FeedSieve remembers up to 500 individual hides and 300 rules on this device. Up to 20 of those rules can be similarity samples. Choosing **Hide similar posts** saves the selected post’s text locally, separately from source history. [Manage your data](docs/PRIVACY.md)

## English and Simplified Chinese

FeedSieve follows Chrome’s display language. Chinese locales use Simplified Chinese, and other locales use English. Use the **globe** in the popup or the **Language** menu in settings or Discover to switch. Choose **Browser default** to follow Chrome again.

Your choice stays in this browser. Feed labels and explanations update in open tabs without clearing the comparison history. Posts, keywords and personal notes stay in their original language.

<details>
<summary>Preview the English settings and language selector</summary>

![FeedSieve filter rules with English selected in the sidebar](docs/images/settings-en.png)

</details>

## Try it in a minute

1. Extract `FeedSieve-1.7.2-chrome.zip` to a permanent folder, or use the source directory.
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

Other supported feeds include Reddit, Weibo, Zhihu, Baidu Tieba, V2EX and Hacker News. Substack coverage includes `substack.com`, its subdomains and [four listed custom domains](docs/INSTALL.md). FeedSieve uses the cards and excerpts already in the page. Site redesigns and truncated posts can affect results.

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
