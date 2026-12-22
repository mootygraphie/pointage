// Fusée vue de derrière : elle gagne un équipement par palier d'épargne et fonce vers la destination
const still = matchMedia('(prefers-reduced-motion: reduce)');
const lin = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/>${b ? `<stop offset=".5" stop-color="${b}"/>` : ''}<stop offset="1" stop-color="${c}"/></linearGradient>`;
function rear(n, i, fresh) {
  const g = (n, k, h) => n >= k ? `<g class="${fresh && k === n ? 'r-new' : ''}">${h}</g>` : '';
  const c=n>=19?['#ff9ed0','#8f3aff']:n>=14?['#7fd4ff','#3a6fd0']:['#ffc44d','#ff7d3c'],R=n>=10?48:40;
const noz=(x,y,r,on=1)=>`<g transform="translate(${x} ${y})">${on?`<circle class="r-au" r="${r*2.1}" fill="${c[1]}" opacity=".28"/>`:''}<circle r="${r+3}" fill="#3b2470"/><circle r="${r}" fill="${on?c[0]:'#22104a'}"/>${on?`<circle r="${r*.55}" fill="#fff"/>`:''}</g>`;
return `<g class="r-fly">${g(n,19,'<ellipse cy="-14" rx="112" ry="112" fill="none" stroke="#8f7ae0" stroke-width="12"/><ellipse cy="-14" rx="112" ry="112" fill="none" stroke="#ffd9ea" stroke-width="2.500" stroke-dasharray="4 15" class="r-rot"/>')}
${g(n,18,`<path d="M-26-20L-150 34-146 50-24 26z" fill="url(#b${i})"/><path d="M26-20L150 34 146 50 24 26z" fill="url(#b${i})"/><path d="M-150 34l4 16 14-3-3-19zM150 34l-4 16-14-3 3-19z" fill="#f58abb"/>`)}
${g(n,7,[-1,1].map(s=>`<g transform="scale(${s} 1)"><path d="M36-16h26" stroke="#cdb9e8" stroke-width="6"/><path d="M62-36l54 8v32l-54-6z" fill="#3a6fd0" stroke="#dbe8ff" stroke-width="1.500"/><path d="M62-19l54 7M80-33v34M98-30v32" stroke="#a9c9ff"/></g>`).join(''))}
${g(n,4,'<path d="M22-62l12-40" stroke="#e6dcf5" stroke-width="3"/><circle cx="34" cy="-104" r="5" fill="#ffc44d"/>')}
<path d="M-${R}-4L-15-78Q0-100 15-78L${R}-4z" fill="url(#h${i})"/>${g(n,5,`<path d="M-15-78Q0-100 15-78l5 13Q0-74-20-65z" fill="url(#k${i})"/>`)}
${g(n,9,'<path d="M-30-30L30-30l4 11H-34zM-24-46H24l2 6H-26z" fill="#7b52d9"/>')}${g(n,3,'<ellipse cy="-55" rx="8" ry="6" fill="#170a35" stroke="#cdb9e8" stroke-width="3"/>')}
${g(n,16,'<path d="M-12-66a12 11 0 0124 0z" fill="#b79cf5"/><path d="M0-72v-15" stroke="#fff" stroke-width="7" stroke-linecap="round"/>')}${g(n,13,'<path d="M-24-36a24 20 0 0148 0z" fill="#8ff0d2" opacity=".85"/><path d="M0-36v-11M0-44q-9 1-10-6 9-1 10 6zM0-41q8 1 9-6-8-1-9 6z" stroke="#0f6b58" fill="#1b9f86" stroke-width="1.500"/>')}
${g(n,2,`<path d="M-6-${R-4}L0-${R+42} 6-${R-4}z" fill="url(#k${i})"/><path d="M-${R-8} 22L-${R+34} 58-${R+28} 66-${R-20} 40zM${R-8} 22L${R+34} 58 ${R+28} 66 ${R-20} 40z" fill="url(#k${i})"/>`)}
${g(n,15,[-1,1].map(s=>`<circle cx="${s*(R+38)}" cy="22" r="15" fill="url(#b${i})"/>${noz(s*(R+38),22,8)}`).join(''))}
${g(n,6,[-1,1].map(s=>`<circle cx="${s*(R+14)}" cy="4" r="21" fill="url(#h${i})"/>${noz(s*(R+14),4,12)}`).join(''))}
${g(n,17,`<path d="M-32 34h64l-8 28h-48z" fill="url(#b${i})"/><path d="M-18 44h14v9h-14zM4 44h14v9h-14z" fill="#ffc44d"/>`)}
<circle r="${R}" fill="url(#h${i})"/>${g(n,11,`<circle r="${R-5}" fill="none" stroke="#3b2470" stroke-width="8"/><circle r="${R-5}" fill="none" stroke="#ff9e5c" stroke-width="2" stroke-dasharray="14 10"/>`)}<circle r="${R-11}" fill="#5a3bad"/>
${n>=10?[[-15,-12],[15,-12],[0,15]].map(p=>noz(p[0],p[1],10)).join(''):noz(0,0,16,n>=1)}
${g(n,8,`<g class="r-bl"><circle cx="-${R+3}" cy="-22" r="5" fill="#ff5c7f"/><circle cx="${R+3}" cy="-22" r="5" fill="#4fd8b4"/></g>`)}</g>
${[[-108,-96,.9],[112,-112,.8],[-128,96,1],[126,100,.9]].map(([x,y,z],q)=>g(n,12+q,`<g transform="translate(${x} ${y}) scale(${z})"><g class="r-dr" style="animation-delay:-${q*.9}s"><path d="M-22 4L0-10 22 4 0 10z" fill="#b79cf5"/><circle r="9" fill="#efe6fb"/><circle r="5" fill="${c[0]}"/></g></g>`)).join('')}`;
}

/** n : palier de 0 à 19 ; pct : avancement vers la destination ; fresh : anime le dernier équipement gagné */
export function rocket(n, pct, label, fresh) {
  const r = 14 + pct * 52, y = 92, X = r * 1.75, Y = r * .42, B = 2 + r * .1;
  // L'anneau fait le tour : moitié arrière sous la planète, moitié avant dessus
  const half = back => `<path d="M${-X} 0A${X} ${Y} 0 0 ${back} ${X} 0" fill="none" stroke="${back ? '#c98bb8' : '#ffd9ea'}" stroke-width="${B}"/>`;
  return `<svg class="ship" viewBox="0 20 375 384" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${label}"><defs>${lin('hR', '#fff', '#efe6fb', '#9f86cf')}${lin('bR', '#d7c5ff', '', '#6a48c0')}${lin('kR', '#ffb3d3', '', '#b93a78')}<radialGradient id="dR" cx=".34" cy=".3" r=".8"><stop stop-color="#ffc3dc"/><stop offset=".5" stop-color="#f58abb"/><stop offset="1" stop-color="#8f2a64"/></radialGradient><clipPath id="cR"><circle r="${r}"/></clipPath></defs>
  <g transform="translate(187 ${y}) rotate(-16)">${half(1)}<circle r="${r}" fill="url(#dR)"/><g clip-path="url(#cR)"><path d="M${-r} ${-r * .5}Q0 ${-r * .2} ${r} ${-r * .5}v${r * .2}Q0 ${r * .02} ${-r} ${-r * .3}z" fill="#ffd9ea" opacity=".28"/><ellipse cy="${r * .13}" rx="${X}" ry="${Y}" fill="none" stroke="#5c1440" stroke-width="${B}" opacity=".35"/></g>${half(0)}</g>
  <g transform="translate(187 283) scale(${Math.max(1.04, 1.5 - n * .024)})">${rear(n, 'R', fresh)}</g></svg>`;
}
let seed = 9, dist = 0, loop = 0;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, stars = Array.from({ length: 170 }, () => [rnd(), rnd(), rnd(), rnd()]);
/** Étoiles en hyperespace. S'arrête seule quand l'écran change ou que la scène n'est plus visible. */
export function fly(c, n) {
  const me = ++loop, x = c.getContext('2d'), v = n ? .55 + n * .05 : .12; let t0 = 0, seen = true, run = false, w = 0, h = 0, cy = 0;
  const paint = () => {
    const d = Math.min(2, devicePixelRatio || 1); if (c.clientWidth !== w || c.clientHeight !== h) { w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d;
      // Les étoiles jaillissent de la destination
      const b = c.parentElement.querySelector('.ship').getBoundingClientRect(), k = Math.min(b.width / 375, b.height / 384); cy = b.top - c.getBoundingClientRect().top + b.height / 2 - 120 * k; }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.lineCap = 'round'; const cx = w / 2, sp = Math.max(w, h * .75) * .34;
    for (const [a, b, z0, col] of stars) {
      const z = 1 - (z0 + dist * .42) % 1, z2 = Math.min(1, z + .035 + v * .05), A = a * 6.283, r = (.1 + b) * sp, q = r / z, q2 = r / z2; if (q > (w + h) * 1.2) continue;
      x.globalAlpha = Math.min(1, (1 - z) * 1.5); x.strokeStyle = col > .8 ? '#ffb3d3' : col > .6 ? '#a9c9ff' : '#fff'; x.lineWidth = .6 + (1 - z) * 2.4;
      x.beginPath(); x.moveTo(cx + Math.cos(A) * q2, cy + Math.sin(A) * q2); x.lineTo(cx + Math.cos(A) * q, cy + Math.sin(A) * q); x.stroke();
    }
    x.globalAlpha = 1;
  };
  const step = t => { if (me !== loop || !c.isConnected) { io.disconnect(); return; } if (!seen || still.matches) { run = false; return; } dist += Math.min(50, t - t0) / 1000 * v; t0 = t; paint(); requestAnimationFrame(step); };
  const go = () => { if (!run && !still.matches) { run = true; requestAnimationFrame(t => { t0 = t; step(t); }); } };
  const io = new IntersectionObserver(e => { if (me !== loop) return io.disconnect(); seen = e.at(-1).isIntersecting; if (seen) go(); }); io.observe(c); paint(); go();
}
