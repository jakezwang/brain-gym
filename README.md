# Brain Gym · 独立思考训练馆

一个面向工程师的中文开源训练应用。每周三次，每次约十五分钟，在阅读原始材料后作出独立判断，再用新证据检验自己的解释。

## 免费体验首题

你是值班工程师。新版搜索服务的 p99 延迟从 420 ms 降到 270 ms，错误率基本持平。你会全量发布、扩大灰度，还是继续观察？

**[用 3 分钟做完发布评审](https://brain-gym-engineering-studio.wangzhiyi05.chatgpt.site/pair)** · 免费，免注册，无需安装。先写判断，再看新证据，最后给出发布建议。答案只留在当前页面。

- 两人一起练时，打开[站会投屏题卡](https://brain-gym-engineering-studio.wangzhiyi05.chatgpt.site/standup.pdf)，各自扫码作答，再比较哪条证据影响了决定。
- 也可以[在 GitHub 原帖展开三步](https://github.com/jakezwang/brain-gym/issues/1)，或[进入 15 分钟完整版](https://brain-gym-engineering-studio.wangzhiyi05.chatgpt.site/?case=l1)。

想请一位团队外的工程师试做。无需先报名。点「完成首题」后，可在官网自愿留言给项目团队。**哪一步和你平时做发布评审最不一样？明天换道题，还想练吗？** 请省略个人和公司信息。

## 本地运行

需要 Node.js 22.13+。内置 SQLite 和 HTTP 服务，无第三方运行时依赖。

```sh
npm run dev
```

打开 http://localhost:3000，或直接进入[本地三分钟首题](http://localhost:3000/pair)。

> 本地提交的反馈只写入本机的 `.runtime/brain.sqlite`，项目团队收不到。在本地做完后，如果愿意公开分享体验，可以登录 GitHub 在 [原帖 #1](https://github.com/jakezwang/brain-gym/issues/1) 留言，不用重做。请勿贴出答案、日志或工作数据。

完整版的访客练习记录保存在当前浏览器。可用单独的 `npm run dev -- --demo-account` 试用模拟账户及 SQLite 存档。模拟账户仅限本机开发。运行 `npm test` 检验课程和服务状态，`npm run build` 生成 Worker 与可分发的源码包。打包源码需要 Python 3。

## 使用与传播

- `/` 包含训练工作台、训练室、复盘与课程表。
- `/weekly` 和 `/feed.xml` 展示按日期发布的每周精选。每期保留独立链接。
- `/cases/l1` 至 `/cases/l12` 是可索引、可分享的公开题面。
- `/pilot` 展示四周试点报价、已确认的场次以及登录者自己的报名状态。
- `/open-source` 提供本项目的 MIT 源码与贡献指南。

原始内容包含 12 道主训练、12 道延迟迁移题、2 道起点测评与 2 道结课测评。三天后回忆，七天后换场景练习。初答、提示、外部辅助和最终判断分别存档。题库为原创虚构案例，尚待独立工程师审阅。

## 部署与可选服务

生产入口为 `dist/server/index.js`，适配 Cloudflare Worker Fetch 接口。绑定 D1 为 `DB`，按顺序应用 `drizzle/*.sql`。部署者可从 `.openai/hosting.example.json` 准备独立的 Sites 项目标识。账户数据依赖托管平台已验证的身份头，自行部署时，必须使用可信认证代理生成身份，删除来自客户端的同名身份头。访客可在浏览器本地完成训练。

- 确认教练和可交付场次后配置 `GROUP_SESSIONS`，同时配置正式商户的 `STRIPE_SECRET_KEY`，即可开放 49 美元试点的托管收银台。前三次训练免费。仅在服务端核实正式交易、支付状态、用户、来源、金额和币种后开通试点。
- `GROUP_SESSIONS` 接受用逗号分隔的真实 UTC 时段（例如 `2027-01-09T15:00:00Z`）。只在主办方已安排场次后配置。每场上限六人，学员可取消。
- `OPENAI_API_KEY` 与可选 `COACH_MODEL` 启用作答后的教练反馈。请求仅包含当前案例和练习者主动提交给教练的作答。默认使用本地案例量规。
- 未配置商户或场次时，课程表接受登录用户的试点意向登记。
- 训练记录与收款状态按账号隔离。访客的数据只在当前浏览器保存，不会自动并入登录账号。源码包不包含训练记录、服务凭证或站点标识。

## 贡献

参见 [贡献指南](CONTRIBUTING.md)。代码和原创训练材料采用 [MIT 许可证](LICENSE)。
