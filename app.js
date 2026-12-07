// Estado do editor e referências aos elementos da página.
// Cada pixel ocupa quatro posições no frame: vermelho, verde, azul e opacidade.
const buscarElemento = s => document.querySelector(s);
const pixelTransparente = [0, 0, 0, 0];
let tags = [];
let playTag = -1;
let indiceAnimacaoEditada = -1;
let pontosDoLaco = [];
let pixelSobPonteiro = [0, 0];
let brush = null;
let arrasteDaTela = null;
let fh = null;
let salvamentoHabilitado = 0;
let pan = {
  x: 0,
  y: 0
};
let tamanhoDaGrade = 32;
let zoom = 12;
let indiceDoFrame = 0;
let ferramentaAtual = 'pencil';
let corDoPincel = [0, 0, 0, 255];
let grid = 1;
let mirror = 0;
let onion = 1;
let opacidadeDoFrameAnterior = .5;
let fps = 8;
let playing = 1;
let indiceDaPrevia = 0;
let selecao = null;
let areaDeTransferencia = null;
let drag = null;
let indiceCorEditada = 0;
let frames = [new Uint8ClampedArray(tamanhoDaGrade * tamanhoDaGrade * 4)];
const historicoDesfazer = [];
const historicoRefazer = [];
const corNoSeletor = {
  h: 0,
  s: 1,
  v: 1,
  a: 255
};
const canvasDesenho = buscarElemento('#cv');
const canvasSobreposicao = buscarElemento('#ov');
const canvasPrevia = buscarElemento('#pv');
const areaDeTrabalho = buscarElemento('#wrap');
const quadro = buscarElemento('#stage');
const canvasAuxiliar = document.createElement('canvas');
const hexParaRGB = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const corParaHex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
const corParaCSS = c => `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;
const paleta = ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'].map(h => [...hexParaRGB(h), 255]);
const pixelsDoFrameAtual = () => frames[indiceDoFrame];
const zoomMaximo = () => Math.min(64, Math.floor(4096 / tamanhoDaGrade));
function hsv2rgb(h, s, v) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}
function rgb2hsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const m = Math.max(r, g, b);
  const d = m - Math.min(r, g, b);
  let h = 0;
  if (d) h = m == r ? ((g - b) / d + 6) % 6 : m == g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, m ? d / m : 0, m];
}


/* ---------- histórico ---------- */
const capturarEstado = () => ({
  N: tamanhoDaGrade,
  cur: indiceDoFrame,
  fr: frames.map(f => f.slice()),
  tg: tags.map(g => ({
    ...g
  }))
});
function registrarNoHistorico() {
  historicoDesfazer.push(capturarEstado());
  if (historicoDesfazer.length > 50) historicoDesfazer.shift();
  historicoRefazer.length = 0;
}
function restaurarEstado(s) {
  tamanhoDaGrade = s.N;
  indiceDoFrame = s.cur;
  frames = s.fr.map(f => f.slice());
  tags = s.tg.map(g => ({
    ...g
  }));
  if (playTag >= tags.length) playTag = -1;
  renderTags();
  selecao = null;
  buscarElemento('#size').value = tamanhoDaGrade;
  resize(0);
}
function desfazer() {
  if (historicoDesfazer.length) {
    historicoRefazer.push(capturarEstado());
    restaurarEstado(historicoDesfazer.pop());
  }
}
function refazer() {
  if (historicoRefazer.length) {
    historicoDesfazer.push(capturarEstado());
    restaurarEstado(historicoRefazer.pop());
  }
}


/* ---------- renderização ---------- */
function render() {
  const c = canvasDesenho.getContext('2d');
  const o = canvasAuxiliar.getContext('2d');
  c.clearRect(0, 0, tamanhoDaGrade, tamanhoDaGrade);
  if (onion && indiceDoFrame > 0) {
    o.putImageData(new ImageData(frames[indiceDoFrame - 1], tamanhoDaGrade, tamanhoDaGrade), 0, 0);
    c.globalAlpha = opacidadeDoFrameAnterior;
    c.drawImage(canvasAuxiliar, 0, 0);
    c.globalAlpha = 1;
  }
  o.putImageData(new ImageData(pixelsDoFrameAtual(), tamanhoDaGrade, tamanhoDaGrade), 0, 0);
  c.drawImage(canvasAuxiliar, 0, 0);
}
function desenharMiniatura(c, f) {
  const o = canvasAuxiliar.getContext('2d');
  const x = c.getContext('2d');
  o.putImageData(new ImageData(f, tamanhoDaGrade, tamanhoDaGrade), 0, 0);
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, c.width, c.height);
  x.drawImage(canvasAuxiliar, 0, 0, c.width, c.height);
}
function desenharSobreposicao() {
  const c = canvasSobreposicao.getContext('2d');
  const z = zoom;
  c.clearRect(0, 0, canvasSobreposicao.width, canvasSobreposicao.height);
  if (grid && z >= 4) {
    c.strokeStyle = 'rgba(74,47,94,.22)';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= tamanhoDaGrade; i++) {
      c.moveTo(i * z + .5, 0);
      c.lineTo(i * z + .5, tamanhoDaGrade * z);
      c.moveTo(0, i * z + .5);
      c.lineTo(tamanhoDaGrade * z, i * z + .5);
    }
    c.stroke();
  }
  if (selecao) {
    c.lineWidth = 2;
    c.setLineDash([6, 4]);
    c.strokeStyle = '#fff';
    c.strokeRect(selecao.x * z + 1, selecao.y * z + 1, selecao.w * z - 2, selecao.h * z - 2);
    c.strokeStyle = '#000';
    c.lineDashOffset = 5;
    c.strokeRect(selecao.x * z + 1, selecao.y * z + 1, selecao.w * z - 2, selecao.h * z - 2);
    c.setLineDash([]);
    c.lineDashOffset = 0;
  }
  if (pontosDoLaco.length) {
    c.lineWidth = 2;
    c.strokeStyle = '#e0568f';
    c.beginPath();
    pontosDoLaco.forEach((p, i) => c[i ? 'lineTo' : 'moveTo']((p[0] + .5) * z, (p[1] + .5) * z));
    c.lineTo((pixelSobPonteiro[0] + .5) * z, (pixelSobPonteiro[1] + .5) * z);
    c.stroke();
    pontosDoLaco.forEach(p => {
      c.fillStyle = '#fff';
      c.strokeStyle = '#4a2f5e';
      c.fillRect(p[0] * z + z / 2 - 4, p[1] * z + z / 2 - 4, 8, 8);
      c.strokeRect(p[0] * z + z / 2 - 4, p[1] * z + z / 2 - 4, 8, 8);
    });
  }
  placeBar();
}
function setZoom(z) {
  zoom = Math.max(1, Math.min(zoomMaximo(), z));
  quadro.style.width = quadro.style.height = tamanhoDaGrade * zoom + 'px';
  canvasSobreposicao.width = canvasSobreposicao.height = tamanhoDaGrade * zoom;
  desenharSobreposicao();
  render();
}
function resize(fit) {
  canvasDesenho.width = canvasDesenho.height = canvasAuxiliar.width = canvasAuxiliar.height = tamanhoDaGrade;
  if (fit) zoom = Math.floor((Math.min(areaDeTrabalho.clientWidth, areaDeTrabalho.clientHeight) - 48) / tamanhoDaGrade);
  setZoom(zoom);
  atualizarLinhaDoTempo();
}
function atualizarLinhaDoTempo() {
  const t = buscarElemento('#tl');
  t.innerHTML = '';
  frames.forEach((f, i) => {
    const d = document.createElement('div');
    const c = document.createElement('canvas');
    d.className = 'fr' + (i == indiceDoFrame ? ' on' : '');
    const tj = tags.findIndex(g => i >= g.from && i <= g.to);
    if (tj >= 0) {
      d.style.borderBottomColor = tcol(tj);
      d.title = tags[tj].name;
    }
    c.width = c.height = 48;
    d.append(c, i + 1);
    d.onclick = () => {
      indiceDoFrame = i;
      selecao = null;
      render();
      desenharSobreposicao();
      atualizarLinhaDoTempo();
    };
    t.append(d);
    desenharMiniatura(c, f);
  });
  agendarSalvamento();
}


/* ---------- primitivas ---------- */
function pintarPixel(x, y, c) {
  if (x < 0 || y < 0 || x >= tamanhoDaGrade || y >= tamanhoDaGrade || ferramentaAtual == 'dither' && x + y & 1) return;
  pixelsDoFrameAtual().set(c, (y * tamanhoDaGrade + x) * 4);
}
function pintarComEspelho(x, y, c) {
  pintarPixel(x, y, c);
  if (mirror) pintarPixel(tamanhoDaGrade - 1 - x, y, c);
}
function line(x0, y0, x1, y1, p) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    p(x0, y0);
    if (x0 == x1 && y0 == y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}
const ICON = {
  line: '<path d="M3 21L21 3"/>',
  rect: '<rect x="4" y="5" width="16" height="14"/>',
  circle: '<ellipse cx="12" cy="12" rx="9" ry="8"/>',
  tri: '<path d="M12 4L21 20H3Z"/>',
  pyr: '<path d="M12 3L3 19H15L21 14ZM12 3L15 19"/>',
  cube: '<path d="M3 9H15V21H3ZM3 9L9 3H21L15 9M21 3V15L15 21"/>',
  heart: '<path d="M12 20L4 12C2 9 3 5 7 5C9.5 5 11 6.5 12 8C13 6.5 14.5 5 17 5C21 5 22 9 20 12Z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z"/>'
};
const SHAPES = [['line', 'LINHA'], ['rect', 'RETÂNGULO'], ['circle', 'CÍRCULO'], ['tri', 'TRIÂNGULO'], ['pyr', 'PIRÂMIDE'], ['cube', 'CUBO'], ['heart', 'CORAÇÃO'], ['moon', 'LUA']];
const svg = k => `<svg class="i" viewBox="0 0 24 24">${ICON[k]}</svg>`;
let shp = 'rect';
let filled = 0;
const sombrearCor = (c, k) => c.map((v, i) => i > 2 ? v : Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
function poly(P, c, fill) {
  const p = (x, y) => pintarComEspelho(x, y, c);
  if (fill) {
    const ys = P.map(q => q[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      let lo = 1e9;
      let hi = -1e9;
      for (let i = 0; i < P.length; i++) {
        const [x0, y0] = P[i];
        const [x1, y1] = P[(i + 1) % P.length];
        if (y0 == y1) {
          if (y0 == y) {
            lo = Math.min(lo, x0, x1);
            hi = Math.max(hi, x0, x1);
          }
          continue;
        }
        if (y < Math.min(y0, y1) || y > Math.max(y0, y1)) continue;
        const x = x0 + (x1 - x0) * (y - y0) / (y1 - y0);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      for (let x = Math.round(lo); x <= Math.round(hi); x++) p(x, y);
    }
  } else P.forEach((q, i) => {
    const r = P[(i + 1) % P.length];
    line(q[0], q[1], r[0], r[1], p);
  });
}
function shape(x0, y0, x1, y1, sq) {
  if (sq) {
    const d = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    x1 = x0 + (x1 < x0 ? -d : d);
    y1 = y0 + (y1 < y0 ? -d : d);
  }
  const a = Math.min(x0, x1);
  const b = Math.min(y0, y1);
  const c = Math.max(x0, x1);
  const d = Math.max(y0, y1);
  const w = c - a;
  const h = d - b;
  const f = filled;
  const C = corDoPincel;
  const p = (x, y) => pintarComEspelho(x, y, C);
  if (shp == 'line') line(x0, y0, x1, y1, p);else if (shp == 'rect') poly([[a, b], [c, b], [c, d], [a, d]], C, f);else if (shp == 'circle' || shp == 'heart' || shp == 'moon') {
    const cx = (a + c) / 2;
    const cy = (b + d) / 2;
    const rx = w / 2 + .5;
    const ry = h / 2 + .5;
    const In = shp == 'heart' ? (x, y) => {
      const u = (x - cx) / rx * 1.15;
      const v = 1.25 - (y - b + .5) / (h + 1) * 2.25;
      return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0;
    } : shp == 'moon' ? (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && ((x - cx - .4 * rx) / (.85 * rx)) ** 2 + ((y - cy) / (.85 * ry)) ** 2 > 1 : (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (In(x, y) && (f || !(In(x - 1, y) && In(x + 1, y) && In(x, y - 1) && In(x, y + 1)))) p(x, y);
  } else if (shp == 'tri') poly([[Math.round((a + c) / 2), b], [c, d], [a, d]], C, f);else {
    const k = Math.max(1, Math.round(Math.min(w, h) * .3));
    const R = sombrearCor(C, -.3);
    const T = sombrearCor(C, .3);
    if (shp == 'pyr') {
      const A = [Math.round((a + c) / 2), b];
      const FL = [a, d];
      const FR = [c - k, d];
      const BR = [c, d - k];
      poly([A, FL, FR], C, f);
      poly([A, FR, BR], f ? R : C, f);
    } else {
      poly([[a, b + k], [a + k, b], [c, b], [c - k, b + k]], f ? T : C, f);
      poly([[a, b + k], [c - k, b + k], [c - k, d], [a, d]], C, f);
      poly([[c - k, b + k], [c, b], [c, d - k], [c - k, d]], f ? R : C, f);
    }
  }
}
const stroke = (a, b, c, d) => line(a, b, c, d, (x, y) => pintarComEspelho(x, y, ferramentaAtual == 'eraser' ? pixelTransparente : corDoPincel));
function encontrarRegiaoDaCor(x, y) {
  const f = pixelsDoFrameAtual();
  const m = new Uint8Array(tamanhoDaGrade * tamanhoDaGrade);
  const k = (y * tamanhoDaGrade + x) * 4;
  const st = [x, y];
  while (st.length) {
    const yy = st.pop();
    const xx = st.pop();
    if (xx < 0 || yy < 0 || xx >= tamanhoDaGrade || yy >= tamanhoDaGrade || m[yy * tamanhoDaGrade + xx]) continue;
    const i = (yy * tamanhoDaGrade + xx) * 4;
    if (f[i] != f[k] || f[i + 1] != f[k + 1] || f[i + 2] != f[k + 2] || f[i + 3] != f[k + 3]) continue;
    m[yy * tamanhoDaGrade + xx] = 1;
    st.push(xx + 1, yy, xx - 1, yy, xx, yy + 1, xx, yy - 1);
  }
  return m;
}


/* ---------- seleção ---------- */
function grab(clr) {
  const f = pixelsDoFrameAtual();
  const b = new Uint8ClampedArray(selecao.w * selecao.h * 4);
  for (let j = 0; j < selecao.h; j++) for (let i = 0; i < selecao.w; i++) {
    const X = selecao.x + i;
    const Y = selecao.y + j;
    const k = (Y * tamanhoDaGrade + X) * 4;
    if (X >= 0 && Y >= 0 && X < tamanhoDaGrade && Y < tamanhoDaGrade && (!selecao.mask || selecao.mask[j * selecao.w + i])) {
      b.set(f.subarray(k, k + 4), (j * selecao.w + i) * 4);
      if (clr) f.fill(0, k, k + 4);
    }
  }
  return b;
}
function lift() {
  selecao.buf = grab(1);
  selecao.base = pixelsDoFrameAtual().slice();
}
function stamp() {
  const f = pixelsDoFrameAtual();
  f.set(selecao.base);
  for (let j = 0; j < selecao.h; j++) for (let i = 0; i < selecao.w; i++) {
    const X = selecao.x + i;
    const Y = selecao.y + j;
    const s = (j * selecao.w + i) * 4;
    if (X >= 0 && Y >= 0 && X < tamanhoDaGrade && Y < tamanhoDaGrade && selecao.buf[s + 3]) f.set(selecao.buf.subarray(s, s + 4), (Y * tamanhoDaGrade + X) * 4);
  }
}
function selDown(x, y) {
  if (selecao && x >= selecao.x && y >= selecao.y && x < selecao.x + selecao.w && y < selecao.y + selecao.h) {
    registrarNoHistorico();
    if (!selecao.buf) lift();
    drag = {
      mv: 1,
      ox: x - selecao.x,
      oy: y - selecao.y
    };
    return;
  }
  selecao = null;
  if (ferramentaAtual == 'lasso') {
    if (pontosDoLaco.length > 2 && Math.hypot(x - pontosDoLaco[0][0], y - pontosDoLaco[0][1]) <= 1.5) closeLasso();else pontosDoLaco.push([x, y]);
    desenharSobreposicao();
    return;
  }
  if (ferramentaAtual == 'wand') {
    const m = encontrarRegiaoDaCor(x, y);
    let a = tamanhoDaGrade;
    let b = tamanhoDaGrade;
    let c = -1;
    let d = -1;
    for (let i = 0; i < m.length; i++) if (m[i]) {
      const X = i % tamanhoDaGrade;
      const Y = i / tamanhoDaGrade | 0;
      a = Math.min(a, X);
      c = Math.max(c, X);
      b = Math.min(b, Y);
      d = Math.max(d, Y);
    }
    const w = c - a + 1;
    const h = d - b + 1;
    const mask = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) mask[j * w + i] = m[(b + j) * tamanhoDaGrade + a + i];
    selecao = {
      x: a,
      y: b,
      w,
      h,
      mask
    };
  } else {
    drag = {
      rc: 1,
      sx: x,
      sy: y
    };
    selecao = {
      x,
      y,
      w: 1,
      h: 1
    };
  }
  desenharSobreposicao();
}


/* ---------- ponteiro ---------- */
const pixelDoEvento = e => {
  const r = canvasSobreposicao.getBoundingClientRect();
  const s = r.width / tamanhoDaGrade;
  return [Math.floor((e.clientX - r.left) / s), Math.floor((e.clientY - r.top) / s)];
};
canvasSobreposicao.onpointerdown = e => {
  if (e.button || !e.isPrimary) return;
  canvasSobreposicao.setPointerCapture(e.pointerId);
  const [x, y] = pixelDoEvento(e);
  const T = ferramentaAtual;
  const f = pixelsDoFrameAtual();
  if (T == 'pick') {
    corDoPincel = [...f.subarray((y * tamanhoDaGrade + x) * 4, (y * tamanhoDaGrade + x) * 4 + 4)];
    atualizarPaleta();
    return;
  }
  if (T == 'select' || T == 'wand' || T == 'move' || T == 'lasso') return selDown(x, y);
  if (T == 'stamp') return stampAt(x, y, 1);
  registrarNoHistorico();
  if (T == 'fill') {
    [[x, y], ...(mirror ? [[tamanhoDaGrade - 1 - x, y]] : [])].forEach(([a, b]) => {
      const m = encontrarRegiaoDaCor(a, b);
      for (let i = 0; i < m.length; i++) if (m[i]) f.set(corDoPincel, i * 4);
    });
    render();
    atualizarLinhaDoTempo();
    return;
  }
  if (T == 'replace') {
    const k = (y * tamanhoDaGrade + x) * 4;
    const t = f.slice(k, k + 4);
    for (let i = 0; i < f.length; i += 4) if (f[i] == t[0] && f[i + 1] == t[1] && f[i + 2] == t[2] && f[i + 3] == t[3]) f.set(corDoPincel, i);
    render();
    atualizarLinhaDoTempo();
    return;
  }
  drag = {
    sx: x,
    sy: y,
    lx: x,
    ly: y,
    base: f.slice()
  };
  if (T == 'pencil' || T == 'eraser' || T == 'dither') stroke(x, y, x, y);else if (T == 'shape') shape(x, y, x, y, e.shiftKey);
  render();
};
canvasSobreposicao.onpointermove = e => {
  if (!e.isPrimary) return;
  const [x, y] = pixelDoEvento(e);
  buscarElemento('#st').textContent = x + ',' + y;
  pixelSobPonteiro = [x, y];
  if (ferramentaAtual == 'lasso' && pontosDoLaco.length) desenharSobreposicao();
  if (!drag) return;
  const f = pixelsDoFrameAtual();
  const T = ferramentaAtual;
  if (drag.mv) {
    selecao.x = x - drag.ox;
    selecao.y = y - drag.oy;
    stamp();
    desenharSobreposicao();
  } else if (drag.rc) {
    const X = Math.max(0, Math.min(tamanhoDaGrade - 1, x));
    const Y = Math.max(0, Math.min(tamanhoDaGrade - 1, y));
    selecao = {
      x: Math.min(drag.sx, X),
      y: Math.min(drag.sy, Y),
      w: Math.abs(X - drag.sx) + 1,
      h: Math.abs(Y - drag.sy) + 1
    };
    desenharSobreposicao();
  } else if (drag.st) stampAt(x, y, 0);else if (T == 'pencil' || T == 'eraser' || T == 'dither') stroke(drag.lx, drag.ly, x, y);else {
    f.set(drag.base);
    shape(drag.sx, drag.sy, x, y, e.shiftKey);
  }
  drag.lx = x;
  drag.ly = y;
  render();
};
canvasSobreposicao.onpointerup = canvasSobreposicao.onpointercancel = e => {
  if (!e.isPrimary) return;
  if (drag) {
    drag = null;
    atualizarLinhaDoTempo();
    desenharSobreposicao();
  }
};
canvasSobreposicao.oncontextmenu = e => e.preventDefault();


/* ---------- navegação da tela: trava, mouse e toque ---------- */
let viewLocked = false;
const lockButton = buscarElemento('#lockView');
lockButton.onclick = () => {
  viewLocked = !viewLocked;
  endPan();
  updateTouchControls(false);
  lockButton.setAttribute('aria-pressed', String(viewLocked));
  lockButton.classList.toggle('on', viewLocked);
  lockButton.textContent = viewLocked ? 'Desafixar tela' : 'Fixar tela';
};
const applyPan = () => {
  quadro.style.translate = pan.x + 'px ' + pan.y + 'px';
  placeBar();
};
areaDeTrabalho.addEventListener('wheel', e => {
  e.preventDefault();
  if (viewLocked) return;
  const r = quadro.getBoundingClientRect();
  const u = (e.clientX - r.left) / zoom;
  const v = (e.clientY - r.top) / zoom;
  setZoom(zoom + Math.sign(-e.deltaY) * Math.max(1, Math.round(zoom / 6)));
  const q = quadro.getBoundingClientRect();
  pan.x += e.clientX - (q.left + u * zoom);
  pan.y += e.clientY - (q.top + v * zoom);
  applyPan();
}, {
  passive: false
});
areaDeTrabalho.addEventListener('pointerdown', e => {
  if (e.button == 1 || e.button == 2) {
    e.preventDefault();
    if (viewLocked) return;
    arrasteDaTela = {
      x: e.clientX,
      y: e.clientY,
      ox: pan.x,
      oy: pan.y
    };
    areaDeTrabalho.setPointerCapture(e.pointerId);
    areaDeTrabalho.classList.add('pan');
  }
});
areaDeTrabalho.addEventListener('pointermove', e => {
  if (arrasteDaTela) {
    pan.x = arrasteDaTela.ox + e.clientX - arrasteDaTela.x;
    pan.y = arrasteDaTela.oy + e.clientY - arrasteDaTela.y;
    applyPan();
  }
});
const endPan = () => {
  arrasteDaTela = null;
  areaDeTrabalho.classList.remove('pan');
};
areaDeTrabalho.addEventListener('pointerup', endPan);
areaDeTrabalho.addEventListener('pointercancel', endPan);
// Navegação explícita para mover a tela sem iniciar um traço.
let touchNavigation = false;
let movingPointer = null;
const moveButton = buscarElemento('#touchPan');
function updateTouchControls(active) {
  touchNavigation = active && !viewLocked;
  movingPointer = null;
  moveButton.setAttribute('aria-pressed', String(touchNavigation));
  moveButton.classList.toggle('on', touchNavigation);
  for (const id of ['#touchPan', '#zoomOut', '#zoomIn', '#fitView']) {
    buscarElemento(id).disabled = viewLocked;
  }
}
moveButton.onclick = () => updateTouchControls(!touchNavigation);
buscarElemento('#tools').addEventListener('click', () => updateTouchControls(false));
areaDeTrabalho.addEventListener('pointerdown', e => {
  if (!touchNavigation || e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  if (!e.isPrimary || movingPointer !== null) return;
  areaDeTrabalho.setPointerCapture(e.pointerId);
  movingPointer = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    originX: pan.x,
    originY: pan.y
  };
}, true);
areaDeTrabalho.addEventListener('pointermove', e => {
  if (movingPointer?.id !== e.pointerId) return;
  pan.x = movingPointer.originX + e.clientX - movingPointer.x;
  pan.y = movingPointer.originY + e.clientY - movingPointer.y;
  applyPan();
});
function finishTouchPan(e) {
  if (movingPointer?.id === e.pointerId) movingPointer = null;
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  areaDeTrabalho.addEventListener(type, finishTouchPan);
}
buscarElemento('#zoomOut').onclick = () => setZoom(zoom - Math.max(1, Math.round(zoom / 4)));
buscarElemento('#zoomIn').onclick = () => setZoom(zoom + Math.max(1, Math.round(zoom / 4)));
function fitTouchView() {
  pan = {
    x: 0,
    y: 0
  };
  areaDeTrabalho.scrollTo(0, 0);
  setZoom(Math.floor((Math.min(areaDeTrabalho.clientWidth, areaDeTrabalho.clientHeight) - 48) / tamanhoDaGrade));
  applyPan();
}
buscarElemento('#fitView').onclick = fitTouchView;
buscarElemento('#editColor').onclick = () => abrirSeletorDeCor(Math.max(0, paleta.findIndex(c => c.join() === corDoPincel.join())));
areaDeTrabalho.addEventListener('contextmenu', e => e.preventDefault());
areaDeTrabalho.addEventListener('mousedown', e => {
  if (e.button == 1) e.preventDefault();
});
areaDeTrabalho.onscroll = () => placeBar();
canvasSobreposicao.ondblclick = () => {
  if (ferramentaAtual == 'lasso' && pontosDoLaco.length > 2) {
    closeLasso();
    desenharSobreposicao();
  }
};


/* ---------- ferramentas ---------- */
const TOOLS = [['pencil', 'LÁPIS', 'Lápis (traço contínuo)'], ['eraser', 'BORRACHA', 'Borracha'], ['fill', 'BALDE', 'Flood Fill'], ['replace', 'TROCAR', 'Substituir cor global no frame'], ['pick', 'PIPETA', 'Conta-gotas'], ['dither', 'DITHER', 'Dithering xadrez'], ['shape', 'FORMAS', 'Formas geométricas: linha, retângulo, círculo, triângulo, pirâmide e cubo'], ['select', 'SELEÇÃO', 'Seleção retangular: arraste para mover'], ['wand', 'VARINHA', 'Varinha mágica'], ['lasso', 'LAÇO', 'Seleção por pontos: clique para contornar. Duplo clique, Enter ou clicar no 1º ponto fecha. Esc cancela'], ['move', 'MOVER', 'Escolha a área (arraste) e depois arraste dentro dela para mover só aquilo. Ctrl+A seleciona tudo'], ['stamp', 'CARIMBO', 'Pincel carimbo: selecione algo, clique em CARIMBO e pinte repetindo']];
function setTool(t) {
  if (t == 'stamp' && selecao) brush = copiarSelecao();
  ferramentaAtual = t;
  if (t != 'lasso') pontosDoLaco = [];
  if (!['select', 'wand', 'move', 'lasso'].includes(t) && selecao) selecao = null;
  desenharSobreposicao();
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t == t));
}
TOOLS.forEach(([t, l, h]) => {
  const b = document.createElement('button');
  b.textContent = l;
  b.title = h;
  b.dataset.t = t;
  b.onclick = () => {
    const was = ferramentaAtual == t;
    setTool(t);
    if (t == 'shape') showPop(was ? pop.hidden : true, b);
  };
  buscarElemento('#tools').append(b);
});


/* ---------- menu de formas ---------- */
const pop = document.createElement('div');
pop.id = 'shp';
pop.hidden = true;
pop.innerHTML = '<b>FORMAS</b>';
SHAPES.forEach(([k, l]) => {
  const b = document.createElement('button');
  b.dataset.k = k;
  b.innerHTML = svg(k) + l;
  b.onclick = () => {
    shp = k;
    pop.hidden = true;
    shBtn();
  };
  pop.append(b);
});
const fb = document.createElement('button');
const hint = document.createElement('small');
fb.textContent = 'PREENCHER';
fb.onclick = () => {
  filled = !filled;
  fb.classList.toggle('on', !!filled);
};
hint.textContent = 'SHIFT = proporção 1:1. Cubo e pirâmide têm sombreamento 3D ao preencher.';
pop.append(fb, hint);
document.body.append(pop);
function shBtn() {
  buscarElemento('[data-t=shape]').innerHTML = svg(shp) + 'FORMAS';
  pop.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x.dataset.k == shp));
}
function showPop(open, b, p = pop) {
  p.hidden = !open;
  if (open) {
    const r = b.getBoundingClientRect();
    p.style.left = r.right + 10 + 'px';
    p.style.top = Math.max(8, Math.min(r.top, innerHeight - p.offsetHeight - 10)) + 'px';
  }
}
addEventListener('pointerdown', e => {
  if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-t=shape]')) pop.hidden = true;
});
shBtn();


/* ---------- cabeçalho ---------- */
const vincularBotaoAlternavel = (id, fn) => {
  const b = buscarElemento(id);
  b.onclick = () => {
    b.classList.toggle('on');
    fn(b.classList.contains('on'));
  };
};
vincularBotaoAlternavel('#bGrid', v => {
  grid = v;
  desenharSobreposicao();
});
vincularBotaoAlternavel('#bMir', v => mirror = v);
vincularBotaoAlternavel('#bOn', v => {
  onion = v;
  render();
});
buscarElemento('#oa').oninput = e => {
  opacidadeDoFrameAnterior = e.target.value / 100;
  buscarElemento('#oav').textContent = e.target.value;
  render();
};
const onionOn = () => {
  onion = 1;
  buscarElemento('#bOn').classList.add('on');
};
buscarElemento('#bUd').onclick = desfazer;
buscarElemento('#bRd').onclick = refazer;
buscarElemento('#size').onchange = e => {
  registrarNoHistorico();
  const n = +e.target.value;
  const m = Math.min(tamanhoDaGrade, n);
  frames = frames.map(f => {
    const g = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < m; y++) g.set(f.subarray(y * tamanhoDaGrade * 4, (y * tamanhoDaGrade + m) * 4), y * n * 4);
    return g;
  });
  tamanhoDaGrade = n;
  selecao = null;
  resize(1);
};
function baixarArquivo(b, n) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = n;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function baixarPNG(c, n) {
  c.toBlob(b => baixarArquivo(b, n));
}
const agruparFramesPorAnimacao = () => tags.length ? tags.map(g => frames.slice(g.from, g.to + 1)) : [frames];
function montarFolhaDeSprites(rows, bg, sm) {
  const n = Math.max(...rows.map(r => r.length));
  const R = rows.length;
  const s = Math.max(1, Math.min(escalaDeExportacao(), Math.floor(16384 / (tamanhoDaGrade * n)), Math.floor(16384 / (tamanhoDaGrade * R))));
  const a = document.createElement('canvas');
  const c = document.createElement('canvas');
  a.width = tamanhoDaGrade * n;
  a.height = tamanhoDaGrade * R;
  const x = a.getContext('2d');
  rows.forEach((r, j) => r.forEach((f, i) => x.putImageData(new ImageData(f, tamanhoDaGrade, tamanhoDaGrade), i * tamanhoDaGrade, j * tamanhoDaGrade)));
  c.width = tamanhoDaGrade * n * s;
  c.height = tamanhoDaGrade * R * s;
  const y = c.getContext('2d');
  if (bg) {
    y.fillStyle = `rgb(${bg})`;
    y.fillRect(0, 0, c.width, c.height);
  }
  y.imageSmoothingEnabled = !!sm;
  y.imageSmoothingQuality = 'high';
  y.drawImage(a, 0, 0, c.width, c.height);
  return [c, s];
}
buscarElemento('#bImp').onclick = () => buscarElemento('#imp').click();
buscarElemento('#imp').onchange = e => {
  const fl = e.target.files[0];
  if (!fl) return;
  const im = new Image();
  im.onload = () => {
    registrarNoHistorico();
    const s = Math.min(tamanhoDaGrade / im.width, tamanhoDaGrade / im.height);
    const w = Math.max(1, Math.round(im.width * s));
    const h = Math.max(1, Math.round(im.height * s));
    const c = document.createElement('canvas');
    c.width = c.height = tamanhoDaGrade;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(im, tamanhoDaGrade - w >> 1, tamanhoDaGrade - h >> 1, w, h);
    frames[indiceDoFrame] = new Uint8ClampedArray(x.getImageData(0, 0, tamanhoDaGrade, tamanhoDaGrade).data);
    selecao = null;
    render();
    desenharSobreposicao();
    atualizarLinhaDoTempo();
  };
  im.src = URL.createObjectURL(fl);
  e.target.value = '';
};


/* ---------- frames e preview ---------- */
const editarFrames = fn => () => {
  registrarNoHistorico();
  selecao = null;
  fn();
  indiceDoFrame = Math.min(indiceDoFrame, frames.length - 1);
  render();
  desenharSobreposicao();
  atualizarLinhaDoTempo();
  renderTags();
};
buscarElemento('#fNew').onclick = editarFrames(() => {
  frames.splice(indiceDoFrame + 1, 0, new Uint8ClampedArray(tamanhoDaGrade * tamanhoDaGrade * 4));
  indiceDoFrame++;
  tagIns(indiceDoFrame);
  onionOn();
});
buscarElemento('#fDup').onclick = editarFrames(() => {
  frames.splice(indiceDoFrame + 1, 0, pixelsDoFrameAtual().slice());
  indiceDoFrame++;
  tagIns(indiceDoFrame);
  onionOn();
});
buscarElemento('#fDel').onclick = () => {
  if (frames.length > 1) editarFrames(() => {
    tagDel(indiceDoFrame);
    frames.splice(indiceDoFrame, 1);
  })();
};
buscarElemento('#fps').oninput = e => {
  fps = +e.target.value;
  buscarElemento('#fv').textContent = fps;
  agendarSalvamento();
};
buscarElemento('#bPlay').onclick = e => {
  playing = !playing;
  e.target.classList.toggle('on', !!playing);
  e.target.textContent = playing ? 'PAUSAR' : 'PLAY';
};
(function tick() {
  if (playing) {
    const g = tags[playTag];
    const a = g ? g.from : 0;
    const b = g ? g.to : frames.length - 1;
    indiceDaPrevia = indiceDaPrevia < a || indiceDaPrevia >= b ? a : indiceDaPrevia + 1;
  } else indiceDaPrevia = indiceDoFrame;
  desenharMiniatura(canvasPrevia, frames[indiceDaPrevia] || pixelsDoFrameAtual());
  setTimeout(tick, 1000 / fps);
})();


/* ---------- animações (tags), GIF e exportação ---------- */
const tcol = i => `hsl(${i * 67 % 360},70%,60%)`;
const tagIns = p => tags.forEach(g => {
  if (g.from >= p) g.from++;
  if (g.to >= p - 1) g.to++;
});
const tagDel = p => {
  tags = tags.filter(g => {
    if (g.from > p) g.from--;
    if (g.to >= p) g.to--;
    return g.to >= g.from;
  });
  if (playTag >= tags.length) playTag = -1;
};
function renderTags() {
  const t = buscarElemento('#tagbar');
  t.innerHTML = '';
  tags.forEach((g, i) => {
    const b = document.createElement('button');
    b.textContent = `${g.name} ${g.from + 1}-${g.to + 1}`;
    b.title = 'Clique: tocar só esta animação. Duplo clique: editar';
    b.style.borderBottomColor = tcol(i);
    b.classList.toggle('on', i == playTag);
    b.onclick = () => {
      playTag = playTag == i ? -1 : i;
      if (playTag >= 0) {
        indiceDoFrame = g.from;
        selecao = null;
        render();
        desenharSobreposicao();
        atualizarLinhaDoTempo();
      }
      renderTags();
    };
    b.ondblclick = () => openTag(i);
    t.append(b);
  });
}
function openTag(i) {
  indiceAnimacaoEditada = i;
  const g = i < 0 ? {
    name: 'ANIM ' + (tags.length + 1),
    from: indiceDoFrame,
    to: indiceDoFrame
  } : tags[i];
  buscarElemento('#tn').value = g.name;
  buscarElemento('#tf').value = g.from + 1;
  buscarElemento('#tt').value = g.to + 1;
  buscarElemento('#tDel').hidden = i < 0;
  buscarElemento('#tm').hidden = false;
}
buscarElemento('#aNew').onclick = () => openTag(-1);
buscarElemento('#tOk').onclick = () => {
  const cl = v => Math.max(1, Math.min(frames.length, +v || 1));
  let a = cl(buscarElemento('#tf').value);
  let b = cl(buscarElemento('#tt').value);
  if (b < a) [a, b] = [b, a];
  registrarNoHistorico();
  const g = {
    name: buscarElemento('#tn').value.trim() || 'ANIM',
    from: a - 1,
    to: b - 1
  };
  if (indiceAnimacaoEditada < 0) tags.push(g);else tags[indiceAnimacaoEditada] = g;
  buscarElemento('#tm').hidden = true;
  renderTags();
  atualizarLinhaDoTempo();
};
buscarElemento('#tDel').onclick = () => {
  registrarNoHistorico();
  tags.splice(indiceAnimacaoEditada, 1);
  if (playTag >= tags.length) playTag = -1;
  buscarElemento('#tm').hidden = true;
  renderTags();
  atualizarLinhaDoTempo();
};
buscarElemento('#tm').onclick = e => {
  if (e.target.id == 'tm') e.target.hidden = true;
};
function lzw(px) {
  const o = [8];
  let blk = [];
  let buf = 0;
  let nb = 0;
  let size = 9;
  let next = 258;
  let dict = new Map();
  const by = b => {
    blk.push(b);
    if (blk.length == 255) {
      o.push(255);
      for (const q of blk) o.push(q);
      blk = [];
    }
  };
  const em = (c, n) => {
    buf |= c << nb;
    nb += n;
    while (nb >= 8) {
      by(buf & 255);
      buf >>= 8;
      nb -= 8;
    }
  };
  em(256, size);
  let p = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = px[i];
    const key = p << 8 | k;
    const v = dict.get(key);
    if (v !== undefined) p = v;else {
      em(p, size);
      if (next == 4096) {
        em(256, size);
        dict = new Map();
        size = 9;
        next = 258;
      } else {
        if (next >= 1 << size) size++;
        dict.set(key, next++);
      }
      p = k;
    }
  }
  em(p, size);
  em(257, size);
  if (nb) by(buf & 255);
  if (blk.length) {
    o.push(blk.length);
    for (const q of blk) o.push(q);
  }
  o.push(0);
  return o;
}
function gif(list, s, bg) {
  if (bg) list = list.map(f => {
    const g = f.slice();
    for (let i = 0; i < g.length; i += 4) {
      const a = g[i + 3] / 255;
      for (let k = 0; k < 3; k++) g[i + k] = Math.round(g[i + k] * a + bg[k] * (1 - a));
      g[i + 3] = 255;
    }
    return g;
  });
  const set = new Map();
  let over = false;
  for (const f of list) {
    for (let i = 0; i < f.length; i += 4) if (f[i + 3] >= 128) {
      const k = f[i] << 16 | f[i + 1] << 8 | f[i + 2];
      if (!set.has(k)) {
        if (set.size >= 255) {
          over = true;
          break;
        }
        set.set(k, set.size + 1);
      }
    }
    if (over) break;
  }
  const pal = new Uint8Array(768);
  let map;
  if (!over) {
    set.forEach((i, k) => {
      pal[i * 3] = k >> 16;
      pal[i * 3 + 1] = k >> 8 & 255;
      pal[i * 3 + 2] = k & 255;
    });
    map = (r, g, b) => set.get(r << 16 | g << 8 | b);
  } else {
    for (let i = 0; i < 216; i++) {
      pal[i * 3 + 3] = (i / 36 | 0) * 51;
      pal[i * 3 + 4] = (i / 6 | 0) % 6 * 51;
      pal[i * 3 + 5] = i % 6 * 51;
    }
    map = (r, g, b) => 1 + Math.round(r / 51) * 36 + Math.round(g / 51) * 6 + Math.round(b / 51);
  }
  const W = tamanhoDaGrade * s;
  const o = [...'GIF89a'].map(c => c.charCodeAt(0));
  const w16 = v => o.push(v & 255, v >> 8);
  const d = Math.max(2, Math.round(100 / fps));
  w16(W);
  w16(W);
  o.push(0xF7, 0, 0);
  for (const b of pal) o.push(b);
  o.push(0x21, 0xFF, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const f of list) {
    const sm = new Uint8Array(tamanhoDaGrade * tamanhoDaGrade);
    const px = new Uint8Array(W * W);
    for (let i = 0; i < tamanhoDaGrade * tamanhoDaGrade; i++) sm[i] = f[i * 4 + 3] >= 128 ? map(f[i * 4], f[i * 4 + 1], f[i * 4 + 2]) : 0;
    for (let y = 0; y < W; y++) {
      const r = (y / s | 0) * tamanhoDaGrade;
      for (let x = 0; x < W; x++) px[y * W + x] = sm[r + (x / s | 0)];
    }
    o.push(0x21, 0xF9, 4, 9, d & 255, d >> 8, 0, 0, 0x2C, 0, 0, 0, 0);
    w16(W);
    w16(W);
    o.push(0);
    for (const b of lzw(px)) o.push(b);
  }
  o.push(0x3B);
  return new Blob([new Uint8Array(o)], {
    type: 'image/gif'
  });
}
const escalaDeExportacao = () => {
  const v = buscarElemento('#xs').value;
  return v == 'auto' ? Math.floor(1024 / tamanhoDaGrade) : v == 'hi' ? Math.floor(2048 / tamanhoDaGrade) : v == 'max' ? Math.floor(4096 / tamanhoDaGrade) : +v;
};
const dlGif = (list, n, bg) => {
  const s = Math.max(1, Math.min(escalaDeExportacao(), Math.floor(2048 / tamanhoDaGrade)));
  baixarArquivo(gif(list, s, bg), `${n.replace(/[\\\/:*?"<>|]+/g, '_')}@${s}x.gif`);
};


/* ---------- menu do botão PROJETO: formato, fundo, imagem suave e qualidade ---------- */
let exF = 'png';
let exBg = 0;
let exSm = 0;
function abrirExportacao(b) {
  const f = buscarElemento('#exf');
  f.innerHTML = '';
  const opts = [['png', 'PNG: FRAME ATUAL'], ['sheet', 'FOLHA DE SPRITES (PNG)'], ['gif:all', 'GIF: TODOS OS FRAMES'], ...tags.map((g, i) => ['gif:' + i, 'GIF: ' + g.name])];
  if (!opts.some(o => o[0] == exF)) exF = 'png';
  opts.forEach(([k, l]) => {
    const x = document.createElement('button');
    x.textContent = l;
    x.classList.toggle('on', k == exF);
    x.onclick = () => {
      exF = k;
      f.querySelectorAll('button').forEach(q => q.classList.toggle('on', q == x));
    };
    f.append(x);
  });
  buscarElemento('#exh').textContent = tags.length ? 'Cada animação vira uma linha na folha. Frames fora das animações não entram na folha.' : 'Sem animações: a folha sai com todos os frames em uma linha. Use + ANIMAÇÃO para separar.';
  buscarElemento('#ex').hidden = false;
  const r = b.getBoundingClientRect();
  const e = buscarElemento('#ex');
  e.style.left = Math.max(8, Math.min(r.left, innerWidth - e.offsetWidth - 10)) + 'px';
  e.style.top = r.bottom + 8 + 'px';
}
const setBg = v => {
  exBg = v;
  buscarElemento('#bgN').classList.toggle('on', !v);
  buscarElemento('#bgY').classList.toggle('on', !!v);
  buscarElemento('#bgl').hidden = !v;
};
const setSm = v => {
  exSm = v;
  buscarElemento('#smN').classList.toggle('on', !v);
  buscarElemento('#smY').classList.toggle('on', !!v);
};
buscarElemento('#bEx').onclick = e => buscarElemento('#ex').hidden ? abrirExportacao(e.currentTarget) : buscarElemento('#ex').hidden = true;
buscarElemento('#exX').onclick = () => buscarElemento('#ex').hidden = true;
buscarElemento('#bgN').onclick = () => setBg(0);
buscarElemento('#bgY').onclick = () => setBg(1);
buscarElemento('#smN').onclick = () => setSm(0);
buscarElemento('#smY').onclick = () => setSm(1);
buscarElemento('#exGo').onclick = () => {
  const bg = exBg ? hexParaRGB(buscarElemento('#bgc').value) : null;
  if (exF == 'png') {
    const [c, s] = montarFolhaDeSprites([[pixelsDoFrameAtual()]], bg, exSm);
    baixarPNG(c, `frame-${indiceDoFrame + 1}@${s}x.png`);
  } else if (exF == 'sheet') {
    const [c, s] = montarFolhaDeSprites(agruparFramesPorAnimacao(), bg, exSm);
    baixarPNG(c, `spritesheet@${s}x.png`);
  } else if (exF == 'gif:all') dlGif(frames, 'animacao', bg);else {
    const g = tags[+exF.slice(4)];
    if (g) dlGif(frames.slice(g.from, g.to + 1), g.name, bg);
  }
  buscarElemento('#ex').hidden = true;
};
addEventListener('pointerdown', e => {
  const x = buscarElemento('#ex');
  if (!x.hidden && !x.contains(e.target) && e.target.id != 'bEx') x.hidden = true;
});


/* ---------- barra da seleção: copiar, duplicar, mover, girar, espelhar ---------- */
const bar = document.createElement('div');
bar.id = 'sbar';
bar.hidden = true;
document.body.append(bar);
const copiarSelecao = () => ({
  w: selecao.w,
  h: selecao.h,
  buf: (selecao.buf || grab(0)).slice()
});
const transformarSelecao = fn => {
  registrarNoHistorico();
  if (!selecao.buf) lift();
  fn();
  selecao.mask = null;
  stamp();
  render();
  desenharSobreposicao();
  atualizarLinhaDoTempo();
};
const flipH = () => transformarSelecao(() => {
  const {
    w,
    h,
    buf
  } = selecao;
  const o = new Uint8ClampedArray(buf.length);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o.set(buf.subarray((j * w + i) * 4, (j * w + i) * 4 + 4), (j * w + w - 1 - i) * 4);
  selecao.buf = o;
});
const flipV = () => transformarSelecao(() => {
  const {
    w,
    h,
    buf
  } = selecao;
  const o = new Uint8ClampedArray(buf.length);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o.set(buf.subarray((j * w + i) * 4, (j * w + i) * 4 + 4), ((h - 1 - j) * w + i) * 4);
  selecao.buf = o;
});
const girarSelecao = () => transformarSelecao(() => {
  const {
    w,
    h,
    buf
  } = selecao;
  const o = new Uint8ClampedArray(buf.length);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o.set(buf.subarray((j * w + i) * 4, (j * w + i) * 4 + 4), (i * h + h - 1 - j) * 4);
  selecao.x += w - h >> 1;
  selecao.y += h - w >> 1;
  selecao.w = h;
  selecao.h = w;
  selecao.buf = o;
});
const duplicarSelecao = () => {
  registrarNoHistorico();
  const b = copiarSelecao();
  selecao = {
    x: selecao.x + 2,
    y: selecao.y + 2,
    w: b.w,
    h: b.h,
    buf: b.buf
  };
  selecao.base = pixelsDoFrameAtual().slice();
  stamp();
  render();
  desenharSobreposicao();
  atualizarLinhaDoTempo();
};
const apagarSelecao = () => {
  registrarNoHistorico();
  if (!selecao.buf) lift();
  pixelsDoFrameAtual().set(selecao.base);
  selecao = null;
  render();
  desenharSobreposicao();
  atualizarLinhaDoTempo();
};
[['COPIAR', () => {
  areaDeTransferencia = copiarSelecao();
}], ['DUPLICAR', duplicarSelecao], ['MOVER', () => {
  setTool('move');
  buscarElemento('#st').textContent = 'arraste dentro da seleção ou use as setas';
}], ['GIRAR', girarSelecao], ['ESPELHAR', flipH], ['INVERTER', flipV], ['CARIMBO', () => setTool('stamp')], ['APAGAR', apagarSelecao]].forEach(([l, fn]) => {
  const b = document.createElement('button');
  b.textContent = l;
  b.onclick = fn;
  bar.append(b);
});
function placeBar() {
  const on = selecao && !drag;
  bar.hidden = !on;
  if (!on) return;
  const r = canvasSobreposicao.getBoundingClientRect();
  const k = r.width / tamanhoDaGrade;
  bar.style.left = Math.max(8, Math.min(r.left + selecao.x * k, innerWidth - bar.offsetWidth - 8)) + 'px';
  bar.style.top = Math.max(8, Math.min(r.top + (selecao.y + selecao.h) * k + 10, innerHeight - bar.offsetHeight - 8)) + 'px';
}


/* ---------- laço (seleção por pontos) ---------- */
function closeLasso() {
  const P = pontosDoLaco;
  pontosDoLaco = [];
  const X = P.map(p => p[0]);
  const Y = P.map(p => p[1]);
  const a = Math.max(0, Math.min(...X));
  const b = Math.max(0, Math.min(...Y));
  const c = Math.min(tamanhoDaGrade - 1, Math.max(...X));
  const d = Math.min(tamanhoDaGrade - 1, Math.max(...Y));
  const w = c - a + 1;
  const h = d - b + 1;
  const mask = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const px = a + i + .5;
    const py = b + j + .5;
    let k = 0;
    for (let u = 0, v = P.length - 1; u < P.length; v = u++) {
      const xi = P[u][0] + .5;
      const yi = P[u][1] + .5;
      const xj = P[v][0] + .5;
      const yj = P[v][1] + .5;
      if (yi > py != yj > py && px < (xj - xi) * (py - yi) / (yj - yi) + xi) k ^= 1;
    }
    mask[j * w + i] = k;
  }
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length];
    line(p[0], p[1], q[0], q[1], (x, y) => {
      if (x >= a && x <= c && y >= b && y <= d) mask[(y - b) * w + x - a] = 1;
    });
  });
  selecao = {
    x: a,
    y: b,
    w,
    h,
    mask
  };
}


/* ---------- pincel carimbo ---------- */
function stampAt(x, y, first) {
  const b = brush || areaDeTransferencia;
  if (!b) {
    buscarElemento('#st').textContent = 'selecione algo e use CARIMBO';
    return;
  }
  if (first) {
    registrarNoHistorico();
    drag = {
      st: 1,
      ox: x - (b.w >> 1),
      oy: y - (b.h >> 1),
      done: new Set()
    };
  }
  const i = Math.floor((x - drag.ox) / b.w);
  const j = Math.floor((y - drag.oy) / b.h);
  const k = i + ',' + j;
  if (drag.done.has(k)) return;
  drag.done.add(k);
  const X0 = drag.ox + i * b.w;
  const Y0 = drag.oy + j * b.h;
  const f = pixelsDoFrameAtual();
  for (let v = 0; v < b.h; v++) for (let u = 0; u < b.w; u++) {
    const s = (v * b.w + u) * 4;
    const X = X0 + u;
    const Y = Y0 + v;
    if (X >= 0 && Y >= 0 && X < tamanhoDaGrade && Y < tamanhoDaGrade && b.buf[s + 3]) f.set(b.buf.subarray(s, s + 4), (Y * tamanhoDaGrade + X) * 4);
  }
  render();
}


/* ---------- salvamento: automático no navegador + arquivo de projeto ---------- */
const codificarPixelsBase64 = u => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
  return btoa(s);
};
const decodificarPixelsBase64 = t => Uint8ClampedArray.from(atob(t), c => c.charCodeAt(0));
const serializarProjeto = raw => ({
  v: 1,
  N: tamanhoDaGrade,
  cur: indiceDoFrame,
  fps,
  pal: paleta.map(c => c.slice()),
  tags: tags.map(g => ({
    ...g
  })),
  frames: raw ? frames.map(f => f.slice()) : frames.map(codificarPixelsBase64)
});
function carregarProjeto(p) {
  if (!p || ![16, 32, 64, 128, 256].includes(p.N) || !Array.isArray(p.frames) || !p.frames.length || p.frames.length > 500) throw 0;
  const n = p.N;
  const fr = p.frames.map(t => {
    const u = typeof t == 'string' ? decodificarPixelsBase64(t) : new Uint8ClampedArray(t);
    if (u.length != n * n * 4) throw 0;
    return u;
  });
  const cl = (v, a, b) => Math.max(a, Math.min(b, 0 | v));
  tamanhoDaGrade = n;
  frames = fr;
  indiceDoFrame = cl(p.cur, 0, fr.length - 1);
  fps = Math.max(1, Math.min(24, +p.fps || 8));
  tags = (Array.isArray(p.tags) ? p.tags : []).slice(0, 50).map(g => ({
    name: String(g.name || 'ANIM').slice(0, 24),
    from: cl(g.from, 0, fr.length - 1),
    to: cl(g.to, 0, fr.length - 1)
  })).filter(g => g.to >= g.from);
  const np = (Array.isArray(p.pal) ? p.pal : []).slice(0, 256).filter(c => Array.isArray(c) && c.length == 4).map(c => c.map(v => cl(v, 0, 255)));
  if (np.length) {
    paleta.length = 0;
    paleta.push(...np);
  }
  playTag = -1;
  selecao = null;
  pontosDoLaco = [];
  buscarElemento('#size').value = tamanhoDaGrade;
  buscarElemento('#fps').value = fps;
  buscarElemento('#fv').textContent = fps;
  atualizarPaleta();
  renderTags();
  resize(1);
}
const DB = new Promise((ok, no) => {
  try {
    const r = indexedDB.open('pixario', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onsuccess = () => ok(r.result);
    r.onerror = no;
  } catch (e) {
    no(e);
  }
});
const acessarBancoLocal = (m, v) => DB.then(d => new Promise((ok, no) => {
  const s = d.transaction('k', m == 'get' ? 'readonly' : 'readwrite').objectStore('k');
  const q = m == 'get' ? s.get('p') : m == 'put' ? s.put(v, 'p') : s.delete('p');
  q.onsuccess = () => ok(q.result);
  q.onerror = no;
}));
let temporizadorDeSalvamento;
function agendarSalvamento() {
  if (!salvamentoHabilitado) return;
  clearTimeout(temporizadorDeSalvamento);
  buscarElemento('#sav').textContent = 'SALVANDO…';
  temporizadorDeSalvamento = setTimeout(() => acessarBancoLocal('put', serializarProjeto(1)).then(() => buscarElemento('#sav').textContent = 'AUTO-SALVO NESTE NAVEGADOR').catch(() => buscarElemento('#sav').textContent = 'NÃO FOI POSSÍVEL SALVAR'), 700);
}


/* ---------- paleta e modal de cor ---------- */
function atualizarPaleta() {
  const s = buscarElemento('#sw');
  s.innerHTML = '';
  paleta.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'sw' + (c.join() == corDoPincel.join() ? ' on' : '');
    b.style.setProperty('--c', corParaCSS(c));
    b.title = 'Duplo clique para editar';
    b.onclick = () => {
      corDoPincel = c.slice();
      atualizarPaleta();
    };
    b.ondblclick = () => abrirSeletorDeCor(i);
    s.append(b);
  });
  buscarElemento('#cur').style.setProperty('--c', corParaCSS(corDoPincel));
  agendarSalvamento();
}
buscarElemento('#add').onclick = () => {
  paleta.push(corDoPincel.slice());
  atualizarPaleta();
};
const ins = [];
const vals = [];
const mc = () => [...hsv2rgb(corNoSeletor.h, corNoSeletor.s, corNoSeletor.v), corNoSeletor.a];
['R', 'G', 'B', 'OPAC'].forEach((n, i) => {
  const l = document.createElement('label');
  const r = document.createElement('input');
  const b = document.createElement('b');
  r.type = 'range';
  r.max = 255;
  l.append(n, r, b);
  buscarElemento('#sl').append(l);
  ins.push(r);
  vals.push(b);
  r.oninput = () => {
    if (i < 3) {
      const [h, s, v] = rgb2hsv(+ins[0].value, +ins[1].value, +ins[2].value);
      if (s) corNoSeletor.h = h;
      corNoSeletor.s = s;
      corNoSeletor.v = v;
    } else corNoSeletor.a = +r.value;
    sync();
  };
});
function sync() {
  const c = mc();
  const x = buscarElemento('#sv').getContext('2d');
  x.fillStyle = `hsl(${corNoSeletor.h},100%,50%)`;
  x.fillRect(0, 0, 200, 200);
  let g = x.createLinearGradient(0, 0, 200, 0);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 200, 200);
  g = x.createLinearGradient(0, 0, 0, 200);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, '#000');
  x.fillStyle = g;
  x.fillRect(0, 0, 200, 200);
  x.lineWidth = 2;
  x.strokeStyle = '#fff';
  x.strokeRect(corNoSeletor.s * 200 - 5, (1 - corNoSeletor.v) * 200 - 5, 10, 10);
  x.strokeStyle = '#000';
  x.strokeRect(corNoSeletor.s * 200 - 7, (1 - corNoSeletor.v) * 200 - 7, 14, 14);
  const h = buscarElemento('#hue').getContext('2d');
  const hx0 = corNoSeletor.h / 360 * 200 - 3;
  g = h.createLinearGradient(0, 0, 200, 0);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
  h.fillStyle = g;
  h.fillRect(0, 0, 200, 18);
  h.fillStyle = '#fff';
  h.fillRect(hx0, 0, 6, 18);
  h.strokeStyle = '#000';
  h.strokeRect(hx0, 0, 6, 18);
  ins.forEach((r, i) => vals[i].textContent = r.value = c[i]);
  buscarElemento('#hex').value = corParaHex(c) + (c[3] < 255 ? c[3].toString(16).padStart(2, '0') : '');
  buscarElemento('#mp').style.setProperty('--c', corParaCSS(c));
}
function dragOn(c, fn) {
  c.onpointerdown = e => {
    c.setPointerCapture(e.pointerId);
    const f = e => {
      const r = c.getBoundingClientRect();
      fn(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
      sync();
    };
    f(e);
    c.onpointermove = f;
    c.onpointerup = () => c.onpointermove = null;
  };
}
dragOn(buscarElemento('#sv'), (x, y) => {
  corNoSeletor.s = x;
  corNoSeletor.v = 1 - y;
});
dragOn(buscarElemento('#hue'), x => {
  corNoSeletor.h = x * 360;
});
buscarElemento('#hex').onchange = e => {
  const m = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(e.target.value.trim());
  if (m) {
    const c = hexParaRGB('#' + m[1]);
    [corNoSeletor.h, corNoSeletor.s, corNoSeletor.v] = rgb2hsv(...c);
    if (m[2]) corNoSeletor.a = parseInt(m[2], 16);
  }
  sync();
};
function abrirSeletorDeCor(i) {
  indiceCorEditada = i;
  const c = paleta[i];
  [corNoSeletor.h, corNoSeletor.s, corNoSeletor.v] = rgb2hsv(c[0], c[1], c[2]);
  corNoSeletor.a = c[3];
  buscarElemento('#modal').hidden = false;
  sync();
}
const closeM = () => {
  buscarElemento('#modal').hidden = true;
  buscarElemento('#tm').hidden = true;
  buscarElemento('#ex').hidden = true;
};
buscarElemento('#modal').onclick = e => {
  if (e.target.id == 'modal') closeM();
};
buscarElemento('#mEdit').onclick = () => {
  const was = paleta[indiceCorEditada].join() == corDoPincel.join();
  paleta[indiceCorEditada] = mc();
  if (was) corDoPincel = mc();
  atualizarPaleta();
};
buscarElemento('#mSave').onclick = () => {
  paleta.push(mc());
  indiceCorEditada = paleta.length - 1;
  atualizarPaleta();
};
buscarElemento('#mDel').onclick = () => {
  if (paleta.length > 1) {
    paleta.splice(indiceCorEditada, 1);
    closeM();
    atualizarPaleta();
  }
};
buscarElemento('#mSel').onclick = () => {
  corDoPincel = mc();
  closeM();
  atualizarPaleta();
};


/* ---------- atalhos ---------- */
addEventListener('keydown', e => {
  if (e.target.type == 'text' || e.target.type == 'number') return;
  if (e.key == 'Escape') {
    closeM();
    pontosDoLaco = [];
    desenharSobreposicao();
  }
  if (e.key == 'Enter' && pontosDoLaco.length > 2) {
    closeLasso();
    desenharSobreposicao();
  }
  if (e.key == 'Home' && !viewLocked) {
    pan = {
      x: 0,
      y: 0
    };
    applyPan();
    resize(1);
  }
  if (selecao && e.key == 'Delete') apagarSelecao();
  if (selecao && e.key.startsWith('Arrow') && e.target.tagName != 'INPUT' && e.target.tagName != 'SELECT') {
    e.preventDefault();
    const d = e.shiftKey ? 8 : 1;
    registrarNoHistorico();
    if (!selecao.buf) lift();
    selecao.x += {
      ArrowLeft: -d,
      ArrowRight: d
    }[e.key] || 0;
    selecao.y += {
      ArrowUp: -d,
      ArrowDown: d
    }[e.key] || 0;
    stamp();
    render();
    desenharSobreposicao();
    atualizarLinhaDoTempo();
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k == 'z') {
    e.preventDefault();
    e.shiftKey ? refazer() : desfazer();
  } else if (k == 'y') {
    e.preventDefault();
    refazer();
  } else if (k == 'a') {
    e.preventDefault();
    setTool('move');
    selecao = {
      x: 0,
      y: 0,
      w: tamanhoDaGrade,
      h: tamanhoDaGrade
    };
    desenharSobreposicao();
  } else if (k == 'c' && selecao) {
    e.preventDefault();
    areaDeTransferencia = {
      w: selecao.w,
      h: selecao.h,
      buf: (selecao.buf || grab(0)).slice()
    };
  } else if (k == 'v' && areaDeTransferencia) {
    e.preventDefault();
    registrarNoHistorico();
    setTool('select');
    selecao = {
      x: 0,
      y: 0,
      w: areaDeTransferencia.w,
      h: areaDeTransferencia.h,
      buf: areaDeTransferencia.buf.slice()
    };
    selecao.base = pixelsDoFrameAtual().slice();
    stamp();
    render();
    desenharSobreposicao();
  }
});

/* ---------- inicialização e recuperação do último projeto ---------- */
setTool('pencil');
atualizarPaleta();
resize(1);
renderTags();
navigator.storage && navigator.storage.persist && navigator.storage.persist();
acessarBancoLocal('get').then(p => {
  if (p) carregarProjeto(p);
}).catch(() => {}).finally(() => {
  salvamentoHabilitado = 1;
  buscarElemento('#sav').textContent = 'AUTO-SALVO NESTE NAVEGADOR';
});
addEventListener('pagehide', () => {
  if (salvamentoHabilitado) acessarBancoLocal('put', serializarProjeto(1)).catch(() => {});
});
