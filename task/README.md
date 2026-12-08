# 打怪升级 · 日常任务看板

把日常任务变成怪物讨伐的游戏化看板：完成任务＝召唤怪物→开战→击败，获得 XP、升级称号、掉落装备、解锁成就；每周 Boss 汇总本周目标，击败所有任务怪物即对 Boss 造成等量"经验伤害"。

- 线上地址：https://hub.vocabfan.online/task/
- 所属总站：[zcode 站点导航（hub）](https://hub.vocabfan.online/)
- 版本：v1.8 · 纯静态，无构建步骤，无后端
- 2026-12-08：明亮的勇者营地改版 + lastKillDate 存量数据语义修复

![打怪升级看板桌面端截图](docs/screenshot-desktop.png)

## 功能一览

- **三栏看板**：待讨怪物 / 战斗中 / 已击败，支持鼠标拖拽与按钮流转
- **四种难度**：简单 +10 XP、普通 +20、困难 +40、史诗 +80
- **四种属性**：专注🎯 / 体魄💪 / 学识📚 / 创造✨，完成后累积四维雷达图
- **每周 Boss**：自定义名称与血量（HP），击败任务怪物即造成等量伤害，每周一自动刷新
- **每日循环**：勾选"每日循环"的任务跨天自动回到待讨栏
- **数据统计**：近 7 日击杀柱状图、能力四维雷达、装备栏、战绩速览、成就徽章
- **连击系统**：按日记录连续讨伐天数与最佳纪录
- **存档管理**：一键导出 JSON 备份 / 导入恢复 / 双重确认后重置

## 数据与隐私

- 全部数据只保存在**本浏览器的 localStorage**（键 `monsterBoard.v1`），不上传任何服务器
- 无账号体系、无 Cookie、无第三方统计
- 清浏览器数据会丢档，请定期用页脚「📤 导出存档」备份

## 本地开发

```bash
# 仓库根目录即站点根，任意静态服务器均可，例如：
python -m http.server 8080
# 打开 http://localhost:8080/task/
```

目录结构：

```
task/
├── index.html      # 页面结构 + SEO meta（description/canonical/og/twitter）
├── css/style.css   # 全部样式（含响应式与 prefers-reduced-motion）
├── js/
│   ├── game.js     # 游戏规则：等级曲线、称号、装备、成就
│   ├── state.js    # 数据模型与 localStorage 持久化、每日/每周重置
│   ├── ui.js       # 渲染与交互：看板、图表、模态框、Toast、focus trap
│   └── app.js      # 入口：装载存档、订阅击杀事件
└── assets/
    ├── icons/      # 怪物/Boss/Logo 等逐像素图标（见 originals/ 说明）
    └── og-cover.jpg  # 1200×630 社交分享封面（真实界面截图）
```

移动端（390px）实际渲染效果：

![打怪升级看板移动端截图](docs/screenshot-mobile.png)

## 资产说明

- 全部图像素材为本站自制（生成式绘制，见 `tools/gen_assets.py` 的提示词记录），无二创/第三方版权素材
- `assets/icons/originals/` 是生成时的 1024×1024 原图（约 6.8MB），**仅作再生成底稿，不随线上部署**；线上只使用缩放后的图标 PNG
- 图标 PNG 是逐像素绘制产物，暂未转 WebP——这些图 PNG 压缩率已接近极限，转换收益小于引入额外构建步骤的代价；如需进一步优化可在部署侧加 CDN 图片压缩

## 部署

本目录属于 GitHub Pages 仓库 `yangfanwudi/yangfanwudi.github.io`（自定义域 `hub.vocabfan.online`）的 `task/` 子目录：

- 直接把本目录整体复制到仓库 `task/` 即可，无构建
- SEO：`hub.vocabfan.online/sitemap.xml` 收录本页；`robots.txt` 的 Sitemap 指向同域 sitemap
- og 封面：`og:image` 指向 `https://hub.vocabfan.online/task/assets/og-cover.jpg`（1200×630，真实界面截图）

## 许可

代码与文档：MIT License。图像素材：仅限本站使用，禁止单独转载或商用。
