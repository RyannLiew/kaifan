# 开饭 KAI FAN

> 今天吃什么？别纠结了，先开饭。

一个纯粹、轻快、有点讲究的吃饭决定器。纯静态网站，打开就能用；不登录、不追踪、无广告，所有口味都只留在你的浏览器里。

在线访问：[ryannliew.github.io/kaifan](https://ryannliew.github.io/kaifan/)

## 这次升级了什么

- **全新视觉系统**：暖纸色、朱砂红与深墨色，定制的「守着面碗的黑猫」插画、自托管中文字体、报纸感的版式与手机端底部抽屉。
- **更好用的首页**：每天自动推荐一道菜，可以直接「换一个」或「就吃它」；「开饭黄历」与清楚的入口，让第一次来的人不用猜。
- **8 种决策工具**：幸运转盘、抛硬币、摇骰子、翻张牌、舌尖淘汰赛、今日食签、一餐搭子、聚餐参谋；每种工具都独立重写了状态与结果流程。
- **真的能用的聚餐参谋**：按人数、场合、预算、口味与忌口生成有主菜、配菜、汤羹、主食和甜点的搭配，可复制菜单；不会推荐出冲突的菜。
- **552 道菜的菜单图鉴**：46 个风味，按地区筛选、全字段搜索、分页加载；菜品有详情、专属小标签，还能加入「想吃清单」。
- **本地记忆**：想吃清单与今日决定保存在 `localStorage`，刷新仍在，不会上传。
- **体验细节**：移动端适配、键盘可达、`/` 快速聚焦搜索、`Esc` 关闭弹层、屏幕阅读器播报、`prefers-reduced-motion`、焦点样式和空状态。
- **可分享的站点资产**：自托管字幕级子集字体（约 870 KB）、favicon、PWA manifest、Apple touch icon、1200×630 分享图、sitemap、robots 与一个同样好看的 404 页面。

## 设计方向

「像一本好玩的餐馆菜单，而不是一个工具后台。」以纸张质感、宋体大标题、圆角朱砂印章和手绘黑猫做主角；把决定做成一个小小的仪式，而不是一串表单。每个工具都有独立的颜色、图形和一句人话。

## 本地预览

项目没有构建步骤，也不需要安装依赖。

```powershell
# 任选其一
python -m http.server 4173 --directory kaifan
# 或
npx serve kaifan
```

然后打开 `http://localhost:4173/`。请通过本地服务器访问，不要直接双击 HTML（浏览器会限制 `dialog`、字体等特性）。

## 部署到 GitHub Pages

本站通过 GitHub Pages 从 `master` 分支根目录直接发布：

1. 把本目录的文件提交并推送到 `RyannLiew/kaifan` 的 `master` 分支。
2. 仓库 **Settings → Pages** 保持 **Deploy from a branch**，分支选 `master`，目录 `/ (root)`。
3. 访问 `https://ryannliew.github.io/kaifan/`。

`.nojekyll` 已包含在项目中，所以 GitHub Pages 会按原样提供所有静态资源。

## 项目结构

```text
index.html                 页面结构、语义与无障碍标签
styles.css                 设计系统、工具与响应式样式
catalog.js                 46 个风味 / 552 道菜的数据（window.KAIFAN_CATALOG）
app.js                     全部交互：菜单、工具、本地状态、弹层
assets/fonts/              自托管字体子集与 OFL 授权
favicon.svg                站点图标
icon-192.png / icon-512.png / apple-touch-icon.png
og.png                     社交分享预览图 (1200×630)
site.webmanifest           PWA 清单
404.html                   迷路时的菜单页
robots.txt, sitemap.xml    搜索引擎信息
```

## 说明

- 菜单里的「口味 / 预算 / 饮食偏好」分类是基于菜名和菜系的关键词启发式，不代表营养或医疗建议；真实点餐请以餐厅菜单、过敏原与实际价格为准。
- 所有菜名与菜系整理自站内原有目录，并修正了重复、错位及少数不太合适的条目；目前保持 552 道不重样。
- 字体是 SIL Open Font License 的 Noto Serif SC / Noto Sans SC 子集，只包含本站用到的约 1,300 个字形；查看 `assets/fonts/OFL.txt`。
- 隐私：没有后端、没有分析脚本、没有第三方请求；收藏和决定只写入当前浏览器的 `localStorage`，清掉站点数据即可完全重置。

—— 好好吃饭，就是今天最要紧的小事。
