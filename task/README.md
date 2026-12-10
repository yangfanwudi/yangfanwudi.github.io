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
├── index.html      # 页面结构 + SEO meta + 内联首屏关键样式（<style>）+ 静态首屏骨架
├── css/
│   ├── style.css        # 全部样式源码（含响应式与 prefers-reduced-motion）
│   ├── style.min.css    # style.css 的 csso 压缩产物（页面实际异步加载的是它）
│   ├── critical.src.css # 首屏关键样式源码（规则拷贝自 style.css，改 style.css 后需同步）
│   └── critical.min.css # critical.src.css 的 csso 压缩产物（已被内联进 index.html）
├── js/
│   ├── game.js     # 游戏规则：等级曲线、称号、装备、成就
│   ├── state.js    # 数据模型与 localStorage 持久化、每日/每周重置
│   ├── ui.js       # 渲染与交互：看板、图表、模态框、Toast、focus trap
│   ├── app.js      # 入口：装载存档、订阅击杀事件
│   ├── sfx.js      # Web Audio 合成音效
│   ├── fx.js       # 动效层：浮字/粒子/庆典/战报卡
│   └── *.min.js    # 各自源码的 terser 压缩产物（index.html 引用的全是 .min.js）
└── assets/
    ├── icons/      # 怪物/Boss/Logo 等逐像素图标（.png 原图保留；页面引用降采样 .webp）
    ├── img/        # 舞台背景/庆典背景/立绘（页面引用降采样 .webp，1536/1024 原图保留）
    └── og-cover.jpg  # 1200×630 社交分享封面（真实界面截图）
```

移动端（390px）实际渲染效果：

![打怪升级看板移动端截图](docs/screenshot-mobile.png)

## 资产说明

- 全部图像素材为本站自制（生成式绘制，见 `tools/gen_assets.py` 的提示词记录），无二创/第三方版权素材
- `assets/icons/originals/` 是生成时的 1024×1024 原图（约 6.8MB），**仅作再生成底稿，不随线上部署**
- 页面引用的图标是按显示尺寸降采样的 **WebP**（2026-12 性能优化：boss 192×128 / logo 84×84 / empty-state 184×184 / monster-* 92px 级，合计约 45KB，替代约 350KB 的 256px PNG；PNG 原图保留在同目录，favicon 仍用 `logo.png`）
- `assets/img/` 下页面引用 `arena-stage-720.webp`（720×480，LCP 图 srcset 的 1x 候选）与 `hero-portrait-360.webp`；1536 宽原图保留作 srcset 高分屏候选，`celebration-sky.webp` 未动

## 性能与压缩（2026-12 优化）

针对打怪页 CLS 0.691 / LCP 4.0s 的修复（基线审计 P63）：

1. **静态首屏骨架**（CLS 主因）：`#bossBanner`、`#board` 三列壳、`#totalsRow` 速报条全部写进初始 HTML（占位文本与 `state.js defaults()` 初始存档一致），js 只原地更新节点/列内卡片，首帧几何即终态，统计区不再被注入内容下推。`ui.js` 因此删除了 `buildBossSkeleton`（骨架常驻）并把 `renderBoard` 从整板 `innerHTML` 重建改为按列更新 `.cards` 与计数。
2. **LCP 图**：舞台背景 `arena-stage` 移入初始 HTML 并加 `fetchpriority="high"` + `srcset`（720w / 1536w 按 `sizes` 取图），替代原 js 注入的无尺寸全量下载。
3. **CSS 不再渲染阻塞**：首屏关键样式内联进 `index.html` 的 `<style>`（源码 `css/critical.src.css`），全量样式 `css/style.min.css` 用 `preload + onload` 异步加载（`<noscript>` 兜底）。
4. **图片 WebP 化**：图标与立绘按 2× 显示尺寸降采样转 WebP（约省 250KB），PNG 原图保留。
5. **压缩产物**：js 用 terser、css 用 csso 压缩；页面引用的全是 `.min.*`。

**改源码后必须重新压缩**（无构建步骤，命令在工作区根目录跑）：

```bash
# JS（每个文件）
npx --yes terser task/js/ui.js -c -m -o task/js/ui.min.js   # game/state/sfx/fx/app 同理
# CSS
npx --yes csso-cli task/css/style.css --output task/css/style.min.css
npx --yes csso-cli task/css/critical.src.css --output task/css/critical.min.css
# 然后把 critical.min.css 内容粘进 index.html 的 <style>（替换旧内容）
```

同步纪律：

- 改了 `style.css` 中首屏相关规则（顶栏/Boss 横幅/看板/速报条/统计卡外壳/两个断点/reduced-motion），要同步改 `critical.src.css`（该文件头有清单），再重压内联。
- 改了 `js/*.js` 后重压同名 `.min.js`；`game.min.js` 头部有一条手工保留的「借鉴声明」注释，重压后如被清掉需补回。

## 部署

本目录属于 GitHub Pages 仓库 `yangfanwudi/yangfanwudi.github.io`（自定义域 `hub.vocabfan.online`）的 `task/` 子目录：

- 直接把本目录整体复制到仓库 `task/` 即可，无构建
- SEO：`hub.vocabfan.online/sitemap.xml` 收录本页；`robots.txt` 的 Sitemap 指向同域 sitemap
- og 封面：`og:image` 指向 `https://hub.vocabfan.online/task/assets/og-cover.jpg`（1200×630，真实界面截图）

## 许可

代码与文档：MIT License。图像素材：仅限本站使用，禁止单独转载或商用。
