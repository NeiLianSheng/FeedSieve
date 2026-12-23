# Contributing · 参与开发

Use the source checkout for development. The Chrome release ZIP omits development tools. 开发请使用仓库源码，Chrome 发布包不含测试和打包工具。

## Local checks · 本地检查

Use Node.js 22+ from the repository root. The first command is dependency-free. It verifies syntax, manifest resources, local documentation links and SHA-256 digests, then runs the rule, trust, reputation and localization suites.

```sh
npm test
```

For optional browser tests, install the locked development dependency and Chromium. These tests use fresh profiles and simulated feed pages. No social media login is required.

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

在根目录用 Node.js 22 或更高版本运行 `npm test`，无需安装依赖。第二组命令会安装 Playwright 和 Chromium，使用模拟页面、真实本地模型和隔离的浏览器配置运行测试。测试产物保存在忽略的 `test-results/`，可在测试结束后清理。Windows 上建议使用较短的目录名，避免临时配置路径过长。

## Source map · 源码导航

| Under `extension/` | Responsibility · 职责 |
| --- | --- |
| `sites.js`, `content.js` | Extract feed items, observe visibility, display decisions · 识别内容、可见性与折叠交互 |
| `context-menu.mjs`, `x-blocks.js` | X context menu, rule storage and matching · X 右键菜单、规则保存与匹配 |
| `engine.js`, `increment.js` | Rules, trust paths and duplicate comparisons · 过滤、信任链与增量识别 |
| `semantic-worker.js`, `local/` | Shared model and packaged runtime · 共享本地推理 |
| `discovery.js`, `reputation.js`, `profile-store.mjs` | Ranking, decay and IndexedDB · 推荐、衰减和存储 |
| `i18n.js`, `ui-en.js`, `_locales/` | Language selection, English messages and Chrome metadata · 语言选择、英文文案与扩展元数据 |
| `popup.*`, `options.*`, `x-options.js`, `discover.*` | Extension UI · 弹窗、设置与推荐界面 |

## Optional model rebuild · 可选的模型重打包

The runtime already ships in the repository. To inspect the conversion, use Python 3.12 in an isolated environment with the tested versions `onnx==1.17.0`, `onnxruntime==1.26.0` and `numpy==2.4.5`. Copy the two pinned upstream inputs from [the asset notice](extension/local/NOTICE.txt) into a separate directory as `model_quantized.onnx` and `tokenizer.json`. Use the `dist` directory of the npm package `onnxruntime-web@1.22.0` as the second argument.

```sh
python scripts/repack.py /path/to/inputs /path/to/onnxruntime-web/dist dist/rebuilt
```

The output directory must be new. The script checks input and output hashes. If only the ORT encoder serialization differs, it checks two fixed output samples and reports the difference. Review any changed bytes and rerun browser tests before updating packaged files.

日常安装无需转换模型。重打包时请使用独立环境和新的输出目录。脚本会校验上游文件和生成物。若仅编码器的序列化字节不同，会提示差异并比较两组固定输入的输出。样本对比不能证明模型完全等价。更新内置资源前请复核差异，并重新执行浏览器测试。

## Review and release · 提交与发布

Include a minimal synthetic example for a changed rule. Check both a duplicate and a meaningful update. Explain new permissions, persistent fields or resource costs. Keep the two READMEs and installation guides in sync. Do not submit real timelines, local browser profiles, personal exports or credentials.

修改规则时请提供可复现的模拟样本，同时覆盖重复和真实变化。说明新增权限、持久化字段或资源开销，保持中英文说明同步。请勿提交真实信息流、浏览器配置、个人导出或密钥。

To package a release, check version fields in the manifest and npm files, run the tests, then use Python 3.10+ from the root.

```sh
python scripts/package.py
```

The Chrome ZIP and SHA-256 file appear in `dist/`. Extract the ZIP and load `extension/` once before publishing. Retain all third-party notices. The workflow checks and packages locally on the runner. It does not publish releases.

发布前核对版本并运行测试。使用 Python 3.10 或更高版本执行打包脚本，在 `dist/` 中获取安装包和校验文件。请解压后加载 `extension/` 复核，保留第三方许可。持续集成只做检查与打包，不会自动发布。

For a local Chrome Web Store build, run `python -B scripts/package_store.py`. Load the extracted ZIP root. This variant includes an offline privacy policy, excludes V2EX daily claims and starts with rule downloads off. Run `node tests/v2ex-tools.cjs --store <extracted-directory>` and `node tests/ubol-browser.cjs <extracted-directory>` against it. The script does not upload anything.

执行 `python -B scripts/package_store.py` 生成本地商店包。解压后加载根目录，按上面的命令验证。商店包内含离线隐私政策，不含 V2EX 自动签到，首次安装默认关闭规则下载。打包脚本不会上传或送审。
