# MathPlayground · 大学数学三巨头动态可视化互动实验室

高等数学 / 复变函数 / 概率统计 **21 个互动关卡**，像玩游戏一样理解大学数学：
拖拽参数滑块、滚轮缩放画布、一键自动演示，公式里的彩色数字随滑块实时跳动。

- 线上地址：<https://hub.vocabfan.online/math/>（入口卡片见 [hub 首页](https://hub.vocabfan.online/)）
- 源码工程：Vite + Vue 3 + Tailwind v4 + Three.js + KaTeX（本目录为构建产物）
- 截图：`../docs/screenshots/math.jpg`（真实页面截图，非设计稿）

![MathPlayground](../docs/screenshots/math.jpg)

## 三大篇章

| 篇章 | 关卡 | 代表内容 |
| --- | --- | --- |
| 高等数学 CALCULUS | L1–L4、L13–L15（7 关） | 割线变切线、泰勒展开贪吃蛇、黎曼和切香肠、3D 偏导切西瓜、旋转体拉坯机 |
| 复变函数 COMPLEX | L5–L8、L16–L18（7 关） | 欧拉公式 3D 螺旋、保角映射、留数定理绕柱子、傅里叶画图机、曼德博分形 |
| 概率统计 PROBABILITY | L9–L12、L19–L21（7 关） | 高尔顿钉板、蒲丰投针算 π、贝叶斯面积块、蒙提霍尔、大数定律赌场 |

另有一个「契约示例」关卡（正弦弹簧波），用于验证关卡契约闭环，不计入正式关卡。

## 使用说明

- **左侧目录**：切换篇章与关卡；**滚轮缩放画布 · 左键拖拽平移**。
- **右侧参数控制台**：拖动滑块，曲线实时变形，公式数字同步跳动。
- **底部控制条**：播放/暂停、倍速、参数重置、一键自动演示（分步解说）。

## 部署与维护（改这里之前先读）

- **本目录是 Vite 构建产物，勿手改** `assets/index-*.js` / `index-*.css`（hash 文件名）。
  源码工程构建后整体覆盖本目录。
- JS bundle（`assets/index-*.js`）中的 `.webp` 横幅引用与同名文件必须成对存在；
  横幅图（calc/complex/prob）为 WebP，共约 320KB。
- `og-cover.jpg` 为 1200×630 分享卡片图；`favicon.png` 为 256×256 页面图标。
- `index.html` 含 canonical / og:url / og:type / Twitter Card 全套 meta，域名统一
  `hub.vocabfan.online/math/`。

## 许可

- **代码与内容：保留所有权利（All rights reserved）**，与总仓库一致；如需引用请先开 issue 联系。
- 页面无第三方游戏素材依赖；数学教学内容为原创。
