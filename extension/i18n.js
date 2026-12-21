(() => {
  'use strict';
  // Chinese source strings are the fallback. Substitute data once, never as markup.
  const messages = {
  "净读": "FeedSieve",
  "与手动屏蔽的帖子相似": "Similar to a post you hid",
  "与广告样本相似": "Similar to a sponsored post",
  "忘记样本": "Forget sample",
  "已忘记样本，原屏蔽仍然有效。": "Sample forgotten. The original hide still applies.",
  "与屏蔽词样本相似": "Similar to a muted post",
  "展开": "Show",
  "重新折叠": "Collapse",
  "查看理由": "Why?",
  "收起理由": "Hide details",
  "视角有分歧": "Conflicting ratings",
  "信任视角": "Trust",
  "{0} 级信任": "Trust level {0}",
  "对照 {0}　{1}": "Compare with {0} · {1}",
  "打开对照原文 ↗": "Open original ↗",
  "屏蔽词「{0}」": "Muted word “{0}”",
  "推广广告": "Sponsored posts",
  "Instagram 推荐帖": "Instagram suggested posts",
  "Instagram 赞助标签": "Instagram sponsored labels",
  "Instagram 广告跳转链接": "Instagram ad redirects",
  "诱导互动": "Engagement bait",
  "营销引流": "Spam and promotions",
  "夸张标题": "Clickbait",
  "重复内容": "Duplicate posts",
  "灌水短评": "Low-effort replies",
  "个人屏蔽": "Muted by you",
  "微博作者黑名单": "Weibo author blocklist",
  "此页面已暂停过滤。": "Filtering is paused on this page.",
  "请右击正文、链接、图片或视频。": "Right-click text, a link, an image or a video.",
  "没有稳定的帖子标识，仅在当前页面屏蔽。": "No stable post ID. Hidden on this page only.",
  "已手动屏蔽": "Hidden by you",
  "已屏蔽作者 @{0}": "Muted author @{0}",
  "已屏蔽域名 {0}": "Blocked domain {0}",
  "已屏蔽关键词「{0}」": "Muted keyword “{0}”",
  "已屏蔽相似内容「{0}」": "Hidden posts like “{0}”",
  "撤销规则": "Remove rule",
  "已撤销这条规则": "Rule removed",
  "规则数量已达上限，请先在设置中移除旧规则。": "Rule limit reached. Remove a rule in settings first.",
  "未识别到这条帖子的作者。": "Could not identify the author of this post.",
  "请在主帖正文中选中文字后右击。": "Select text in the main post and right-click it.",
  "请选取不超过 64 个字符。": "Select up to 64 characters.",
  "没有可识别的外部域名，请右击主帖中的外链。": "No external domain found. Right-click an external link in the main post.",
  "帖子包含多个域名，请直接右击要屏蔽的链接。": "Multiple domains found. Right-click the link you want to block.",
  "正文过短或超过 600 字符，请改用关键词或单帖屏蔽。": "Too little text or over 600 characters. Mute a keyword or hide just this post.",
  "撤销屏蔽": "Undo hide",
  "请在帖子上右击，再选择屏蔽。": "Right-click a post to hide it.",
  "帖子已变化，请重新右击。": "The post changed. Right-click it again.",
  "未能保存，请重试。": "Could not save. Please try again.",
  "我": "Me",
  "推荐": "Recommended",
  "少看": "Show less",
  "全部话题": "All topics",
  "不同观点": "Different viewpoint",
  "后续进展": "Update",
  "补充材料": "New evidence",
  "表述变化": "Wording changed",
  "数字变化": "Numbers changed",
  "来源变化": "Source changed",
  "链接不同": "Different links",
  "含媒体、引用或截断内容": "Media, quotes or truncated text",
  "补充或改写": "Additional or revised text",
  "另一条内容": "another post",
  "新增数字　": "New numbers · ",
  "数字对照　": "Numbers · ",
  "、": ", ",
  "无": "None",
  "不同链接　": "Different link · ",
  "差异片段　": "Changed text · ",
  "媒体或截断": "Media or truncated text",
  "可能涉及不同实体": "Possibly different subjects",
  "否定或疑问": "Negation or question",
  "进展或材料有变化": "Update or new evidence",
  "可能存在限定或反驳": "Possible caveat or rebuttal",
  "账号或金额单位不同": "Different accounts or currencies",
  "变化方向不同": "Opposite trends",
  "篇幅差异较大": "Large difference in length",
  "语义相近": "Similar meaning",
  "语义重复": "Semantic duplicate",
  "相似转述": "Repeated report",
  "优先保留信任路径更短的来源。": "Kept the source with the shorter trust path.",
  "优先保留先出现的版本。": "Kept the first version.",
  "本地向量相似度 {0}，达到阈值 {1}。": "Local similarity of {0} meets the {1} threshold. ",
  "去掉转发套话、统一常见发布措辞后正文相同。": "The texts match after removing repost phrases and normalizing common wording. ",
  "本地向量相似度 {0}。": "Local similarity of {0}. ",
  "{0}，保留两条。": "{0}. Both posts kept.",
  "未达到折叠阈值，保留两条。": "Below the threshold. Both posts kept.",
  "与 {0} 的文字有重合。保留原因为{1}。": "Text overlaps with {0}. Kept both posts. {1}."
};
  const normalize = value => ['en','zh-CN'].includes(value) ? value : 'auto';
  function resolve(value, browserLanguage) {
    if (normalize(value) !== 'auto') return value;
    return /^zh(?:[-_]|$)/i.test(browserLanguage) ? 'zh-CN' : 'en';
  }
  let language = 'zh-CN';
  function set(value) {
    language = resolve(value, chrome.i18n.getUILanguage());
    return language;
  }
  function t(key, ...args) {
    const text = language === 'en' && Object.hasOwn(messages,key) ? messages[key] : key;
    return args.length ? text.replace(/\{(\d+)\}/g, (_,i) => args[i]) : text;
  }
  globalThis.FeedSieveI18n = {t, set, normalize, resolve, get language(){return language;},
    register: catalog => Object.assign(messages, catalog)};
})();
