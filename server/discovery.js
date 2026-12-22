import { lessons, allCases } from "../public/cases.js";
const safe = (s) =>
  String(s).replace(/[&<>"']/g, (k) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[k]);
const launch = Date.parse("2026-12-03T05:00:00Z"),
  monday = Date.parse("2026-12-07T05:00:00Z");
export const editions = lessons.map((c, i) => ({ id: c.id, at: i ? monday + (i - 1) * 7 * 86400000 : launch }));
const resp = (s, type = "text/html; charset=utf-8") =>
  new Response(s, {
    headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=300" },
  });
function pageMetadata(path, title, description, origin) {
  const url = safe(origin + path),
    t = safe(title),
    d = safe(description);
  return `<title>${t} · Brain Gym</title>
    <meta name="description" content="${d}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${t} · Brain Gym">
    <meta property="og:description" content="${d}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${safe(origin)}/social.jpg">
    <meta name="twitter:card" content="summary_large_image">`;
}
export function renderTrainingEntry(html, url) {
  const caseId = url.searchParams.get("case");
  const lesson = lessons.find((c) => c.id === caseId);
  if (!lesson) return html;
  const description = (lesson.number <= 3 ? "免费，免注册，约 15 分钟。" : "") + lesson.fact;
  return html.replace(/<!-- training-preview -->[\s\S]*?<!-- \/training-preview -->/, () =>
    pageMetadata("/?case=" + lesson.id, lesson.title, description, url.origin)
  );
}
function doc(path, title, description, main, origin) {
  // The three-minute review keeps answers in memory until the visitor leaves.
  const firstLink = path === "/pair"
    ? '<a href="#drill">回到本题</a>'
    : '<a href="/pair">3 分钟免费做首题</a>';
  return resp(
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      pageMetadata(path, title, description, origin) +
      '<link rel="alternate" type="application/rss+xml" title="Brain Gym 每周一题" href="/feed.xml"><link rel="icon" href="/brand.svg"><link rel="stylesheet" href="/styles.css"></head><body><header class="public-nav"><a class="brand" href="/"><img src="/brand.svg" alt=""><b>Brain Gym</b></a><nav>' +
      firstLink +
      '<a href="/weekly">每周一题</a><a href="/open-source">开源项目</a></nav></header><main class="public-main">' +
      main +
      "</main></body></html>",
  );
}
export function discovery(url, now = Date.now()) {
  const path = url.pathname,
    origin = url.origin;
  const released = editions.filter((x) => x.at <= now).reverse();
  const latest = released[0] || editions[0];
  if (path === "/robots.txt")
    return resp(
      "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /signin-with-chatgpt\nSitemap: " + origin + "/sitemap.xml\n",
      "text/plain",
    );
  if (path === "/sitemap.xml")
    return resp(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        ["/", "/weekly", "/pair", "/pilot", "/open-source", ...lessons.map((c) => "/cases/" + c.id)]
          .map((p) => "<url><loc>" + safe(origin + p) + "</loc></url>")
          .join("") +
        "</urlset>",
      "application/xml",
    );
  if (path === "/feed.xml") {
    const items = released.map(({ id, at }) => {
      const c = allCases[id];
      const description = c.number <= 3
        ? `<p>${safe(c.fact)}</p><p>${safe(c.question)}</p><p><a href="${safe(origin + "/?case=" + id)}">免费开始这道题</a> · 约 15 分钟，免注册。</p>`
        : c.fact + " " + c.question;
      return { at, path: "/cases/" + id, title: c.title, description };
    });
    const pairRelease = Date.parse("2026-12-04T04:43:00Z");
    if (now >= pairRelease) {
      items.push({ at: pairRelease, path: "/pair", title: "3 分钟发布评审 · 你会全量发布吗？",
        description: "同一时段，搜索 p99 从 420 ms 降到 270 ms。打开即可独立判断、读新证据和复盘，也可以用投屏题卡结对练习。" });
    }
    const pilotRelease = Date.parse("2026-12-04T10:12:00Z");
    if (now >= pilotRelease) {
      items.push({ at: pilotRelease, path: "/pilot", title: "工程判断小组开放首题免费体验，四周试点另行报名",
        description: "免费做一次发布决策，打开 " + origin + "/?case=l1 即可开始。免注册，完成后可自愿反馈。愿意参加四周带练的工程师，可以在官网按报价提交报名请求，开班时间公布后再决定付款。" });
    }
    items.sort((a, b) => b.at - a.at);
    return resp(
      '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Brain Gym · 每周一题</title><link>' +
        safe(origin) +
        "/weekly</link><description>每周用一个工程案例练习独立判断。</description><language>zh-CN</language>" +
        items
          .map((x) => {
            const link = safe(origin + x.path);
            return (
              '<item><guid isPermaLink="true">' +
              link +
              "</guid><title>" +
              safe(x.title) +
              "</title><link>" +
              link +
              "</link><pubDate>" +
              new Date(x.at).toUTCString() +
              "</pubDate><description>" +
              safe(x.description) +
              "</description></item>"
            );
          })
          .join("") +
        "</channel></rss>",
      "application/rss+xml; charset=utf-8",
    );
  }
  if (path === "/pilot") {
    const first = allCases.l1;
    return doc(path, "工程判断小组 · 免费体验首题", "用十五分钟判断一份性能报告是否足以支持上线。首题免费，免注册。四周中文带练可另行报名。",
      `<h1>${safe(first.title)}</h1>
       <p>${safe(first.fact)}</p>
       <p>${safe(first.question)}</p>
       <p>首题约 15 分钟，免注册。访客答案保存在当前浏览器。</p>
       <a class="btn primary" href="/?case=l1">免费开始首题</a>
       <section class="panel public-card"><h2>四周工程判断小组 · 每位 49 美元</h2>
       <p>每周三次，每次约十五分钟。你先独立写判断、理由和缺失的信息，再看新增证据。三天后闭卷回忆，一周后换题检验。</p>
       <p>试点计划每周开一次可选的 4–6 人小组复盘，由教练抽查部分答案。你可以带着自己的初答，和同组工程师比较第一条想查的证据。</p>
       </section>
       <section class="panel public-card" id="pilot-offer"><h2>按这个价格报名</h2>
       <p>先提交可撤回的报名请求。开班场次会在本页公布，你可以先核对日期，再决定是否支付一次性费用。</p>
       <p id="pilot-dates"></p><p role="status" id="pilot-status">正在读取报名状态…</p>
       <div id="pilot-actions"></div><noscript>启用 JavaScript 后可登记和查看状态。</noscript></section>
       <script type="module" src="/pilot.js"></script>`, origin);
  }
  if (path === "/open-source")
    return doc(
      path,
      "开源项目",
      "下载 Brain Gym 的完整源码、案例和测试，在本地运行或贡献新的工程案例。",
      '<div class="public-kicker">Brain Gym / 开源项目</div><h1>一起建设独立思考训练馆</h1><p>代码与原创案例采用 MIT 许可证。你可以自行部署、改编课程，或为团队设计新的训练。</p><section class="panel public-card"><h2>下载完整源码</h2><p>源码包包含训练应用、案例库、评价依据、测试和本地运行说明。需要 Node.js 22.13 或更高版本。</p><a class="btn primary" href="/brain-gym-source.zip" download>下载源码 ZIP</a></section><section class="panel public-card"><h2>贡献一道案例</h2><p>从一个真实的工程决策出发，去除公司、个人及专有数据。写清原始事实、追加证据、可接受的不同选择和逐级提示。复制源码中的案例模板，附上可独立验证的理由。</p><a href="/contribute.md" class="text-link">阅读贡献指南</a></section><section class="panel public-card"><h2>项目如何了解使用情况</h2><p>官网按天累计公开题页、结对入口、投屏题卡、进入训练室链接、RSS 和源码下载的请求次数。登录账号完成主课时，系统按 UTC 日期汇总首次完成及此后七天内跨日完成另一课的账号数。公开统计只提供合计数。启用 Do Not Track 或 Global Privacy Control 时，本次请求及当次完成会跳过统计。访客的答案和完成记录保存在当前浏览器。完成免费练习后，可以自愿发送一个反馈选项和一次性回执号。完成首题的访客还可以附上一句给项目团队的留言。三分钟版反馈还会标明题目版本，可以自愿声明是否为团队外工程师。请略去个人和公司信息。公开页面只显示反馈汇总。</p></section>',
      origin,
    );
  if (path === "/pair") {
    const c = allCases.l1;
    const invite = "搜索服务的 p99 从 420 ms 降到 270 ms，你会全量发布吗？用 3 分钟各自做完首题，再对比哪条证据改变了决定。免费，免注册。 " + origin + "/pair";
    return doc(path, "p99 降了，能全量发布吗？", "3 分钟做完一次发布评审。可独立作答，也可在站会上和同事比较判断，免费免注册。",
      `<div class="public-kicker">值班练习 01　/　约 3 分钟　/　免费免注册</div>
       <h1>p99 降了，能全量发布吗？</h1>
       <p>你是今天的值班工程师。可以独自完成，也可以和同事各自作答，最后再比较。</p>
       <section class="panel public-card drill" id="drill" tabindex="-1">
         <div class="drill-data" aria-label="同一时段的线上搜索数据">
           <div><small>旧版 p99</small><b>420 ms</b></div>
           <div><small>新版 p99</small><b>270 ms</b></div>
           <div><small>两版错误率</small><b>约 0.2%</b></div>
         </div>
         <p class="drill-context">新旧两版的搜索数据来自同一时段的线上流量。</p>
         <noscript>请启用 JavaScript 完成练习。也可以先写下你的决定和理由。</noscript>
         <form id="first-turn" hidden autocomplete="off">
           <fieldset class="decide"><legend>1 / 3　你现在会怎么做？</legend>
           ${["全量发布","扩大灰度","继续观察"].map((x,i)=>'<label><input type="radio" required name="choice" value="'+i+'"><span>'+x+'</span></label>').join("")}</fieldset>
           <label class="field"><b>写下依据，以及你最想核实的条件</b>
            <textarea id="basis" required maxlength="800" rows="2" placeholder="我这样选是因为……还需要知道……"></textarea></label>
           <button type="submit" class="btn primary">锁定初答，看新证据 →</button>
           <small>答案只留在当前页面，刷新即清除。</small>
         </form>
         <section id="second-turn" hidden>
           <h2 tabindex="-1">2 / 3　值班同事补了一条数据</h2>
           <p id="new-fact" class="drill-new"></p>
           <p>你的初答　<strong id="your-first"></strong></p>
           <form id="revision" autocomplete="off">
             <fieldset class="decide"><legend>现在你会怎么做？</legend>
             ${["全量发布","扩大灰度","继续观察"].map((x,i)=>'<label><input type="radio" required name="choice" value="'+i+'"><span>'+x+'</span></label>').join("")}</fieldset>
             <label class="field"><b>哪条理由让你改变或保留了决定？</b>
               <textarea id="reason" required maxlength="800" rows="2" placeholder="刚才的判断里，有个条件……"></textarea></label>
             <button type="submit" class="btn primary">对照评审意见 →</button>
           </form>
         </section>
         <section id="last-turn" hidden>
           <h2 tabindex="-1">3 / 3　你会怎么向团队解释？</h2>
           <p id="compare"></p>
           <p class="drill-new" id="analysis"></p>
           <form id="debrief" autocomplete="off">
             <label class="field"><b>用一句话写下最终建议和下一步验证方法</b>
               <textarea id="conclusion" required maxlength="800" rows="2" placeholder="我建议……下一步先查……"></textarea></label>
             <button type="submit" class="btn primary">完成首题</button>
           </form>
         </section>
         <section id="finished" hidden>
           <h2 tabindex="-1">首题已完成</h2>
           <p id="my-summary"></p>
           <form id="pair-feedback" hidden autocomplete="off">
             <label class="field"><b>哪一步最值得改？为什么？（选填）</b>
               <textarea id="review-note" rows="2" maxlength="240" placeholder="例如看完新证据时，我想……请略去姓名、联系方式和公司信息。"></textarea></label>
             <fieldset class="decide"><legend>明天换道题，还想再练吗？</legend>
               <label><input type="radio" required name="again" value="again"><span>想再练</span></label>
               <label><input type="radio" required name="again" value="unsure"><span>不确定</span></label>
               <label><input type="radio" required name="again" value="no"><span>暂时不想</span></label>
             </fieldset>
             <label class="role-check"><input type="checkbox" id="engineer">我是 Brain Gym 团队外的工程师（自愿声明）</label>
             <small>仅点击发送时才提交首题版本、体验留言、再练意愿、自愿声明和一次性回执号。留言仅项目团队可见，练习答案不会上传。</small>
             <button class="btn primary" type="submit">自愿发送体验反馈</button>
           </form>
           <p id="thanks" role="status"></p>
           <details><summary>和搭档对照判断</summary><p id="comparison"></p>
             <p>各自说出最先查的一条证据。对方看到了哪项你忽略的条件？</p></details>
           <p><a class="text-link" href="/?case=l2">留给明天的题 · 缓存为什么会读到旧值？ →</a></p>
         </section>
       </section>
       <section class="panel public-card"><h2>带到站会，一人一份判断</h2>
       <p>投屏题卡，让同事扫码各自作答。先不说答案，三分钟后再比较判断。</p>
       <a href="/standup.pdf" class="btn subtle" target="_blank" rel="noopener">打开投屏题卡 PDF</a>
       <button class="btn subtle pair-copy" id="copy-pair-invite" type="button">复制邀请</button>
       <span id="pair-status" role="status"></span>
       <details class="invite-text"><summary>查看邀请文字</summary>
       <textarea id="pair-invite" aria-label="邀请文字" readonly rows="4">${safe(invite)}</textarea></details></section>
       <a class="text-link" href="/?case=l1">想保存完整训练记录？进入 15 分钟版 →</a>
       <script type="module" src="/pair.js"></script>`, origin);
  }
  if (path === "/weekly") {
    const c = allCases[latest.id];
    return doc(
      path,
      "每周一题",
      "每周用十五分钟判断一份工程证据。订阅 RSS 获取新的精选案例。",
      '<div class="public-kicker">Brain Gym / 公开训练</div><h1>每周一题</h1><p>和同事读同一份材料，先独立判断，再比较各自的理由。</p><a class="text-link" href="/pair">3 分钟免费做首题 · 可独自完成或结对</a><section class="panel public-card"><span class="pill green">本期精选 · ' +
        c.topic +
        " · 约 15 分钟</span><h2>" +
        c.title +
        "</h2><p>" +
        c.fact +
        '</p><a class="btn primary" href="/?case=' +
        c.id +
        '">' + (c.number <= 3 ? "免费开始本期训练" : "开始本期训练") +
        '</a></section><div class="section-title"><h2>往期目录</h2><a class="text-link" href="/feed.xml">订阅 RSS</a></div><div class="panel">' +
        released
          .map(
            (e) =>
              '<a class="record-row" href="/cases/' +
              e.id +
              '"><b>' +
              allCases[e.id].title +
              "</b><small>" +
              new Date(e.at).toISOString().slice(0, 10) +
              "</small></a>",
          )
          .join("") +
        "</div>",
      origin,
    );
  }
  const match = /^\/cases\/(l\d+)$/.exec(path),
    c = match && allCases[match[1]];
  if (c) {
    return doc(
      path,
      c.title,
      c.fact,
      '<div class="public-kicker">Brain Gym / 公开案例</div><div class="tags"><span class="pill green">' +
        c.topic +
        '</span><span class="pill quiet">15 分钟</span></div><h1>' +
        c.title +
        '</h1><section class="panel public-card"><h2>案例材料</h2><p>' +
        c.fact +
        "</p><h3>你的判断</h3><p>" +
        c.question +
        '</p><a class="btn primary" href="/?case=' +
        c.id +
        '">免费开始练习</a></section><p class="public-note">无需注册，预计十五分钟。访客答案保存在当前浏览器中。分享此页面只会分享题目。</p>' +
        (c.id === "l1" ? '<p><a class="text-link" href="/pair">3 分钟做完首题 · 独自或结对都可以</a></p>' : "") +
        '<a href="/weekly" class="text-link">浏览每周一题</a>',
      origin,
    );
  }
  return null;
}
