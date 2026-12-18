# Install FeedSieve

[简体中文](INSTALL.zh-CN.md) · [Project overview](../README.md)

Use desktop Chrome. The manifest specifies Chrome 109 as its minimum. Use a current version with WebAssembly SIMD for local inference. The interface is in Simplified Chinese. No npm, Python, development account or API key is required to use the extension.

## Load the unpacked extension

1. Download the Chrome ZIP if provided with a release, choose **Code → Download ZIP** on GitHub, or use a Git clone. Extract ZIP files completely into a permanent directory.
2. Locate `extension/manifest.json`. Keep the accompanying `local/` directory intact. A normal Git clone includes all the model files.
3. Open `chrome://extensions/` and switch on **Developer mode**.
4. Select **Load unpacked** and pick the **extension** folder itself. The right folder contains `manifest.json`, `popup.html`, `icons/` and `local/` side by side.
5. Pin **净读 · FeedSieve** from Chrome's extensions menu. Reload any open feed tabs.

See [Chrome's unpacked extension walkthrough](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

## First run

**Check inference without signing in.** Open the popup and choose **全部规则** (all rules) → **内容增量** (changes) → **跨语言** (cross-language example). The airport example should show **余弦相似度** (cosine similarity) and a duplicate result. Try **新数据** to compare changed numbers. [Example screen](images/semantic.png)

**Review before folding.** Choose **仅标注** to mark repeated reports. Standard spam filters are independent. On a feed, **查看理由** shows why a post was folded and **展开** reveals it. The default **折叠转述** folds likely repetitions.

**Discover sources.** Browse X or Substack list pages, then choose **值得订阅** → **刷新推荐**. The curated starter list (**精选刊物**) is available even without samples. Open **信誉档案** for local source profiles. History starts enabled. Disable **跨天信誉** before browsing if you only want current-window suggestions. [Data controls](PRIVACY.md)

**Configure trust.** In **内容增量**, select a platform. Leave the first recommender blank to recommend someone yourself. Add a second connection from that source. For X, enter handles. For Substack, enter a publication domain or an @handle for Notes. Each step may be limited to topics.

## Resource settings

| Setting under 本地语义识别 | Automatic analysis |
| --- | --- |
| 均衡 · Balanced | Visible items and a 300 px margin, batches of up to 3 |
| 节能 · Eco | Visible items, one at a time |
| 仅文字规则 · Text rules | Skips model inference during browsing. Use this to reduce memory pressure. |

The manual comparison button can still request the model. Disabling semantic inference and pausing source history are separate controls.

## Upgrade or remove

Replace the contents of the **same installed directory** with the new contents of `extension/`. Older ZIPs may have called that directory `FeedSieve/`. Keep the original path. If using a Git clone, update the same checkout. Click **Reload** on the extension card and refresh the site tabs. Avoid uninstalling during an upgrade. Exporting personal judgments only backs up those rules.

To remove the extension, choose **Remove** on its Chrome card. Treat extension-local settings and history as lost after removal.

## Troubleshooting

- **Missing manifest** — Extract the ZIP and select the folder directly containing `manifest.json`.
- **No filtering** — Check the master switch, supported site, Chrome site access and per-site toggle. Refresh the tab. Substack coverage includes `substack.com`, its subdomains, `magazine.sebastianraschka.com`, `www.interconnects.ai`, `newsletter.pragmaticengineer.com` and `www.oneusefulthing.org`. Individual article bodies are excluded.
- **No semantic result** — Check the full `local/` folder and try the built-in sample. Very short, long, truncated or media-heavy posts may be skipped. Text rules remain available.
- **No source history** — Leave eligible posts visible for a few seconds in a regular window, then refresh recommendations. **档案不可用** means the archive could not be opened. Retry in a regular Chrome profile with local storage available. Current-window suggestions remain available.
