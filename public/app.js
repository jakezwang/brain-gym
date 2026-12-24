import { lessons, extended, allCases, weeks } from "./cases.js";
import { guestRequest } from "./guest.js";
import { icon } from "./icons.js";
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const D = 86400000;
let state = null,
  busy = false,
  week = 0,
  filter = "全部",
  roomId = null,
  saveTimer,
  sessionDraft = null,
  pendingDraft = false,
  saveChain = Promise.resolve();
const nav = [
  ["today", "home", "今日训练"],
  ["room", "layers", "训练室"],
  ["reviews", "journal", "我的复盘"],
  ["calendar", "calendar", "课程表"],
];
const steps = ["起点回忆", "阅读材料", "独立判断", "接受挑战", "训练复盘"];
const stepIcons = ["repeat", "book", "pen", "bulb", "journal"];
const topicIcon = (t) => ({ 证据判断: "bars", 代码理解: "code", 设计取舍: "layers" })[t];
const typeName = (c) => ({ lesson: "主训练", transfer: "迁移复习", assessment: "独立测评" })[c.kind];
const page = () => location.hash.slice(1).split("/")[0] || "today";
const rid = () => decodeURIComponent(location.hash.slice(1).split("/")[1] || "");
const fmt = (date, opts) => new Intl.DateTimeFormat("zh-CN", opts).format(new Date(date));
const short = (d) => fmt(d, { month: "long", day: "numeric" });
const done = () => state.records.filter((r) => r.completed).sort((a, b) => b.completed.localeCompare(a.completed));
const record = (id) => state.records.find((r) => r.cid === id);
const current = () => lessons.find((c) => !record(c.id)?.completed) || lessons[11];
const daysFrom = (d, n) => new Date(+new Date(d) + n * D);
const boundedWeek = () => Math.min(3, Math.max(0, Math.floor((Date.now() - Date.parse(state.started)) / (7 * D))));
const lessonDate = (i) => daysFrom(state.started, Math.floor(i / 3) * 7 + [0, 2, 4][i % 3]);
const courseDone = () => lessons.filter((c) => record(c.id)?.completed).length;
const helped = (r) => r.help > 0 || r.assisted;
const isLocked = (c) => state.payments && !state.paid && !/^(l|t)[1-3]$|^a[12]$/.test(c.id);
const label = (i, s) => '<span class="inline">' + icon(i, 16) + esc(s) + "</span>";
const cls = (c) => (c.topic === "证据判断" ? "mint" : c.topic === "代码理解" ? "lilac" : "apricot");
const button = (text, action, style = "primary", ico = "") =>
  '<button class="btn ' + style + '" data-act="' + action + '">' + (ico ? icon(ico, 17) : "") + esc(text) + "</button>";
const startBtn = (c, style = "primary", title) =>
  button(
    title || (record(c.id)?.completed ? "查看复盘" : record(c.id) ? "继续训练" : "开始训练"),
    "start:" + c.id,
    style,
    record(c.id)?.completed ? "journal" : "play",
  );
const status = (c) =>
  record(c.id)?.completed ? "已完成" : record(c.id) ? "进行中" : c.id === current().id ? "待训练" : "未开始";
async function req(path, data) {
  if (state?.guest && path !== "state") return guestRequest(path, data, state.payments);
  const res = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({ error: "服务暂时不可用。" }));
  if (!res.ok) throw Object.assign(new Error(json.error || "请求失败，请重试。"), { status: res.status });
  return path === "state" && json.guest ? guestRequest("state", null, json.payments) : json;
}
async function sync() {
  state = await req("state");
}
function put(r) {
  state.records = state.records.filter((a) => a.cid !== r.cid).concat(r);
}
let timer;
function toast(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("visible");
  clearTimeout(timer);
  timer = setTimeout(() => $("#toast").classList.remove("visible"), 3200);
}
function modal(title, body) {
  const el = $("#dialog");
  el.innerHTML =
    '<div class="modal-head"><h2>' +
    esc(title) +
    '</h2><button class="icon-btn" data-act="close" aria-label="关闭">' +
    icon("close") +
    "</button></div>" +
    body;
  if (!el.open) el.showModal();
}
function close() {
  if ($("#dialog").open) $("#dialog").close();
}
function route(to) {
  close();
  if (location.hash === "#" + to) render();
  else location.hash = to;
}
function renderShell() {
  const p = page(),
    name = nav.find((n) => n[0] === p)?.[2] || "今日训练";
  document.title = name + " · Brain Gym";
  $("#shell").innerHTML =
    '<div class="scrim" data-act="menu"></div><aside class="side"><a class="brand" href="#today"><img src="/brand.svg" alt=""><div><b>Brain Gym</b><small>独立思考训练馆</small></div></a><div class="nav-label">工作空间</div><nav>' +
    nav
      .map(
        ([url, i, title]) =>
          '<a href="#' +
          url +
          '" class="nav-item ' +
          (p === url ? "active" : "") +
          '" ' +
          (p === url ? 'aria-current="page"' : "") +
          ">" +
          icon(i) +
          "<span>" +
          title +
          "</span></a>",
      )
      .join("") +
    '</nav><div class="side-course"><div class="course-label">' +
    icon("flag", 15) +
    ' 当前课程</div><strong>工程师独立判断</strong><div class="side-progress"><i style="width:' +
    (courseDone() / 12) * 100 +
    '%"></i></div><small>四周训练计划 <span>' +
    courseDone() +
    ' / 12</span></small></div><div class="side-end"><a class="guide-link" href="/weekly">' +
    icon("compass", 19) +
    '每周一题</a><button class="guide-link" data-act="guide">' +
    icon("help", 19) +
    '训练指南</button><div class="identity"><span class="avatar">' +
    icon("user", 19) +
    "</span><div><b>" +
    (state.guest ? "访客训练空间" : "个人训练空间") +
    "</b><small>" +
    (state.guest
      ? '<a href="/signin-with-chatgpt?return_to=%2F" target="_top">本机存档 · 登录账号</a>'
      : "工程师路线") +
    '</small></div></div></div></aside><div class="work"><header class="topbar"><div class="crumb"><button class="menu-btn" aria-label="打开导航" data-act="menu">' +
    icon("menu") +
    "</button>" +
    icon("panel", 17) +
    "<span>工作空间</span><i>/</i><b>" +
    name +
    '</b></div><span class="date">' +
    icon("calendar", 15) +
    fmt(Date.now(), { year: "numeric", month: "long", day: "numeric", weekday: "long" }) +
    '</span></header><main id="main" tabindex="-1"></main></div>';
}
function pageHead(title, desc, right = "") {
  return '<div class="pagehead"><div><h1>' + title + "</h1><p>" + desc + "</p></div>" + right + "</div>";
}
function stat(iconName, tone, title, val, unit, sub) {
  return (
    '<div class="stat"><div class="stat-top"><span class="stat-icon ' +
    tone +
    '">' +
    icon(iconName, 18) +
    "</span><span>" +
    title +
    '</span></div><div class="stat-value">' +
    val +
    " <span>" +
    unit +
    "</span></div><small>" +
    sub +
    "</small></div>"
  );
}
function lessonRow(c, i) {
  const date = lessonDate(c.number - 1),
    s = status(c),
    isNext = c.id === current().id && !record(c.id)?.completed;
  return (
    '<button class="lesson-row" data-act="start:' +
    c.id +
    '"><span class="date-tile ' +
    (isNext ? "highlight" : "") +
    '"><small>' +
    fmt(date, { weekday: "short" }) +
    "</small><b>" +
    String(date.getDate()).padStart(2, "0") +
    '</b></span><span class="lesson-copy"><strong>' +
    esc(c.short) +
    "</strong><small>" +
    esc(c.topic) +
    ' <i>·</i> 15 分钟</small></span><span class="pill ' +
    (isNext ? "green" : s === "已完成" ? "green" : "quiet") +
    '">' +
    s +
    "</span></button>"
  );
}
function weeklyPanel(w) {
  return (
    '<section class="panel"><div class="panel-head"><div>' +
    icon("calendar", 20) +
    '<h2>本周训练安排</h2></div><a class="text-link" href="#calendar">查看课程表</a></div><div class="lesson-list">' +
    lessons
      .slice(w * 3, w * 3 + 3)
      .map(lessonRow)
      .join("") +
    "</div></section>"
  );
}
function cadence() {
  return (
    '<section class="panel cadence"><div class="panel-head"><div>' +
    icon("activity", 20) +
    '<h2>训练节奏</h2></div><small>15 分钟</small></div><div class="cadence-rows">' +
    [
      ["repeat", "回忆与阅读", "5 分钟", "回忆旧原则，读懂新材料。"],
      ["pen", "判断与挑战", "7 分钟", "先写出理由，再看新证据。"],
      ["journal", "复盘与回顾", "3 分钟", "留下最终判断，安排复习。"],
    ]
      .map(
        ([i, t, m, d]) =>
          '<div class="cad-row"><span class="cad-ico">' +
          icon(i, 17) +
          "</span><div><b>" +
          t +
          "</b><p>" +
          d +
          "</p></div><small>" +
          m +
          "</small></div>",
      )
      .join("") +
    "</div></section>"
  );
}
function today() {
  const c = current(),
    w = boundedWeek(),
    all = courseDone() === 12;
  const count = done().filter(
    (r) =>
      Date.parse(r.completed) >= +daysFrom(state.started, w * 7) &&
      Date.parse(r.completed) < +daysFrom(state.started, (w + 1) * 7) &&
      allCases[r.cid]?.kind === "lesson",
  ).length;
  const mainTitle = c.id === "l1" ? "这份性能报告，<br>足以支持上线吗？" : esc(c.title);
  const desc =
    c.id === "l1" ? "新版本的 p99 延迟从 420 ms 降到 270 ms。<br>在全量发布之前，你还需要知道什么？" : esc(c.fact);
  const due = reviewsDue();
  const firstVisit = state.guest && !state.records.length;
  const invite = firstVisit && acceptsGuestFeedback();
  const reason =
    invite
      ? "想请一位团队外的工程师试做首题。做完后，欢迎告诉我们哪一步最值得改。"
      : c.id === "l1"
      ? "先写下你的发布建议，再看新证据会不会改变判断。"
      : "本节继续练习" + c.topic + "，检验你能否在新材料中独立给出理由。";
  return (
    pageHead(
      "今日训练",
      firstVisit ? "首题免费，免注册。先做 3 分钟评审，或用 15 分钟版保存完整记录。" : "每周三次，每次十五分钟，练习独立思考。",
      '<span class="week-tag"><i></i>第 ' + (w + 1) + " 周 <em>/</em> 共 4 周</span>",
    ) +
    '<section class="hero"><div class="hero-copy"><div class="hero-meta"><span class="case-badge">' +
    icon("layers", 14) +
    " " +
    (all ? "课程回顾" : "今日主训练") +
    '</span><span class="case-id">CASE ' +
    String(c.number).padStart(2, "0") +
    " / 12</span></div><h2>" +
    mainTitle +
    "</h2><p>" +
    desc +
    '</p><div class="hero-bottom">' +
    (firstVisit ? '<a class="btn lime" href="/pair">' + icon("play", 17) + "3 分钟做首题</a>" : startBtn(c, "lime")) +
    '<div class="hero-tags">' +
    (firstVisit
      ? '<a class="btn subtle" href="/?case=l1">15 分钟完整版</a>'
      : label("clock", "15 分钟") + label(topicIcon(c.topic), c.topic)) +
    '</div></div></div><div class="hero-art"><img alt="层叠等高线构成的性能地形图" src="/terrain.webp"></div></section>' +
    '<div class="reason">' +
    icon("compass", 17) +
    "<strong>" + (invite ? "首题邀请" : "安排原因") + "</strong><span>" +
    reason +
    "</span></div>" +
    '<div class="section-title"><h2>训练概览</h2></div><div class="stats">' +
    stat("calendar", "mint", "本周训练", count, "/ 3 次", "本周自主训练目标") +
    stat("target", "lilac", "独立完成", done().filter((r) => !helped(r)).length, "次", "首次判断与全程独立记录") +
    stat(
      "repeat",
      "apricot",
      "待复习",
      due.length,
      "项",
      due.length ? '<a href="#reviews">查看到期的复习任务</a>' : "完成训练后自动安排",
    ) +
    "</div>" +
    '<div class="two-panels">' +
    weeklyPanel(w) +
    cadence() +
    '</div><footer class="app-footer"><a href="/cases/l1">免费体验首题</a><a href="/pair">结对训练</a><a href="/weekly">每周一题</a><a href="/feed.xml">RSS 订阅</a><a href="/open-source">开源项目</a></footer>'
  );
}
function phaseTop(c, a) {
  return (
    '<div class="room-head">' +
    pageHead(
      c.title,
      "工程师独立判断 · " + typeName(c) + " · " + c.topic,
      '<button class="btn subtle" data-act="pause">' + icon("clock", 16) + "暂存退出</button>",
    ) +
    '</div><ol class="steps">' +
    steps
      .map(
        (s, i) =>
          '<li class="' +
          (i === a.step ? "now" : i < a.step ? "past" : "") +
          '"><span>' +
          (i < a.step ? icon("check", 14) : String(i + 1)) +
          "</span>" +
          s +
          "</li>",
      )
      .join("") +
    "</ol>"
  );
}
function evidence(c) {
  return (
    '<details class="evidence"><summary>' +
    icon("book", 16) +
    "回看原始材料</summary><p>" +
    esc(c.fact) +
    "</p><p>" +
    esc(c.question) +
    "</p></details>"
  );
}
function field(key, title, val, placeholder, required = true, rows = 2) {
  return (
    '<label class="field"><b>' +
    title +
    '</b><textarea rows="' +
    rows +
    '" maxlength="7000" name="' +
    key +
    '" ' +
    (required ? "required" : "") +
    ' placeholder="' +
    esc(placeholder) +
    '">' +
    esc(val) +
    "</textarea></label>"
  );
}
function hintBox(c, a) {
  if (c.kind === "assessment") return "";
  return (
    '<div class="hintbox"><div class="hint-head">' +
    icon("bulb", 18) +
    "<b>逐级提示</b><span>" +
    a.help +
    " / 3</span></div>" +
    c.hints
      .slice(0, Math.min(2, a.help))
      .map((h, i) => "<p>提示 " + (i + 1) + " · " + h + "</p>")
      .join("") +
    (a.help === 3
      ? "<p><b>案例解析</b><br>" + c.analysis + "</p>"
      : '<div class="hint-actions">' +
        button(a.help < 2 ? "查看下一条提示" : "查看解析", "hint", "subtle") +
        (a.help < 2 ? button("直接看解析", "solution", "text") : "") +
        "</div>") +
    "</div>"
  );
}
function room() {
  const id =
    rid() ||
    roomId ||
    state.records.filter((r) => !r.completed).sort((a, b) => b.started.localeCompare(a.started))[0]?.cid ||
    current().id;
  const c = allCases[id] || current();
  roomId = c.id;
  let a = record(c.id);
  if (!a) {
    return (
      pageHead("训练室", "准备好后开始，作答途中可以随时暂存。") +
      '<section class="panel intro"><span class="stat-icon mint">' +
      icon(topicIcon(c.topic), 22) +
      '</span><p class="overline">' +
      typeName(c) +
      " · " +
      c.topic +
      "</p><h2>" +
      c.title +
      "</h2><p>这次训练依次经过回忆、阅读、独立判断、新证据挑战和复盘。建议留出十五分钟。</p>" +
      startBtn(c) +
      "</section>"
    );
  }
  if (a.completed) return recordView(a);
  if (sessionDraft?.cid === c.id && sessionDraft.step === a.step) a = { ...a, ...sessionDraft, rev: a.rev };
  const t = a.step;
  let body = "";
  if (t === 0)
    body =
      '<p class="prompt">' +
      esc(a.recallPrompt) +
      "</p>" +
      (c.id === "l1" ? '<a class="text-link" href="/pair">时间有限？试试同题的 3 分钟版 →</a>' : "") +
      field("recall", "我的想法", a.recall, "凭记忆写下你的想法，暂时想不起来也可以如实记录。", true, 4);
  if (t === 1)
    body =
      '<div class="material"><span>' +
      icon("book", 16) +
      "案例材料 · 虚构情境</span><p>" +
      c.fact +
      '</p></div><p class="prompt">' +
      c.question +
      "</p>";
  if (t === 2) {
    body =
      evidence(c) +
      '<p class="prompt">' +
      c.question +
      '</p><div class="seg"><button type="button" class="' +
      (a.mode !== "stuck" ? "sel" : "") +
      '" data-act="answer">我有初步判断</button><button type="button" class="' +
      (a.mode === "stuck" ? "sel" : "") +
      '" data-act="stuck">我卡住了</button></div>' +
      (a.mode === "stuck"
        ? field("stuck", "我卡在哪里", a.stuck, "写下你已经理解的部分，以及哪一步无法确定。", true, 4)
        : field("conclusion", "我的结论", a.conclusion, "我会选择……") +
          '<div class="field-grid">' +
          field("reason1", "理由一", a.reason1, "材料中哪些事实支持它？") +
          field("reason2", "理由二", a.reason2, "另一个依据或限制是什么？") +
          "</div>" +
          field("unknown", "还需要的信息", a.unknown, "哪些信息会让你的判断更可靠？")) +
      '<label class="field"><b>对初答的信心</b><select name="confidence">' +
      ["很不确定", "不太确定", "一般", "比较确定", "非常确定"]
        .map(
          (k, i) =>
            "<option " + (a.confidence === i + 1 ? "selected" : "") + ' value="' + (i + 1) + '">' + k + "</option>",
        )
        .join("") +
      "</select></label>";
  }
  if (t === 3)
    body =
      evidence(c) +
      '<div class="material new"><span>' +
      icon("spark", 16) +
      "新证据</span><p>" +
      c.challenge +
      '</p></div><details class="evidence"><summary>' +
      icon("pen", 16) +
      "查看我的初答</summary>" +
      firstAnswer(a) +
      "</details>" +
      hintBox(c, a) +
      '<label class="field"><b>我的选择</b><select name="decision"><option ' +
      (a.decision === "保留" ? "selected" : "") +
      ">保留</option><option " +
      (a.decision === "修改" ? "selected" : "") +
      ">修改</option></select></label>" +
      field("update", "为什么修改或保留？", a.update, "新证据影响了哪一条理由？哪一条仍然站得住？", true, 3);
  if (t === 4)
    body =
      evidence(c) +
      '<div class="material"><span>' +
      icon("target", 16) +
      "案例反馈</span><p>" +
      c.analysis +
      "</p></div>" +
      comparison(c, a) +
      (state.coach
        ? '<div class="coach">' +
          (a.feedback ? "<p>" + esc(a.feedback) + "</p>" : button("获取教练反馈", "coach", "subtle")) +
          "</div>"
        : "") +
      field("final", "用自己的话复盘", a.final, "写下最终判断，以及下一次你会先检查什么。", true, 4) +
      '<label class="checkline"><input type="checkbox" name="assisted" ' +
      (a.assisted ? "checked" : "") +
      ">我在本次训练中使用了外部辅助</label>";
  return (
    phaseTop(c, a) +
    '<form id="workform" class="panel exercise"><div class="exercise-title"><span class="stat-icon mint">' +
    icon(stepIcons[t]) +
    "</span><h2>" +
    steps[t] +
    "</h2><small>建议 " +
    [2, 3, 4, 3, 3][t] +
    " 分钟</small></div>" +
    body +
    '<footer><small id="save-status" aria-live="polite">进度已保存</small><button class="btn primary" type="submit">' +
    ["进入阅读", "开始独立判断", "提交初答", "进入复盘", "完成训练"][t] +
    "</button></footer></form>"
  );
}
function comparison(c, a) {
  const words = [a.conclusion, a.reason1, a.reason2, a.unknown, a.stuck].join(" ");
  const word = c.keywords.find((k) => words.includes(k));
  return (
    '<div class="rubric"><b>对照我的初答</b><p>' +
    (word
      ? "你的初答提到了「" + esc(word) + "」。对照解析，检查自己是否说明了它怎样影响决策。"
      : "回看「" + esc((a.conclusion || a.stuck || "").slice(0, 85)) + "」。用案例依据核对这条判断的成立条件。") +
    "</p></div>"
  );
}
function firstAnswer(a) {
  return a.mode === "stuck"
    ? "<p><b>卡住的位置</b><br>" + esc(a.stuck) + "</p>"
    : [
        ["结论", a.conclusion],
        ["理由一", a.reason1],
        ["理由二", a.reason2],
        ["待补信息", a.unknown],
      ]
        .map(([k, v]) => "<p><b>" + k + "</b><br>" + esc(v) + "</p>")
        .join("");
}
function reviewsDue() {
  return done()
    .filter((r) => allCases[r.cid]?.kind === "lesson")
    .flatMap((r) => {
      const rr = daysFrom(r.completed, 3),
        tt = daysFrom(r.completed, 7);
      return [
        ...(!state.recalls.some((q) => q.cid === r.cid) && rr <= new Date()
          ? [{ type: "recall", c: allCases[r.cid], date: rr }]
          : []),
        ...(!record("t" + allCases[r.cid].number)?.completed && tt <= new Date()
          ? [{ type: "transfer", c: allCases["t" + allCases[r.cid].number], date: tt }]
          : []),
      ];
    });
}
const guestReceiptKey = "brain-gym-optional-completion-feedback";
function acceptsGuestFeedback() {
  return state.guest && navigator.doNotTrack !== "1" && navigator.globalPrivacyControl !== true;
}
function mayGiveGuestFeedback(a) {
  return acceptsGuestFeedback() && a?.completed && /^l[1-3]$/.test(a.cid);
}
function reviewFeedbackPanel(a) {
  const issueLink = a.completed && a.cid === "l1"
    ? '<p><a class="btn subtle" href="https://github.com/jakezwang/brain-gym/issues/1" target="_blank" rel="noopener noreferrer">在 GitHub 原帖公开回复</a></p>'
    : "";
  if (!mayGiveGuestFeedback(a)) return issueLink;
  const receipt = JSON.parse(localStorage.getItem(guestReceiptKey) || "null");
  if (receipt?.sent) return '<p class="panel-text">感谢你反馈这次免费体验。</p>';
  const prompt = a.cid === "l1"
    ? '<h3>明天你还想再练一道吗？</h3>' +
      '<label class="field"><b>哪一步最值得改？（选填，限 240 字）</b>' +
      '<textarea id="first-case-note" rows="2" maxlength="240" placeholder="请略去姓名、联系方式和公司信息"></textarea></label>' +
      '<p>自愿反馈。点击下方选项，会把选择、留言和一次性回执号发给项目团队。留言仅团队可见，练习答案留在本机。</p>'
    : '<h3>做完这题，你还想再练一道吗？</h3>' +
      '<p>可自愿匿名反馈。只发送选项和一次性回执号，你的判断和理由留在本机。</p>';
  return '<div class="material">' + prompt +
    '<div class="guest-replies">' + [["again", "想再练一道"], ["unsure", "还不确定"], ["no", "暂时不想"]]
      .map(([value, title]) => button(title, "guest-feedback:" + value, "subtle")).join("") + '</div></div>' + issueLink;
}
async function sendGuestFeedback(response) {
  const a = record(rid() || roomId);
  if (!mayGiveGuestFeedback(a)) return;
  const previous = JSON.parse(localStorage.getItem(guestReceiptKey) || "null");
  if (previous?.sent) return;
  const receipt = previous?.receipt || crypto.randomUUID();
  localStorage.setItem(guestReceiptKey, JSON.stringify({ receipt }));
  const firstCaseNote = a.cid === "l1" ? $("#first-case-note")?.value.trim() || undefined : undefined;
  const res = await fetch("/api/guest-feedback", {method: "POST", credentials: "omit",
    headers: {"Content-Type": "application/json"}, body: JSON.stringify({ receipt, response, firstCaseNote })});
  if (!res.ok) throw new Error("反馈暂未确认，可以重试。");
  const result = await res.json();
  if (result.received) {
    localStorage.setItem(guestReceiptKey, JSON.stringify({ sent: true }));
    render();
  } else if (result.skipped) toast("已按浏览器隐私偏好跳过反馈。");
}
function recordView(a) {
  const c = allCases[a.cid],
    rc = state.recalls.find((r) => r.cid === a.cid);
  return (
    pageHead(
      "训练复盘",
      "初答、提示和修改记录保存在这里。",
      '<div class="share-actions">' +
        (c.id === "l1" ? '<a class="btn subtle" href="/pair">邀请同事做同题</a>' : c.kind === "lesson" ? button("分享这道题", "share:" + c.id, "subtle") : "") +
        '<a class="btn subtle" href="#reviews">全部复盘</a></div>',
    ) +
    '<section class="panel review-detail"><div class="record-banner">' +
    icon("check", 19) +
    " 这次训练已完成 <span>" +
    short(a.completed) +
    "</span></div><h2>" +
    c.title +
    '</h2><div class="tags"><span class="pill green">' +
    (helped(a) ? "有辅助完成" : "独立完成") +
    '</span><span class="pill quiet">' +
    typeName(c) +
    "</span></div>" + reviewFeedbackPanel(a) + '<div class="material"><span>' +
    icon("bulb", 16) +
    "值得记住的原则</span><p>" +
    c.principle +
    '</p></div><details class="evidence"><summary>起点回忆</summary><p>' +
    esc(a.recallPrompt) +
    "</p><p>" +
    esc(a.recall) +
    '</p></details><details class="evidence" open><summary>我的初答</summary>' +
    firstAnswer(a) +
    "<p>信心 · " +
    a.confidence +
    " / 5</p></details>" +
    evidence(c) +
    '<details class="evidence"><summary>新证据与辅助记录</summary><p>' +
    c.challenge +
    "</p><p>已看提示 · " +
    Math.min(a.help, 2) +
    " 条</p>" +
    c.hints.slice(0, Math.min(a.help, 2)).map(esc).join("<br>") +
    (a.help === 3 ? "<p>已查看完整解析</p>" : "") +
    "<p>外部辅助 · " +
    (a.assisted ? "有" : "无") +
    "</p></details><h3>" +
    a.decision +
    "原判断</h3><p>" +
    esc(a.update) +
    "</p><h3>我的最终判断</h3><p>" +
    esc(a.final) +
    "</p><h3>案例依据</h3><p>" +
    c.analysis +
    "</p>" +
    (a.feedback ? "<h3>教练反馈</h3><p>" + esc(a.feedback) + "</p>" : "") +
    (c.kind === "lesson"
      ? '<div class="material"><span>' +
        icon("repeat", 16) +
        "复习安排</span><p>" +
        short(daysFrom(a.completed, 3)) +
        " · 闭卷回忆" +
        (rc ? "（已完成）" : "") +
        "<br>" +
        short(daysFrom(a.completed, 7)) +
        " · 新案例迁移</p>" +
        (rc ? "<p>回忆记录：" + esc(rc.answer) + "</p>" : "") +
        "</div>"
      : "") +
    "</section>"
  );
}
function reviews() {
  const a = record(rid());
  if (a?.completed) return recordView(a);
  const due = reviewsDue(),
    rec = done().filter((r) => filter === "全部" || (filter === "独立完成" ? !helped(r) : helped(r)));
  const upcoming = done()
    .filter((r) => allCases[r.cid].kind === "lesson")
    .flatMap((r) => [
      ...(!state.recalls.some((x) => x.cid === r.cid) ? [{ r, at: daysFrom(r.completed, 3), type: "闭卷回忆" }] : []),
      ...(!record("t" + allCases[r.cid].number)?.completed
        ? [{ r, at: daysFrom(r.completed, 7), type: "新案例迁移" }]
        : []),
    ])
    .filter((x) => x.at > Date.now())
    .sort((a, b) => a.at - b.at);
  return (
    pageHead("我的复盘", "回看自己当时的理由，隔几天再用新材料检验。") +
    '<div class="panel"><div class="panel-head"><div>' +
    icon("repeat") +
    "<h2>复习安排</h2></div></div>" +
    (due.length
      ? due
          .map(
            (q) =>
              '<div class="list-action"><div><b>' +
              q.c.title +
              "</b><p>" +
              short(q.date) +
              " · " +
              (q.type === "recall" ? "闭卷回忆" : "新案例迁移") +
              "</p></div>" +
              button("开始复习", (q.type === "recall" ? "recall:" : "start:") + q.c.id, "subtle") +
              "</div>",
          )
          .join("")
      : "") +
    (upcoming.length
      ? '<div class="upcoming">' +
        upcoming
          .slice(0, 4)
          .map((x) => "<p>" + short(x.at) + " · " + x.type + " <span>" + allCases[x.r.cid].short + "</span></p>")
          .join("") +
        "</div>"
      : "") +
    (!due.length && !upcoming.length
      ? '<p class="panel-text">完成首个案例后，三天后安排闭卷回忆，七天后安排换场景练习。</p>'
      : "") +
    '</div><div class="section-title"><h2>训练记录</h2><div class="seg">' +
    ["全部", "独立完成", "有辅助完成"]
      .map((k) => '<button data-act="filter:' + k + '" class="' + (filter === k ? "sel" : "") + '">' + k + "</button>")
      .join("") +
    '</div></div><div class="panel">' +
    (rec.length
      ? rec
          .map(
            (r) =>
              '<a class="record-row" href="#reviews/' +
              r.cid +
              '"><span class="stat-icon ' +
              cls(allCases[r.cid]) +
              '">' +
              icon(topicIcon(allCases[r.cid].topic)) +
              "</span><div><b>" +
              allCases[r.cid].title +
              "</b><p>" +
              short(r.completed) +
              " · " +
              typeName(allCases[r.cid]) +
              " · " +
              (helped(r) ? "有辅助完成" : "独立完成") +
              "</p></div>" +
              icon("chev", 16) +
              "</a>",
          )
          .join("")
      : '<div class="empty"><span class="empty-icon">' +
        icon("journal", 32) +
        "</span><h3>" +
        (!done().length ? "你的第一份复盘，从一次判断开始" : "暂无这类训练记录") +
        "</h3><p>" +
        (!done().length ? "完成训练后，你的初答、提示和最终判断会保存在这里。" : "可切换其他完成方式查看。") +
        "</p>" +
        (!done().length ? startBtn(current()) : "") +
        "</div>") +
    "</div>"
  );
}
function pilot() {
  return (
    '<div class="course-offer"><div><span class="course-label">' +
    icon("flag", 16) +
    ' 四周训练营</span><h3>工程师独立判断试点</h3><p>12 次自主训练 · 每周一次可选小组训练 · 人工抽查反馈</p></div><div><b class="price">$49 <small>/ 期</small></b>' +
    '<a class="btn subtle" href="/pilot">' + (state.paid ? "查看报名" : "查看试点与报名") + '</a>' +
    "</div></div>"
  );
}
function calendar() {
  const assessments = week === 0 ? extended.slice(12, 14) : week === 3 ? extended.slice(14, 16) : [];
  const slots = state.slots
    .map(
      (s) =>
        '<div class="list-action"><div><b>' +
        fmt(s.date, { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }) +
        "</b><p>" +
        s.used +
        " / 6 人" +
        (s.mine ? " · 已预约" : "") +
        "</p></div>" +
        button(
          s.mine ? "取消预约" : s.used >= 6 ? "已满员" : "预约时段",
          (s.mine ? "cancel:" : "book:") + s.date,
          "subtle",
        ) +
        "</div>",
    )
    .join("");
  return (
    pageHead("课程表", "四周十二练，按自己的节奏完成。") +
    '<section class="panel course-panel"><div class="panel-head"><div>' +
    icon("calendar") +
    "<h2>四周自主训练</h2></div><small>" +
    courseDone() +
    ' / 12 已完成</small></div><div class="week-tabs">' +
    weeks
      .map(
        (n, i) =>
          '<button class="' + (i === week ? "sel" : "") + '" data-act="week:' + i + '">第 ' + (i + 1) + " 周</button>",
      )
      .join("") +
    '</div><div class="week-desc"><b>' +
    weeks[week] +
    "</b><small>" +
    short(lessonDate(week * 3)) +
    " — " +
    short(lessonDate(week * 3 + 2)) +
    '</small></div><div class="lesson-list">' +
    lessons
      .slice(week * 3, week * 3 + 3)
      .map(lessonRow)
      .join("") +
    "</div>" +
    (assessments.length
      ? '<div class="assessment"><h3>' +
        (!week ? "起点独立测评" : "结课独立测评") +
        "</h3><p>在两道未见案例中按同一套标准记录初答，完成后可对照前后作品。</p>" +
        assessments
          .map((c) => '<button data-act="start:' + c.id + '">' + icon("pen", 15) + c.title + "</button>")
          .join("") +
        "</div>"
      : "") +
    '</section><section class="panel group"><div class="panel-head"><div>' +
    icon("users") +
    "<h2>共同训练</h2></div><small>4–6 人小组</small></div>" +
    (slots || '<p class="panel-text">小组时段待公布。可先登记试点意向，开放后在这里选择时间。</p>') +
    "</section>" +
    pilot()
  );
}
function render() {
  document.body.classList.remove("menu-open");
  renderShell();
  const p = page();
  $("#main").innerHTML = p === "room" ? room() : p === "reviews" ? reviews() : p === "calendar" ? calendar() : today();
}
function guide() {
  modal(
    "训练指南",
    "<p>每周三次，每次约十五分钟。计时只用于安排节奏，随时可以暂存退出。</p>" +
      steps
        .map(
          (s, i) =>
            '<div class="guide-step"><span>' +
            icon(stepIcons[i], 17) +
            "</span><div><b>" +
            s +
            "</b><p>" +
            [
              "凭记忆写下一个原则。第一次训练从你的起点想法开始。",
              "读完原始材料，区分事实、假设和仍然未知的部分。",
              "提交结论、两条理由、待补信息和信心，也可以记录卡点。",
              "获得新证据后重新判断。主动查看提示会记录为有辅助完成。",
              "记录最终判断。三天后回忆，七天后在新场景应用。",
            ][i] +
            "</p></div></div>",
        )
        .join("") +
      button("明白了", "close"),
  );
}
function editState() {
  const a = record(roomId);
  if (!a) return null;
  const f = $("#workform");
  const draft = { ...a, ...(sessionDraft?.cid === a.cid ? sessionDraft : {}), rev: a.rev };
  if (f) {
    for (const [k, v] of new FormData(f)) draft[k] = k === "confidence" ? Number(v) : v;
    if (f.elements.assisted) draft.assisted = f.elements.assisted.checked;
  }
  return draft;
}
async function commit(a) {
  const next = await req("attempt", a);
  put(next);
  return next;
}
async function flush() {
  clearTimeout(saveTimer);
  await saveChain;
  if (!pendingDraft || !sessionDraft) return;
  const a = { ...sessionDraft, rev: record(sessionDraft.cid).rev };
  pendingDraft = false;
  saveChain = commit(a)
    .then((r) => {
      if (sessionDraft?.cid === r.cid) sessionDraft.rev = r.rev;
      if ($("#save-status")) $("#save-status").textContent = "进度已保存";
    })
    .catch((e) => {
      pendingDraft = true;
      if ($("#save-status")) $("#save-status").textContent = "保存失败，请重试";
      throw e;
    });
  try {
    await saveChain;
  } finally {
    saveChain = Promise.resolve();
  }
}
function edited() {
  sessionDraft = editState();
  if (!sessionDraft) return;
  pendingDraft = true;
  if ($("#save-status")) $("#save-status").textContent = "正在保存…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush().catch((e) => toast(e.message)), 600);
}
async function begin(id) {
  const c = allCases[id];
  if (!c) return;
  const r = record(id);
  if (r?.completed) {
    route("reviews/" + id);
    return;
  }
  if (isLocked(c)) {
    modal("四周试点课程", pilot());
    return;
  }
  await flush();
  sessionDraft = null;
  roomId = id;
  if (!r) {
    const previous = done().find((r) => allCases[r.cid]?.kind === "lesson");
    const recallPrompt =
      c.kind === "assessment"
        ? "在看到案例之前，写下你通常怎样检查一项结论。"
        : previous
          ? "不看上一次的解析，你还记得「" + allCases[previous.cid].short + "」中值得带走的一条原则吗？"
          : "拿到一份技术报告时，你通常先检查什么？";
    await commit({ cid: id, step: 0, rev: 0, recallPrompt });
  }
  route("room/" + id);
}
function requestRecall(id) {
  const c = allCases[id];
  modal(
    "闭卷回忆",
    "<p>在「" +
      esc(c.short) +
      '」中，你带走了哪一条原则？先凭记忆写下来。</p><form id="recallform" data-id="' +
      id +
      '">' +
      field("answer", "我的回忆", "", "用自己的话写下原则。", true, 4) +
      '<button class="btn primary">提交回忆</button></form>',
  );
}
async function action(act) {
  const k = act.split(":")[0],
    id = act.slice(k.length + 1);
  if (k === "close") {
    close();
    return;
  }
  if (k === "menu") {
    document.body.classList.toggle("menu-open");
    return;
  }
  if (k === "guide") {
    guide();
    return;
  }
  if (k === "guest-feedback") {
    await sendGuestFeedback(id);
    return;
  }
  if (k === "start") {
    await begin(id);
    return;
  }
  if (k === "week") {
    week = Number(id);
    render();
    return;
  }
  if (k === "filter") {
    filter = id;
    render();
    return;
  }
  if (k === "recall") {
    requestRecall(id);
    return;
  }
  if (k === "pause") {
    await flush();
    sessionDraft = null;
    route("today");
    toast("进度已保存，可随时继续。");
    return;
  }
  if (k === "stuck" || k === "answer") {
    const a = editState();
    sessionDraft = { ...a, mode: k };
    pendingDraft = true;
    await flush();
    render();
    return;
  }
  if (k === "hint" || k === "solution") {
    await flush();
    const a = editState();
    a.help = k === "solution" ? 3 : Math.min(3, a.help + 1);
    sessionDraft = await commit(a);
    render();
    return;
  }
  if (k === "coach") {
    await flush();
    const r = await req("coach", { cid: roomId });
    await sync();
    sessionDraft = null;
    render();
    toast("教练反馈已保存");
    return;
  }
  if (["book", "cancel"].includes(k) && state.guest) {
    modal(
      "登录训练空间",
      '<p>预约和试点报名与账号关联。访客练习保存在当前浏览器，登录后使用单独的账号存档。</p><a class="btn primary" href="/signin-with-chatgpt?return_to=%2F%23calendar" target="_top">登录账号</a>',
    );
    return;
  }
  if (k === "share") {
    const url = location.origin + "/cases/" + id;
    if (navigator.share) {
      try {
        await navigator.share({ title: allCases[id].title, url });
      } catch (e) {
        if (e.name !== "AbortError") throw e;
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        toast("已复制公开题目链接");
      } catch {
        modal("分享这道题", "<p>" + esc(url) + "</p>");
      }
    }
    return;
  }
  if (k === "book" || k === "cancel") {
    await req("reservation", { slot: id, join: k === "book" });
    await sync();
    render();
    toast(k === "book" ? "预约成功" : "预约已取消");
  }
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("working");
  try {
    await fn();
  } catch (e) {
    toast(e.message);
    if (e.status === 409) {
      modal("请核对最新记录", "<p>" + esc(e.message) + "</p>" + button("载入最新记录", "reload"));
    }
  } finally {
    busy = false;
    document.body.classList.remove("working");
  }
}
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  e.preventDefault();
  if (btn.dataset.act === "reload") {
    location.reload();
    return;
  }
  run(() => action(btn.dataset.act));
});
document.addEventListener("input", (e) => {
  if (e.target.closest("#workform")) edited();
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "recallform") {
    run(async () => {
      const cid = f.dataset.id;
      await req("recall", { cid, answer: new FormData(f).get("answer") });
      await sync();
      render();
      modal("回忆已记录", "<p>案例原则</p><h3>" + allCases[cid].principle + "</h3>" + button("完成", "close"));
    });
    return;
  }
  if (f.id !== "workform") return;
  run(async () => {
    await flush();
    const a = editState();
    a.step++;
    const next = await commit(a);
    sessionDraft = null;
    render();
    window.scrollTo(0, 0);
    if (next.completed) {
      route("reviews/" + next.cid);
      toast("今天练完了。");
    }
  });
});
window.addEventListener("hashchange", async () => {
  try {
    await flush();
    sessionDraft = null;
    render();
    window.scrollTo(0, 0);
  } catch (e) {
    toast(e.message);
  }
});
window.addEventListener("beforeunload", (e) => {
  if (pendingDraft) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("#dialog").addEventListener("click", (e) => {
  if (e.target === $("#dialog")) close();
});
async function init() {
  const params = new URLSearchParams(location.search);
  try {
    await sync();
    if (params.has("session_id")) {
      try {
        await req("payment", { session: params.get("session_id") });
        history.replaceState(null, "", "/#calendar");
        await sync();
        toast("付款已确认，课程已开通。");
      } catch (e) {
        toast(e.message);
      }
    }
    week = boundedWeek();
    render();
    if (params.has("case") && allCases[params.get("case")]) {
      const id = params.get("case");
      history.replaceState(null, "", "/");
      await begin(id);
    }
  } catch (e) {
    if (params.get("case") === "l1" && ["SecurityError", "QuotaExceededError"].includes(e.name)) {
      $("#shell").innerHTML =
        '<main class="load-error"><img src="/brand.svg" width="48" alt=""><h1>浏览器无法保存训练进度</h1>' +
        '<p>可以免费做同一道发布评审题。3 分钟版免登录，答案只留在当前页面，刷新后会清除。</p>' +
        '<a class="btn primary" href="/pair">进入 3 分钟版</a> ' +
        '<a class="btn subtle" href="/?case=l1">重试 15 分钟版</a></main>';
      return;
    }
    $("#shell").innerHTML =
      '<main class="load-error"><img src="/brand.svg" width="48" alt=""><h1>Brain Gym</h1><p>' +
      esc(e.message) +
      "</p>" +
      (e.status === 401
        ? '<a class="btn primary" target="_top" href="/signin-with-chatgpt?return_to=%2F">登录训练空间</a>'
        : button("重新载入", "reload")) +
      "</main>";
  }
}
init();
