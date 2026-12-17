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
  return resp(
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      pageMetadata(path, title, description, origin) +
      '<link rel="alternate" type="application/rss+xml" title="Brain Gym 每周一题" href="/feed.xml"><link rel="icon" href="/brand.svg"><link rel="stylesheet" href="/styles.css"></head><body><header class="public-nav"><a class="brand" href="/"><img src="/brand.svg" alt=""><b>Brain Gym</b></a><nav><a href="/?case=l1">免费开始首题</a><a href="/weekly">每周一题</a><a href="/open-source">开源项目</a></nav></header><main class="public-main">' +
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
      items.push({ at: pairRelease, path: "/pair", title: "邀请一位同事，各自做一次发布决定",
        description: "同一份 p99 性能报告，你们会得出相同建议吗？十五分钟独立判断，然后各说出第一条想查的证据。" });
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
      '<div class="public-kicker">Brain Gym / 开源项目</div><h1>一起建设独立思考训练馆</h1><p>代码与原创案例采用 MIT 许可证。你可以自行部署、改编课程，或为团队设计新的训练。</p><section class="panel public-card"><h2>下载完整源码</h2><p>源码包包含训练应用、案例库、评价依据、测试和本地运行说明。需要 Node.js 22.13 或更高版本。</p><a class="btn primary" href="/brain-gym-source.zip" download>下载源码 ZIP</a></section><section class="panel public-card"><h2>贡献一道案例</h2><p>从一个真实的工程决策出发，去除公司、个人及专有数据。写清原始事实、追加证据、可接受的不同选择和逐级提示。复制源码中的案例模板，附上可独立验证的理由。</p><a href="/contribute.md" class="text-link">阅读贡献指南</a></section><section class="panel public-card"><h2>项目如何了解使用情况</h2><p>官网按天累计公开题页、结对入口、进入训练室链接、RSS 和源码下载的请求次数。登录账号完成主课时，系统按 UTC 日期汇总首次完成及此后七天内跨日完成另一课的账号数。公开统计只提供合计数。启用 Do Not Track 或 Global Privacy Control 时，本次请求及当次完成会跳过统计。访客的答案和完成记录保存在当前浏览器。完成免费练习后，可以自愿发送一个反馈选项和一次性回执号。完成首题的访客还可以附上一句给项目团队的留言。请略去个人和公司信息。公开页面只显示反馈汇总。</p></section>',
      origin,
    );
  if (path === "/pair") {
    const c = allCases.l1;
    const invite = "p99 延迟从 420 ms 降到 270 ms，你会同意全量发布吗？我们各自花 15 分钟做这道免费题，再聊聊最想核实哪条证据。免注册，打开就能开始。 " + origin + "/?case=l1";
    return doc(path, "两个人会做出同一个发布决定吗？", c.fact,
      `<div class="public-kicker">Brain Gym / 结对训练</div>
       <h1>你会全量发布，同事也会吗？</h1>
       <p>两位工程师各读一份相同的材料。先各自写下选择和理由，十五分钟后再碰头。</p>
       <section class="panel public-card"><h2>这次要做的决定</h2><p>${safe(c.fact)}</p>
       <p>${safe(c.question)}</p><a class="btn primary" href="/?case=l1">开始我的独立判断</a></section>
       <section class="panel public-card"><h2>约一位同事一起做</h2>
       <p>把下面的邀请发给搭档。两个人分别在自己的浏览器作答，免注册。</p>
       <label class="field"><b>邀请文字</b><textarea id="pair-invite" readonly rows="3">${safe(invite)}</textarea></label>
       <button class="btn subtle pair-copy" id="copy-pair-invite" type="button">复制邀请</button>
       <span id="pair-status" role="status"></span></section>
       <section class="panel public-card"><h2>做完后聊三分钟</h2>
       <ol><li>各自报出最初的选择，以及第一条想查的证据。</li>
       <li>找出一条只有对方注意到的条件。</li>
       <li>说出新增证据如何改变了自己的发布建议。</li></ol>
       <p>邀请链接只含公开题面。你可以自行决定分享哪一条理由。</p></section>
       <script type="module" src="/pair.js"></script>`, origin);
  }
  if (path === "/weekly") {
    const c = allCases[latest.id];
    return doc(
      path,
      "每周一题",
      "每周用十五分钟判断一份工程证据。订阅 RSS 获取新的精选案例。",
      '<div class="public-kicker">Brain Gym / 公开训练</div><h1>每周一题</h1><p>和同事读同一份材料，先独立判断，再比较各自的理由。</p><a class="text-link" href="/pair">和同事参加首题挑战</a><section class="panel public-card"><span class="pill green">本期精选 · ' +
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
        (c.id === "l1" ? '<p><a class="text-link" href="/pair">邀请同事做这道题</a></p>' : "") +
        '<a href="/weekly" class="text-link">浏览每周一题</a>',
      origin,
    );
  }
  return null;
}
