# 三国杀·台词研习册

把无名杀开源数据里的 2,582 名武将、8,665 句台词做成一个「每日一将」的资料研习站：
按日期固定推荐一名武将，逐句听语音、记笔记、查 26 个版本包与皮肤台词，学习进度存本地。

- 线上地址：<https://hub.vocabfan.online/sgs/>（入口卡片见 [hub 首页](https://hub.vocabfan.online/)）
- 所属总站：[zcode 站点导航（hub）](https://hub.vocabfan.online/)
- 版本：v1.8.5 · 纯静态 HTML/CSS/ES Module，无构建步骤，无后端
- 数据版本：libnoname/noname @ `d9d0d28`（生成于 2026-11-07，页脚有标注）

![三国杀台词研习册·今日一将页面截图](../docs/screenshots/sgs.jpg)

## 功能一览

- **今日**：按日期固定推荐一将；技能与逐句台词、阵亡台词、语音播放（本地缺失自动兜底 jsDelivr）、研习笔记、连续天数与复习队列
- **武将**：全量 2,582 名按版本包/势力/状态筛选，支持按名/称号/技能/台词模糊搜索（2536 名带缩略图或原画）
- **台词本**：8,665 句台词逐句浏览、搜索、点 ♪ 播放；按版本包与势力过滤
- **统计**：研习进度、按版本包完成度、连击记录
- **备份**：学习记录一键导出/导入 JSON（`localStorage` 键 `sgs-study:v1`，不上传服务器）

## 目录结构

```
sgs/
├── index.html          # 入口 + SEO meta（description/canonical/og/twitter）+ 数据分片加载
├── assets/
│   ├── app.js          # hash 路由 SPA：今日/武将/台词/统计/关于
│   ├── config.js       # 素材来源配置（本地优先 / 远程兜底模板）
│   └── style.css       # 全部样式（含响应式与 prefers-reduced-motion）
├── data/
│   ├── index.json      # 武将索引（id/势力/版本/图片路径）
│   ├── search.json     # 搜索索引（后台空闲时加载，不阻塞首屏）
│   ├── lines.json      # 台词全量（进入台词页才加载）
│   ├── stats.json      # 统计聚合
│   └── hero-shards/    # 按武将 id 分 26 片的详情（a-z 散列），首屏只取 1 片
└── og-cover.jpg        # 1200×630 分享卡片图
```

## 本地开发

```bash
# 仓库根目录任意静态服务器即可，例如：
python -m http.server 8080
# 打开 http://localhost:8080/sgs/
```

- 无构建步骤；改 `assets/` 后把 `index.html` 里的 `?v=` 版本号 +1 即可破缓存。
- 数据再生成（需另 clone [libnoname/noname](https://github.com/libnoname/noname)）：`node tools/fetch_noname.mjs && node tools/build_db.mjs`，本仓库不含生成工具。

## 素材与版权（重要）

- 武将原画、皮肤、语音、台词文本版权归 **杭州游卡（YOKA）及相关创作者** 所有；本站仅为个人学习用途的资料整理与展示。
- 本仓库 **不托管任何游卡美术/音频文件**。静态部署时原画与语音通过 jsDelivr 从开源项目 [libnoname/noname](https://github.com/libnoname/noname)（GPL-3.0）按需加载；`app/media/` 仅在本地跑 `app/server.mjs` 时存在。
- 无广告、无统计脚本、无追踪器；AdSense 不接入。
- 如你是权利人并希望移除素材引用，见 [隐私页](https://hub.vocabfan.online/privacy.html) 的联系方式。

## 已知限制

- 武将数据快照固定在 2026-11-07（commit d9d0d28），新武将需重新生成数据后再部署。
- 约 46 名武将无原画路径（显示姓氏占位字）；皮肤立绘仅 BWiki 已收录的部分。
- 台词搜索为前端全文过滤，输入即算，无后端。
- 分享卡片图（og-cover.jpg）为桌面端首屏截图；移动端分享卡内文字偏小，可后续换成专用封面。

## 许可

- **代码与文档：MIT License**（与总仓库各子站一致）。
- 数据与文本资料：来自 libnoname/noname（GPL-3.0），本目录随其条款再分发；**美术/音频素材版权保留在杭州游卡及原画师、配音创作者手中**，未经授权不得单独转载或商用。
