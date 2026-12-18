# How ranking works · 推荐评分

[English overview](../README.md) · [中文主页](../README.zh-CN.md)

### From a feed to a profile · 从信息流到档案

[Current-window ranking](../extension/discovery.js) deduplicates links and same-source text. A source needs at least two retained items, at least half its samples retained, and an interest, evidence, update or trust signal. With history enabled, sources with fewer than two observed days receive a 0.68 multiplier on this ranking score.

当前窗口按链接和同来源相同文字去重。至少保留 2 条、保留比例达到一半，并且有兴趣、资料、增量或信任线索，才进入优先推荐。启用档案后，不足两天的来源按当前窗口排序分的 0.68 倍参与比较。

[Historical scoring](../extension/reputation.js) uses local observation dates. A post seen again while its fingerprint is retained keeps its first date. A compact 192-bit sketch derived from an existing embedding helps detect close paraphrases from the same source on different days. Matching also checks numbers, links and other signals. A profile classification does not itself fold live posts.

跨天档案按本机观察日期统计。在指纹保留期间，同一条帖子只计首次日期。已有向量时，符合条件的内容可生成 192 位指纹，辅助判断同一来源跨天发布的相似改写，同时核对数字、链接等信号。档案里的判断不会直接折叠信息流帖子。

### Weights · 权重

| Symbol | English | 中文 |
| --- | --- | --- |
| w | 0.5 raised to (age in days / half-life), divided by 1 for items 1–3, 2 for 4–6 and 3 for 7–8 each day | 半衰期可选 7、14、30 天。每天前 3 条正常计分，第 4 至 6 条减半，最后两条按三分之一计 |
| M, K | Total weight and retained weight | 全部样本权重和、保留样本权重和 |
| E, G, I | Retained weights with evidence, changes and interest matches respectively | 有资料、变化、兴趣匹配的保留样本各自的权重和 |
| T | Retained weight with a matching trust path, multiplied by 1, 0.5 or 0.25 for one, two or three hops | 保留样本按最短信任路径分别乘以 1、0.5 或 0.25 后求和 |

```text
rate  = (K + 1.5) / (M + 3)
score = round(100 × (0.56 × rate + (0.14 × E + 0.14 × G + 0.10 × T + 0.06 × I) / (M + 2)))
```

After two observed days, a source uses the archive score once. Live items can supply links. A recommendation requires three retained items on at least two days, K ≥ 1.5, rate ≥ 0.55, E + G + I + T ≥ 0.45, and a sample within 45 days. A personal blanket mute excludes the source. A matching live group with less than half retained can hold back a recommendation. Interest filtering applies when configured. Only terms known at observation time can match stored topic fingerprints.

有两天记录后，历史分只计一次，当前窗口可提供文章链接。要求至少两天共 3 条保留内容，K ≥ 1.5，保留率经平滑后 ≥ 55%，E + G + I + T ≥ 0.45，且 45 天内有样本。对作者设置不限话题的个人屏蔽会排除该来源。当前窗口匹配组的保留比例低于一半时也可能暂缓推荐。若设置兴趣词，需命中兴趣。采样时只检查已配置的前 512 个词，最多记录 8 个命中指纹，新增话题无法回查旧正文。

### Limits and measurements · 容量与实测

- 320 sources × 64 samples, up to 8 per day per source, 90 days. The worker reads 24 sources at a time and returns summaries. The UI draws 40 cards per batch.
- In a Windows Chrome test with 20,480 simulated records, five read-and-score runs had a median of 36 ms. IndexedDB used about 2.46 MiB. The page's post-GC JavaScript heap grew by about 0.8 MiB for the first 40 cards. This excludes the worker and model.
- Model inference uses a shared, single-threaded worker. It schedules release after 25 seconds idle. In a separate earlier Windows test, renderer private memory went from about 29 MiB to 194 MiB after warm-up. Actual release timing depends on Chrome.

最多 320 个来源，每个最多 64 条，每天最多 8 条，统计近 90 天。后台每次读取 24 个来源，界面每批展示 40 张卡片。Windows Chrome 上使用 20,480 条模拟记录的 5 次读取和评分中位数为 36 毫秒，IndexedDB 约 2.46 MiB。首批卡片展示后，经垃圾回收的页面 JS 堆增加约 0.8 MiB，不含后台和模型。模型由单线程后台共享，空闲 25 秒后安排释放。早期单独测试中，预热后渲染进程私有内存约从 29 MiB 增至 194 MiB，实际回收时间由 Chrome 决定。

These are local engineering checks. Long-term recommendation accuracy has not been measured on real user histories. 这些数字仅反映本机测试，尚未用真实用户长期阅读历史评估推荐准确率。
