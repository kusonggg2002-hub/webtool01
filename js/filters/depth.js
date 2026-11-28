/* Filter 3: Depth Gradient Motion
 * "Depth" giả lập từ độ sáng (đã làm mờ) -> tô gradient màu.
 * Chuyển động (khác biệt giữa các frame) để lại vệt sáng mờ dần.
 */
window.Filters = window.Filters || {};

(function () {
  const GW = 240;

  const PALETTES = {
    thermal: ['#000004', '#2c0b5a', '#7a1d6d', '#c5324f', '#f2711c', '#fbbf24', '#fcffa4'],
    ocean: ['#020617', '#0c2a5b', '#0e6e8c', '#14b8a6', '#7dd3fc', '#f0fdff'],
    neon: ['#05010f', '#3b0764', '#a21caf', '#ec4899', '#22d3ee', '#ecfeff'],
    acid: ['#000000', '#0b3d0b', '#16a34a', '#a3e635', '#fef08a', '#ffffff'],
    mono: ['#000000', '#ffffff'],
  };

  const lutCache = {};
  function lut(name) {
    if (lutCache[name]) return lutCache[name];
    const stops = PALETTES[name].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const t = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (stops.length - 1);
      const k = Math.min(stops.length - 2, Math.floor(f));
      const u = f - k;
      for (let c = 0; c < 3; c++) t[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * u;
    }
    return (lutCache[name] = t);
  }

  // Box blur 2 chiều (tách ngang/dọc), bán kính r.
  function blur(src, dst, tmp, w, h, r) {
    if (r < 1) { dst.set(src); return; }
    const d = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let acc = 0; const row = y * w;
      for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / d;
        acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = acc / d;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }

  let buf = null; // các buffer tái sử dụng theo kích thước
  const off = document.createElement('canvas');
  const octx = off.getContext('2d');

  function ensure(n, w, h) {
    if (buf && buf.n === n) return;
    off.width = w; off.height = h;
    buf = {
      n,
      gray: new Float32Array(n),
      depth: new Float32Array(n),
      tmp: new Float32Array(n),
      prev: null,
      trail: new Float32Array(n),
      img: octx.createImageData(w, h),
    };
  }

  window.Filters.depth = {
    id: 'depth',
    label: 'Depth Gradient Motion',
    reset() { buf = null; },
    controls: [
      { key: 'palette', label: 'Bảng màu gradient', type: 'select', value: 'thermal',
        options: [['thermal', 'Thermal'], ['ocean', 'Ocean'], ['neon', 'Neon'], ['acid', 'Acid'], ['mono', 'Đen trắng']] },
      { key: 'trail', label: 'Độ dài vệt chuyển động', type: 'range', min: 0, max: 0.98, step: 0.01, value: 0.9 },
      { key: 'sensitivity', label: 'Độ nhạy chuyển động', type: 'range', min: 1, max: 100, value: 55 },
      { key: 'smoothness', label: 'Độ mềm depth', type: 'range', min: 0, max: 12, value: 4 },
      { key: 'bands', label: 'Số lớp (0 = mượt)', type: 'range', min: 0, max: 16, value: 0 },
      { key: 'motionColor', label: 'Màu vệt', type: 'select', value: 'shift',
        options: [['shift', 'Lệch màu gradient'], ['white', 'Trắng'], ['cyan', 'Cyan']] },
      { key: 'invert', label: 'Đảo depth (tối = gần)', type: 'checkbox', value: false },
    ],

    render({ ctx, W, H, params: p, grab }) {
      const w = GW, h = Math.max(1, Math.round((GW * H) / W));
      const n = w * h;
      ensure(n, w, h);
      const data = grab(w, h).data;
      const { gray, depth, tmp, trail, img } = buf;

      for (let i = 0, j = 0; i < n; i++, j += 4) {
        gray[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
      }
      blur(gray, depth, tmp, w, h, p.smoothness | 0);

      // Chuẩn hoá depth theo min/max của frame cho gradient luôn đủ dải màu.
      let lo = 255, hi = 0;
      for (let i = 0; i < n; i++) { const v = depth[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const range = Math.max(1, hi - lo);

      // Motion trail
      if (!buf.prev) buf.prev = Float32Array.from(gray);
      const prev = buf.prev;
      const thr = 101 - p.sensitivity; // nhạy cao -> ngưỡng thấp
      const decay = p.trail;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(gray[i] - prev[i]);
        const m = d > thr * 0.6 ? Math.min(1, (d - thr * 0.6) / 40) : 0;
        trail[i] = Math.max(trail[i] * decay, m);
        prev[i] = gray[i];
      }

      const L = lut(p.palette);
      const bands = p.bands | 0;
      const px = img.data;
      const mc = p.motionColor === 'white' ? [255, 255, 255] : p.motionColor === 'cyan' ? [0, 229, 255] : null;

      for (let i = 0, j = 0; i < n; i++, j += 4) {
        let t = (depth[i] - lo) / range;
        if (p.invert) t = 1 - t;
        if (bands > 0) t = Math.round(t * bands) / bands;
        const idx = Math.min(255, (t * 255) | 0) * 3;
        let r = L[idx], g = L[idx + 1], b = L[idx + 2];

        const a = trail[i];
        if (a > 0.01) {
          let tr, tg, tb;
          if (mc) { tr = mc[0]; tg = mc[1]; tb = mc[2]; }
          else {
            const k = (((t + 0.5) % 1) * 255 | 0) * 3; // màu đối diện trên gradient
            tr = L[k]; tg = L[k + 1]; tb = L[k + 2];
          }
          r += (tr - r) * a; g += (tg - g) * a; b += (tb - b) * a;
        }
        px[j] = r; px[j + 1] = g; px[j + 2] = b; px[j + 3] = 255;
      }

      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, 0, 0, W, H);
    },
  };
})();
