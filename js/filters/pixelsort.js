/* Filter 4: Pixel Sort
 * Trên mỗi dòng (hoặc cột), các đoạn pixel liên tiếp có độ sáng nằm trong
 * [ngưỡng thấp, ngưỡng cao] được sắp xếp lại theo khoá (sáng / hue / bão hoà),
 * tạo vệt glitch kéo dài.
 */
window.Filters = window.Filters || {};

(function () {
  const off = document.createElement('canvas');
  const octx = off.getContext('2d');
  let img = null;

  function keyOf(mode, r, g, b) {
    if (mode === 'brightness') return (r * 77 + g * 150 + b * 29) >> 8;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (mode === 'saturation') return max === 0 ? 0 : (((max - min) * 255) / max) | 0;
    // hue 0..255
    if (max === min) return 0;
    const d = max - min;
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = h / 6; if (h < 0) h += 1;
    return (h * 255) | 0;
  }

  window.Filters.pixelsort = {
    id: 'pixelsort',
    label: 'Pixel Sort',
    controls: [
      { key: 'angle', label: 'Hướng', type: 'select', value: '0',
        options: [['0', '0° (→ ngang)'], ['90', '90° (↓ dọc)'], ['180', '180° (← ngang)'], ['270', '270° (↑ dọc)']] },
      { key: 'sortBy', label: 'Sắp xếp theo', type: 'select', value: 'brightness',
        options: [['brightness', 'Độ sáng'], ['hue', 'Hue (sắc độ)'], ['saturation', 'Độ bão hoà']] },
      { key: 'low', label: 'Ngưỡng thấp', type: 'range', min: 0, max: 1, step: 0.01, value: 0.25 },
      { key: 'high', label: 'Ngưỡng cao', type: 'range', min: 0, max: 1, step: 0.01, value: 0.8 },
      { key: 'maxRun', label: 'Độ dài vệt tối đa (%)', type: 'range', min: 5, max: 100, value: 100 },
      { key: 'res', label: 'Độ phân giải', type: 'range', min: 160, max: 640, step: 20, value: 360 },
      { key: 'showMask', label: 'Xem mask', type: 'checkbox', value: false },
    ],

    render({ ctx, W, H, params: p, grab }) {
      const w = p.res | 0, h = Math.max(1, Math.round((w * H) / W));
      const src = grab(w, h).data;
      if (!img || img.width !== w || img.height !== h) {
        off.width = w; off.height = h;
        img = octx.createImageData(w, h);
      }
      const out = img.data;
      out.set(src);

      const lo = Math.min(p.low, p.high) * 255, hi = Math.max(p.low, p.high) * 255;
      const vertical = p.angle === '90' || p.angle === '270';
      const reverse = p.angle === '180' || p.angle === '270';
      const lines = vertical ? w : h;
      const len = vertical ? h : w;
      const maxRun = Math.max(2, Math.round((len * p.maxRun) / 100));
      const idx = new Int32Array(len);
      const buf = new Float64Array(len);

      for (let L = 0; L < lines; L++) {
        // chỉ số pixel (x4) dọc theo dòng/cột hiện tại
        for (let k = 0; k < len; k++) idx[k] = (vertical ? k * w + L : L * w + k) * 4;

        let k = 0;
        while (k < len) {
          const j = idx[k];
          const lum = (src[j] * 77 + src[j + 1] * 150 + src[j + 2] * 29) >> 8;
          if (lum < lo || lum > hi) {
            if (p.showMask) { out[j] = out[j + 1] = out[j + 2] = 0; }
            k++; continue;
          }
          // tìm hết đoạn liên tiếp nằm trong mask
          let e = k;
          while (e < len && e - k < maxRun) {
            const q = idx[e];
            const l2 = (src[q] * 77 + src[q + 1] * 150 + src[q + 2] * 29) >> 8;
            if (l2 < lo || l2 > hi) break;
            e++;
          }
          const n = e - k;
          if (p.showMask) {
            for (let t = k; t < e; t++) { const q = idx[t]; out[q] = out[q + 1] = out[q + 2] = 255; }
          } else if (n > 1) {
            // đóng gói khoá + màu thành 1 số để sort nhanh bằng typed array
            for (let t = 0; t < n; t++) {
              const q = idx[k + t];
              const r = src[q], g = src[q + 1], b = src[q + 2];
              buf[t] = keyOf(p.sortBy, r, g, b) * 16777216 + (r << 16 | g << 8 | b);
            }
            const run = buf.subarray(0, n).sort();
            for (let t = 0; t < n; t++) {
              const v = run[reverse ? n - 1 - t : t] % 16777216;
              const q = idx[k + t];
              out[q] = (v >> 16) & 255; out[q + 1] = (v >> 8) & 255; out[q + 2] = v & 255;
            }
          }
          k = e;
        }
      }

      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, W, H);
    },
  };
})();
