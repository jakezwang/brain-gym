import { allCases } from "./cases.js";
import { cleanAttempt } from "./attempt.js";
const storageKey = "brain-gym-local-v1";
function load() {
  const saved = localStorage.getItem(storageKey);
  const s = saved
    ? JSON.parse(saved)
    : {
        guest: true,
        started: new Date().toISOString(),
        records: [],
        recalls: [],
        slots: [],
        paid: false,
        coach: false,
        waiting: false,
      };
  if (!saved) localStorage.setItem(storageKey, JSON.stringify(s));
  return s;
}
export function guestRequest(path, body, payments) {
  const s = load();
  s.payments = payments;
  if (path === "state") return s;
  const c = allCases[body.cid],
    i = s.records.findIndex((r) => r.cid === body.cid),
    r = s.records[i];
  if (path === "attempt") {
    if ((r?.rev || 0) !== body.rev) throw Object.assign(new Error("另一个标签页已更新记录，请刷新。"), { status: 409 });
    const a = cleanAttempt(body, r, c);
    a.rev = (r?.rev || 0) + 1;
    if (i >= 0) s.records[i] = a;
    else s.records.push(a);
    localStorage.setItem(storageKey, JSON.stringify(s));
    return a;
  }
  if (path === "recall") {
    if (!r?.completed || Date.now() - Date.parse(r.completed) < 3 * 86400000 || !body.answer?.trim())
      throw Error("请在复习到期后写下回忆。");
    if (!s.recalls.some((x) => x.cid === c.id))
      s.recalls.push({ cid: c.id, answer: body.answer.trim().slice(0, 7000), created: new Date().toISOString() });
    localStorage.setItem(storageKey, JSON.stringify(s));
    return { ok: true };
  }
  throw Error("请登录后使用此功能。");
}
