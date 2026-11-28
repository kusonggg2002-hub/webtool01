/*
 * Webcam FX - app shell.
 * Mỗi filter đăng ký vào window.Filters với interface:
 *   { id, label, controls: [...], render(env) }
 * env = { ctx, W, H, params, grab(w, h), drawVideo(alpha) }
 */
(function () {
  const FILTERS = window.Filters;
  const ORDER = ['ascii', 'blob', 'depth', 'pixelsort', 'receipt'];

  const video = document.getElementById('video');
  const out = document.getElementById('out');
  const ctx = out.getContext('2d');
  const stage = document.getElementById('stage');
  const msg = document.getElementById('message');
  const fpsEl = document.getElementById('fps');
  const tabsEl = document.getElementById('filter-tabs');
  const controlsEl = document.getElementById('controls');
  const mirrorEl = document.getElementById('mirror');

  // Canvas phụ để lấy pixel của video ở độ phân giải thấp.
  const proc = document.createElement('canvas');
  const pctx = proc.getContext('2d', { willReadFrequently: true });

  const state = { filter: 'ascii', mirror: true, params: {} };
  for (const id of ORDER) {
    state.params[id] = {};
    for (const c of FILTERS[id].controls) state.params[id][c.key] = c.value;
  }

  // ---------- UI ----------
  function buildTabs() {
    tabsEl.innerHTML = '';
    ORDER.forEach((id, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<small>${i + 1}</small>${FILTERS[id].label}`;
      b.className = id === state.filter ? 'active' : '';
      b.onclick = () => setFilter(id);
      tabsEl.appendChild(b);
    });
  }

  function fmt(c, v) {
    return c.step && c.step < 1 ? Number(v).toFixed(2) : v;
  }

  function buildControls() {
    controlsEl.innerHTML = '';
    const f = FILTERS[state.filter];
    const p = state.params[state.filter];
    for (const c of f.controls) {
      const wrap = document.createElement('div');
      wrap.className = 'ctrl';
      if (c.type === 'range') {
        wrap.innerHTML = `<div class="top"><span>${c.label}</span><span class="val">${fmt(c, p[c.key])}</span></div>`;
        const input = document.createElement('input');
        Object.assign(input, { type: 'range', min: c.min, max: c.max, step: c.step || 1, value: p[c.key] });
        const val = wrap.querySelector('.val');
        input.oninput = () => { p[c.key] = parseFloat(input.value); val.textContent = fmt(c, p[c.key]); };
        wrap.appendChild(input);
      } else if (c.type === 'select') {
        wrap.innerHTML = `<div class="top"><span>${c.label}</span></div>`;
        const sel = document.createElement('select');
        for (const [v, l] of c.options) {
          const o = document.createElement('option');
          o.value = v; o.textContent = l; o.selected = v === p[c.key];
          sel.appendChild(o);
        }
        sel.onchange = () => { p[c.key] = sel.value; };
        wrap.appendChild(sel);
      } else if (c.type === 'checkbox') {
        wrap.innerHTML = `<label class="row check"><input type="checkbox" ${p[c.key] ? 'checked' : ''}/> ${c.label}</label>`;
        const cb = wrap.querySelector('input');
        cb.onchange = () => { p[c.key] = cb.checked; };
      }
      controlsEl.appendChild(wrap);
    }
  }

  function setFilter(id) {
    state.filter = id;
    if (FILTERS[id].reset) FILTERS[id].reset();
    buildTabs();
    buildControls();
  }

  mirrorEl.onchange = () => { state.mirror = mirrorEl.checked; };
  document.getElementById('snapshot').onclick = snapshot;

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
      if (e.target.type !== 'range' && e.target.type !== 'checkbox') return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= ORDER.length) setFilter(ORDER[n - 1]);
    else if (e.key === 's' || e.key === 'S') snapshot();
    else if (e.key === 'h' || e.key === 'H') { document.body.classList.toggle('hide-ui'); resize(); }
  });

  function snapshot() {
    const a = document.createElement('a');
    a.download = `webcamfx-${state.filter}-${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  }

  // ---------- Kích thước canvas ----------
  let W = 960, H = 540;
  function resize() {
    const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
    const aspect = vw / vh;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    let w = sw, h = sw / aspect;
    if (h > sh) { h = sh; w = sh * aspect; }
    // Giới hạn độ phân giải nội bộ để giữ FPS cao.
    const scale = Math.min(1, 1280 / w);
    W = Math.max(2, Math.round(w * scale));
    H = Math.max(2, Math.round(h * scale));
    out.width = W; out.height = H;
    out.style.width = Math.round(w) + 'px';
    out.style.height = Math.round(h) + 'px';
  }
  window.addEventListener('resize', resize);

  // ---------- Helpers cho filter ----------
  function grab(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (proc.width !== w || proc.height !== h) { proc.width = w; proc.height = h; }
    pctx.save();
    if (state.mirror) { pctx.translate(w, 0); pctx.scale(-1, 1); }
    pctx.drawImage(video, 0, 0, w, h);
    pctx.restore();
    return pctx.getImageData(0, 0, w, h);
  }

  function drawVideo(alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (state.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, W, H);
    ctx.restore();
  }

  // ---------- Vòng lặp render ----------
  let frames = 0, lastFps = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (video.readyState < 2) return;
    try {
      FILTERS[state.filter].render({ ctx, W, H, params: state.params[state.filter], grab, drawVideo });
    } catch (err) {
      console.error(err);
    }
    frames++;
    if (now - lastFps >= 500) {
      fpsEl.textContent = Math.round((frames * 1000) / (now - lastFps)) + ' fps';
      frames = 0; lastFps = now;
    }
  }

  // ---------- Webcam ----------
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError('Trình duyệt không hỗ trợ webcam ở chế độ này. Hãy mở qua http://localhost (xem README.md) bằng Chrome.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      msg.classList.add('hidden');
      resize();
      requestAnimationFrame(loop);
    } catch (err) {
      console.error(err);
      if (err.name === 'NotAllowedError') showError('Bạn đã chặn quyền webcam. Bấm biểu tượng camera trên thanh địa chỉ để cho phép rồi tải lại trang.');
      else if (err.name === 'NotFoundError') showError('Không tìm thấy webcam nào.');
      else showError('Không mở được webcam: ' + err.message);
    }
  }

  function showError(text) {
    msg.textContent = text;
    msg.classList.add('error');
    msg.classList.remove('hidden');
  }

  buildTabs();
  buildControls();
  startCamera();
})();
