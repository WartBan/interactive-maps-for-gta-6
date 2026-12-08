// Our own vector glyphs for layers, pre-rendered once into sprites.
const GLYPHS = {
  gun(c, r) { // crosshair
    c.beginPath(); c.arc(0, 0, r * .52, 0, 7); c.stroke();
    c.beginPath();
    c.moveTo(-r * .85, 0); c.lineTo(-r * .25, 0); c.moveTo(r * .25, 0); c.lineTo(r * .85, 0);
    c.moveTo(0, -r * .85); c.lineTo(0, -r * .25); c.moveTo(0, r * .25); c.lineTo(0, r * .85); c.stroke();
  },
  car(c, r) { // side view: body, cabin, two wheels
    c.beginPath(); c.roundRect(-r * .78, -r * .08, r * 1.56, r * .4, r * .12); c.fill();
    c.beginPath(); c.moveTo(-r * .42, -r * .08); c.lineTo(-r * .24, -r * .42); c.lineTo(r * .3, -r * .42); c.lineTo(r * .5, -r * .08); c.closePath(); c.fill();
    for (const x of [-.44, .44]) { c.beginPath(); c.arc(x * r, r * .34, r * .17, 0, 7); c.fill(); }
  },
  card(c, r) {
    c.save(); c.rotate(-.22); c.beginPath(); c.roundRect(-r * .42, -r * .6, r * .84, r * 1.2, r * .14); c.fill(); c.restore();
  },
  hourglass(c, r) {
    c.beginPath(); c.moveTo(-r * .5, -r * .65); c.lineTo(r * .5, -r * .65); c.lineTo(-r * .5, r * .65); c.lineTo(r * .5, r * .65); c.closePath(); c.fill();
  },
  eye(c, r) {
    c.beginPath(); c.moveTo(-r * .8, 0); c.quadraticCurveTo(0, -r * .75, r * .8, 0); c.quadraticCurveTo(0, r * .75, -r * .8, 0); c.stroke();
    c.beginPath(); c.arc(0, 0, r * .25, 0, 7); c.fill();
  },
  paw(c, r) {
    c.beginPath(); c.ellipse(0, r * .25, r * .36, r * .3, 0, 0, 7); c.fill();
    for (const [x, y] of [[-.45, -.18], [-.16, -.48], [.16, -.48], [.45, -.18]]) { c.beginPath(); c.arc(x * r, y * r, r * .14, 0, 7); c.fill(); }
  },
  star(c, r) {
    c.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .32 : r * .72; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fill();
  },
  diamond(c, r) {
    c.beginPath(); c.moveTo(0, -r * .7); c.lineTo(r * .6, -r * .1); c.lineTo(0, r * .7); c.lineTo(-r * .6, -r * .1); c.closePath(); c.fill();
  },
  shirt(c, r) {
    c.beginPath(); c.moveTo(-r * .3, -r * .6); c.lineTo(-r * .75, -r * .3); c.lineTo(-r * .55, 0); c.lineTo(-r * .35, -r * .1); c.lineTo(-r * .35, r * .62);
    c.lineTo(r * .35, r * .62); c.lineTo(r * .35, -r * .1); c.lineTo(r * .55, 0); c.lineTo(r * .75, -r * .3); c.lineTo(r * .3, -r * .6);
    c.quadraticCurveTo(0, -r * .3, -r * .3, -r * .6); c.fill();
  },
  dollar(c, r) {
    c.font = `800 ${r * 1.3}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, r * .05);
  },
  chest(c, r) { // treasure chest
    c.beginPath(); c.roundRect(-r * .7, -r * .15, r * 1.4, r * .75, r * .08); c.fill();
    c.beginPath(); c.moveTo(-r * .7, -r * .2); c.quadraticCurveTo(0, -r * .85, r * .7, -r * .2); c.closePath(); c.fill();
    c.save(); c.fillStyle = 'rgba(12,6,28,.92)'; c.fillRect(-r * .12, -r * .22, r * .24, r * .3); c.restore();
  },
  flamingo(c, r) { // standing bird: body, S-neck, head, leg
    c.beginPath(); c.ellipse(-r * .12, r * .05, r * .42, r * .24, -.25, 0, 7); c.fill();
    c.beginPath(); c.moveTo(r * .2, -r * .05); c.quadraticCurveTo(r * .55, -r * .3, r * .3, -r * .55); c.quadraticCurveTo(r * .15, -r * .75, r * .38, -r * .78); c.stroke();
    c.beginPath(); c.arc(r * .4, -r * .76, r * .1, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-r * .1, r * .25); c.lineTo(-r * .1, r * .85); c.stroke();
  },
  camera(c, r) {
    c.beginPath(); c.roundRect(-r * .72, -r * .38, r * 1.44, r * .95, r * .14); c.fill();
    c.beginPath(); c.roundRect(-r * .25, -r * .58, r * .5, r * .25, r * .06); c.fill();
    c.save(); c.fillStyle = 'rgba(12,6,28,.92)'; c.beginPath(); c.arc(0, r * .1, r * .3, 0, 7); c.fill(); c.restore();
  },
  spray(c, r) { // spray can with a puff
    c.beginPath(); c.roundRect(-r * .28, -r * .25, r * .56, r * 1.0, r * .1); c.fill();
    c.beginPath(); c.roundRect(-r * .12, -r * .45, r * .24, r * .2, r * .04); c.fill();
    for (const [x, y] of [[.45, -.55], [.62, -.38], [.55, -.72], [.75, -.6]]) { c.beginPath(); c.arc(x * r, y * r, r * .07, 0, 7); c.fill(); }
  },
  box(c, r) { // package
    c.beginPath(); c.moveTo(0, -r * .7); c.lineTo(r * .65, -r * .35); c.lineTo(r * .65, r * .4); c.lineTo(0, r * .75); c.lineTo(-r * .65, r * .4); c.lineTo(-r * .65, -r * .35); c.closePath(); c.fill();
    c.save(); c.strokeStyle = 'rgba(12,6,28,.92)'; c.lineWidth = r * .12;
    c.beginPath(); c.moveTo(-r * .65, -r * .35); c.lineTo(0, 0); c.lineTo(r * .65, -r * .35); c.moveTo(0, 0); c.lineTo(0, r * .75); c.stroke(); c.restore();
  },
  meteor(c, r) { // rock with a trail
    c.beginPath(); c.arc(r * .2, r * .2, r * .38, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-r * .1, -r * .05); c.lineTo(-r * .75, -r * .7); c.moveTo(r * .05, -r * .2); c.lineTo(-r * .4, -r * .8); c.moveTo(-r * .2, r * .1); c.lineTo(-r * .8, -r * .35); c.stroke();
  },
  dot(c, r) { c.beginPath(); c.arc(0, 0, r * .3, 0, 7); c.fill(); }
};

export function drawBadge(ctx, x, y, size, color, glyph, state = 0) {
  // state: 0 normal, 1 found, 2 spoiler (hidden content), 3 not yet / no longer open (grey),
  // 4 only inside a story mission (amber flag)
  const r = size / 2;
  if (state === 3) color = '#8d8aa6';
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = state === 1 ? .55 : state === 3 ? .6 : 1;
  ctx.fillStyle = 'rgba(12,6,28,.92)';
  ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, 7); ctx.fill();
  ctx.lineWidth = Math.max(2, size * .09); ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(0, 0, r - ctx.lineWidth / 2 - 1, 0, 7); ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, size * .075); ctx.lineCap = 'round';
  if (state === 2) {
    ctx.font = `800 ${r}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, r * .05);
  } else (GLYPHS[glyph] || GLYPHS.dot)(ctx, r * .78);
  if (state === 4) {
    ctx.fillStyle = '#ffb547'; ctx.beginPath(); ctx.arc(r * .62, -r * .62, r * .38, 0, 7); ctx.fill();
    ctx.fillStyle = '#0c061c'; ctx.font = `900 ${r * .55}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', r * .62, -r * .58);
  }
  if (state === 1) {
    ctx.globalAlpha = 1; ctx.fillStyle = '#2fe39b';
    ctx.beginPath(); ctx.arc(r * .62, r * .62, r * .38, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0c061c'; ctx.lineWidth = Math.max(1.5, size * .07);
    ctx.beginPath(); ctx.moveTo(r * .45, r * .63); ctx.lineTo(r * .58, r * .76); ctx.lineTo(r * .8, r * .48); ctx.stroke();
  }
  ctx.restore();
}

// Sprites keyed by color|glyph|state at device pixel ratio.
const cache = new Map();
export function sprite(color, glyph, state, cssSize, dpr) {
  const key = color + glyph + state + cssSize + dpr;
  let s = cache.get(key);
  if (s) return s;
  const px = Math.ceil(cssSize * dpr) + 2;
  s = document.createElement('canvas'); s.width = s.height = px;
  drawBadge(s.getContext('2d'), px / 2, px / 2, cssSize * dpr, color, glyph, state);
  cache.set(key, s);
  return s;
}

export function iconURL(color, glyph, size = 28) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  drawBadge(c.getContext('2d'), size, size, size * 2, color, glyph, 0);
  return c.toDataURL('image/png');
}
