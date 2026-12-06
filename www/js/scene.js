/*
 * Hana's Snack Stack - street scene and board effects, drawn with Canvas 2D. Hana, the customers and the snacks
 * on the menu board are painted pictures from art/ (see js/art.js); each falls back to its emoji if missing.
 * Scene: layered parallax street (sky, sun/moon, hills, clouds, skyline, trees and lamps, street),
 * Hana's food truck "Sunny", customers, Bob's Burger Bus, rain, rainbow and the night festival.
 * The time of day follows the best snack made in the current game.
 */
(function () {
'use strict';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(a, b, t) { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); }
function rgba(c, a) { const A = hex(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Time-of-day palettes: 0 dawn, 1 day, 2 golden, 3 sunset, 4 night
const PAL = [
  { top: '#8EC3EE', bot: '#FFDDB8', sun: '#FFE9A8', hill: '#9DB9C9', city: '#B9C7D6', tint: '#FFF4E0', page: ['#FFE9CC', '#FFF6E8'] },
  { top: '#56A9EE', bot: '#CBEBFF', sun: '#FFF7CF', hill: '#8FC0A8', city: '#A9BFD4', tint: '#FFFFFF', page: ['#E3F3FF', '#FFF8EA'] },
  { top: '#6F9FDD', bot: '#FFCF92', sun: '#FFD57A', hill: '#A6AF8A', city: '#C2A894', tint: '#FFE3B8', page: ['#FFE6C2', '#FFF4E0'] },
  { top: '#5E5FB8', bot: '#FF9C78', sun: '#FF8B5A', hill: '#7C6E8E', city: '#8C6F86', tint: '#FFC2A0', page: ['#F9D3C2', '#FFEFE2'] },
  { top: '#141A44', bot: '#3F3577', sun: '#F4F1D8', hill: '#262B4E', city: '#2C2F57', tint: '#6C70B8', page: ['#D9D5F2', '#F3EEFF'] }
];
const PHASE = { 2: 0, 4: .1, 8: .35, 16: .7, 32: 1, 64: 1.25, 128: 1.6, 256: 2, 512: 2.5, 1024: 3.1, 2048: 4 };
function palAt(p) {
  const i = Math.min(3, Math.floor(p)), t = p - i, A = PAL[i], B = PAL[i + 1];
  const o = {}; Object.keys(A).forEach(k => { o[k] = Array.isArray(A[k]) ? A[k].map((c, j) => mix(c, B[k][j], t)) : mix(A[k], B[k], t); });
  return o;
}

const PAINTS = { sun: ['#FFD45C', '#F2A93B'], mint: ['#A6EBCF', '#4FBF98'], sky: ['#A3D6FF', '#4F9BE0'], berry: ['#FFB8D2', '#E86A9A'], grape: ['#CFBAFF', '#8C6BE0'] };

function createScene(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let W = 300, H = 160, dpr = 1;
  let phase = 0, phaseTarget = 0, cam = 0, drive = null, focus = false, paused = false, last = 0, raf = 0, frame = 0;
  let deco = { paint: 'sun', topper: 'none' }, menu = [];
  let cust = null, bus = 0, busTarget = 0, rain = 0, rainbow = 0, festival = 0, fireworks = [], puffs = [], drops = [], stars = [];
  const clouds = [], R = rng(7);
  for (let i = 0; i < 6; i++) clouds.push({ x: R() * 900, y: .08 + R() * .26, s: .6 + R() * .7, v: 3 + R() * 5, d: .15 + R() * .2 });
  for (let i = 0; i < 40; i++) stars.push({ x: R(), y: R() * .5, r: .5 + R() * 1.1, p: R() * 6 });
  // skyline tile (repeats every 640px of world)
  const city = []; { const r = rng(21); let x = 0; while (x < 640) { const w = 34 + r() * 44, h = .16 + r() * .22; city.push({ x, w, h, c: r(), win: Math.floor(r() * 1e6) }); x += w + 4 + r() * 10; } }
  const props = []; { const r = rng(5); for (let x = 20; x < 520; x += 70 + r() * 60) props.push({ x, k: r() < .6 ? 'tree' : 'lamp', s: .85 + r() * .3, c: r() }); }

  function resize() {
    const b = canvas.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(100, b.width); H = Math.max(60, b.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw(0);
  }

  // ---------- drawing helpers ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function emoji(e, x, y, size) { ctx.fillStyle = '#000'; ctx.font = `${Math.round(size)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, x, y); }
  const ART = window.HSSArt || null;
  // painted picture fitted into a w x h box whose bottom-centre is (x, y); returns false if not loaded yet
  function pic(path, x, y, w, h, flip) {
    const im = ART && path && ART.img(path); if (!im) return false;
    const k = Math.min(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k;
    ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -dw / 2, -dh, dw, dh); ctx.restore(); return true;
  }
  function snackPic(e, x, y, size) { const v = ART && ART.snackOf(e); if (!v || !pic(ART.snackPath(v), x, y + size * .55, size * 1.15, size * 1.15)) emoji(e, x, y, size); }
  const night = () => clamp((phase - 2.6) / 1.2, 0, 1);

  function drawSky(P) {
    const g = ctx.createLinearGradient(0, 0, 0, H * .7); g.addColorStop(0, P.top); g.addColorStop(1, P.bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const n = night();
    if (n > 0) stars.forEach(s => { ctx.fillStyle = `rgba(255,250,220,${n * (.55 + .35 * Math.sin(s.p + last / 1400))})`; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 7); ctx.fill(); });
    // sun / moon arc across the sky
    const a = clamp(phase / 3.3, 0, 1), sx = lerp(W * .12, W * .9, a), sy = H * (.62 - Math.sin(a * Math.PI) * .5);
    const isMoon = phase > 3.4, mx = W * .82, my = H * .16;
    const cx = isMoon ? mx : sx, cy = isMoon ? my : sy, r = H * .075;
    const glow = ctx.createRadialGradient(cx, cy, r * .5, cx, cy, r * 4); glow.addColorStop(0, rgba(P.sun, .55)); glow.addColorStop(1, rgba(P.sun, 0));
    ctx.fillStyle = glow; ctx.fillRect(cx - r * 4, cy - r * 4, r * 8, r * 8);
    ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    if (isMoon) { ctx.fillStyle = P.top; ctx.beginPath(); ctx.arc(cx + r * .45, cy - r * .2, r * .85, 0, 7); ctx.fill(); }
    if (rainbow > 0) {
      const cols = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#9775FA'];
      ctx.lineWidth = H * .022; cols.forEach((c, i) => { ctx.strokeStyle = rgba(c, .32 * clamp(rainbow, 0, 1)); ctx.beginPath(); ctx.arc(W * .62, H * .78, H * (.5 - i * .022), Math.PI, 0); ctx.stroke(); });
    }
  }
  function drawHills(P) {
    const off = cam * .08; ctx.fillStyle = P.hill; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) { const X = x + off; ctx.lineTo(x, H * .5 + Math.sin(X * .012) * H * .05 + Math.sin(X * .031 + 1) * H * .025); }
    ctx.lineTo(W, H); ctx.fill();
  }
  function drawClouds(P, dt) {
    const n = night(), col = n > .5 ? 'rgba(160,165,215,' : 'rgba(255,255,255,';
    clouds.forEach(c => {
      if (!focus) c.x -= c.v * dt / 1000; c.x -= drive ? drive.dv * c.d : 0;
      const span = W + 260; let x = ((c.x % span) + span) % span - 130, y = c.y * H, s = c.s * H * .09;
      ctx.fillStyle = col + (rain > 0 ? .9 : .85) + ')';
      [[0, 0, 1], [-1.1, .3, .7], [1.1, .3, .75], [.5, -.4, .8]].forEach(([dx, dy, k]) => { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, s * k, 0, 7); ctx.fill(); });
    });
  }
  function drawCity(P) {
    const base = H * .63, off = (cam * .3) % 640, n = night();
    for (let rep = -1; rep < Math.ceil(W / 640) + 1; rep++) city.forEach(b => {
      const x = b.x + rep * 640 - off; if (x > W || x + b.w < 0) return;
      const h = b.h * H; ctx.fillStyle = mix(P.city, '#000000', b.c * .18); ctx.fillRect(x, base - h, b.w, h);
      ctx.fillStyle = mix(P.city, '#FFFFFF', .12); ctx.fillRect(x, base - h, b.w, 3);
      // windows: lit in the evening (a fixed pattern per building, no flicker)
      const r = rng(b.win); for (let wy = base - h + 8; wy < base - 8; wy += 11) for (let wx = x + 5; wx < x + b.w - 8; wx += 10) {
        const on = r() < .45; ctx.fillStyle = on && n > .2 ? `rgba(255,214,120,${.35 + n * .6})` : rgba('#FFFFFF', .18 * (1 - n)); ctx.fillRect(wx, wy, 5, 6);
      }
    });
  }
  function drawStreet(P) {
    const n = night(), far = H * .63, street = H * .72, near = H * .9;
    ctx.fillStyle = mix('#D9C3A2', '#4A4366', n); ctx.fillRect(0, far, W, street - far);       // far sidewalk
    // props on far sidewalk
    const off = (cam * .75) % 520;
    for (let rep = -1; rep < Math.ceil(W / 520) + 1; rep++) props.forEach(p => {
      const x = p.x + rep * 520 - off; if (x < -40 || x > W + 40) return; const s = p.s * H / 160, y = street - 3;
      if (p.k === 'tree') {
        ctx.fillStyle = mix('#8A5A34', '#3C2E4A', n); ctx.fillRect(x - 2.5 * s, y - 22 * s, 5 * s, 22 * s);
        ctx.fillStyle = mix(p.c < .5 ? '#5FB860' : '#4FA35A', '#2F4A5A', n);
        [[0, -32, 13], [-9, -25, 10], [9, -25, 10]].forEach(([dx, dy, r]) => { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, 7); ctx.fill(); });
      } else {
        ctx.fillStyle = mix('#5C5C6E', '#2A2A40', n); ctx.fillRect(x - 1.5 * s, y - 40 * s, 3 * s, 40 * s); ctx.fillRect(x - 6 * s, y - 42 * s, 12 * s, 4 * s);
        if (n > .1) { const g = ctx.createRadialGradient(x, y - 38 * s, 1, x, y - 38 * s, 30 * s); g.addColorStop(0, `rgba(255,220,140,${.7 * n})`); g.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - 30 * s, y - 68 * s, 60 * s, 60 * s); }
      }
    });
    ctx.fillStyle = mix('#6E6A78', '#25233A', n); ctx.fillRect(0, street, W, near - street);    // road
    ctx.fillStyle = rgba('#FFFFFF', .55 - n * .25); const doff = (cam * 1) % 40;
    for (let x = -doff; x < W; x += 40) ctx.fillRect(x, street + (near - street) * .48, 20, 2);
    ctx.fillStyle = mix('#E8D2B0', '#565072', n); ctx.fillRect(0, near, W, H - near);          // near sidewalk
    ctx.fillStyle = rgba('#000000', .08); ctx.fillRect(0, near, W, 3);
    if (rain > 0) { ctx.fillStyle = `rgba(120,150,200,${.12 * clamp(rain, 0, 1)})`; ctx.fillRect(0, street, W, H - street); }
  }
  function drawBus(P) {
    if (bus <= .01) return; const n = night(), s = Math.min(H / 170, W / 330) * .55, x = W * .8 + (1 - bus) * W * .5, y = H * .71;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = clamp(bus * 1.5, 0, 1);
    const flat = opts.state().busFlat ? .06 : 0; ctx.rotate(flat);
    ctx.fillStyle = mix('#E04B3A', '#7A2E44', n * .6); rr(-60, -48, 120, 40, 8); ctx.fill();
    ctx.fillStyle = mix('#FFFFFF', '#B8B0D8', n * .5); rr(-60, -48, 120, 8, 4); ctx.fill();
    ctx.fillStyle = mix('#BFE6FF', '#FFD98A', n); for (let i = 0; i < 4; i++) { rr(-52 + i * 25, -36, 18, 12, 3); ctx.fill(); }
    ctx.fillStyle = '#FFF'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText("BOB'S BURGER BUS", 0, -15);
    ctx.fillStyle = '#2B2B33'; [-36, 36].forEach(wx => { ctx.beginPath(); ctx.arc(wx, -6, 9, 0, 7); ctx.fill(); });
    snackPic('🍔', 48, -56, 16); ctx.restore();
  }
  function drawTruck(P, t) {
    const n = night(), base = H * .93, s = Math.min(H / 190, W / 330), x0 = W * .34;
    const bounce = drive ? Math.sin(t / 70) * 1.4 : Math.sin(t / 900) * .4;
    const paint = PAINTS[deco.paint] || PAINTS.sun;
    const tim = ART && ART.img(`art/truck/${PAINTS[deco.paint] ? deco.paint : 'sun'}.webp`);
    if (tim) return drawPaintedTruck(tim, t, n, base, s, x0, bounce);
    ctx.save(); ctx.translate(x0, base + bounce); ctx.scale(s, s);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 2, 100, 7, 0, 0, 7); ctx.fill();
    // body (box) + cab
    const g = ctx.createLinearGradient(0, -110, 0, -14); g.addColorStop(0, mix(paint[0], '#FFFFFF', .25)); g.addColorStop(1, paint[1]);
    ctx.fillStyle = g; rr(-70, -104, 130, 88, 12); ctx.fill();
    ctx.fillStyle = mix(paint[1], '#000000', .15); rr(-70, -24, 175, 10, 4); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(58, -78); ctx.lineTo(86, -78); ctx.quadraticCurveTo(102, -76, 104, -52); ctx.lineTo(106, -20); ctx.lineTo(58, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = mix('#BFE6FF', '#FFE3A0', n * .8); ctx.beginPath(); ctx.moveTo(66, -72); ctx.lineTo(84, -72); ctx.quadraticCurveTo(95, -70, 97, -52); ctx.lineTo(66, -52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(70, -70, 4, 14);
    // headlight (+ beam at night while driving)
    ctx.fillStyle = '#FFF4C2'; ctx.beginPath(); ctx.arc(103, -32, 4, 0, 7); ctx.fill();
    if (n > .3 && drive) { const bg = ctx.createLinearGradient(104, -32, 190, -24); bg.addColorStop(0, 'rgba(255,240,180,.55)'); bg.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(104, -34); ctx.lineTo(200, -48); ctx.lineTo(200, -8); ctx.closePath(); ctx.fill(); }
    // serving window with warm light, Hana inside
    const wl = ctx.createLinearGradient(0, -86, 0, -46); wl.addColorStop(0, mix('#FFF1C9', '#FFD27A', n)); wl.addColorStop(1, mix('#F6D9A6', '#F2A94E', n));
    ctx.fillStyle = wl; rr(-52, -86, 82, 42, 6); ctx.fill();
    if (n > .2) { const gl = ctx.createRadialGradient(-11, -60, 4, -11, -60, 70); gl.addColorStop(0, `rgba(255,210,120,${.35 * n})`); gl.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = gl; ctx.fillRect(-90, -110, 160, 110); }
    ctx.save(); rr(-52, -86, 82, 42, 6); ctx.clip();
    if (!pic('art/hana.webp', -12, -46 + 50 + Math.sin(t / 600) * 1, 80, 92)) emoji('👧', -12, -60 + Math.sin(t / 600) * 1, 30);
    ctx.restore();
    // awning stripes
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#FFFFFF' : '#E8573C'; ctx.beginPath(); const ax = -56 + i * 15; ctx.moveTo(ax, -92); ctx.lineTo(ax + 15, -92); ctx.lineTo(ax + 15, -84); ctx.arc(ax + 7.5, -84, 7.5, 0, Math.PI); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = mix('#8A5A34', '#5A3A2A', n); rr(-56, -46, 90, 6, 2); ctx.fill();          // counter
    // menu board: newest four snacks
    ctx.fillStyle = '#3B2A1A'; rr(-66, -40, 56, 20, 4); ctx.fill();
    menu.slice(-4).forEach((e, i) => snackPic(e, -58 + i * 13, -30, 11));
    // roof sign
    ctx.fillStyle = '#FFFDF8'; rr(-62, -124, 114, 18, 6); ctx.fill(); ctx.strokeStyle = '#E8573C'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#E8573C'; ctx.font = 'bold 11px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText("HANA'S SNACKS", -5, -115, 106);
    topper(t);
    // wheels
    const spin = cam / 14;
    [[-40, -8], [70, -8]].forEach(([wx, wy]) => {
      ctx.fillStyle = '#2B2B33'; ctx.beginPath(); ctx.arc(wx, wy, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#C9CED6'; ctx.beginPath(); ctx.arc(wx, wy, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8A8F99'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k < 3; k++) { const a = spin + k * 2.09; ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * 6, wy + Math.sin(a) * 6); } ctx.stroke();
    });
    // chimney
    ctx.fillStyle = '#8A8F99'; ctx.fillRect(53, -116, 7, 14);
    ctx.restore();
    return { x0, base, s };
  }
  // Painted truck (art/truck/<paint>.webp, one picture per shop colour). Overlays are placed in the
  // painting's own pixels (1159 x 701; ground at y 698, which sits at y 3 of the truck units).
  const TK = 180 / 1159, TRUCK_PX = { win: [288, 266, 385, 172], board: [80, 228, 138, 184], sign: [460, 55, 430], wheels: [[303, 612], [963, 612]], wheelR: 84 };
  function drawPaintedTruck(im, t, n, base, s, x0, bounce) {
    const dim = n > 0 ? `brightness(${(1 - n * .35).toFixed(2)})` : 'none';
    ctx.save(); ctx.translate(x0, base + bounce); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(18, 2, 96, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(-72, 3 - 698 * TK); ctx.scale(TK, TK);
    ctx.filter = dim; ctx.drawImage(im, 0, 0, 1159, 701);
    // wheels turn with the road: redraw each painted wheel rotated about its hub
    const spin = cam / 14;
    TRUCK_PX.wheels.forEach(([cx, cy]) => { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, TRUCK_PX.wheelR, 0, 7); ctx.clip(); ctx.translate(cx, cy); ctx.rotate(spin); ctx.drawImage(im, -cx, -cy, 1159, 701); ctx.restore(); });
    ctx.filter = 'none';
    // Hana behind the counter, inside the serving window
    const [wx, wy, ww, wh] = TRUCK_PX.win;
    ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
    if (n > 0) ctx.filter = `brightness(${(1 - n * .12).toFixed(2)})`;
    if (!pic('art/hana.webp', wx + ww * .5, wy + 420 + Math.sin(t / 600) * 6, 250, 410)) emoji('👧', wx + ww * .5, wy + wh * .55, 110);
    ctx.filter = 'none'; ctx.restore();
    if (n > .2) { const gl = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 20, wx + ww / 2, wy + wh / 2, 420); gl.addColorStop(0, `rgba(255,210,120,${.35 * n})`); gl.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = gl; ctx.fillRect(wx - 300, wy - 260, ww + 600, wh + 520); }
    // menu board: newest four snacks on the chalkboard
    const [bx, by, bw, bh] = TRUCK_PX.board;
    menu.slice(-4).forEach((e, i) => snackPic(e, bx + bw * (i % 2 ? .73 : .27), by + bh * (i < 2 ? .27 : .72), 50));
    // roof sign
    const [sx, sy, sw] = TRUCK_PX.sign;
    ctx.fillStyle = '#E8573C'; ctx.font = 'bold 50px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText("HANA'S SNACKS", sx, sy + 2, sw);
    ctx.restore();
    // headlight beam at night while driving
    if (n > .3 && drive) { const bg = ctx.createLinearGradient(104, -32, 190, -24); bg.addColorStop(0, 'rgba(255,240,180,.55)'); bg.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(104, -34); ctx.lineTo(200, -48); ctx.lineTo(200, -8); ctx.closePath(); ctx.fill(); }
    ctx.save(); ctx.translate(0, 18); topper(t, true); ctx.restore();
    ctx.restore();
    return { x0, base, s, chim: [49.6, -98] };
  }
  function topper(t, painted) {
    const k = deco.topper;
    if (k === 'flags') { ctx.strokeStyle = '#8A5A34'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-68, -104); ctx.quadraticCurveTo(-5, -92, 58, -104); ctx.stroke(); ['#E8573C', '#F2C230', '#4FBF98', '#4F9BE0', '#E86A9A', '#8C6BE0', '#E8573C', '#F2C230'].forEach((c, i) => { const x = -62 + i * 15, y = -103 + Math.sin((i + .5) / 8 * Math.PI) * 6; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y); ctx.lineTo(x + 5, y + 9); ctx.fill(); }); }
    if (k === 'flowers') { for (let i = 0; i < 5; i++) emoji(['🌻', '🌷', '🌼'][i % 3], -40 + i * 18, -112 - 18 + Math.sin(t / 700 + i) * .8, 13); }
    if (k === 'balloons') { [['#E8573C', -60], ['#4F9BE0', -50], ['#F2C230', -42]].forEach(([c, x], i) => { const by = -150 + Math.sin(t / 800 + i) * 3; ctx.strokeStyle = 'rgba(80,60,40,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-58, -104); ctx.lineTo(x, by + 10); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, by, 8, 10, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(x - 3, by - 4, 2.5, 0, 7); ctx.fill(); }); }
    if (k === 'star') { ctx.save(); ctx.translate(painted ? 76 : 55, -132); ctx.rotate(Math.sin(t / 1200) * .08); ctx.fillStyle = '#F2C230'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 14, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore(); }
  }
  function drawCustomer(tk, t, dt) {
    if (!cust) return;
    const target = Math.min(W - H * .14, tk.x0 + 138 * tk.s), speed = W * .9;
    if (cust.state === 'in') { cust.x = Math.max(target, cust.x - speed * dt / 1000); if (cust.x === target) cust.state = 'wait'; }
    if (cust.state === 'out') { cust.x += speed * dt / 1000; cust.hop += dt; if (cust.x > W + 40) { cust = null; return; } }
    const walking = cust.state !== 'wait', hop = cust.state === 'out' && cust.happy ? Math.abs(Math.sin(cust.hop / 140)) * 10 : 0;
    const size = H * .24, y = tk.base - size * .45 - (walking ? Math.abs(Math.sin(t / 110)) * 3 : 0) - hop;
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(cust.x, tk.base + 2, size * .32, 4, 0, 0, 7); ctx.fill();
    const tall = Math.min(H * .36, 85 * tk.s), flip = cust.state === 'out', dim = night();
    if (dim > 0) ctx.filter = `brightness(${(1 - dim * .3).toFixed(2)})`;
    if (!pic(ART && ART.custPath(cust.name), cust.x, tk.base + 1 - (walking ? Math.abs(Math.sin(t / 110)) * 3 : 0) - hop, tall * .9, cust.name === 'Biscuit' ? tall * .5 : (cust.name === 'Noah' ? tall * .72 : tall), flip)) emoji(cust.face, cust.x, y, size);
    ctx.filter = 'none';
    const headY = ART && ART.custPath(cust.name) && ART.img(ART.custPath(cust.name)) ? tk.base - tall * (cust.name === 'Biscuit' ? .55 : 1) - hop : y - size * .55;
    if (cust.state === 'out' && cust.happy) emoji('💛', cust.x + size * .35, headY - cust.hop / 40, size * .35);
  }
  function drawWeather(dt) {
    if (rain > 0) {
      if (!focus) { rain -= dt / 9000; while (drops.length < 70 * clamp(rain, 0, 1)) drops.push({ x: Math.random() * W, y: Math.random() * H, v: 260 + Math.random() * 120 }); }
      ctx.strokeStyle = 'rgba(200,220,255,.6)'; ctx.lineWidth = 1; ctx.beginPath();
      drops.forEach(d => { d.y += d.v * dt / 1000; d.x -= 30 * dt / 1000; if (d.y > H) { d.y = -10; d.x = Math.random() * W; } ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 2, d.y + 8); });
      ctx.stroke(); if (rain <= 0) drops = [];
    }
    if (rainbow > 0 && !focus) rainbow -= dt / 30000;
  }
  function drawFestival(t, dt) {
    if (festival <= 0) return;
    // string lights across the top: slow, soft glow (no strobing)
    const cols = ['#FF8A7A', '#FFD166', '#7EE0B5', '#8EC5FF', '#D7A6FF'];
    for (let row = 0; row < 2; row++) {
      const y0 = H * (.06 + row * .1), sag = H * .07; ctx.strokeStyle = 'rgba(60,50,80,.7)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 0; x <= W; x += 6) { const u = (x % (W / 2)) / (W / 2); ctx.lineTo(x, y0 + Math.sin(u * Math.PI) * sag); } ctx.stroke();
      for (let i = 0; i < 14; i++) { const x = (i + .5 + row * .5) * W / 14, u = (x % (W / 2)) / (W / 2), y = y0 + Math.sin(u * Math.PI) * sag + 4, c = cols[(i + row) % 5], a = .65 + .3 * Math.sin(t / 900 + i);
        const gl = ctx.createRadialGradient(x, y, 0, x, y, 9); gl.addColorStop(0, rgba(c, a)); gl.addColorStop(1, rgba(c, 0)); ctx.fillStyle = gl; ctx.fillRect(x - 9, y - 9, 18, 18); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
    }
    if (!focus && Math.random() < (festival > 1 ? .045 : .008) * dt / 16) {
      const cx = W * (.15 + Math.random() * .7), cy = H * (.12 + Math.random() * .25), c = cols[Math.floor(Math.random() * 5)];
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, v = 40 + Math.random() * 30; fireworks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.4, c }); }
      if (opts.onFirework) opts.onFirework();
    }
    if (festival > 1 && !focus) festival = Math.max(1, festival - dt / 8000);
    fireworks = fireworks.filter(p => (p.life -= dt / 1000) > 0);
    fireworks.forEach(p => { p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 30 * dt / 1000; p.vx *= .985; ctx.fillStyle = rgba(p.c, clamp(p.life, 0, 1)); ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 7); ctx.fill(); });
  }
  function drawPuffs(tk, dt) {
    if (!focus && Math.random() < .03 * dt / 16) puffs.push({ x: tk.x0 + (tk.chim ? tk.chim[0] : 56) * tk.s, y: tk.base + (tk.chim ? tk.chim[1] : -118) * tk.s, r: 3, a: .5 });
    if (drive && Math.random() < .3) puffs.push({ x: tk.x0 - 72 * tk.s, y: tk.base - 10 * tk.s, r: 3, a: .5, back: true });
    puffs = puffs.filter(p => (p.a -= dt / 2600) > 0);
    puffs.forEach(p => { p.y -= dt / 1000 * (p.back ? 4 : 14); p.x -= dt / 1000 * (p.back ? 30 : 4); p.r += dt / 1000 * 6; ctx.fillStyle = `rgba(255,255,255,${p.a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); });
  }

  function draw(dt) {
    const t = last;
    if (drive) {
      drive.t += dt; const k = clamp(drive.t / drive.dur, 0, 1), nc = drive.from + drive.dist * ease(k);
      drive.dv = nc - cam; cam = nc;
      if (k >= 1) { const cb = drive.cb; drive = null; if (cb) cb(); }
    }
    phase += (phaseTarget - phase) * clamp(dt / 900, 0, 1);
    bus += (busTarget - bus) * clamp(dt / 700, 0, 1);
    const P = palAt(clamp(phase, 0, 4));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(P); drawHills(P); drawClouds(P, dt); drawCity(P); drawStreet(P); drawBus(P);
    const tk = drawTruck(P, t); drawPuffs(tk, dt); drawCustomer(tk, t, dt); drawFestival(t, dt); drawWeather(dt);
    // warm/cool light over everything for the time of day
    ctx.fillStyle = rgba(P.tint, .08); ctx.fillRect(0, 0, W, H);
    if (opts.onPalette && (frame++ % 20 === 0)) opts.onPalette(P);
  }
  function loop(now) {
    raf = 0; if (paused) return;
    const dt = Math.min(64, last ? now - last : 16); last = now;
    // Idle scenes run at ~30 fps to save battery; busy moments run at full rate.
    const busy = drive || (cust && cust.state !== 'wait') || festival > 1 || rain > 0 || fireworks.length || Math.abs(phase - phaseTarget) > .01;
    if (busy || (frame & 1) === 0) draw(busy ? dt : dt * 2); else frame++;
    if (focus && !busy) { return; } // calm, static frame while a question is open
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && !paused) raf = requestAnimationFrame(loop); }

  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(canvas); else window.addEventListener('resize', resize);
  // paused = asked by the game OR page hidden (kept apart so coming back to the app does not wake a paused scene)
  let wantPause = false, hiddenNow = false;
  function setPaused() { const p = wantPause || hiddenNow; paused = p; if (!p) { last = 0; kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  document.addEventListener('visibilitychange', () => { hiddenNow = document.hidden; setPaused(); });

  const api = {
    resize,
    setLevel(v, animate) { phaseTarget = PHASE[v] != null ? PHASE[v] : 4; if (!animate) phase = phaseTarget; kick(); },
    setMenu(list) { menu = list; kick(); },
    setDeco(d) { deco = d; kick(); },
    setBus(on, instant) { busTarget = on ? 1 : 0; if (instant) bus = busTarget; kick(); },
    rain(on) { rain = on ? 1.4 : 0; if (!on) drops = []; kick(); },
    rainbow(on) { rainbow = on ? 1.5 : 0; kick(); },
    festival(level) { festival = level; if (!level) fireworks = []; kick(); },
    drive(cb, dist) { cust = null; drive = { t: 0, dur: 1700, from: cam, dist: dist || W * 1.4, dv: 0, cb }; kick(); },
    customer(face, name) { cust = { face, name, x: W + 30, state: 'in', hop: 0 }; kick(); },
    customerLeave(happy) { if (cust) { cust.state = 'out'; cust.happy = happy; } kick(); },
    setFocus(f) { focus = f; kick(); },
    pause(p) { wantPause = p; setPaused(); },
    get driving() { return !!drive; }
  };
  resize(); kick();
  return api;
}

// ---------- Board particles (merge crumbs, sparkles, floating score) ----------
function createFX(canvas) {
  const ctx = canvas.getContext('2d'); let W = 0, H = 0, dpr = 1, parts = [], raf = 0, last = 0;
  function resize() { const b = canvas.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = b.width; H = b.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  function star(x, y, r) { ctx.beginPath(); for (let i = 0; i < 8; i++) { const rad = i % 2 ? r * .4 : r, a = i * Math.PI / 4; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } ctx.closePath(); ctx.fill(); }
  function loop(now) {
    const dt = Math.min(50, last ? now - last : 16) / 1000; last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    parts = parts.filter(p => (p.life -= dt) > 0);
    parts.forEach(p => {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.k === 'crumb') { p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; ctx.fillStyle = rgba(p.c, a); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      else if (p.k === 'star') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .94; p.vy *= .94; ctx.fillStyle = `rgba(255,236,150,${a})`; star(p.x, p.y, p.r * (0.6 + a * .4)); }
      else if (p.k === 'ring') { const r = p.r + (1 - a) * p.grow; ctx.strokeStyle = rgba(p.c, a * .7); ctx.lineWidth = 3 * a + 1; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke(); }
      else if (p.k === 'text') { p.y -= 34 * dt; ctx.globalAlpha = a; ctx.font = `bold ${p.size}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(59,42,26,.75)'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y); ctx.globalAlpha = 1; }
    });
    raf = parts.length ? requestAnimationFrame(loop) : 0; if (!raf) { ctx.clearRect(0, 0, W, H); last = 0; }
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(canvas);
  resize();
  return {
    resize,
    burst(x, y, color, level) {
      const big = Math.min(1, Math.log2(level) / 11), n = 8 + Math.round(big * 14);
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 140 * (0.6 + big); parts.push({ k: 'crumb', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 2 + Math.random() * 2.5, c: color, life: .6 + Math.random() * .3, max: .9 }); }
      for (let i = 0; i < 3 + Math.round(big * 5); i++) { const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 80; parts.push({ k: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 3, life: .55, max: .55 }); }
      parts.push({ k: 'ring', x, y, r: 10, grow: 30 + big * 30, c: color, life: .35, max: .35 });
      go();
    },
    text(x, y, text, color, size) { parts.push({ k: 'text', x, y, text, c: color || '#FFFFFF', size: size || 18, life: .9, max: .9 }); go(); },
    confetti() { const cols = ['#E8573C', '#F2C230', '#4FBF98', '#4F9BE0', '#E86A9A']; for (let i = 0; i < 60; i++) parts.push({ k: 'crumb', x: W / 2, y: H * .45, vx: (Math.random() - .5) * 520, vy: -200 - Math.random() * 260, r: 2.5 + Math.random() * 2.5, c: cols[i % 5], life: 1.4, max: 1.4 }); go(); }
  };
}

window.HSSScene = { createScene, createFX, PAINTS, palAt, PHASE };
})();
