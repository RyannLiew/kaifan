# 开饭 KAI FAN · 广州吃饭决定器

> 今天吃什么？在广州，先开饭。

开饭现在是一个**带真实后端和数据库的广州本地吃饭决定器**：不是从 736 道菜里随机抽盲盒，而是先看你所在的片区、人数、这一顿是什么局、时段、预算和忌口，再从「广州日常吃得到」的日常池里给出一顿饭的方向，并落到一个有实际样本门店的片区。

- **主站（完整功能，阿里云）**：<https://8.138.98.67/>
- **GitHub Pages**：<https://ryannliew.github.io/kaifan/>（默认自动跳到阿里云主站）
- **只读静态镜像**：<https://ryannliew.github.io/kaifan/?static=1>
- **页面版本**：20261220d · **数据更新**：2026-12-20

> GitHub Pages 没有后端：默认会带着版本号自动跳到功能完整的阿里云主站；如果只想看只读静态镜像，请访问带 ?static=1 的地址。镜像里广州罗盘、觅食地图、国际饭地图、736 道菜图鉴与八种小工具都能用；账号、云端想吃、饭历评分、口味档案和纠错提交只在阿里云主站可用。

## v3 更新（2026-12-20）

- **修复“很多功能点不开”的根因**：旧版本浏览器可能缓存了旧 app.js，与新首页混用会让初始化在第一步中断，导致广州罗盘、片区、登录注册全军覆没。现在所有 CSS/JS/字体/数据 URL 都带版本号；Nginx 对静态文件要求重新验证（expires -1）；如果脚本没有成功启动，页面会显示可点的“刷新重试”提示，而不是静默失灵。
- **换了一套视觉**：从“暖纸食堂海报”改成“青绿广州 · 城市饭搭子”。冷调米白纸面 + 深松绿 + 木棉橙 + 青柠；大标题改为无衬线黑体，主视觉从黑猫换成“广州觅食罗盘”餐盘；国际饭地图变成夜色板块；片区卡、按钮、表单、图鉴和页脚一并重做。
- **GitHub Pages 不再让人误以为登录没做**：访问 ryannliew.github.io/kaifan 会自动去阿里云主站；只读镜像仍保留 ?static=1 入口。
- **代码与资源版本**：app.js 启动时会写入 __KAIFAN_BUILD__ = 20261220d / __KAIFAN_STARTED__；所有样式、脚本、字体和 data/guangzhou.json 都带 ?v=20261220d，避免新旧资源混跑。


## v4 更新（2026-12-20）

- **图鉴更多菜**：catalog.js 从 552 道扩到 **736 道**（46 个风味，每个风味多 4 道），通过新增的 more 数组把新菜追加在原 552 道之后；**旧菜 id 0–551 不变**，旧「想吃」不会串菜。日常候选池从 296 道扩到 **391 道**，新菜都补了分组、价格档、时段与忌口/海鲜/素食标记。图鉴为 736 道、日常池 391 道，两个数字口径不同。
- **人数更准**：新增「一共几位？」1 / 2 / 3 / 4 / 5 / 6 / 7 / 8 人以上；请求新增 people 字段。多人（≥5）优先有 friends / family / business 标签的店，一个人优先一人食友好店；人数也参与结果摘要、选店和参考总价。
- **场景更准**：「和谁吃」改为「这一顿是什么局？」——不挑场合 / 约会 / 朋友聚餐 / 家人 / 商务。场景参与门店筛选：有约会门店时，不会再把你送去只有朋友聚餐标签的店；条件实在凑不齐时才放宽「场景」并明确提示。
- **价格更准**：预算改成**人均预算上限**：¥30 内 / ¥60 内 / ¥100 内 / ¥200 内 / 不限。预算同时约束菜品价格档和门店人均（取公开区间中位值）：不会出现选了 ¥30 内却推荐人均 ¥90 的店，仍在文案里写“已控制在预算内”。预算凑不齐时会放宽并在 relaxed 里写「预算」、why 里写「预算先不设限」；放宽后仍优先更便宜的菜。结果卡新增「按 N 人参考 ¥X–Y」和「适合：……」标签；价格未知的门店不会被算作“符合预算”。
- **登录后到底多什么**：登录/注册弹窗明确列出两栏：不用登录也能用「广州罗盘、觅食地图、国际饭地图、736 道图鉴、8 种工具、本机想吃」；登录后多一个 **「我的开饭」**。
- **「我的开饭」个人中心**：顶部按钮登录后变成「我的开饭」；里面有**我的口味档案**（默认片区、人数、时段、场景、口味、预算、忌口）、**最近饭历**（「好吃 / 一般 / 踩雷」评分）、**想吃清单**与**退出登录**。保存档案后会立即代入广州罗盘，也可以点「用这份档案去选一顿」；刷新或换设备登录会自动带入。新表 preferences；history 新增 rating / rated_at。
- **新增 API**：POST /api/preferences 保存口味档案；POST /api/history/rate 给饭历打分；GET /api/me 现在返回 preferences、history 含 rating；POST /api/history 返回完整 record。
- **视觉与动效加强**：顶部滚动进度条；黄历下方「食在广州」跑马灯（prefers-reduced-motion 下静止）；章节角标；页脚巨型「食在广州」水印；更细的个人中心与偏好表单、人数 chip、结果卡价格标签；信息层级与字距继续调整。
- **版本**：20261220d。旧 c 版资源不会混用。

## 现在能做什么

- **广州吃饭罗盘**（#city）：按片区、人数、场景、时段、口味方向、人均预算上限、忌口，给出**主推荐 + 2 个备选**。结果包含：菜名与菜系、选择理由、片区、同菜系参考门店（地址、地铁、人均、招牌、按人数参考总价、适合场景、高德搜索、可选来源）、「就吃这个 / 换一个 / 看看这个片区」。条件太严时会被逐级放宽，并明确提示放宽了什么；**忌口永远不放宽**。
- **广州觅食地图**（#areas）：26 个真实片区、66 家真实门店样本（每个片区至少 1 家）。可按老广日常、异国料理、夜宵、约会聚餐、平价学生筛选；片区卡可展开看门店、来源与纠错。高德地图链接可「看这一带」。
- **广州国际饭地图**（#world）：把日韩、东南亚、南亚与中东、非洲、欧美拉美 5 组国际料理对应到具体片区与代表门店，点击片区可跳转并高亮。
- **世界风味图鉴**（#menu）：736 道风味、46 个分类的完整菜单，搜索、按地区筛选、想吃清单、菜品详情；详情里新增「在广州，去这些片区找」。
- **八种小工具**（#tools）：转盘、硬币、骰子、翻牌、淘汰赛、食签、一餐搭子、聚餐参谋。**所有工具的候选池都已换成 391 道「广州日常菜」**，不再是全 736 道。
- **可选账号与「我的开饭」**：用户名 + 密码注册/登录；同步「想吃」、饭历（可给每顿打「好吃 / 一般 / 踩雷」）和口味档案（默认片区、人数、时段、场景、口味、预算、忌口，登录后自动代入广州罗盘）。登录后顶部按钮变成「我的开饭」，和未登录时的浏览/选餐界面有明确区别；**不登录也能使用罗盘、地图、图鉴和 8 个工具**，本机收藏照常保存在 localStorage。
- **信息纠错**：任意片区 / 门店 / 全站的「信息有误」入口提交问题，写入 reports 表。
- **广州此刻**：Open-Meteo 实时天气（服务端缓存 30 分钟，失败不影响接口）；2026 广州国际美食节（12 月 16–22 日，番禺长隆万博商务区·万博中心，11:00–21:00）作为时效活动自动展示。
- **体验**：移动端 390px 无横向溢出、键盘可达、屏幕阅读器播报、prefers-reduced-motion、自托管字体；上线前对新旧界面和所有工具状态做了 axe WCAG 2.2 AA 检查（0 违规）。

## 推荐逻辑（重点）

### 候选池

data/guangzhou.json 的 daily_dishes 从 736 道里筛出 **391 道广州日常吃得到的风味**，并补齐了每道菜的：

- group_key：17 个广州饭桌分组（粤味日常、潮汕、客家、川渝、湘、云贵、南北中餐、日韩、东南亚、南亚、中东、非洲、欧洲、美洲、轻食甜品）；
- price_tier：菜价档 1=¥30 内、2=¥60 内、3=¥100 内、4=¥200 内（预算上限 1–4 同时约束菜价档与门店人均中位值；5=¥200 以上/不限等同不设上限，前端只给 1–4 和 9）；
- meals：早餐/早茶、午餐、下午茶、晚餐、夜宵；
- flags：辣、海鲜、素食、暖胃、甜口、轻食等，用于忌口和口味筛选。

**只有 daily_score > 0 的菜会进入罗盘和八种工具的候选池**；图鉴与搜索仍然展示全部 736 道。

### 筛选与放宽顺序

请求字段：area、meal、party、**people**、mood、budget、diets、exclude。people 为 1–20 的整数（界面提供 1–8 人以上）。

1. 先按片区（片区的 groups 与菜的分组匹配）、预算（菜 price_tier <= budget 上限；并且该分组在片区里要有门店人均中位值 <= 上限的真实样本店）、时段（meals 包含该时段）、口味方向（老广日常 / 辣 / 暖 / 异国 / 轻食）、忌口筛选。
2. 如果指定了场景（约会 / 朋友 / 家人 / 商务），在城里存在该场景标签的店时，候选菜的分组必须能在所选片区找到该场景的店；≥5 人时同样尽量要求多人友好门店。这些约束使“约会”不会落到只有朋友标签的店。
3. 如果没有候选，则**先保片区和忌口**，按固定顺序逐级放宽：预算 → 时段 → 口味方向；如果该片区仍无结果，才放宽片区。真实门店或场景实在凑不齐时，结果 relaxed 会明确写「预算 / 场景 / 人数 / 时段 / 口味方向 / 片区」；why 的措辞也改为「预算先不设限」等，不会再写与结果不符的预算承诺。
4. 在候选里优先选择「本片区有真实样本门店」的菜；再按日常度、片区匹配、是否有门店、预算是否放宽（放宽后优先更便宜的菜）做加权随机。
5. 门店选择：同分组 + 所选片区 > 预算内（人均中位值） > 同时段 > 同场景 > 人数友好 > 高可信度；预算启用时，价格未知的门店不会算“符合预算”；**不硬编店名**。
6. 返回：dish、venue、area、why、relaxed、alternatives（最多 2 个）、request.people，并写入匿名 decision_events 统计（不存 IP 原文）。

### 重要口径

- 门店是**同菜系参考**，不是「这家店保证供应这道菜」。页面明示「同菜系与同片区参考，具体菜品与营业以门店为准」。
- 忌口、素食来自菜名/菜系的关键词与人工标记启发式，不是营养或过敏原认证；严格素食/过敏请向门店确认。
- 价格是公开资料的人均估算区间，营业时间与菜单会变；出发前用高德地图/电话确认。

## 数据与来源

- **26 个片区**：23 个来自公开报道与地图资料（广州市政府、广州日报/大洋网、南方+、广州日报新花城、羊城晚报、中新社等），另有 3 个（棠下—车陂、番禺金山谷、沿江路—海珠广场）依据门店地址与公开地图资料补齐。随后为原本没有门店样本的 10 个片区各补了 2 家经公开来源核实的门店，现在 26 个片区都有门店样本。覆盖 8 个广州城区（越秀、荔湾、海珠、天河、白云、番禺、从化、增城），不是全广州 11 区的完整餐饮普查。
- **66 家门店样本**：42 家本地 + 24 家国际料理，17 个分组。20 家新增门店覆盖西华路、江南西—宝业路、芳村、市桥、大学城、广州塔—琶醍、从化温泉、增城 1978、长寿路—多宝路、泮塘—荔枝湾；多为老字号/街坊店，confidence 标注为 high 或 medium。每家都带公开来源 URL、置信度、地址与备注；价格或地铁无法核实时留空，不编造。来源包括腾讯地图、携程、百度百科、OpenRice、星岛头条、各店公开报道等；每条门店卡可点「资料来源」。
- **片区坐标**：片区中心近似点（OpenStreetMap/Photon），不是某栋楼的定位。
- **活动**：2026 广州国际美食节信息来自广州日报新花城 2026-12-16 报道（2026-12-16 至 2026-12-22，番禺长隆万博商务区·万博中心，11:00–21:00）。活动过期后会自动隐藏。
- **天气**：Open-Meteo，服务端缓存 30 分钟；网络失败时用旧缓存或返回空，不影响推荐接口。

### 主要公开来源

- 广州市人民政府：《第 140 届广交会音乐美食节「食在广州」嘉年华启幕》
  <https://www.gz.gov.cn/zt/zzyyzq/wlzx/content/post_11052027.html>
- 广州日报新花城：《连吃 7 天，2026 年广州国际美食节今天开幕》
  <https://huacheng.gz-cmc.com/pages/2026/12/16/5e593ea708984ace816378808e61c33e.html>
- 广州日报大洋网：《食在广州寻味地图》
  <https://news.dayoo.com/gzrbrmt/202610/15/170614_55013232.htm>
- 广州市人民政府：《广州打造中西特色美食集聚区》
  <https://www.gz.gov.cn/xw/zwlb/bmdt/sswj16/content/mpost_9665922.html>
- 南方+ 同题报道：<https://static.nfnews.com/content/202610/16/c12906257.html>

每个片区和门店的 sources / source_url 在 data/guangzhou.json 里可逐条查看。站内「数据来源说明」也可展开查看。

## 架构

~~~
浏览器（原生 HTML/CSS/JS，无构建步骤）
   │
   ├─ http://8.138.98.67  → Nginx :80 → 301 → https://...（/.well-known/acme-challenge/ 除外）
   │
   └─ https://8.138.98.67 → Nginx :443 TLS（Let's Encrypt IP 证书，160h）
                              ├── /      → Docker nginx:alpine 127.0.0.1:8080 → /var/www/site
                              └── /api/  → systemd kaifan-api 127.0.0.1:8090
                                            Python 标准库 ThreadingHTTPServer
                                            │
                                            ▼
                                       SQLite /var/lib/kaifan/kaifan.db
                                       （WAL，无第三方依赖；每次请求独立连接，SQL 参数化）
~~~

### 数据库表

| 表 | 用途 |
| --- | --- |
| groups / areas / area_groups / venues / dishes / events | 广州内容种子（部署时幂等重载） |
| users | 账号；PBKDF2-SHA256 210,000 次迭代 + 随机盐 |
| sessions | 登录会话；只存随机 token 的 SHA-256，30 天过期 |
| favorites | 想吃清单；支持 dish / venue / area |
| history | 「就吃这个」记录（来源、菜、门店、片区、rating 评分与 rated_at） |
| preferences | 每个用户一份「我的口味档案」：默认片区、人数、时段、场景、口味、预算、忌口 |
| reports | 纠错反馈（不公开，带 IP 哈希） |
| decision_events | 匿名推荐统计（菜、片区、时段、口味、预算、场合） |
| rate_events | 固定窗口限频（注册 15/h、登录 30/15min、纠错 10/h、选菜 300/h，按 IP 哈希） |
| meta | 城市、来源、活动以外的配置、天气缓存等 |

用户数据在部署更新时保留；manage.py init 只重载内容种子，不删除账号、收藏、历史或反馈。

### API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /api/health | 健康检查（Nginx 部署脚本会验证） |
| GET | /api/bootstrap | 前端启动数据：片区、门店、日常菜、分组、活动、天气、统计 |
| GET | /api/context | 当前天气、活动、时间等动态上下文的轻量版 |
| GET | /api/me | 当前登录用户、收藏、历史（含 rating）、preferences；未登录返回 user:null |
| POST | /api/auth/register | 注册（用户名 2–24、密码 8–72；可合并本地收藏） |
| POST | /api/auth/login | 登录，设置 HttpOnly / SameSite=Lax / 30 天 cookie |
| POST | /api/auth/logout | 退出并清除 cookie |
| POST | /api/favorites | {kind,ref,action:"add"\|"remove"}，需要登录 |
| POST | /api/history | 记录「就吃这个」，返回带 id 的 record；需要登录 |
| GET | /api/history | 最近 50 条历史（含 rating） |
| POST | /api/history/rate | {id, rating: -1\|0\|1\|null} 给饭历打分或撤销；只能改自己的记录 |
| POST | /api/preferences | 保存「我的口味档案」（校验片区/预算/人数/场景/忌口）；需要登录 |
| POST | /api/reports | 纠错提交（匿名可，10/h） |
| POST | /api/decisions/pick | **广州罗盘推荐**（见上） |

错误统一为 {"ok":false,"error":{"code":"...","message":"..."}}。POST 要求 application/json；请求体上限 64KB；POST 会校验同源 Origin（与 Host 对比）；Nginx 用 $remote_addr 覆盖 X-Real-IP。

### 安全与隐私

- 密码只存 PBKDF2-SHA256 哈希；会话 token 只存 SHA-256 摘要；cookie HttpOnly + SameSite=Lax + Secure（HTTPS 下）；30 天过期；退出会删除会话。
- 全站 SQL 使用参数化；用户名拒绝控制字符/空格/引号/尖括号；响应带 nosniff、Cache-Control: no-store（API）、Referrer-Policy 等。
- 不接入第三方分析或广告。除了匿名推荐统计，不记录推荐历史；reports 保存 IP 哈希用于限频和核查。
- **HTTPS 已启用（无域名，IP 地址证书）**：见下节；HSTS 已开启；Nginx 传 X-Forwarded-Proto=https 时 app.py 的会话 cookie 自动带 Secure。

### HTTPS / TLS（2026-12-20 起）

- 使用 **Let's Encrypt 的 IP 地址证书**（shortlived profile，有效期 160 小时 / 约 6 天）给裸 IP 开 HTTPS；证书 SAN 为 IP 8.138.98.67，Issuer 为 Let's Encrypt YE2。
- 证书在 /etc/letsencrypt/live/8.138.98.67/{fullchain,privkey}.pem；Certbot 5.12.1（snap）安装在服务器。
- Nginx :443 配置 TLS 1.2 / 1.3、HSTS（max-age=31536000）、安全响应头；:80 只保留 /.well-known/acme-challenge/ 给 ACME HTTP-01 续期，其余 301 到 HTTPS。
- 续期：snap.certbot.renew.timer 每 12 小时触发 certbot renew；renewal hook 为 systemctl reload nginx；已用 certbot renew --dry-run 验证续期链路。**IP 证书只有 160 小时，续期失败会很快导致浏览器不信任，需关注续期结果。**
- 验证：curl https://8.138.98.67/api/health；登录响应的 Set-Cookie 含 Secure；HTTP 地址会 301 到 HTTPS。
- 后续绑定域名后，建议切换常规域名证书（90 天）并更新 server_name / canonical / OG URL。

## 本地开发

需求：Python 3.10+（后端只用标准库）。没有 Node 构建步骤，也没有 npm 依赖。

~~~powershell
cd kaifan
python server/manage.py init        # 建库 + 载入 data/guangzhou.json / catalog.js
python server/app.py                # http://127.0.0.1:8090 （API）
# 另开终端：
python -m http.server 4173 --directory .   # 静态页面
~~~

打开 <http://127.0.0.1:4173/> 时，因为 api/bootstrap 不在 4173 上，页面会走**静态降级**（data/guangzhou.json，只读 + 本机收藏），适合调前端。完整联调需让 /api/ 反向代理到 127.0.0.1:8090；deploy/aliyun/nginx-site.conf 是生产可用的样例。

环境变量：KAIFAN_DB（默认 server/kaifan.db）、KAIFAN_HOST（默认 127.0.0.1）、KAIFAN_PORT（默认 8090）、KAIFAN_WEATHER=off（本地测试可关闭外网天气）、KAIFAN_DATA_FILE。

静态站不依赖后端也能用；GitHub Pages 主机会跳过 API 请求，直接读同目录的 data/guangzhou.json。

## 部署到阿里云

生产结构：/var/www/site 静态 + /opt/kaifan 后端代码 + /var/lib/kaifan/kaifan.db 数据；systemd 服务 kaifan-api 监听 127.0.0.1:8090；Nginx :443 对外，/api/ 反向代理到它，其余走静态容器（127.0.0.1:8080）；:80 只做 ACME 与 301 跳转。TLS 证书在 /etc/letsencrypt/live/8.138.98.67/，部署前需已存在。

本仓库提供：

- deploy/aliyun/deploy-site.sh：拉取 master → 备份静态站/后端/数据库 → 同步静态站（排除 server/ 与 deploy/）→ 同步后端 → 建系统用户 kaifan → 运行 manage.py init → 安装 systemd → 写 Nginx 配置 → reload → 通过 --resolve 验证 HTTPS 的 /api/health、/api/bootstrap、404 和 80→443 跳转。
- deploy/aliyun/kaifan-api.service：最小权限运行（专用用户、ProtectSystem=strict、只允许写 /var/lib/kaifan、NoNewPrivileges、PrivateTmp）。
- deploy/aliyun/nginx-site.conf：443 TLS、80→443 跳转、ACME challenge、HSTS、gzip、404、安全响应头、/api/ 代理与 X-Real-IP 覆盖、64KB 请求体限制、静态缓存策略。
- deploy/aliyun/site-health.sh + site-health.cron：每分钟巡检 HTTP→HTTPS 跳转、HTTPS 首页、/api/health、证书剩余时间、site 容器、磁盘、内存；结果写 /var/log/site-health.log（[OK]/[ALERT]）。
- deploy/aliyun/backup-site.sh + site-backup.cron：每天 02:30 备份站点/Nginx 配置/后端/unit 与 SQLite 在线一致性备份、sha256、integrity_check，保留 7 天。
- deploy/aliyun/deploy-site.sh 会安装 /usr/local/bin 下的巡检/备份脚本和 /etc/cron.d 定义，避免 server 上的临时脚本与 repo 脱节。
- 完整运维手册（架构、端口、证书、备份恢复、巡检、缺口、常用命令）：[OPS.md](OPS.md)。

首次安装部署脚本（在项目根目录）：

~~~bash
scp deploy/aliyun/deploy-site.sh root@8.138.98.67:/usr/local/bin/deploy-site.sh
ssh root@8.138.98.67 'chmod 755 /usr/local/bin/deploy-site.sh && /usr/local/bin/deploy-site.sh'
~~~

之后每次发布：

~~~bash
git push origin master
ssh root@8.138.98.67 'bash /usr/local/bin/deploy-site.sh'
~~~

备份与排查：

- 静态站：/var/backups/site/deploy-bak-*.tar.gz；每日站点备份 /var/backups/site/site-*.tar.gz（02:30，保留 7 天）
- 后端代码与数据库在线备份：/var/backups/kaifan/；每日数据库备份 kaifan-db-daily-*.sqlite3（02:30，保留 7 天，含 sha256）
- 巡检：/var/log/site-health.log（每分钟，cron）；备份日志：/var/log/site-backup.log
- 日志：journalctl -u kaifan-api -f；Nginx：/var/log/nginx/error.log
- 服务：systemctl status kaifan-api；健康：curl --resolve 8.138.98.67:443:127.0.0.1 https://8.138.98.67/api/health
- TLS：certbot certificates；certbot renew --dry-run；systemctl list-timers | grep certbot；证书路径 /etc/letsencrypt/live/8.138.98.67/
- 回滚数据库：停 kaifan-api，把 /var/backups/kaifan/kaifan-db-*.sqlite3 覆盖回 /var/lib/kaifan/kaifan.db，chown kaifan:kaifan，再启动。

### 缓存与旧页面（v3 修复重点）

上一版有一种很隐蔽的故障：浏览器缓存了旧版 app.js，却拿到新的 index.html；旧脚本找不到旧版页面里的 heroCombo 元素，初始化直接抛错，于是罗盘、片区、账号全部“点不开”。v3 做了三层防护：

- index.html 里所有 CSS/JS/字体/data 请求都带 ?v=当前版本号；新页面绝不会再拿到旧 app.js。
- Nginx 的静态 location 加了 expires -1，让浏览器每次带 ETag 回来验证；API 本身仍然 no-store。
- app.js 一开头写入 window.__KAIFAN_STARTED__；如果脚本没启动，页面 1.2 秒后会显示“刷新重试”，而不是静默失灵。

如果更新后还看到旧页面，请直接打开 <https://8.138.98.67/?v=20261220d>，或在浏览器里强制刷新一次（Ctrl+F5 / 清除站点缓存）。每次发布大改时需同步更新 index.html 里的 ?v=、styles.css 的字体 URL、app.js 的 BUILD 和 deploy/aliyun/nginx-site.conf 的验证注释。

## 项目结构

~~~text
index.html                 首页 · 广州罗盘 / 觅食地图 / 国际饭地图 / 工具 / 图鉴
styles.css                 原有设计系统
styles-city.css            广州新增：罗盘、片区卡、世界地图、账号、纠错、响应式
styles-retheme.css         v3「青绿广州」主题 + v4 动效、我的开饭、偏好/评分与结果卡样式
app.js                     菜单、工具、广州罗盘、账号/历史、纠错、静态降级
catalog.js                 46 个风味 / 736 道菜（dishes 552 道原 id + more 184 道追加 id）
data/guangzhou.json        广州种子：26 片区 / 66 门店 / 391 日常菜 / 活动 / 来源
server/schema.sql          SQLite 表结构
server/manage.py           init / stats；幂等载入种子并保留用户数据
server/app.py              HTTP API、认证、限频、天气缓存、纠错、历史
server/recommend.py        广州推荐算法（过滤/放宽/加权/门店匹配）
server/db.py               连接、JSON、目录、城市场景时间工具
deploy/aliyun/             部署脚本、systemd unit、Nginx 配置、巡检/备份脚本与 cron
OPS.md                     完整运维手册与资产清单
assets/fonts/              自托管 Noto Serif/Sans SC 子集（已覆盖新增文字）
404.html                   自定义 404
robots.txt / sitemap.xml   两个上线地址
~~~

## 已知限制与下一步

- **HTTPS 已启用，但仍无域名**：使用 Let's Encrypt IP 地址证书（160 小时），已配置 Certbot 定时续期与 Nginx reload hook；短周期证书需要关注续期失败。下一步是绑定域名，换常规 90 天证书，并把 canonical/OG URL 更新为最终域名。
- **巡检告警只在本地**：site-health.sh 每分钟把 [OK]/[ALERT] 写入 /var/log/site-health.log；没有外部通知（邮件/Webhook）。deploy 备份不自动清理、没有异地备份、无 CI/CD。见 OPS.md 的缺口清单。
- 账号是轻量用户名/密码体系：没有邮箱验证、没有找回密码；忘记密码只能重新注册。登录完全可选，不影响使用罗盘、地图、图鉴和工具。口味档案目前一人一份，不支持多份档案。
- 口味/场景/人数标签与门店的 good_for 为公开资料 + 人工整理的参考标签；同一家店适合谁、具体是否好吃仍需自己判断。
- 26 个片区 & 66 家门店是「可核实的样本」而非完整餐厅目录；广州 11 区里只覆盖 8 个区。更多片区/门店可持续往 data/guangzhou.json 里补。
- 门店是**同菜系参考**；具体菜品供应、价格、营业状态会变。数据更新日期 2026-12-20；出发前请用高德地图/电话确认。
- 忌口/素食/辣度标签基于菜名与菜系规则 + 人工挑选，不是过敏原或营养认证。
- 天气和活动依赖公开数据源；活动过期后自动隐藏。

—— 好好吃饭，就是今天最要紧的小事。
