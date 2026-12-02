/* =========================================================
   Vespa Club Malaysia: signature pad (shared)
   VCMSigPad(canvas) -> { drawn(), clear(), resize(), toPNG() }
   toPNG() returns a small PNG data URL cropped to the drawing.
   ========================================================= */
window.VCMSigPad = (pad) => {
  const ctx = pad.getContext("2d");
  let drawn = 0;
  let last = null;
  function resize() {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const w = pad.clientWidth || 320;
    const h = Math.round(Math.min(220, Math.max(150, w * 0.4)));
    const old = drawn ? pad.toDataURL("image/png") : null;
    pad.width = Math.round(w * ratio); pad.height = Math.round(h * ratio); pad.style.height = `${h}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0b2a5b";
    if (old) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, w, h); img.src = old; }
  }
  const pos = (e) => { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); last = pos(e); ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); });
  pad.addEventListener("pointermove", (e) => {
    if (!last) return;
    e.preventDefault();
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    drawn += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  });
  const end = () => { last = null; };
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => pad.addEventListener(t, end));
  function clear() { ctx.clearRect(0, 0, pad.width, pad.height); drawn = 0; }
  function toPNG() {
    const { width: W, height: H } = pad;
    const px = ctx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      if (px[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    const m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W, x1 + m); y1 = Math.min(H, y1 + m);
    const scale = Math.min(1, 700 / (x1 - x0));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round((x1 - x0) * scale)); out.height = Math.max(1, Math.round((y1 - y0) * scale));
    out.getContext("2d").drawImage(pad, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  }
  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(resize, 150); });
  resize();
  return { drawn: () => drawn, clear, resize, toPNG };
};
