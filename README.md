# yangfanwudi.github.io · zcode 站点导航（hub）

个人作品导航总站，GitHub Pages 用户主页仓库，自定义域 **hub.vocabfan.online**。

- 线上地址：https://hub.vocabfan.online/
- 部署方式：`main` 分支根目录，纯静态 HTML，无构建步骤
- 首页：`index.html`（18 个作品卡片，中英双语切换）、`privacy.html`（隐私政策）、`copy/`（页面副本）
- SEO：根 `robots.txt` 指向同域 `sitemap.xml`（收录本站路径）；`sitemap-all.xml` 为历史 sitemap，收录 `yangfanwudi.github.io` 下的各子站

## 本仓库托管的页面

| 路径 | 说明 |
| --- | --- |
| `/` | 站点导航首页（18 张卡片） |
| `/task/` | 打怪升级 · 日常任务看板（游戏化待办，数据存 localStorage） |
| `/math/` | MathPlayground 数学可视化 |
| `/drama/` | 短剧烧心梗 · 不烧心鉴定所 |
| `/sgs/` | 三国杀台词库 |
| `/lab/` | SectionLab 实验室（含 luoyin 落音钢琴、section） |

其余子站（theboys、model-inspector、moku、yongye、github-daily、ziliao-mini、beidanci、mt、frost-bunker、quanyang、catan 等）部署在独立仓库，经 `yangfanwudi.github.io/<repo>/` 路径访问，见首页卡片链接。

## 维护约定

- 新增作品时：在 `index.html` 的卡片网格加一张卡片，同仓库托管的页面把路径加进 `sitemap.xml`
- 子目录各自维护 `README.md`（如 `task/README.md`、`math/README.md`）
- og 封面统一 1200×630，存放在各子目录内（如 `task/assets/og-cover.jpg`），meta 里写完整绝对 URL
- **math 构建产物**：`math/assets/*` 为 Vite hash 文件名（每次重建都会变，勿在文档里写死）；JS bundle 中的 `.webp` 横幅引用与同名文件必须成对存在，详见 `math/README.md`（21 个互动关卡、部署红线与许可）
