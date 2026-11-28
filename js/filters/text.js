/* Lớp Text: chèn chữ lên ảnh, có tracking / leading / font và effect Dot, Grunge. */
window.Filters = window.Filters || {};

(function () {
  const FONTS = [
    ['"Helvetica Neue", Helvetica, Arial, sans-serif', 'Helvetica / Arial'],
    ['"Arial Black", "Helvetica Neue", sans-serif', 'Arial Black'],
    ['Impact, "Arial Narrow Bold", sans-serif', 'Impact'],
    ['"Bebas Neue", Impact, sans-serif', 'Bebas Neue'],
    ['"Archivo Black", "Arial Black", sans-serif', 'Archivo Black'],
    ['"Space Grotesk", "Helvetica Neue", sans-serif', 'Space Grotesk'],
    ['"Playfair Display", Didot, Georgia, serif', 'Playfair Display'],
    ['Georgia, "Times New Roman", serif', 'Georgia'],
    ['"Space Mono", "Courier New", monospace', 'Space Mono'],
    ['"Courier New", Courier, monospace', 'Courier New'],
  ];

  const mask = document.createElement('canvas');   // chữ trắng trên nền trong suốt
  const mctx = mask.getContext('2d');
  const fx = document.createElement('canvas');     // chữ đã tô màu + effect
  const fctx = fx.getContext('2d');
  const small = document.createElement('canvas');  // mask thu nhỏ để đọc độ phủ (dot)
  const sctx = small.getContext('2d', { willReadFrequently: true });
  const grunge = document.createElement('canvas'); // texture nhiễu cho grunge
  const gctx = grunge.getContext('2d');
  let grungeKey = '';
  let frame = 0;

  function buildGrunge(W, H, amount, seedFrame) {
    const key = `${W}x${H}:${amount}:${seedFrame}`;
    if (key === grungeKey) return;
    grungeKey = key;
    grunge.width = W; grunge.height = H;
    gctx.clearRect(0, 0, W, H);
    // mảng mòn mềm: nhiễu độ phân giải thấp phóng to
    const nw = Math.max(2, Math.round(W / 7)), nh = Math.max(2, Math.round(H / 7));
    const nc = document.createElement('canvas');
    nc.width = nw; nc.height = nh;
    const nctx = nc.getContext('2d');
    const nd = nctx.createImageData(nw, nh);
    for (let i = 0; i < nw * nh; i++) {
      nd.data[i * 4 + 3] = Math.random() > 1 - amount * 0.55 ? 120 + Math.random() * 135 : 0;
    }
    nctx.putImageData(nd, 0, 0);
    gctx.imageSmoothingEnabled = true;
    gctx.drawImage(nc, 0, 0, W, H);

    gctx.fillStyle = '#000';
    const area = W * H;
    // hạt li ti
    const specks = Math.round((area / 30) * amount * amount);
    for (let i = 0; i < specks; i++) {
      const r = Math.random() * Math.random() * 2.2 + 0.3;
      gctx.globalAlpha = 0.4 + Math.random() * 0.6;
      gctx.beginPath();
      gctx.arc(Math.random() * W, Math.random() * H, r, 0, Math.PI * 2);
      gctx.fill();
    }
    // mảng mòn lớn hơn
    const blots = Math.round((area / 2500) * amount);
    for (let i = 0; i < blots; i++) {
      const cx = Math.random() * W, cy = Math.random() * H, rad = 3 + Math.random() * 14;
      gctx.globalAlpha = 0.25 + Math.random() * 0.5;
      for (let k = 0; k < 14; k++) {
        gctx.beginPath();
        gctx.arc(cx + (Math.random() - 0.5) * rad * 2, cy + (Math.random() - 0.5) * rad, Math.random() * rad * 0.5 + 0.5, 0, Math.PI * 2);
        gctx.fill();
      }
    }
    // vết xước ngang
    const scratches = Math.round(80 * amount);
    gctx.lineWidth = 1;
    for (let i = 0; i < scratches; i++) {
      const y = Math.random() * H, x = Math.random() * W, len = 20 + Math.random() * W * 0.3;
      gctx.globalAlpha = 0.3 + Math.random() * 0.5;
      gctx.strokeStyle = '#000';
      gctx.beginPath();
      gctx.moveTo(x, y);
      gctx.lineTo(x + len, y + (Math.random() - 0.5) * 4);
      gctx.stroke();
    }
    gctx.globalAlpha = 1;
  }

  // Vẽ text nhiều dòng với tracking (px) + leading (hệ số), trả về mask.
  function drawMask(W, H, p) {
    mask.width = W; mask.height = H;
    const size = (p.size / 100) * H;
    const weight = p.bold ? '700' : '400';
    const style = p.italic ? 'italic ' : '';
    mctx.font = `${style}${weight} ${size}px ${p.font}`;
    mctx.textBaseline = 'alphabetic';
    mctx.fillStyle = '#fff';

    let text = p.text || '';
    if (p.upper) text = text.toUpperCase();
    const lines = text.split('\n');
    const track = (p.tracking / 1000) * size; // tracking kiểu Figma/Photoshop: phần nghìn em
    const lineH = size * p.leading;

    const widths = lines.map((ln) => {
      let w = 0;
      for (const ch of ln) w += mctx.measureText(ch).width + track;
      return Math.max(0, w - track);
    });
    const blockH = lineH * (lines.length - 1) + size;
    const ax = (p.x / 100) * W;
    const ay = (p.y / 100) * H;
    const top = ay - blockH / 2;

    mctx.save();
    mctx.translate(ax, ay);
    mctx.rotate((p.rotate * Math.PI) / 180);
    mctx.translate(-ax, -ay);
    lines.forEach((ln, i) => {
      let x = p.align === 'left' ? ax : p.align === 'right' ? ax - widths[i] : ax - widths[i] / 2;
      const y = top + size * 0.8 + i * lineH;
      for (const ch of ln) {
        mctx.fillText(ch, x, y);
        x += mctx.measureText(ch).width + track;
      }
    });
    mctx.restore();
  }

  window.Filters.text = {
    id: 'text',
    label: 'Text',
    controls: [
      { key: 'text', label: 'Nội dung', type: 'text', value: 'WEBCAM\nFX' },
      { key: 'font', label: 'Font', type: 'select', value: FONTS[3][0], options: FONTS },
      { key: 'size', label: 'Cỡ chữ (% chiều cao)', type: 'range', min: 2, max: 60, step: 0.5, value: 22 },
      { key: 'tracking', label: 'Tracking', type: 'range', min: -100, max: 800, step: 5, value: 40 },
      { key: 'leading', label: 'Leading', type: 'range', min: 0.6, max: 2.5, step: 0.01, value: 0.95 },
      { key: 'align', label: 'Căn lề', type: 'select', value: 'center',
        options: [['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']] },
      { key: 'x', label: 'Vị trí ngang (%)', type: 'range', min: 0, max: 100, value: 50 },
      { key: 'y', label: 'Vị trí dọc (%)', type: 'range', min: 0, max: 100, value: 50 },
      { key: 'rotate', label: 'Xoay (°)', type: 'range', min: -90, max: 90, value: 0 },
      { key: 'color', label: 'Màu chữ', type: 'color', value: '#ffffff' },
      { key: 'bold', label: 'Đậm', type: 'checkbox', value: false },
      { key: 'italic', label: 'Nghiêng', type: 'checkbox', value: false },
      { key: 'upper', label: 'IN HOA', type: 'checkbox', value: true },
      { key: 'effect', label: 'Text effect', type: 'select', value: 'none',
        options: [['none', 'Không'], ['dot', 'Dot (halftone)'], ['grunge', 'Grunge']] },
      { key: 'dot', label: 'Dot: kích thước chấm', type: 'range', min: 3, max: 24, value: 7 },
      { key: 'grunge', label: 'Grunge: độ mòn', type: 'range', min: 0.1, max: 1, step: 0.01, value: 0.55 },
      { key: 'animate', label: 'Grunge: nhiễu chuyển động', type: 'checkbox', value: false },
    ],

    render({ ctx, W, H, params: p, drawVideo }) {
      frame++;
      drawVideo(1);
      if (!p.text) return;
      drawMask(W, H, p);

      fx.width = W; fx.height = H;
      fctx.clearRect(0, 0, W, H);

      if (p.effect === 'dot') {
        // Halftone: mỗi ô lưới -> 1 chấm tròn, bán kính theo độ phủ của chữ trong ô.
        const s = p.dot;
        const cols = Math.ceil(W / s), rows = Math.ceil(H / s);
        small.width = cols; small.height = rows;
        sctx.clearRect(0, 0, cols, rows);
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(mask, 0, 0, cols, rows);
        const a = sctx.getImageData(0, 0, cols, rows).data;
        fctx.fillStyle = p.color;
        fctx.beginPath();
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const cov = a[(y * cols + x) * 4 + 3] / 255;
            if (cov < 0.04) continue;
            const r = (s / 2) * Math.sqrt(cov) * 1.1;
            const cx = x * s + s / 2, cy = y * s + s / 2;
            fctx.moveTo(cx + r, cy);
            fctx.arc(cx, cy, r, 0, Math.PI * 2);
          }
        }
        fctx.fill();
      } else {
        // Tô màu chữ
        fctx.drawImage(mask, 0, 0);
        fctx.globalCompositeOperation = 'source-in';
        fctx.fillStyle = p.color;
        fctx.fillRect(0, 0, W, H);
        fctx.globalCompositeOperation = 'source-over';

        if (p.effect === 'grunge') {
          // Rung nhẹ mép chữ: dịch 1 bản sao mờ
          fctx.globalAlpha = 0.35;
          fctx.drawImage(fx, (Math.random() - 0.5) * (p.animate ? 2 : 0), 1);
          fctx.globalAlpha = 1;
          // Ăn mòn bằng texture nhiễu
          buildGrunge(W, H, p.grunge, p.animate ? Math.floor(frame / 3) : 0);
          fctx.globalCompositeOperation = 'destination-out';
          fctx.drawImage(grunge, 0, 0);
          fctx.globalCompositeOperation = 'source-over';
        }
      }

      ctx.drawImage(fx, 0, 0);
    },
  };
})();
