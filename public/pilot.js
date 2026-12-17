const status = document.querySelector("#pilot-status");
const actions = document.querySelector("#pilot-actions");
const dates = document.querySelector("#pilot-dates");
async function request(path, data) {
  const res = await fetch("/api/" + path, data ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
  } : { cache: "no-store" });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || "暂时无法读取报名状态。");
  return result;
}
function link(label, href) {
  const a = document.createElement("a");
  a.className = "btn primary"; a.href = href; a.textContent = label; a.target = "_top";
  actions.append(a);
}
function button(label, fn, secondary = false) {
  const b = document.createElement("button");
  b.type = "button"; b.className = secondary ? "btn subtle" : "btn primary"; b.textContent = label;
  b.addEventListener("click", async () => {
    const buttons = Array.from(actions.querySelectorAll("button"));
    buttons.forEach(el => el.disabled = true);
    try { await fn(); } catch (e) {
      status.textContent = e.message;
      buttons.forEach(el => el.disabled = false);
    }
  });
  actions.append(b);
}
async function render() {
  const state = await request("pilot");
  actions.replaceChildren();
  const format = new Intl.DateTimeFormat("zh-CN", {
    month: "long", day: "numeric", hour:"2-digit", minute:"2-digit", timeZoneName:"short"
  });
  dates.textContent = state.dates.length ? "可选场次 · " + state.dates.map(d => format.format(new Date(d))).join("、") : "教练和开班日期待确认。";
  if (state.paid) {
    status.textContent = "已确认付款，可前往课程表。";
    link("查看课程表", "/#calendar");
    return;
  }
  status.textContent = state.requested ? "你已按 49 美元提交报名请求。尚未扣款，可收藏此页查看场次和收款状态。" :
    state.canCharge ? "场次与收银台已开放，可按 49 美元报名。" : "当前接受报名请求，提交时不扣款。";
  if (state.guest) {
    link("登录后报名 · $49", "/signin-with-chatgpt?return_to=%2Fpilot");
    return;
  }
  if (state.canCharge) {
    button("前往收银台 · $49", async () => {
      const result = await request("payment", {});
      if (result.paid) await render();
      else location.assign(result.url);
    });
  } else if (!state.requested) {
    button("我愿以 $49 参加，提交报名请求", async () => {
      await request("waiting", {join:true, offer:"pilot-usd-49"});
      await render();
    });
  }
  if (state.requested) button("撤回请求", async () => {
    await request("waiting",{join:false}); await render();
  }, true);
}
render().catch(e => {
  status.textContent = e.message;
  button("重新读取", render);
});
