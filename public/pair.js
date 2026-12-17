const invite = document.querySelector("#pair-invite");
const status = document.querySelector("#pair-status");
document.querySelector("#copy-pair-invite").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(invite.value);
    status.textContent = "邀请已复制，可以发给搭档。";
  } catch {
    invite.focus();
    invite.select();
    status.textContent = "邀请文字已选中，请复制后发给搭档。";
  }
});
