# Install FeedSieve

[简体中文](INSTALL.zh-CN.md) · [Project overview](../README.md)

Use desktop Chrome. The manifest specifies Chrome 109 as its minimum. Use a current version with WebAssembly SIMD for local inference. The interface is available in English and Simplified Chinese. No npm, Python, development account or API key is required to use the extension.

## Load the unpacked extension

These instructions cover the GitHub ZIP. The separate Chrome Web Store build keeps V2EX reading tools and notes, omits auto check-in and defaults to no rule downloads. You can enable AdGuard updates or network lists under **Settings → Sites**.

Version 1.10.0 adds `declarativeNetRequest`. Chrome may ask you to confirm content blocking on install or upgrade. Network filtering defaults to off. Enable it under **Sites → Ad filtering**. YouTube ad cards follow **Sponsored posts**. Refresh open pages after reloading the extension.

To subscribe to [uBlock Origin Lite network lists](../README.md#ublock-origin-lite-network-lists), enable them under **Sites → uBlock Origin Lite** and wait for the version and loaded count. Use Chrome 121+ for the recommended set. Initial download requires GitHub access. If you reach Chrome's limit, choose fewer lists and click **Apply selection**.

The [v1.10.1 Chrome ZIP](https://github.com/NeiLianSheng/FeedSieve/releases/download/v1.10.1/FeedSieve-1.10.1-chrome.zip) includes the [Weibo blocklist](weibo-blocklist.txt), enabled by default. Review or disable it under **Filter rules → Weibo author blocklist**. Scheduled AdGuard downloads use `alarms`. Disable updates or remove AdGuard under **Sites**.

1. Download the Chrome ZIP if provided with a release, choose **Code → Download ZIP** on GitHub, or use a Git clone. Extract ZIP files completely into a permanent directory.
2. Locate `extension/manifest.json`. Keep the accompanying `local/` directory intact. A normal Git clone includes all the model files.
3. Open `chrome://extensions/` and switch on **Developer mode**.
4. Select **Load unpacked** and pick the **extension** folder itself. The right folder contains `manifest.json`, `popup.html`, `icons/` and `local/` side by side.
5. Pin **FeedSieve** from Chrome's extensions menu. Reload any open feed tabs.

See [Chrome's unpacked extension walkthrough](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

## Interface language

The popup, settings, Discover and feed labels follow Chrome’s display language. Chinese locales use Simplified Chinese. Other locales use English. Choose the globe in the popup or the Language menu in settings or Discover to override it. The choice is saved locally. Choose Browser default to follow Chrome again. Posts and your own entries stay in their original languages. The extension name in Chrome is controlled by Chrome.

## First run

**Check inference without signing in.** Open the popup and choose **All rules** → **What’s new** → **Cross-language**. The airport example should show **Cosine similarity** and a duplicate result. Try **New data** to compare changed numbers. [Example screen](images/compare-en.png)

**Review before folding.** Choose **Label only** to mark repeated reports. Standard spam filters are independent. On a feed, **Why?** shows why a post was folded and **Show** reveals it. The default **Collapse repeats** folds likely repetitions.

**Discover sources.** Browse X or Substack list pages, then choose **Discover** → **Refresh**. The curated starter list (**Editors’ picks**) is available even without samples. Open **Profiles** for local source profiles. History starts enabled. Disable **Source history** before browsing if you only want current-window suggestions. [Data controls](PRIVACY.md)

**Configure trust.** In **What’s new**, select a platform. Leave the first recommender blank to recommend someone yourself. Add a second connection from that source. For X, enter handles. For Substack, enter a publication domain or an @handle for Notes. Each step may be limited to topics.

**Learn from filters.** Under **What’s new → Learn from filters**, you can pause learning from manual hides or from muted words and ads independently. Hide a post with a full caption, then check similar posts on the same site. **Why?** shows the similarity score. **Forget sample** keeps the original hide. **Undo hide** on the original post removes both.

## Resource settings

| Local semantic matching | Automatic analysis |
| --- | --- |
| Balanced | Visible items, plus a 300 px margin on X and Substack, batches of up to 3 |
| Eco | Visible items, one at a time |
| Text only | Skips model inference during browsing. Use this to reduce memory pressure. |

The manual comparison button can still request the model. Disabling semantic inference and pausing source history are separate controls.

## Upgrade or remove

Replace the contents of the **same installed directory** with the new contents of `extension/`. Older ZIPs may have called that directory `FeedSieve/`. Keep the original path. If using a Git clone, update the same checkout. Click **Reload** on the extension card and refresh the site tabs. Avoid uninstalling during an upgrade. Exporting personal judgments only backs up those rules.

To remove the extension, choose **Remove** on its Chrome card. Treat extension-local settings and history as lost after removal.

## Troubleshooting

- **Missing manifest** — Extract the ZIP and select the folder directly containing `manifest.json`.
- **No filtering** — Check the master switch, supported site, Chrome site access and per-site toggle. Refresh the tab. Substack coverage includes `substack.com`, its subdomains, `magazine.sebastianraschka.com`, `www.interconnects.ai`, `newsletter.pragmaticengineer.com` and `www.oneusefulthing.org`. Individual article bodies are excluded.
- **No semantic result** — Check the full `local/` folder and try the built-in sample. Very short, long, truncated or media-heavy posts may be skipped. Text rules remain available.
- **No source history** — Leave eligible posts visible for a few seconds in a regular window, then refresh recommendations. **History unavailable** means the archive could not be opened. Retry in a regular Chrome profile with local storage available. Current-window suggestions remain available.
