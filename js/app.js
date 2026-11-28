/*
 * Webcam FX - app shell với hệ thống lớp (layer stack).
 * Mỗi filter đăng ký vào window.Filters với interface:
 *   { id, label, controls: [...], render(env), reset?() }
 * env = { ctx, W, H, params, grab(w, h), drawVideo(alpha) }
 *
 * Các lớp chạy từ trên xuống: lớp đầu xử lý ảnh webcam, mỗi lớp sau
 * xử lý kết quả của lớp trước. "grab" và "drawVideo" luôn trả về ảnh
 * đầu vào của lớp hiện tại (không phải webcam gốc).
 */
(function () {
  const FILTERS = window.Filters;
  const ALL = ['ascii', 'blob', 'depth', 'pixelsort', 'receipt', 'text'];

  const video = document.getElementById('video');
  const out = document.getElementById('out');
  const ctx = out.getContext('2d');
  const stage = document.getElementById('stage');
  const msg = document.getElementById('message');
  const fpsEl = document.getElementById('fps');
  const layersEl = document.getElementById('layers');
  const addEl = document.getElementById('add-layer');
  const controlsEl = document.getElementById('controls');
  const controlsTitle = document.getElementById('controls-title');
  const mirrorEl = document.getElementById('mirror');

  // acc: ảnh tích luỹ qua các lớp. layer: nơi mỗi filter vẽ ra.
  const acc = document.createElement('canvas');
  const actx = acc.getContext('2d', { willReadFrequently: false });
  const layer = document.createElement('canvas');
  const lctx = layer.getContext('2d');
  // proc: canvas nhỏ để filter đọc pixel.
  const proc = document.createElement('canvas');
  const pctx = proc.getContext('2d', { willReadFrequently: true });

  const state = {
    mirror: true,
    params: {},
    stack: [{ id: 'ascii', on: true, opacity: 1 }],
    selected: 'ascii',
  };
  for (const id of ALL) {
    state.params[id] = {};
    for (const c of FILTERS[id].controls) state.params[id][c.key] = c.value;
  }

  // ---------- Quản lý lớp ----------
  const findLayer = (id) => state.stack.find((l) => l.id === id);

  function addLayer(id) {
    if (findLayer(id)) { selectLayer(id); return; }
    if (FILTERS[id].reset) FILTERS[id].reset();
    state.stack.push({ id, on: true, opacity: 1 });
    selectLayer(id);
  }
  function removeLayer(id) {
    state.stack = state.stack.filter((l) => l.id !== id);
    if (state.selected === id) state.selected = state.stack.length ? state.stack[state.stack.length - 1].id : null;
    refreshUI();
  }
  function moveLayer(id, dir) {
    const i = state.stack.findIndex((l) => l.id === id);
    const j = i + dir;
    if (j < 0 || j >= state.stack.length) return;
    [state.stack[i], state.stack[j]] = [state.stack[j], state.stack[i]];
    refreshUI();
  }
  function toggleLayer(id) {
    const l = findLayer(id);
    l.on = !l.on;
    if (l.on && FILTERS[id].reset) FILTERS[id].reset();
    refreshUI();
  }
  function selectLayer(id) { state.selected = id; refreshUI(); }

  // ---------- UI ----------
  function iconBtn(text, title, onClick, cls) {
    const b = document.createElement('button');
    b.className = 'icon' + (cls ? ' ' + cls : '');
    b.textContent = text;
    b.title = title;
    b.onclick = (e) => { e.stopPropagation(); onClick(); };
    return b;
  }

  function buildLayers() {
    layersEl.innerHTML = '';
    if (!state.stack.length) {
      layersEl.innerHTML = '<div class="empty">Chưa có lớp nào: đang hiện webcam gốc.</div>';
    }
    state.stack.forEach((l, i) => {
      const row = document.createElement('div');
      row.className = 'layer' + (l.id === state.selected ? ' active' : '') + (l.on ? '' : ' off');
      row.onclick = () => selectLayer(l.id);
      const name = document.createElement('span');
      name.className = 'name';
      name.innerHTML = `<small>${i + 1}</small>${FILTERS[l.id].label}`;
      row.appendChild(iconBtn(l.on ? '●' : '○', l.on ? 'Tắt lớp' : 'Bật lớp', () => toggleLayer(l.id), 'eye'));
      row.appendChild(name);
      row.appendChild(iconBtn('↑', 'Đưa lên', () => moveLayer(l.id, -1)));
      row.appendChild(iconBtn('↓', 'Đưa xuống', () => moveLayer(l.id, 1)));
      row.appendChild(iconBtn('×', 'Xoá lớp', () => removeLayer(l.id)));
      layersEl.appendChild(row);
    });

    addEl.innerHTML = '<option value="">+ Thêm effect…</option>';
    for (const id of ALL) {
      if (findLayer(id)) continue;
      const o = document.createElement('option');
      o.value = id; o.textContent = FILTERS[id].label;
      addEl.appendChild(o);
    }
    addEl.disabled = addEl.options.length <= 1;
  }
  addEl.onchange = () => { if (addEl.value) addLayer(addEl.value); };

  function fmt(c, v) {
    return c.step && c.step < 1 ? Number(v).toFixed(2) : v;
  }

  function rangeCtrl(c, obj, key) {
    const wrap = document.createElement('div');
    wrap.className = 'ctrl';
    wrap.innerHTML = `<div class="top"><span>${c.label}</span><span class="val">${fmt(c, obj[key])}</span></div>`;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: c.min, max: c.max, step: c.step || 1, value: obj[key] });
    const val = wrap.querySelector('.val');
    input.oninput = () => { obj[key] = parseFloat(input.value); val.textContent = fmt(c, obj[key]); };
    wrap.appendChild(input);
    return wrap;
  }

  function buildControls() {
    controlsEl.innerHTML = '';
    const id = state.selected;
    if (!id) { controlsTitle.textContent = 'Tinh chỉnh'; return; }
    controlsTitle.textContent = 'Tinh chỉnh · ' + FILTERS[id].label;
    const p = state.params[id];

    controlsEl.appendChild(rangeCtrl({ label: 'Độ mạnh lớp', min: 0, max: 1, step: 0.01 }, findLayer(id), 'opacity'));

    for (const c of FILTERS[id].controls) {
      if (c.type === 'range') { controlsEl.appendChild(rangeCtrl(c, p, c.key)); continue; }
      const wrap = document.createElement('div');
      wrap.className = 'ctrl';
      if (c.type === 'select') {
        wrap.innerHTML = `<div class="top"><span>${c.label}</span></div>`;
        const sel = document.createElement('select');
        for (const [v, l] of c.options) {
          const o = document.createElement('option');
          o.value = v; o.textContent = l; o.selected = v === p[c.key];
          sel.appendChild(o);
        }
        sel.onchange = () => { p[c.key] = sel.value; };
        wrap.appendChild(sel);
      } else if (c.type === 'text') {
        wrap.innerHTML = `<div class="top"><span>${c.label}</span></div>`;
        const ta = document.createElement('textarea');
        ta.rows = 3; ta.value = p[c.key];
        ta.oninput = () => { p[c.key] = ta.value; };
        wrap.appendChild(ta);
      } else if (c.type === 'color') {
        wrap.innerHTML = `<label class="row color"><span>${c.label}</span></label>`;
        const ci = document.createElement('input');
        ci.type = 'color'; ci.value = p[c.key];
        ci.oninput = () => { p[c.key] = ci.value; };
        wrap.querySelector('label').appendChild(ci);
      } else if (c.type === 'checkbox') {
        wrap.innerHTML = `<label class="row check"><input type="checkbox" ${p[c.key] ? 'checked' : ''}/> ${c.label}</label>`;
        const cb = wrap.querySelector('input');
        cb.onchange = () => { p[c.key] = cb.checked; };
      }
      controlsEl.appendChild(wrap);
    }
  }

  function refreshUI() { buildLayers(); buildControls(); }

  mirrorEl.onchange = () => { state.mirror = mirrorEl.checked; };
  document.getElementById('snapshot').onclick = snapshot;

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if ((t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox') || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= ALL.length) {
      // Phím số: thêm lớp đó nếu chưa có, bật/tắt nếu đã có.
      const id = ALL[n - 1];
      if (!findLayer(id)) addLayer(id);
      else toggleLayer(id);
    } else if (e.key === 's' || e.key === 'S') snapshot();
    else if (e.key === 'h' || e.key === 'H') { document.body.classList.toggle('hide-ui'); resize(); }
  });

  function snapshot() {
    const a = document.createElement('a');
    const names = state.stack.filter((l) => l.on).map((l) => l.id).join('+') || 'raw';
    a.download = `webcamfx-${names}-${Date.now()}.png`;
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
    const scale = Math.min(1, 1280 / w);
    W = Math.max(2, Math.round(w * scale));
    H = Math.max(2, Math.round(h * scale));
    for (const c of [out, acc, layer]) { c.width = W; c.height = H; }
    out.style.width = Math.round(w) + 'px';
    out.style.height = Math.round(h) + 'px';
  }
  window.addEventListener('resize', resize);

  // ---------- Helpers cho filter (đọc từ ảnh tích luỹ "acc") ----------
  function grab(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (proc.width !== w || proc.height !== h) { proc.width = w; proc.height = h; }
    pctx.drawImage(acc, 0, 0, w, h);
    return pctx.getImageData(0, 0, w, h);
  }

  function drawVideo(alpha) {
    lctx.save();
    lctx.globalAlpha = alpha == null ? 1 : alpha;
    lctx.drawImage(acc, 0, 0, W, H);
    lctx.restore();
  }

  // ---------- Vòng lặp render ----------
  let frames = 0, lastFps = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (video.readyState < 2) return;

    // 1) Webcam (đã lật gương nếu bật) -> acc
    actx.save();
    if (state.mirror) { actx.translate(W, 0); actx.scale(-1, 1); }
    actx.drawImage(video, 0, 0, W, H);
    actx.restore();

    // 2) Mỗi lớp: đọc acc, vẽ ra layer, rồi phủ layer lên acc theo độ mạnh.
    for (const l of state.stack) {
      if (!l.on || l.opacity <= 0) continue;
      lctx.save();
      lctx.clearRect(0, 0, W, H);
      try {
        FILTERS[l.id].render({ ctx: lctx, W, H, params: state.params[l.id], grab, drawVideo });
      } catch (err) {
        console.error(l.id, err);
      }
      lctx.restore();
      actx.save();
      actx.globalAlpha = l.opacity;
      actx.drawImage(layer, 0, 0);
      actx.restore();
    }

    // 3) Hiển thị
    ctx.drawImage(acc, 0, 0);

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

  refreshUI();
  startCamera();
})();
