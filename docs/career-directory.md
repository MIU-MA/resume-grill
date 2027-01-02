# 招聘官网目录维护记录

2026-10-29 新增 51 家，目录由 37 家增至 88 家。新入口逐一请求核对；公司官网链接到外部招聘系统的，保留官网来源。核对结果见 [`data/career-sites/review-2026-10-29.json`](../data/career-sites/review-2026-10-29.json)。

目录只提供公司招聘入口，具体职位由用户在官网选择；入口可访问不代表岗位持续在招，也不代表已经实测扩展填写。公司名称、英文别名和域名均可搜索；读取后的岗位再按公司、岗位和链接筛选。

「职位清单」合并预置职位和本机缓存，支持按招聘类型、方向、公司及关键词筛选。多个关键词用空格分开。未连接本机执行器也可收藏或加入投递清单。收藏仅保存在当前浏览器，目录更新后仍保留已收藏的原链接。

连接本机执行器后可读取或更新官网。读取失败时保留该来源上次的结果。「AI 找岗位」负责动态搜索与简历匹配。读取职位不会提交申请。

仓库内同时保存一份公开官网采集快照 `src/data/job-catalog.ts`。进入「职位清单」时按需加载这份预置岗位。快照由 `npm run build:jobs` 重新生成，采集来源为公开招聘页。快照过期或需要最新岗位时，点「更新全部」。

本次快照从 88 家入口中读取到 43 家有可识别岗位，共 485 个岗位；其余入口需要登录、依赖更复杂的动态交互或暂时无法访问，快照里保留为空。首次加载该快照时显示「已读取 43 / 88 家官网」。读取更多来源后，页面统计会相应更新。

本轮通过腾讯招聘官网公开接口补充了财务、产品、运营、设计、全栈和测试等方向的 169 条岗位，保留原有采集结果。每条记录有独立的 `fetchedAt`；旧快照不表示持续在招，请打开官网核对。采集支持 `--companies=腾讯,美团` 指定来源、`--keywords=财务,设计` 指定腾讯接口查询方向；更新时保留岗位编号等 URL 参数，避免合并不同职位。

## 搜索范围

单次找岗位最多核对 90 个候选，保留最多 30 个待核对或匹配岗位。不匹配的候选不会提前占满匹配名额；同一岗位补读到更完整的 JD 后更新正文并重新核对。达到上限时明确提示仍有未读来源。

AI 找岗位与官网读取共用岗位匹配规则，支持常见职业的中英文名称，以及未收录职业的原词搜索。多个职业优先分别查询，再补充别名；单个官网最多尝试 6 个搜索词，仍受页面读取时间与岗位数量上限约束。泛标题可结合该岗位正文筛选，明确属于其他职业的岗位不会仅因正文提到协作对象而混入。

静态与动态读取结果合并保留；官网未读完、搜索框失效或达到时间限制会提示可重试。未读取成功不代表没有招聘；目录覆盖的公司、登录要求和官网控件仍会限制实际可查范围。

## 2026-10-29 新增入口

| 公司 | 招聘入口 |
| --- | --- |
| 网易 | https://hr.163.com/ |
| 蚂蚁集团 | https://talent.antgroup.com/ |
| 豆瓣 | https://jobs.douban.com/ |
| 贝壳 | https://join.ke.com/ |
| 同程旅行 | https://join.ly.com/ |
| 用友 | https://career.yonyou.com/ |
| 帆软 | https://join.fanruan.com/ |
| 纷享销客 | https://www.fxiaoke.com/crm/about-join/ |
| 思特沃克 | https://www.thoughtworks.com/zh-cn/careers |
| 智谱 | https://www.zhipuai.cn/zh/joinus |
| 月之暗面 | https://careers.kimi.com/ |
| MiniMax | https://minimax.cn/careers |
| 商汤科技 | https://hr.sensetime.com/ |
| 依图科技 | https://www.yitutech.com/cn/career |
| EMQ 映云科技 | https://careers.emqx.com/zh/job |
| 涛思数据 | https://www.taosdata.com/careers |
| Zilliz | https://zilliz.com.cn/careers |
| 米哈游 | https://jobs.mihoyo.com/ |
| 莉莉丝 | https://jobs.lilith.com/ |
| 叠纸游戏 | https://career.papegames.com/ |
| 吉比特 | https://join.g-bits.com/ |
| 多益网络 | https://hr.duoyi.com/ |
| 乐元素 | https://leyuansu.com/recruit |
| 华为 | https://career.huawei.com/ |
| 中兴通讯 | https://job.zte.com.cn/ |
| OPPO | https://careers.oppo.com/ |
| vivo | https://career.vivo.com/ |
| 联想 | https://jobs.lenovo.com/ |
| 大疆 | https://careers.dji.com/zh-CN/ |
| 宇树科技 | https://www.unitree.com/cn/careers |
| 蔚来 | https://nio.jobs.feishu.cn/ |
| 特斯拉 | https://www.tesla.cn/careers/ |
| 比亚迪 | https://job.byd.com/ |
| 深信服 | https://hr.sangfor.com/ |
| TP-LINK | https://hr.tp-link.com.cn/ |
| 同花顺 | https://job.10jqka.com.cn/ |
| 富途 | https://join.futunn.com/ |
| 恒生电子 | https://job.hundsun.com/ |
| 得物 | https://poizon.jobs.feishu.cn/ |
| 销售易 | https://www.xiaoshouyi.com/about-us/join-us |
| 北森 | https://beisen.zhiye.com/ |
| 金数据 | https://jinshuju.net/f/t7TIWA |
| ProcessOn | https://www.processon.com/jobs |
| 影石 | https://www.insta360.com/cn/jobs |
| 理想汽车 | https://www.lixiang.com/employ.html |
| 小鹏汽车 | https://xiaopeng.jobs.feishu.cn/index |
| 荣耀 | https://www.hihonor.com/cn/career/ |
| 安克创新 | https://career.anker-in.com/ |
| 鹰角网络 | https://career.hypergryph.com/ |
| SmartX | https://www.smartx.com/jobs/ |
| 七牛云 | https://jobs.qiniu.com/ |

新入口已排除返回 404、跳到错误页或无法进一步确认的候选；未确认的旧路径不按域名习惯补写。网易已在本批确认收录，金山办公等未确认入口仍不加入。原有 37 家保留各自核对日期，历史抓取快照不改写。

## 2026-10-23 记录

2026-10-23 新增 21 家，目录由 16 家增至 37 家。新增来源通过公司招聘页面、页面标题或同一官网的公开搜索索引核对，未向公司确认招聘状态，未提交申请。

目录保存公司招聘入口，由用户选择具体职位。下表中的岗位线索可用于关键词搜索，不代表岗位仍然开放；本次没有按未知公司规模做分类。

## 新增招聘门户

| 公司 | 入口 | 本次核对情况 |
| --- | --- | --- |
| 快手 | https://zhaopin.kuaishou.cn/ | 招聘标题可识别，职位依赖脚本 |
| 滴滴 | https://talent.didiglobal.com/social/ | 公开职位列表可见 |
| 携程 | https://careers.trip.com/ | 招聘标题可识别，职位依赖脚本 |
| 虾皮 Shopee | https://careers.shopee.cn/ | 招聘页面可访问，静态正文不足 |
| 360 | https://hr.360.cn/hr/ | 由官方根路径跳转，职位依赖脚本 |
| 有赞 | https://job.youzan.com/ | 招聘标题可识别，静态正文不足 |
| 微盟 | https://job.weimob.com/talent/society/ | 招聘流程及投递说明可见 |
| 涂鸦智能 | https://job.tuya.com/ | 官方职位搜索入口可见 |
| PingCAP | https://www.pingcap.com/careers/ | 官方 Careers 页面，需按地区核对职位 |

## 新增前端线索

| 公司 | 官网入口 | 页面或官方索引中的线索 |
| --- | --- | --- |
| Ping++ | https://www.pingxx.com/career | 前端开发工程师 |
| Authing | https://www.authing.cn/joinus | 前端开发工程师，索引线索 |
| APUS | https://apuscn.com/cn/jobs | Web 前端研发工程师，索引线索 |
| Websoft9 | https://www.websoft9.com/careers/ | 前端开发、全栈工程师，索引线索 |
| 泡游网络 | https://www.xmpaoyou.com/job | web 前端开发 |
| 东道 | https://www.dongdao.net/join_us/ | web 前端工程师 |
| 绿雪智能 | https://www.greensnowai.com/job/ | 前端实习生、前端开发工程师 |
| 大汤圆技术 | https://www.datangyuan.cn/join-us | 软件工程师（前端 / 后端 / 全栈） |
| 炜荣 WEZON | https://www.wezonglobal.com/recruit | 前端开发工程师，职位依赖脚本，索引提供线索 |
| 画魂科技 | https://www.huahuntech.com/careers.html | 前端开发工程师 |
| 优码云 UMAYUN | https://www.umayun.com/careers | 高级前端工程师，React / Next.js |
| 星图维天信 | https://etapes.com.cn/contact/join.html | 前端开发工程师，索引线索 |

## 范围和维护

- 页面可打开与自动读取成功是两件事。依赖 JavaScript 的门户可能需要浏览器访问，原有的「粘贴正文补充」仍适用。
- 2026-10-23 批次未收录当时读取失败、超时或重定向循环且未进一步确认的候选；网易已在 2026-10-29 批次核对后补入。
- 原有 16 家沿用历史记录，本次未将其核对日期更新为 2026-10-23。原有采集快照 `data/career-leads/latest.*` 保持原来的抓取时间和内容。
- 维护入口在 `src/data/career-sites.ts`；工作台目录和求职助手共用同一份名单。助手单次最多选 8 个来源，目录数量不受此限制。
- 公司、英文别名、域名与已记录的岗位关键词都可搜索。默认展示全部公司，不按技术方向排除官网。
