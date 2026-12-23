# Third-party notices · 第三方许可

The root [MIT License](LICENSE) covers FeedSieve's original work. Keep the notices and corresponding licenses below with redistributed assets. FeedSieve 的 MIT 协议适用于原创部分，分发随附资源时请一并保留相应许可和声明。

The [network list index](extension/ubol-catalog.json) records identifiers, display names and counts from the [uBlock Origin Lite Chromium catalog, 2026.1218.1630](https://github.com/uBlockOrigin/uBOL-home/blob/2026.1218.1630/chromium/rulesets/ruleset-details.json) by Raymond Hill and contributors ([upstream license](https://github.com/uBlockOrigin/uBOL-home/blob/2026.1218.1630/chromium/LICENSE.txt)). The installer contains no upstream filter payloads or engine code. Optional subscriptions fetch network data directly from the official project. Individual lists retain their respective authors and terms. The catalog links to their home pages.

[网络规则目录](extension/ubol-catalog.json)仅记录上述版本的标识、名称和数量。安装包不含上游过滤规则正文或引擎代码。启用订阅后从官方项目直接下载网络规则数据。各列表保留各自的作者署名和许可条款，来源主页见上游目录。

| Component | Files in `extension/local/` | License and provenance |
| --- | --- | --- |
| Sentence Transformers multilingual MiniLM L12 v2, quantized by Xenova | `encoder.ort`, `rows-*.bin`, `vocab.bin` | [Apache 2.0](extension/local/Apache-2.0.txt) · [Model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) · [Pinned model conversion](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/tree/2c4055b12046f11709e9df2c122e59ffbdc2f900) |
| ONNX Runtime Web 1.22.0, Microsoft Corporation | `ort.mjs` and `ort-wasm-simd-threaded.{mjs,wasm}` | [MIT](extension/local/ORT-License.txt) · [Third-party notices](extension/local/ORT-Notices.txt) · [Upstream release](https://github.com/microsoft/onnxruntime/tree/v1.22.0) |

The [asset notice](extension/local/NOTICE.txt) records original input hashes and changes to the graph, vocabulary, embedding layout and JavaScript loaders. The model was repackaged for local CPU inference. FeedSieve implements the tokenizer in `tokenizer.mjs`. Playwright is used only for optional browser tests and is excluded from Chrome distributions.

[模型资源说明](extension/local/NOTICE.txt)记录了原始输入校验值、模型图和词表的改动，以及加载器的修改。可选浏览器测试使用的 Playwright 不随 Chrome 安装包发布。
