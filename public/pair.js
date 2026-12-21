import { allCases } from "./cases.js";

const lesson = allCases.l1;
const byId = (id) => document.getElementById(id);
const invite = byId("pair-invite");
byId("copy-pair-invite").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(invite.value);
    byId("pair-status").textContent = "邀请已复制，只包含题面和链接。";
  } catch {
    invite.closest("details").open = true;
    invite.focus();
    invite.select();
    byId("pair-status").textContent = "邀请文字已选中，请复制后发给搭档。";
  }
});

// Keep the reasoning in this document only. No network calls during the exercise.
const steps = ["first-turn", "second-turn", "last-turn", "finished"];
let stage = 0;
function forward() {
  byId(steps[stage]).hidden = true;
  const next = byId(steps[++stage]);
  next.hidden = false;
  next.querySelector("h2").focus({ preventScroll: true });
  next.scrollIntoView({ block: "start" });
}
function choice(form) {
  return form.querySelector("input:checked")?.nextElementSibling.textContent;
}
function turn(index, form, field, onSubmit) {
  const input = byId(field);
  input.addEventListener("input", () => input.setCustomValidity(""));
  byId(form).addEventListener("submit", (event) => {
    event.preventDefault();
    if (index !== stage) return;
    const text = input.value.trim();
    if (!text) input.setCustomValidity("请写下你自己的判断。");
    if (!event.currentTarget.reportValidity()) return;
    onSubmit(text, choice(event.currentTarget));
    forward();
  });
}

const feedback = byId("pair-feedback");
const status = byId("thanks");
const receiptKey = "brain-gym-optional-completion-feedback";
const privateMode = () => navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true;
let previous = {};
try {
  previous = JSON.parse(localStorage.getItem(receiptKey)) || {};
} catch {
  // Storage-disabled browsers can still finish and choose whether to send feedback.
}
function remember(next) {
  previous = next;
  try { localStorage.setItem(receiptKey, JSON.stringify(next)); } catch { /* In-memory only. */ }
}
let sending = false;
feedback.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (stage !== 3 || feedback.hidden || sending || previous.sent || privateMode() || !feedback.reportValidity()) return;
  const submit = feedback.querySelector("button");
  sending = submit.disabled = true;
  status.textContent = "正在发送…";
  try {
    if (!previous.receipt) remember({ receipt: crypto.randomUUID() });
    const result = await fetch("/api/guest-feedback", {
      method: "POST", credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        receipt: previous.receipt,
        response: feedback.elements.again.value,
        firstCaseNote: byId("review-note").value.trim() || undefined,
        reviewContext: byId("engineer").checked ? "pair_l1_engineer" : "pair_l1",
      }),
    });
    if (!result.ok) throw Error();
    const data = await result.json();
    if (data.received) {
      remember({ sent: true });
      status.textContent = "反馈已送达。谢谢你帮我们改进这道题！";
    } else if (data.skipped) {
      status.textContent = "已按浏览器的隐私设置跳过反馈。";
    } else throw Error();
    feedback.hidden = true;
  } catch {
    status.textContent = "反馈尚未确认，留言还在，可以重试。";
  } finally {
    sending = submit.disabled = false;
  }
});

let first;
turn(0, "first-turn", "basis", (text, decision) => {
  first = decision;
  byId("your-first").textContent = decision + "。 " + text;
  byId("new-fact").textContent = lesson.challenge;
});
turn(1, "revision", "reason", (text, decision) => {
  byId("compare").textContent = first + " → " + decision + "。 " + text;
  byId("analysis").textContent = lesson.analysis;
});
turn(2, "debrief", "conclusion", (text) => {
  byId("my-summary").textContent = "你的发布建议　" + text;
  byId("comparison").textContent = byId("compare").textContent;
  if (previous.sent) status.textContent = "你已提交过体验反馈，谢谢！";
  else if (!privateMode()) feedback.hidden = false;
});
byId("first-turn").hidden = false;
