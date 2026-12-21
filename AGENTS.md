# FeedSieve 开发指南

本指南适用于整个仓库。先读 [贡献指南](CONTRIBUTING.md) 中与任务相关的部分，再对照当前源码和测试。修改前用 `git status --short` 确认已有工作，保留与任务无关的改动。

## 约束设计与决策原则

1. 使用完成任务所必需的最小有效约束集合。
2. 区分硬约束、软约束和动态约束。
3. 禁止将单次异常直接升级为全局规则。
4. 新增约束必须明确其适用范围与解决的问题。
5. 优先分析现有约束是否错误、重复或冲突。
6. 允许在明确边界内自主选择实现路径。
7. 对不确定的信息保留不确定性，禁止虚构。
8. 所有重要判断应具备可验证的依据。
9. 主动寻找能够推翻当前判断的反例。
10. 定期评估约束的有效性及维护成本。
11. 历史经验应经过验证后才能推广。
12. 不得自行削弱安全、权限及数据完整性约束。

## 按任务选择技能

按需读取下表中对应的 `SKILL.md`。用户也可以用 `$技能名` 指定，例如 `$systematic-debugging`。简单修改直接处理。多个技能适用时，只组合当前任务需要的步骤。

| 任务 | 项目技能 |
| --- | --- |
| 拆解多步骤需求，明确影响范围和验收方法 | [writing-plans](.agents/skills/writing-plans/SKILL.md) |
| 实现新行为，或用回归测试固定已复现的缺陷 | [test-driven-development](.agents/skills/test-driven-development/SKILL.md) |
| 调查异常、间歇性故障或测试失败 | [systematic-debugging](.agents/skills/systematic-debugging/SKILL.md) |
| 检查差异、评估回归风险或准备评审材料 | [requesting-code-review](.agents/skills/requesting-code-review/SKILL.md) |
| 分析耦合、划分职责或分步重构 | [improve-codebase-architecture](.agents/skills/improve-codebase-architecture/SKILL.md) |
| 审查或调整现有界面的布局、交互和可访问性 | [improve-ui](.agents/skills/improve-ui/SKILL.md) |

遵循用户要求的交付范围。仅要求分析、计划或评审时，给出结论即可。已要求实现时，完成相关修改和验证。提交、推送、发布和对外发送评审请求需有相应授权。

## 修改代码

- 在 `extension/` 修改扩展源码，沿用相邻文件的模块形式和风格。新增脚本时核对 [Manifest V3 清单](extension/manifest.json) 的加载顺序、页面入口及打包规则。不要直接编辑 `dist/` 的生成物。
- 用合成样本测试。遵守[隐私说明](docs/PRIVACY.md)，保持阅读数据在设备本地处理。变更权限、联网行为或持久化字段时，说明必要性、数据范围和对已有设置的影响。
- 调整过滤或去重时，同时验证命中与误判边界。例如重复内容应能识别，有实质更新的相似内容应能保留。
- 改动用户可见文案时核对中英文和相关本地化资源。行为或安装方式改变时同步相关的中英文说明。

## 验证

**避免过度测试。** 根据改动范围和风险，选择足以验证验收条件与主要回归风险的最小检查集合。满足要求后停止，不重复运行相同检查或默认执行全量测试。仅在证据不足、发现新的风险或用户明确要求时扩大验证范围。保留必要的安全、权限和数据完整性检查。

仅修改说明文字时，通常核对内容和受影响的链接即可。需要运行测试时，按需选择以下命令。

从仓库根目录运行命令，使用 Node.js 22 或更高版本。具体测试入口见 [package.json](package.json)。

- 局部改动优先运行相关用例，例如 `node tests/x-unit.cjs`。需要更广覆盖时可运行 `npm test`，无需安装依赖，覆盖脚本、清单、文档链接、资源校验和单元测试。
- 涉及 DOM、扩展生命周期或界面交互时，按需运行相关 Playwright 用例，如 `node tests/feed-layouts.cjs`。完整浏览器套件用 `npm run test:browser`。首次准备环境可按贡献指南运行 `npm ci` 和 `npx playwright install chromium`，使用隔离配置与模拟页面。
- 涉及打包时核对版本和资源清单，按贡献指南运行 `python scripts/package.py` 并检查产物。

交付时概括改动、实际运行的检查和结果。说明与本次改动有关的未验证项、原因及剩余风险。
