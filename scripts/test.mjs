import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { api } from "../server/api.js";
import { lessons, allCases } from "../public/cases.js";
import { guestRequest } from "../public/guest.js";
import { countPublicRequest } from "../server/metrics.js";
import { discovery, renderTrainingEntry } from "../server/discovery.js";
function setup(env = {}) {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0000_training.sql", "0001_public_counts.sql", "0002_measured_lessons.sql", "0003_guest_feedback.sql", "0004_first_case_note.sql", "0005_pair_review.sql"]) {
    db.exec(readFileSync("drizzle/" + file, "utf8"));
  }
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          const stmt = db.prepare(sql);
          return {
            first: () => stmt.get(...values),
            all: () => ({ results: stmt.all(...values) }),
            run: () => ({ meta: stmt.run(...values) }),
          };
        },
      };
    },
  };
  async function call(path, body, uid = "u", options = {}) {
    const headers = { ...(uid ? { "oai-authenticated-user-id": uid } : {}), ...options };
    const r = await api(
      new Request("https://brain.example/api/" + path, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }),
      { DB, ...env },
    );
    return { status: r.status, data: await r.json() };
  }
  return { db, call, DB };
}
test("curriculum has 12 matched pairs and four distinct assessments", () => {
  assert.equal(Object.keys(allCases).length, 28);
  for (const c of lessons) {
    assert.ok(allCases["t" + c.number]);
    assert.equal(c.hints.length, 2);
  }
  assert.equal(new Set(Object.values(allCases).map((c) => c.fact)).size, 28);
});
test("independent answer survives revision, assistance, reconnect and concurrent edits", async () => {
  const { call } = setup();
  const save = async (d) => {
    const r = await call("attempt", d);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r.data;
  };
  let a = await save({ cid: "l1", rev: 0, step: 0, recallPrompt: "先查什么？" });
  assert.equal((await call("attempt", { ...a, help: 1 })).status, 400);
  a = await save({ ...a, step: 1, recall: "先核对负载。" });
  assert.equal((await call("attempt", { ...a, rev: 1 })).status, 409);
  a = await save({ ...a, step: 2 });
  assert.equal((await call("attempt", { ...a, step: 3 })).status, 400);
  a = await save({
    ...a,
    step: 3,
    conclusion: "扩大灰度",
    reason1: "复杂度未知",
    reason2: "错误率接近",
    unknown: "流量分布",
    confidence: 4,
  });
  a = await save({ ...a, help: 1, conclusion: "替换初答" });
  assert.equal(a.conclusion, "扩大灰度");
  a = await save({ ...a, step: 4, decision: "保留", update: "分布不等，重新对照。" });
  a = await save({ ...a, step: 5, final: "先在相同流量条件下复测。" });
  assert.equal((await call("attempt", { ...a, final: "再次修改" })).status, 409);
  const result = (await call("state")).data.records[0];
  assert.equal(result.help, 1);
  assert.equal(result.confidence, 4);
  assert.equal(result.final, "先在相同流量条件下复测。");
  assert.equal(result.decision, "保留");
  assert.equal((await call("participation", null, null)).data.first_completed_accounts, 1);
  assert.equal((await call("state", null, "second")).data.records.length, 0);
  assert.equal((await call("recall", { cid: "l1", answer: "对照负载" })).status, 409);
  assert.equal((await call("attempt", { cid: "t1", step: 0, rev: 0 })).status, 403);
});
test("delayed recall and transfer unlock with separate records", async () => {
  const { call, db } = setup();
  await call("state");
  const completed = new Date(Date.now() - 8 * 86400000).toISOString();
  db.prepare("INSERT INTO attempts VALUES(?,?,?,?)").run(
    "u",
    "l1",
    9,
    JSON.stringify({ cid: "l1", step: 5, completed }),
  );
  assert.equal((await call("recall", { cid: "l1", answer: "比较负载" })).status, 200);
  assert.equal((await call("recall", { cid: "l1", answer: "覆盖原作" })).status, 200);
  assert.equal((await call("state")).data.recalls[0].answer, "比较负载");
  assert.equal((await call("attempt", { cid: "t1", step: 0, rev: 0 })).status, 200);
});
test("reservations enforce capacity and idempotent cancellation", async () => {
  const slot = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16) + ":00Z";
  const { call } = setup({ GROUP_SESSIONS: slot });
  for (let i = 0; i < 6; i++) assert.equal((await call("reservation", { slot, join: true }, "p" + i)).status, 200);
  assert.equal((await call("reservation", { slot, join: true }, "p0")).status, 200);
  assert.equal((await call("reservation", { slot, join: true }, "late")).status, 409);
  await call("reservation", { slot, join: false }, "p2");
  assert.equal((await call("reservation", { slot, join: true }, "late")).status, 200);
  assert.equal((await call("state", null, "late")).data.slots[0].mine, 1);
});
test("commercial and guest boundaries", async () => {
  const { call } = setup();
  assert.equal((await call("state", null, null)).data.guest, true);
  assert.equal((await call("waiting", { join: true }, null)).status, 401);
  assert.equal((await call("payment", {})).status, 503);
  await call("waiting", { join: true });
  assert.equal((await call("state")).data.waiting, true);
  const paidSetup = setup({ STRIPE_SECRET_KEY: "sk_live_example", GROUP_SESSIONS: new Date(Date.now()+7*86400000).toISOString().slice(0,16)+":00Z" });
  assert.equal((await paidSetup.call("attempt", { cid: "l4", step: 0, rev: 0 })).status, 403);
  assert.equal((await paidSetup.call("attempt", { cid: "l3", step: 0, rev: 0 })).status, 200);
});
test("anonymous first exercise is saved on device only", () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
  let d = guestRequest("attempt", { cid: "l1", step: 0, rev: 0 });
  const save = (obj) => guestRequest("attempt", { ...d, ...obj });
  d = save({ step: 1, recall: "实验条件" });
  d = save({ step: 2 });
  d = save({ step: 3, mode: "stuck", stuck: "我不知道两组是否可比。" });
  d = save({ step: 4, decision: "修改", update: "需要同类流量。" });
  d = save({ step: 5, final: "先验证流量，再评估归因。" });
  const s = guestRequest("state");
  assert.equal(s.records.length, 1);
  assert.equal(s.records[0].stuck, "我不知道两组是否可比。");
  assert.ok(s.records[0].completed);
  assert.equal(s.records[0].help, 0);
});
test("a storage-blocked first lesson still offers the same exercise without saving", async (t) => {
  const shell = { innerHTML: "" };
  const events = { addEventListener() {} };
  const browser = {
    document: { ...events, querySelector: (id) => id === "#shell" ? shell : events },
    window: events,
    location: { search: "?case=l1" },
    localStorage: { getItem() { throw new DOMException("Storage blocked", "SecurityError"); } },
  };
  for (const [key, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
    Object.defineProperty(globalThis, key, { value, configurable: true });
  }
  t.mock.method(globalThis, "fetch", async () => Response.json({ guest: true }));
  await import("../public/app.js?blocked-storage");
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(shell.innerHTML.includes('href="/pair"'));
  assert.ok(shell.innerHTML.includes('href="/?case=l1"'));
  assert.ok(shell.innerHTML.includes("刷新后会清除"));
});

test("public pages share the prompt alone and publish stable dated RSS items", async () => {
  const root = "https://brain.example",
    casePage = await discovery(new URL(root + "/cases/l1")).text();
  assert.ok(casePage.includes(lessons[0].fact));
  assert.ok(!casePage.includes(lessons[0].challenge));
  assert.ok(!casePage.includes(lessons[0].analysis));
  assert.ok(casePage.includes('class="btn primary" href="/?case=l1"'));
  assert.match(casePage, /<nav><a href="\/pair">3 分钟免费做首题<\/a>/);
  const at = (t) => discovery(new URL(root + "/feed.xml"), Date.parse(t)).text();
  assert.equal(((await at("2026-12-03T08:00:00Z")).match(/<item>/g) || []).length, 1);
  assert.equal(((await at("2026-12-07T08:00:00Z")).match(/<item>/g) || []).length, 4);
  assert.ok((await discovery(new URL(root + "/sitemap.xml")).text()).includes("/cases/l12"));
});

test("training links preview the selected public prompt and open the exercise", () => {
  const index = readFileSync("public/index.html", "utf8");
  const render = (query) => renderTrainingEntry(index, new URL("https://brain.example/" + query));
  for (const query of ["", "?case=unknown", "?case=t1"]) assert.equal(render(query), index);
  for (const lesson of [allCases.l1, allCases.l4]) {
    const html = render("?case=" + lesson.id + "&note=never-share");
    assert.ok(html.includes('<meta property="og:title" content="' + lesson.title + ' · Brain Gym">'));
    const description = html.match(/<meta property="og:description" content="([^"]+)"/)[1];
    assert.ok(description.includes(lesson.fact));
    assert.equal(description.includes("免费，免注册"), lesson.number <= 3);
    assert.ok(html.includes('<meta property="og:url" content="https://brain.example/?case=' + lesson.id + '">'));
    assert.ok(html.includes('<meta property="og:image" content="https://brain.example/social.jpg">'));
    assert.ok(!html.includes("never-share") && !html.includes(lesson.challenge));
    assert.ok(html.includes('<script type="module" src="/app.js"></script>'));
  }
});

test("the pilot invitation opens the free case before the priced offer", async () => {
  const page = await discovery(new URL("https://brain.example/pilot")).text();
  const main = page.split('<main class="public-main">')[1];
  const start = main.indexOf('class="btn primary" href="/?case=l1"');
  assert.ok(main.includes(allCases.l1.question));
  assert.ok(start >= 0 && start < main.indexOf("49 美元"));
  assert.ok(main.includes('id="pilot-offer"'));
});

test("RSS descriptions link directly to free exercises while keeping the case permalink", async () => {
  const origin = "https://brain.example";
  const xml = await discovery(new URL(origin + "/feed.xml"), Date.parse("2026-12-22")).text();
  const items = xml.match(/<item>.*?<\/item>/gs);
  for (const c of lessons.slice(0, 4)) {
    const permalink = origin + "/cases/" + c.id;
    const item = items.find(x => x.includes('<guid isPermaLink="true">' + permalink + '</guid>'));
    assert.ok(item.includes("<link>" + permalink + "</link>"));
    const description = item.match(/<description>(.*?)<\/description>/s)[1];
    assert.equal(description.includes('&lt;a href=&quot;' + origin + '/?case=' + c.id + '&quot;&gt;免费开始这道题'), c.number <= 3);
    assert.ok(!description.includes(c.challenge));
  }
});

test("weekly readers enter the featured exercise directly as the edition changes", async () => {
  for (const [date, cid] of [["2026-12-04", "l1"], ["2026-12-08", "l2"]]) {
    const page = await discovery(new URL("https://brain.example/weekly"), Date.parse(date)).text();
    assert.ok(page.includes('class="btn primary" href="/?case=' + cid + '"'));
    assert.ok(page.includes('class="record-row" href="/cases/' + cid + '"'));
  }
});

test("public metrics respect privacy signals and exclude personal work", async () => {
  const calls = [];
  const db = { prepare: () => ({ bind: (...args) => ({ run: () => calls.push(args) }) }) };
  const url = "https://brain.example/";
  await countPublicRequest(new Request(url + "cases/l1"), db);
  await countPublicRequest(new Request(url + "cases/l2", { headers: { DNT: "1" } }), db);
  await countPublicRequest(new Request(url + "feed.xml", { headers: { "Sec-GPC": "1" } }), db);
  await countPublicRequest(new Request(url + "api/state"), db);
  await countPublicRequest(new Request(url + "?case=l1"), db);
  assert.deepEqual(
    calls.map((x) => x[1]),
    ["case_page", "enter_room"],
  );
  assert.ok(calls.every((x) => x.length === 2));
});
test("crawler requests do not inflate public invitations or training entries", async () => {
  const { db, DB } = setup();
  const visit = (path, agent) => {
    const request = new Request("https://brain.example" + path, { headers: { "User-Agent": agent } });
    return countPublicRequest(request, DB);
  };
  for (const path of ["/weekly", "/pair", "/cases/l1", "/cases/l2", "/cases/l3", "/?case=l1"]) {
    await visit(path, "Mozilla/5.0 (compatible; CloudflareBrowserRenderingCrawler/1.0)");
  }
  await visit("/?case=l1", "ExampleBot/2.0");
  await visit("/?case=l1", "Mozilla/5.0 (Android 13) Chrome/130.0 Mobile Safari/537.36");
  await visit("/feed.xml", "FeedReader/2.0");
  const rows = db.prepare("SELECT event, requests FROM public_counts ORDER BY event").all();
  assert.deepEqual(rows.map(({ event, requests }) => [event, requests]), [["enter_room", 1], ["rss_request", 1]]);
});
test("checkout requires the correct paid session before unlocking content", async (t) => {
  const { call } = setup({ STRIPE_SECRET_KEY: "test-only" });
  const session = {
    livemode: true,
    payment_status: "unpaid",
    currency: "usd",
    amount_total: 4900,
    client_reference_id: "u",
    metadata: { project: "brain-gym-pilot", origin: "https://brain.example" },
  };
  t.mock.method(globalThis, "fetch", async () => Response.json(session));
  assert.equal((await call("payment", { session: "cs_test_1" })).status, 409);
  session.payment_status = "paid";
  session.client_reference_id = "other";
  assert.equal((await call("payment", { session: "cs_test_1" })).status, 409);
  session.client_reference_id = "u";
  session.amount_total = 1;
  assert.equal((await call("payment", { session: "cs_test_1" })).status, 409);
  session.amount_total = 4900;
  session.livemode = false;
  assert.equal((await call("payment", { session: "cs_test_1" })).status, 409);
  assert.equal((await call("pilot-totals", null, null)).data.paid_accounts, 0);
  session.livemode = true;
  const settled = await call("payment", { session: "cs_test_1" });
  assert.equal(settled.data.paid, true);
  assert.equal((await call("state")).data.paid, true);
  assert.equal((await call("state", null, "other")).data.paid, false);
  assert.equal((await call("attempt", { cid: "l4", step: 0, rev: 0 })).status, 200);
});

test("pair invitation shares the question without revealing either answer", async () => {
  const root = "https://brain.example";
  const html = await discovery(new URL(root + "/pair?personal=never-share")).text();
  const nav = html.match(/<nav>(.*?)<\/nav>/s)[1];
  assert.match(nav, /^<a href="#drill">回到本题<\/a>/);
  assert.doesNotMatch(nav, /\?case=l1/);
  assert.match(html, /<section [^>]*id="drill" tabindex="-1">/);
  assert.ok(html.includes('href="/?case=l1"'));
  const invitation = html.match(/<textarea id="pair-invite"[^>]*>([^<]*)<\/textarea>/)[1];
  assert.ok(invitation.endsWith(root + "/pair"));
  assert.match(invitation, /免注册/);
  assert.ok(!html.includes("never-share"));
  assert.ok(!html.includes(allCases.l1.challenge));
  assert.match(await discovery(new URL(root + "/feed.xml"), Date.parse("2026-12-05")).text(), /brain.example\/pair<\/guid>/);
});

test("participation counts accounts once, respects a seven-day window and ignores unmeasured records", async () => {
  const { db, call } = setup();
  const insert = db.prepare("INSERT INTO attempts VALUES(?,?,5,?)");
  const add = (uid, cid, measuredLessonDay) => insert.run(uid, cid, JSON.stringify({ measuredLessonDay }));
  add("first", "l1", "2020-01-01"); add("first", "l2", "2020-01-01");
  add("first", "l3", "2020-01-08"); add("first", "l4", "2020-01-09");
  add("late", "l3", "2020-01-01"); add("late", "l4", "2020-01-09");
  add("today", "l1", new Date().toISOString().slice(0, 10));
  add("legacy", "l1", null);
  const { data } = await call("participation", null, null);
  assert.equal(data.first_completed_accounts, 3); assert.equal(data.returned_within_7_days, 1);
  assert.equal(data.fully_observed_accounts, 2); assert.equal(data.fully_observed_returners, 1);
});

test("privacy signals and guest activity never contribute to signed-in completions", async () => {
  const { db, call } = setup();
  for (const header of ["Sec-GPC", "DNT"]) {
    const r = { cid: "l1", step: 4, rev: 4, recall: "对照条件", mode: "stuck", stuck: "需要负载", update: "继续灰度" };
    db.prepare("INSERT INTO attempts VALUES(?,?,?,?)").run(header, "l1", 4, JSON.stringify(r));
    const result = await call("attempt", { ...r, step: 5, final: "同类流量再测", measuredLessonDay: "2020-01-01" }, header, { [header]: "1" });
    assert.equal(result.status, 200); assert.equal(result.data.measuredLessonDay, undefined);
  }
  assert.equal((await call("participation", null, null)).data.first_completed_accounts, 0);
});

test("priced requests remain separate from ordinary interest and from sales", async () => {
  const {call} = setup();
  assert.equal((await call("pilot",null,null)).data.guest,true);
  const totals = async () => (await call("pilot-totals", null, null)).data;
  await call("waiting",{join:true});
  assert.equal((await totals()).open_price_requests,0);
  await call("waiting",{join:true,offer:"pilot-usd-49"});
  await call("waiting",{join:true,offer:"pilot-usd-49"});
  await call("waiting",{join:true});
  assert.deepEqual(await totals(),{open_price_requests:1,paid_accounts:0});
  assert.equal((await call("pilot")).data.requested,true);
  assert.equal((await call("pilot",null,"other")).data.requested,false);
  await call("waiting",{join:false});
  assert.deepEqual(await totals(),{open_price_requests:0,paid_accounts:0});
});

test("checkout is available only when live billing and a future session are both configured", async t => {
  const future = new Date(Date.now()+7*86400000).toISOString().slice(0,16)+":00Z";
  for(const env of [{STRIPE_SECRET_KEY:"sk_live_example"}, {STRIPE_SECRET_KEY:"sk_test_example",GROUP_SESSIONS:future}]) {
    const {call}=setup(env);
    assert.equal((await call("pilot",null,null)).data.canCharge,false);
    assert.equal((await call("payment",{})).status,503);
  }
  const {call}=setup({STRIPE_SECRET_KEY:"rk_live_example",GROUP_SESSIONS:future});
  t.mock.method(globalThis,"fetch",async (url,options) => {
    assert.equal(options.body.get("line_items[0][price_data][unit_amount]"),"4900");
    return Response.json({url:"https://checkout.stripe.com/example"});
  });
  assert.equal((await call("pilot",null,null)).data.canCharge,true);
  assert.equal((await call("payment",{})).data.url,"https://checkout.stripe.com/example");
});

test("an optional guest completion report is anonymous and retry-safe", async () => {
  const { call } = setup();
  const headers = { Origin: "https://brain.example", "Content-Type": "application/json" };
  const vote = { receipt: crypto.randomUUID(), response: "again" };
  const totals = async () => (await call("participation", null, null)).data;
  assert.equal((await call("guest-feedback", vote, null, headers)).data.received, true);
  assert.equal((await call("guest-feedback", {...vote, response:"no"}, null, headers)).status, 200);
  const d = await totals();
  assert.equal(d.first_completed_accounts, 0);
  assert.deepEqual(d.voluntary_guest_reports, {submissions:1, would_try_another:1, unsure:0, would_not_try_another:0});
  const fresh = { receipt: crypto.randomUUID(), response: "unsure" };
  for (const signal of ["DNT", "Sec-GPC"]) {
    assert.equal((await call("guest-feedback", fresh, null, {...headers,[signal]:"1"})).data.skipped, true);
  }
  assert.equal((await call("guest-feedback", {...fresh, answer:"private"}, null, headers)).status,400);
  assert.equal((await call("guest-feedback", fresh, null, {...headers, Origin:"https://elsewhere.example"})).status,403);
  assert.equal((await totals()).voluntary_guest_reports.submissions,1);
});

test("a first-case comment stays private, optional and tied to the original reply", async () => {
  const { call, db } = setup();
  const headers = { Origin: "https://brain.example", "Content-Type": "application/json" };
  const vote = { receipt: crypto.randomUUID(), response: "unsure", firstCaseNote: "  希望能更快看到题目。  " };
  const send = (body, extra = {}) => call("guest-feedback", body, null, { ...headers, ...extra });
  for (const value of [42, null, "字".repeat(241)]) {
    assert.equal((await send({ ...vote, firstCaseNote: value })).status, 400);
  }
  for (const signal of ["DNT", "Sec-GPC"]) {
    assert.equal((await send(vote, { [signal]: "1" })).data.skipped, true);
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM guest_feedback").get().n, 0);
  assert.equal((await send(vote)).data.received, true);
  await send({ ...vote, firstCaseNote: "替换留言" });
  const saved = db.prepare("SELECT first_case_note FROM guest_feedback WHERE receipt=?").get(vote.receipt);
  assert.equal(saved.first_case_note, vote.firstCaseNote.trim());
  const totals = (await call("participation", null, null)).data;
  assert.equal(totals.voluntary_guest_reports.submissions, 1);
  assert.ok(!JSON.stringify(totals).includes(vote.firstCaseNote.trim()));
});

test("the standup exercise and release use a single pair permalink without spoilers", async () => {
  const origin = "https://brain.example";
  const html = await discovery(new URL(origin + "/pair?ignored=private")).text();
  for (const id of ["first-turn", "second-turn", "last-turn", "finished", "pair-feedback"]) {
    assert.ok(html.includes('id="' + id + '" hidden'));
  }
  assert.ok(html.includes('href="/standup.pdf"'));
  assert.ok(!html.includes(allCases.l1.analysis));
  assert.ok(!html.includes("ignored=private"));
  const xml = await discovery(new URL(origin + "/feed.xml")).text();
  assert.equal(xml.split('https://brain.example/pair</guid>').length, 2);
  const home = await discovery(new URL(origin + "/cases/l1")).text();
  assert.ok(home.includes('href="/pair"'));
  const { db, DB } = setup();
  for (const headers of [{DNT:"1"}, {"Sec-GPC":"1"}, {}]) {
    await countPublicRequest(new Request(origin + "/standup.pdf", {headers}), DB);
  }
  assert.equal(db.prepare("SELECT requests FROM public_counts WHERE event='standup_card'").get().requests,1);
});

test("pair notes are voluntary, private and separate from a saved course completion", async () => {
  const { call, db } = setup();
  const vote = {receipt:crypto.randomUUID(), response:"again", firstCaseNote:"更想看到对照数据", reviewContext:"pair_l1_engineer"};
  const post = (body, extra={}, id=null) => call("guest-feedback", body, id,
    {Origin:"https://brain.example","Content-Type":"application/json",...extra});
  for (const v of [null, true, "other", ["pair_l1"]]) {
    assert.equal((await post({...vote,reviewContext:v})).status,400);
  }
  for (const name of ["DNT","Sec-GPC"]) assert.ok((await post(vote,{[name]:"1"})).data.skipped);
  assert.equal((await post({...vote,basis:"private"})).status,400);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM guest_feedback").get().n,0);
  assert.ok((await post(vote,{},"signed")).data.received);
  await post({...vote, reviewContext:"pair_l1", response:"no"});
  assert.equal(db.prepare("SELECT review_context FROM guest_feedback").get().review_context,"pair_l1_engineer");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM profiles").get().n,0);
  const totals=(await call("participation",null,null)).data;
  assert.equal(totals.first_completed_accounts,0);
  assert.equal(totals.voluntary_guest_reports.submissions,1);
  assert.equal(totals.voluntary_guest_reports.would_try_another,1);
  assert.ok(!JSON.stringify(totals).includes(vote.firstCaseNote));
  assert.ok(!JSON.stringify(totals).includes(vote.reviewContext));
});
