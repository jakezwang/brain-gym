const iso = () => new Date().toISOString();
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const cleaned = (v) => (typeof v === "string" ? v.trim().slice(0, 7000) : "");
export function cleanAttempt(incoming, old, c) {
  const step = Number(incoming.step);
  const completed = step === 5;
  if (
    !Number.isInteger(step) ||
    step < 0 ||
    step > 5 ||
    step > (old?.step ?? 0) + 1 ||
    step < (old?.step ?? 0) ||
    old?.step === 5
  )
    fail(409, "训练记录已更新，请刷新页面。");
  const fields = ["recall", "conclusion", "reason1", "reason2", "unknown", "stuck", "update", "final"];
  const a = Object.fromEntries(fields.map((k) => [k, cleaned(incoming[k])]));
  const now = iso();
  Object.assign(a, {
    cid: c.id,
    step,
    started: old?.started || now,
    firstAt: old?.firstAt || (step >= 3 ? now : null),
    completed: completed ? now : null,
    recallPrompt: old?.recallPrompt || cleaned(incoming.recallPrompt),
    mode: incoming.mode === "stuck" ? "stuck" : "answer",
    confidence: Math.min(5, Math.max(1, Number(incoming.confidence) || 3)),
    help: Math.min(3, Math.max(old?.help || 0, Number(incoming.help) || 0)),
    assisted: !!(incoming.assisted || old?.assisted),
    decision: incoming.decision === "修改" ? "修改" : "保留",
  });
  if (c.kind === "assessment" && a.help) fail(400, "独立测评不提供提示。");
  if (a.help && (old?.step ?? 0) < 3) fail(400, "请先保存独立判断。");
  if (old?.step >= 1) {
    a.recall = old.recall;
  }
  if (old?.step >= 3) {
    for (const k of ["conclusion", "reason1", "reason2", "unknown", "stuck", "mode", "confidence"]) a[k] = old[k];
  }
  if (old?.step >= 4) {
    a.update = old.update;
    a.decision = old.decision;
  }
  if (step >= 1 && !a.recall) fail(400, "请先记录自己的起点想法。");
  if (step >= 3 && (a.mode === "stuck" ? !a.stuck : !(a.conclusion && a.reason1 && a.reason2 && a.unknown)))
    fail(400, "请补全初答，或写下卡住的位置。");
  if (step >= 4 && !a.update) fail(400, "请说明修改或保留判断的原因。");
  if (completed && !a.final) fail(400, "请用自己的话写下最终判断。");
  return a;
}
