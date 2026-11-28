/* Filter 2: Blob Tracking (HUD: khung cyan + toạ độ + đường nối) */
window.Filters = window.Filters || {};

(function () {
  const GW = 160; // độ phân giải xử lý (chiều ngang)
  const CYAN = '#00e5ff';

  let prev = null;      // gray frame trước (cho motion)
  let heat = null;      // mask motion có lưu vết ngắn để blob không nhấp nháy
  let tracked = [];     // blob đã làm mượt giữa các frame
  let nextId = 1;

  function reset() { prev = null; heat = null; tracked = []; }

  // Tìm vùng liên thông trên mask (4-neighbor), trả về bounding box + tâm.
  function findBlobs(mask, w, h, minArea) {
    const labels = new Int32Array(w * h);
    const stack = new Int32Array(w * h);
    const blobs = [];
    let label = 0;
    for (let s = 0; s < w * h; s++) {
      if (!mask[s] || labels[s]) continue;
      label++;
      let sp = 0; stack[sp++] = s; labels[s] = label;
      let minx = w, miny = h, maxx = 0, maxy = 0, sx = 0, sy = 0, count = 0;
      while (sp) {
        const i = stack[--sp];
        const x = i % w, y = (i / w) | 0;
        count++; sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (x > 0 && mask[i - 1] && !labels[i - 1]) { labels[i - 1] = label; stack[sp++] = i - 1; }
        if (x < w - 1 && mask[i + 1] && !labels[i + 1]) { labels[i + 1] = label; stack[sp++] = i + 1; }
        if (y > 0 && mask[i - w] && !labels[i - w]) { labels[i - w] = label; stack[sp++] = i - w; }
        if (y < h - 1 && mask[i + w] && !labels[i + w]) { labels[i + w] = label; stack[sp++] = i + w; }
      }
      if (count >= minArea) {
        blobs.push({ cx: sx / count, cy: sy / count, w: maxx - minx + 1, h: maxy - miny + 1, area: count });
      }
    }
    return blobs;
  }

  function dilate(src, w, h) {
    const dst = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (src[i] || (x > 0 && src[i - 1]) || (x < w - 1 && src[i + 1]) ||
            (y > 0 && src[i - w]) || (y < h - 1 && src[i + w])) dst[i] = 1;
      }
    }
    return dst;
  }

  // Ghép blob mới với blob cũ gần nhất để vị trí/khung di chuyển mượt.
  function track(blobs, smooth) {
    const maxDist = 18;
    const used = new Set();
    const result = [];
    for (const b of blobs) {
      let best = null, bestD = maxDist;
      for (const t of tracked) {
        if (used.has(t)) continue;
        const d = Math.hypot(t.cx - b.cx, t.cy - b.cy);
        if (d < bestD) { bestD = d; best = t; }
      }
      if (best) {
        used.add(best);
        const k = 1 - smooth;
        result.push({
          id: best.id,
          cx: best.cx + (b.cx - best.cx) * k,
          cy: best.cy + (b.cy - best.cy) * k,
          w: best.w + (b.w - best.w) * k,
          h: best.h + (b.h - best.h) * k,
          area: b.area,
        });
      } else {
        result.push({ ...b, id: nextId++ });
      }
    }
    tracked = result;
    return result;
  }

  window.Filters.blob = {
    id: 'blob',
    label: 'Blob Tracking',
    reset,
    controls: [
      { key: 'source', label: 'Phát hiện theo', type: 'select', value: 'motion',
        options: [['motion', 'Chuyển động'], ['bright', 'Vùng sáng'], ['dark', 'Vùng tối']] },
      { key: 'threshold', label: 'Ngưỡng', type: 'range', min: 5, max: 250, value: 28 },
      { key: 'maxBlobs', label: 'Số blob tối đa', type: 'range', min: 1, max: 40, value: 14 },
      { key: 'minSize', label: 'Kích thước blob tối thiểu', type: 'range', min: 2, max: 200, value: 12 },
      { key: 'boxScale', label: 'Độ lớn khung', type: 'range', min: 0.5, max: 3, step: 0.05, value: 1.2 },
      { key: 'smooth', label: 'Làm mượt', type: 'range', min: 0, max: 0.95, step: 0.05, value: 0.6 },
      { key: 'bg', label: 'Nền', type: 'select', value: 'video',
        options: [['video', 'Video gốc'], ['dim', 'Video tối'], ['gray', 'Đen trắng'], ['black', 'Đen']] },
      { key: 'square', label: 'Khung vuông', type: 'checkbox', value: true },
      { key: 'lines', label: 'Đường nối', type: 'checkbox', value: true },
      { key: 'labels', label: 'Nhãn toạ độ x,y', type: 'checkbox', value: true },
    ],

    render({ ctx, W, H, params: p, grab, drawVideo }) {
      const gw = GW, gh = Math.max(1, Math.round((GW * H) / W));
      const data = grab(gw, gh).data;
      const n = gw * gh;

      const gray = new Uint8Array(n);
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        gray[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
      }

      let mask = new Uint8Array(n);
      if (p.source === 'motion') {
        if (!prev || prev.length !== n) { prev = gray; heat = new Float32Array(n); }
        for (let i = 0; i < n; i++) {
          const d = Math.abs(gray[i] - prev[i]);
          heat[i] = Math.max(heat[i] * 0.7, d > p.threshold ? 1 : 0);
          mask[i] = heat[i] > 0.3 ? 1 : 0;
        }
        prev = gray;
      } else {
        const t = p.threshold;
        const bright = p.source === 'bright';
        for (let i = 0; i < n; i++) mask[i] = bright ? (gray[i] > t ? 1 : 0) : (gray[i] < t ? 1 : 0);
      }
      mask = dilate(dilate(mask, gw, gh), gw, gh);

      let blobs = findBlobs(mask, gw, gh, p.minSize);
      blobs.sort((a, b) => b.area - a.area);
      blobs = track(blobs.slice(0, p.maxBlobs), p.smooth);

      // --- Vẽ nền ---
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (p.bg === 'video') drawVideo(1);
      else if (p.bg === 'dim') drawVideo(0.45);
      else if (p.bg === 'gray') {
        ctx.save(); ctx.filter = 'grayscale(1) contrast(1.1)'; drawVideo(1); ctx.restore();
      }

      const sx = W / gw, sy = H / gh;
      const pts = blobs.map((b) => {
        let bw = b.w * sx * p.boxScale, bh = b.h * sy * p.boxScale;
        if (p.square) bw = bh = Math.max(14, Math.min(bw, bh) * 0.5 + Math.max(bw, bh) * 0.5);
        return { x: b.cx * sx, y: b.cy * sy, bw: Math.max(10, bw), bh: Math.max(10, bh) };
      });

      // --- Đường nối: mỗi blob nối với 2 blob gần nhất ---
      if (p.lines && pts.length > 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const seen = new Set();
        pts.forEach((a, i) => {
          const near = pts
            .map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 }))
            .filter((o) => o.j !== i)
            .sort((m, q) => m.d - q.d)
            .slice(0, 2);
          for (const { j } of near) {
            const key = i < j ? i + '-' + j : j + '-' + i;
            if (seen.has(key)) continue;
            seen.add(key);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pts[j].x, pts[j].y);
          }
        });
        ctx.stroke();
      }

      // --- Khung + nhãn ---
      const fs = Math.max(10, Math.round(W / 90));
      ctx.font = `${fs}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'left';
      for (const pt of pts) {
        const x0 = pt.x - pt.bw / 2, y0 = pt.y - pt.bh / 2;
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0, y0, pt.bw, pt.bh);

        // chấm tâm
        ctx.fillStyle = CYAN;
        ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);

        if (p.labels) {
          const text = `x:${Math.round(pt.x)} y:${Math.round(pt.y)}`;
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          const tw = ctx.measureText(text).width;
          // Giữ nhãn trong khung hình (không bị cắt ở mép trên/phải).
          const lx = Math.min(Math.max(0, x0), W - tw - 6);
          const ly = y0 - fs - 4 < 0 ? y0 + pt.bh + fs + 4 : y0;
          ctx.fillRect(lx, ly - fs - 4, tw + 6, fs + 4);
          ctx.fillStyle = CYAN;
          ctx.fillText(text, lx + 3, ly - 2);
        }
      }

      // HUD góc
      ctx.fillStyle = CYAN;
      ctx.textBaseline = 'top';
      ctx.fillText(`BLOBS ${String(pts.length).padStart(2, '0')}  ·  ${W}x${H}`, 12, 10);
    },
  };
})();
