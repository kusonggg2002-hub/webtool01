/* Filter 1: ASCII */
window.Filters = window.Filters || {};

(function () {
  const CHARSETS = {
    simple: ' .:-=+*#%@',
    dense: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
    blocks: ' ░▒▓█',
    binary: ' 01',
  };
  const MONO = { green: '#33ff66', white: '#e8e8e8', amber: '#ffb000', cyan: '#00e5ff' };

  window.Filters.ascii = {
    id: 'ascii',
    label: 'ASCII',
    controls: [
      { key: 'cell', label: 'Kích thước ô', type: 'range', min: 6, max: 32, value: 12 },
      { key: 'charset', label: 'Bộ ký tự', type: 'select', value: 'simple',
        options: [['simple', 'Đơn giản'], ['dense', 'Dày (70 ký tự)'], ['blocks', 'Khối ░▒▓█'], ['binary', 'Nhị phân 01']] },
      { key: 'color', label: 'Màu', type: 'select', value: 'color',
        options: [['color', 'Màu gốc'], ['green', 'Xanh lá (Matrix)'], ['white', 'Trắng'], ['amber', 'Hổ phách'], ['cyan', 'Cyan']] },
      { key: 'contrast', label: 'Độ tương phản', type: 'range', min: 0.5, max: 3, step: 0.05, value: 1.3 },
      { key: 'brightness', label: 'Độ sáng', type: 'range', min: -0.5, max: 0.5, step: 0.01, value: 0 },
      { key: 'invert', label: 'Đảo sáng/tối', type: 'checkbox', value: false },
    ],

    render({ ctx, W, H, params: p, grab }) {
      const cell = p.cell;
      const cols = Math.max(1, Math.floor(W / cell));
      const rows = Math.max(1, Math.floor(H / cell));
      const data = grab(cols, rows).data;
      const chars = CHARSETS[p.charset];
      const n = chars.length - 1;
      const cw = W / cols, ch = H / rows;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.font = `${Math.round(ch * 1.05)}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const useColor = p.color === 'color';
      if (!useColor) ctx.fillStyle = MONO[p.color];

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          let l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          l = (l - 0.5) * p.contrast + 0.5 + p.brightness;
          if (p.invert) l = 1 - l;
          if (l <= 0) continue;
          if (l > 1) l = 1;
          const c = chars[Math.round(l * n)];
          if (c === ' ') continue;
          if (useColor) {
            // Tăng độ rực một chút để ký tự không bị xỉn trên nền đen.
            const k = 1.25;
            ctx.fillStyle = `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
          }
          ctx.fillText(c, x * cw + cw / 2, y * ch + ch / 2);
        }
      }
    },
  };
})();
