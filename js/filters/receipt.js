/* Filter 5: Receipt Scans
 * Giả lập bản in nhiệt / photocopy: mực đen lấm tấm hạt trên giấy ngà,
 * vệt mực nhạt theo dải ngang, và glitch dòng quét (dòng bị lệch / mất).
 */
window.Filters = window.Filters || {};

(function () {
  const PAPER = {
    white: [242, 241, 236],
    warm: [238, 230, 212],
    cool: [228, 233, 236],
  };
  const INK = [22, 22, 24];

  const off = document.createElement('canvas');
  const octx = off.getContext('2d');
  let img = null;
  let t = 0;
  let glitchRows = []; // { y, h, shift, life, drop }

  window.Filters.receipt = {
    id: 'receipt',
    label: 'Receipt Scans',
    reset() { glitchRows = []; },
    controls: [
      { key: 'dot', label: 'Kích thước hạt', type: 'range', min: 1, max: 6, value: 2 },
      { key: 'threshold', label: 'Ngưỡng mực', type: 'range', min: 0.1, max: 0.9, step: 0.01, value: 0.5 },
      { key: 'contrast', label: 'Độ tương phản', type: 'range', min: 0.5, max: 4, step: 0.05, value: 1.8 },
      { key: 'grain', label: 'Độ lấm tấm', type: 'range', min: 0, max: 1, step: 0.01, value: 0.55 },
      { key: 'fade', label: 'Vệt mực nhạt', type: 'range', min: 0, max: 1, step: 0.01, value: 0.35 },
      { key: 'glitch', label: 'Glitch dòng quét', type: 'range', min: 0, max: 1, step: 0.01, value: 0.3 },
      { key: 'paper', label: 'Màu giấy', type: 'select', value: 'white',
        options: [['white', 'Trắng'], ['warm', 'Ngà (cũ)'], ['cool', 'Xám lạnh']] },
      { key: 'border', label: 'Viền giấy', type: 'checkbox', value: true },
    ],

    render({ ctx, W, H, params: p, grab }) {
      t++;
      const paper = PAPER[p.paper];
      const margin = p.border ? Math.round(Math.min(W, H) * 0.07) : 0;
      const iw = W - margin * 2, ih = H - margin * 2;
      const w = Math.max(1, Math.round(iw / p.dot)), h = Math.max(1, Math.round(ih / p.dot));

      const src = grab(w, h).data;
      if (!img || img.width !== w || img.height !== h) {
        off.width = w; off.height = h;
        img = octx.createImageData(w, h);
        glitchRows = [];
      }
      const out = img.data;

      // --- Cập nhật glitch: thỉnh thoảng sinh một dải dòng bị lệch hoặc mất ---
      if (Math.random() < p.glitch * 0.35) {
        glitchRows.push({
          y: (Math.random() * h) | 0,
          h: 1 + ((Math.random() * Math.max(1, h * 0.04)) | 0),
          shift: ((Math.random() - 0.5) * w * 0.15) | 0,
          drop: Math.random() < 0.4,
          life: 2 + ((Math.random() * 8) | 0),
        });
      }
      glitchRows = glitchRows.filter((g) => --g.life > 0);
      const rowShift = new Int32Array(h);
      const rowDrop = new Uint8Array(h);
      for (const g of glitchRows) {
        for (let y = g.y; y < Math.min(h, g.y + g.h); y++) {
          if (g.drop) rowDrop[y] = 1; else rowShift[y] = g.shift;
        }
      }

      const phase = t * 0.03;
      for (let y = 0; y < h; y++) {
        // dải mực nhạt chạy chậm theo chiều dọc (đầu in nhiệt yếu)
        const band = 0.5 + 0.5 * Math.sin(y * 0.045 + phase) * Math.sin(y * 0.013 - phase * 0.7);
        const fadeK = 1 - p.fade * Math.max(0, band) * 0.6;
        const sh = rowShift[y];
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4;
          let ink = false;
          if (!rowDrop[y]) {
            let sx = x - sh;
            if (sx < 0) sx = 0; else if (sx >= w) sx = w - 1;
            const s = (y * w + sx) * 4;
            let l = (src[s] * 0.299 + src[s + 1] * 0.587 + src[s + 2] * 0.114) / 255;
            l = (l - 0.5) * p.contrast + 0.5;
            // nhiễu ngẫu nhiên -> threshold => hạt chấm như bản in nhiệt
            const noise = (Math.random() - 0.5) * p.grain;
            const darkness = (1 - l) * fadeK;
            ink = darkness + noise > 1 - p.threshold;
          }
          if (ink) {
            const v = (Math.random() * 18) | 0;
            out[o] = INK[0] + v; out[o + 1] = INK[1] + v; out[o + 2] = INK[2] + v;
          } else {
            const v = (Math.random() * 6) | 0;
            out[o] = paper[0] - v; out[o + 1] = paper[1] - v; out[o + 2] = paper[2] - v;
          }
          out[o + 3] = 255;
        }
      }

      octx.putImageData(img, 0, 0);
      ctx.fillStyle = `rgb(${paper[0]},${paper[1]},${paper[2]})`;
      ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      // rung nhẹ khung hình khi có glitch
      const jitter = glitchRows.length && Math.random() < p.glitch * 0.3 ? ((Math.random() - 0.5) * 4) | 0 : 0;
      ctx.drawImage(off, margin + jitter, margin, iw, ih);
      ctx.imageSmoothingEnabled = true;
    },
  };
})();
