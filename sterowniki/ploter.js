// Model 3D plotera i szafy. Jedna definicja części, różne ujęcia. Jednostka = 100 mm; oś X programu = x,
// oś Y programu = z, góra = y.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const Q = Math.PI / 2, ACC = '#ff4f12';
// napisy na częściach tym samym pismem co strona (--txt ze styl.css)
const PISMO = getComputedStyle(document.documentElement).getPropertyValue('--txt') || 'sans-serif';
await Promise.race([document.fonts.load(`600 80px ${PISMO}`).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
const stoi = matchMedia('(prefers-reduced-motion:reduce)').matches;
const MATERIALY = {alu: ['#c9ced4', .32, .92], dark: ['#22252b', .5, .35], black: ['#121317', .62, .1], top: ['#b9bdc2', .7, 0],
  steel: ['#e4e7ea', .18, 1], accent: [ACC, .42, .05], brass: ['#c9a25a', .3, .9], belt: ['#0d0e10', .85, 0], white: ['#f6f6f4', .5, 0],
  drive: ['#3a3f4a', .45, .4], yellow: ['#ffc81e', .5, 0], red: ['#d3241c', .38, .05], green: ['#1f9d57', .4, 0], blue: ['#1668c7', .4, 0], blank: ['#eef0f3', .65, 0]};

/* ---------- części wspólne ---------- */
function czesci() {
  const mats = {};
  const M = n => mats[n] ||= new T.MeshStandardMaterial({color: MATERIALY[n][0], roughness: MATERIALY[n][1], metalness: MATERIALY[n][2]});
  const add = (g, geo, m, x = 0, y = 0, z = 0, r) => { const o = new T.Mesh(geo, typeof m === 'string' ? M(m) : m); o.position.set(x, y, z); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const box = (g, w, h, d, m, x, y, z, rad = .025) => add(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);
  const cyl = (g, r, h, m, x, y, z, rot, r2) => add(g, new T.CylinderGeometry(r2 ?? r, r, h, 36), m, x, y, z, rot);
  // napis narysowany na ściance części
  const napis = (g, text, w, h, x, y, z, {color = '#15171b', size = .62, weight = 600} = {}) => {
    const cv = document.createElement('canvas'); cv.height = 128; cv.width = Math.round(128 * w / h); const c = cv.getContext('2d');
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${weight} ${128 * size}px ${PISMO}`;
    c.fillText(text, cv.width / 2, 68, cv.width - 6);
    const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({map, transparent: true, toneMapped: false})); o.position.set(x, y, z); g.add(o); return o; };
  const grupa = (g, x = 0, y = 0, z = 0, r) => { const o = new T.Group(); o.position.set(x, y, z); if (r) o.rotation.set(...r); g.add(o); return o; };
  return {M, add, box, cyl, napis, grupa};
}

// miękki cień na podłodze: rozmyte prostokąty narysowane raz, bez ostrych krawędzi i bez smug
function cien(scene, y, pola, rozmiar = 16) {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), k = N / rozmiar;
  for (const [x, z, w, d, blur, a] of pola) { c.shadowColor = `rgba(24,28,40,${a})`; c.shadowBlur = blur * k; c.shadowOffsetX = N * 2; c.fillStyle = '#000';
    c.fillRect((x - w / 2 + rozmiar / 2) * k - N * 2, (z - d / 2 + rozmiar / 2) * k, w * k, d * k); }
  const map = new T.CanvasTexture(cv);
  const o = new T.Mesh(new T.PlaneGeometry(rozmiar, rozmiar), new T.MeshBasicMaterial({map, transparent: true, depthWrite: false, toneMapped: false}));
  o.rotation.x = -Q; o.position.y = y; scene.add(o);
}

/* ---------- scena: światło, kamera, obracanie, ruch tylko na ekranie ---------- */
function scena(host, {cienie = 2048, az, el, dist, look, waska = 1.28, obrot = Infinity}) {
  const R = new T.WebGLRenderer({antialias: true, alpha: true});
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  R.toneMapping = T.ACESFilmicToneMapping;
  host.append(R.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, .1, 200);
  scene.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .62;
  const sun = new T.DirectionalLight(0xfff4e6, 2.9); sun.position.set(-7, 15, 5); sun.castShadow = true;
  Object.assign(sun.shadow, {radius: 5, bias: -.0006, normalBias: .02}); sun.shadow.mapSize.set(cienie, cienie);
  Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 40}); scene.add(sun);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'pin'); svg.setAttribute('aria-hidden', 'true'); host.append(svg);
  let W = 1, H = 1, drag, vis = true, kat = az;
  const size = () => { W = host.clientWidth; H = host.clientHeight; R.setSize(W, H, false); cam.aspect = W / H; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); cam.updateProjectionMatrix(); };
  const cel = new T.Vector3(...look);
  const ustaw = () => { const d = dist * Math.max(1, waska / (W / H)); cam.position.set(cel.x + Math.sin(kat) * Math.cos(el) * d, cel.y + Math.sin(el) * d, cel.z + Math.cos(kat) * Math.cos(el) * d); cam.lookAt(cel); };
  const c = R.domElement; c.style.touchAction = 'pan-y'; c.style.cursor = 'grab';
  c.onpointerdown = e => { drag = [e.clientX, kat]; c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => { if (drag) kat = Math.max(az - obrot, Math.min(az + obrot, drag[1] - (e.clientX - drag[0]) * .006)); };
  c.onpointerup = c.onpointercancel = () => drag = null;
  new IntersectionObserver(e => vis = e.at(-1).isIntersecting).observe(host); new ResizeObserver(size).observe(host); size();
  const v = new T.Vector3();
  const naEkran = (obiekt, p) => { v.copy(p); obiekt.localToWorld(v).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  let opisz = () => {};
  const uruchom = klatka => { let last = performance.now(), pierwsza = true;
    R.setAnimationLoop(now => { const dt = Math.min(.05, (now - last) / 1000); last = now; if (!vis && !pierwsza) return;
      klatka(dt); ustaw(); scene.updateMatrixWorld(); cam.updateMatrixWorld(); R.render(scene, cam); opisz();
      if (pierwsza) { pierwsza = false; host.classList.add('zyje'); } }); };
  const el_ = (n, a, t) => { const o = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) o.setAttribute(k, a[k]); if (t !== undefined) o.textContent = t; svg.append(o); return o; };
  // numery: kółko odsunięte od części, kółka nie nachodzą na siebie i nie wychodzą poza ekran
  const numery = lista => { const o = lista.map(([n, obiekt, p, dx, dy]) => ({obiekt, p: new T.Vector3(...p), dx, dy, linia: el_('path', {}), kropka: el_('circle', {r: 3, class: 'dot'}), kolo: el_('circle', {r: 14, class: 'nr-kolo'}), liczba: el_('text', {class: 'nr-liczba'}, n)}));
    return () => { const k = Math.min(1, W / 720), r = W < 480 ? 11 : 14;
      for (const q of o) { [q.x, q.y] = naEkran(q.obiekt, q.p); q.X = q.x + q.dx * k; q.Y = q.y + q.dy * k; }
      for (let i = 0; i < 8; i++) for (const a of o) { for (const b of o) if (a !== b) { const d = Math.hypot(a.X - b.X, a.Y - b.Y) || 1, m = 2 * r + 6; if (d < m) { a.X += (a.X - b.X) / d * (m - d) / 2; a.Y += (a.Y - b.Y || 1) / d * (m - d) / 2; } }
        a.X = Math.max(r + 2, Math.min(W - r - 2, a.X)); a.Y = Math.max(r + 2, Math.min(H - r - 2, a.Y)); }
      for (const q of o) { q.linia.setAttribute('d', `M${q.x} ${q.y}L${q.X} ${q.Y}`); q.kropka.setAttribute('cx', q.x); q.kropka.setAttribute('cy', q.y);
        q.kolo.setAttribute('cx', q.X); q.kolo.setAttribute('cy', q.Y); q.kolo.setAttribute('r', r); q.liczba.setAttribute('x', q.X); q.liczba.setAttribute('y', q.Y + 4.5); } }; };
  // podpisy w dwóch kolumnach przy brzegach, każdy na swojej wysokości
  const podpisy = lista => { const o = lista.map(([text, obiekt, p, strona, wys]) => ({obiekt, p: new T.Vector3(...p), strona, wys, linia: el_('path', {}), kropka: el_('circle', {r: 3, class: 'dot'}), napis: el_('text', {class: 'podpis', 'text-anchor': strona > 0 ? 'end' : 'start'}, text)}));
    return () => { for (const q of o) { const [x, y] = naEkran(q.obiekt, q.p), X = q.strona > 0 ? W - 10 : 10, Y = H * q.wys, dl = q.napis.getComputedTextLength();
        q.napis.setAttribute('x', X); q.napis.setAttribute('y', Y + 5); q.linia.setAttribute('d', `M${X - q.strona * (dl + 8)} ${Y}h${-q.strona * 10}L${x} ${y}`); q.kropka.setAttribute('cx', x); q.kropka.setAttribute('cy', y); } }; };
  return {scene, uruchom, numery, podpisy, opisy: f => opisz = f};
}

/* ---------- ploter ---------- */
function zbuduj(S, rysunek, obudowany) {
  const {add, box, cyl, grupa} = czesci(), {scene} = S;
  // profil aluminiowy 40 × 40 z rowkami
  const prof = (() => { const s = new T.Shape(), a = .2, o = .045, d = .085, w = .1, q = [[-a, -a], [-o, -a], [-o, -a + .04], [-w, -a + .04], [-w * .5, -a + d + .03], [w * .5, -a + d + .03], [w, -a + .04], [o, -a + .04], [o, -a]];
    let first = 1; for (let k = 0; k < 4; k++) { const c = Math.cos(k * Q), n = Math.sin(k * Q); for (const [x, y] of q) { const X = x * c - y * n, Y = x * n + y * c; first ? s.moveTo(X, Y) : s.lineTo(X, Y); first = 0; } } return s; })();
  const bar = (g, len, x, y, z, rot) => { const e = new T.ExtrudeGeometry(prof, {depth: len, bevelEnabled: false}); e.translate(0, 0, -len / 2); return add(g, e, 'alu', x, y, z, rot); };
  const root = grupa(scene);
  for (const s of [-1, 1]) { bar(root, 8.4, 0, -.3, s * 4.0, [0, Q, 0]); bar(root, 7.6, s * 4.0, -.3, 0); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) { bar(root, 1.1, a * 4, -1.05, b * 4, [Q, 0, 0]); cyl(root, .2, .09, 'black', a * 4, -1.71, b * 4); cyl(root, .1, .14, 'steel', a * 4, -1.62, b * 4); box(root, .3, .3, .06, 'dark', a * 4, -.66, b * 3.76); }
  box(root, 8.4, .16, 8.4, 'top', 0, -.02, 0, .03);
  cien(scene, -1.757, [[0, 0, 7.6, 7.6, 2.2, .2], [0, 0, 8.4, 8.4, .8, .1], ...[-4, 4].flatMap(x => [-4, 4].map(z => [x, z, .4, .4, .5, .38]))]);
  // kartka z żywym rysunkiem
  const N = 1600, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d');
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  const sheet = add(root, new T.PlaneGeometry(6.3, 6.3), new T.MeshStandardMaterial({map: tex, roughness: .95}), 0, .072, 0, [-Q, 0, 0]);
  sheet.castShadow = false;
  const blank = () => { c.fillStyle = '#fff'; c.fillRect(0, 0, N, N); c.strokeStyle = '#e2e5e9'; c.lineWidth = 2.4; const m = N * .15 / 6.3, st = N / 6.3; c.beginPath(); for (let i = 0; i <= 12; i++) { const p = m + i * st / 2; c.moveTo(p, m); c.lineTo(p, N - m); c.moveTo(m, p); c.lineTo(N - m, p); } c.stroke(); c.lineWidth = 3; c.strokeRect(m, m, N - 2 * m, N - 2 * m); tex.needsUpdate = true; };
  const pt = t => { const a = t * Math.PI * 2, r = 1.72 + .92 * Math.cos(a * 11), w = a * 4; return [r * Math.cos(w), r * Math.sin(w)]; };
  const px = v => (v / 6.3 + .5) * N;
  const ink = (a, b) => { c.strokeStyle = rysunek; c.lineWidth = 13; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (let i = Math.floor(a * 4000); i <= Math.ceil(b * 4000); i++) { const [x, z] = pt(Math.min(i / 4000, b)); c.lineTo(px(x), px(z)); } c.stroke(); tex.needsUpdate = true; };
  // napęd paskowy: szyna z rowkiem, pasek, bloki końcowe, silnik z enkoderem
  const motor = (g, x, y, z) => { const m = grupa(g, x, y, z); box(m, .44, .44, .5, 'black', 0, 0, .25, .06); box(m, .45, .45, .08, 'steel', 0, 0, .02, .06); box(m, .45, .45, .08, 'steel', 0, 0, .5, .06); box(m, .36, .36, .2, 'dark', 0, 0, .64, .05); for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(m, .025, .03, 'dark', a * .16, b * .16, -.03, [Q, 0, 0]); };
  const rail = (g, len, w) => { box(g, len, .16, w, 'alu', 0, 0, 0, .02); for (const s of [-1, 1]) cyl(g, .055, len, 'steel', 0, .1, s * w * .36, [0, 0, Q]); box(g, len, .02, w * .3, 'belt', 0, .115, 0, .004); for (const s of [-1, 1]) { box(g, .34, .34, w + .08, 'dark', s * (len / 2 + .12), .05, 0, .04); for (const q of [-1, 1]) cyl(g, .035, .02, 'steel', s * (len / 2 + .12), .225, q * w * .32); } };
  const rx = grupa(root, 0, .3, 3.72); rail(rx, 7.6, .52); motor(rx, -4.02, .05, .32);
  const ax = grupa(root, 0, .26, -3.72); box(ax, 7.6, .1, .4, 'alu', 0, 0, 0); for (const s of [-1, 1]) cyl(ax, .055, 7.6, 'steel', 0, .09, s * .14, [0, 0, Q]);
  for (const x of [-3, 0, 3]) for (const [z, h] of [[3.72, .16], [-3.72, .15]]) box(root, .5, h, .5, 'dark', x, .13, z);
  const sensor = (g, x, y, z, rot, czolo = 'accent') => { const s = grupa(g, x, y, z, rot); cyl(s, .045, .34, 'steel', 0, 0, 0); cyl(s, .047, .06, czolo, 0, .19, 0); box(s, .16, .03, .16, 'dark', 0, -.02, 0, .01); return s; };
  for (const s of [-1, 1]) sensor(root, s * 3.45, .3, 4.12);
  const bridge = grupa(root);
  for (const z of [3.72, -3.72]) { box(bridge, .9, .12, .56, 'dark', 0, .5, z); box(bridge, .7, .56, .1, 'alu', 0, .83, z + Math.sign(z) * -.2); for (const a of [-.32, .32]) for (const b of [-.18, .18]) cyl(bridge, .035, .03, 'steel', a, .575, z + b); }
  const by = grupa(bridge, 0, 1.16, 0, [0, Q, 0]); rail(by, 7.5, .52); motor(by, -3.98, .05, .32);
  for (const s of [-1, 1]) sensor(bridge, -.42, 1.12, s * 3.3);
  const car = grupa(bridge);
  box(car, .56, .12, .8, 'dark', 0, 1.36, 0); for (const a of [-.2, .2]) for (const b of [-.3, .3]) cyl(car, .035, .03, 'steel', a, 1.43, b);
  box(car, .08, 1.02, .62, 'alu', .33, .98, 0); box(car, .06, .84, .12, 'steel', .4, .94, 0, .01);
  box(car, .34, .06, .5, 'dark', .55, 1.44, 0); cyl(car, .17, .36, 'black', .62, 1.27, 0); cyl(car, .175, .03, 'brass', .62, 1.46, 0); cyl(car, .175, .03, 'brass', .62, 1.08, 0);
  // dwa czujniki flamastra: świeci ten, przy którym stoi blaszka na uchwycie
  const lampka = [.96, .87].map(y => { const s = sensor(car, .5, y, .36, [Q, 0, 0], 'black'); s.scale.setScalar(.8);
    const led = new T.MeshStandardMaterial({color: '#3a3f4a', roughness: .4, toneMapped: false}); cyl(car, .042, .045, led, .5, y, .55, [Q, 0, 0]); return led; });
  const pen = grupa(car); box(pen, .3, .16, .24, 'dark', .55, .72, 0, .03); cyl(pen, .03, .3, 'steel', .62, .98, 0); cyl(pen, .085, .5, 'white', .62, .57, 0); cyl(pen, .092, .16, 'accent', .62, .5, 0); cyl(pen, .03, .1, 'accent', .62, .27, 0, null, .085); cyl(pen, .012, .07, new T.MeshStandardMaterial({color: rysunek}), .62, .2, 0, null, .024);
  box(pen, .06, .03, .24, 'steel', .5, .96, .18, .008); box(pen, .04, .26, .05, 'steel', .5, .84, .08, .008);
  class Helix extends T.Curve { getPoint(t) { const a = t * Math.PI * 14; return new T.Vector3(Math.cos(a) * .07, t * .24, Math.sin(a) * .07); } }
  add(car, new T.TubeGeometry(new Helix(), 160, .011, 6), 'steel', .62, .82, 0);
  // prowadniki kabli: ogniwa liczone z położenia osi
  const chain = (g, n, step, r, m) => { const l = [...Array(n)].map(() => box(g, step * .86, .13, .22, m, 0, 0, 0, .03)); return (fixed, moving, place) => { const L = n * step, b = (moving + fixed + L - Math.PI * r) / 2; l.forEach((o, i) => { let s = (i + .5) * step; const A = b - fixed; let u, v, a; if (s < A) { u = fixed + s; v = 0; a = 0; } else if (s < A + Math.PI * r) { const f = (s - A) / r; u = b + Math.sin(f) * r; v = r - Math.cos(f) * r; a = f; } else { u = b - (s - A - Math.PI * r); v = 2 * r; a = Math.PI; } place(o, u, v, a); }); }; };
  const chX = chain(root, 42, .15, .3, 'black'), chY = chain(bridge, 42, .15, .26, 'black');
  box(root, 6.4, .03, .3, 'alu', .6, .1, 4.6, .01); box(bridge, .3, .03, 6.2, 'alu', -.62, 1.12, .2, .01);
  box(bridge, .2, .06, 1.05, 'dark', 0, .72, 4.2); box(car, .5, .05, .24, 'dark', -.4, 1.72, 0); box(car, .06, .32, .24, 'dark', -.17, 1.57, 0);
  const pose = (x, z) => { const mx = x - .62; bridge.position.x = mx; car.position.z = z;
    chX(-1.2, mx, (o, u, v, a) => { o.position.set(u, .18 + v, 4.6); o.rotation.z = a; });
    chY(-.6, z, (o, u, v, a) => { o.position.set(-.62, 1.2 + v, u); o.rotation.order = 'YZX'; o.rotation.set(0, -Q, a); }); };
  if (obudowany) obudowa(root, add, box);
  return {root, bridge, car, pen, lampka, pose, pt, ink, blank};
}

// przezroczysta obudowa nad całym ruchem: cienkie krawędzie, z przodu dwuskrzydłowe drzwiczki
function obudowa(root, add, box) {
  const X = 4.55, Z0 = -4.4, Z1 = 5.0, Y0 = -.08, Y1 = 2.35, Zs = (Z0 + Z1) / 2, H = Y1 - Y0, Ys = (Y0 + Y1) / 2;
  const szyba = new T.MeshStandardMaterial({color: '#a9c8e4', roughness: .08, transparent: true, opacity: .07, depthWrite: false, side: T.DoubleSide});
  const tafla = (w, h, x, y, z, rot) => { const o = add(root, new T.PlaneGeometry(w, h), szyba, x, y, z, rot); o.castShadow = o.receiveShadow = false; };
  tafla(2 * X, H, 0, Ys, Z0); tafla(2 * X, H, 0, Ys, Z1); for (const s of [-1, 1]) tafla(Z1 - Z0, H, s * X, Ys, Zs, [0, Q, 0]);
  tafla(2 * X, Z1 - Z0, 0, Y1, Zs, [-Q, 0, 0]);
  const g = .03, listwa = (w, h, d, x, y, z, m = 'alu') => { box(root, w, h, d, m, x, y, z, .012).castShadow = false; };
  for (const x of [-X, X]) { for (const z of [Z0, Z1]) listwa(g, H, g, x, Ys, z); for (const y of [Y0, Y1]) listwa(g, g, Z1 - Z0, x, y, Zs); }
  for (const z of [Z0, Z1]) for (const y of [Y0, Y1]) listwa(2 * X, g, g, 0, y, z);
  for (const s of [-1, 1]) {
    for (const y of [Y0 + .12, Y1 - .12]) listwa(3.1, .025, .03, s * 1.6, y, Z1 + .03, 'drive');
    for (const x of [.05, 3.15]) listwa(.025, H - .24, .03, s * x, Ys, Z1 + .03, 'drive');
    listwa(.09, .6, .1, s * .28, Y1 - .62, Z1 + .09, 'drive');
    for (const y of [Y0 + .5, Y1 - .5]) listwa(.14, .3, .09, s * 3.17, y, Z1 + .06, 'steel');
  }
}

const UJECIA = {
  calosc: {az: .72, el: .56, dist: 31.5, look: [0, -.75, 0], cienie: 2048, start: .62},
  wozek: {az: 1.06, el: .2, dist: 6.6, look: [0, .84, .5], cienie: 2048, waska: 1.1, obrot: .5, start: .31},
};

export function ploter(host, widok = 'calosc') {
  const u = UJECIA[widok], S = scena(host, u), p = zbuduj(S, ACC, widok === 'calosc');
  let t = stoi ? 1 : u.start, done = 0, hold = 0, dol = false, jedzie = !stoi, z = 0;
  p.blank(); p.ink(0, t); done = t; p.pose(0, .5);
  const lampki = () => p.lampka.forEach((m, i) => { const on = (i === 1) === dol; m.color.set(on ? ACC : '#3a3f4a'); m.emissive.set(on ? ACC : '#000000'); m.emissiveIntensity = on ? .9 : 0; });
  if (widok === 'calosc') S.opisy(S.numery([
    [1, p.root, [-4.02, .4, 4.45], -46, 62], [2, p.root, [-2.2, .46, 3.72], 8, 92], [3, p.root, [1.6, .36, -3.72], 40, -84],
    [4, p.bridge, [0, 1.42, -1.9], -30, -96], [5, p.bridge, [0, 1.45, 4.3], -108, -92], [6, p.car, [.62, 1.45, 0], 66, -112],
    [7, p.root, [3.45, .5, 4.12], 46, 70], [8, p.root, [2.5, .08, 1.9], 118, 40], [15, p.root, [.8, 2.35, -4.4], 30, -62]]));
  if (widok === 'wozek') S.opisy(S.podpisy([
    ['elektromagnes', p.car, [.76, 1.3, 0], 1, .14], ['sprężyna', p.car, [.66, .94, -.04], 1, .42], ['flamaster', p.pen, [.68, .45, -.04], 1, .7],
    ['czujnik „góra”', p.car, [.52, .96, .38], -1, .34], ['czujnik „dół”', p.car, [.52, .87, .38], -1, .58]]));
  S.uruchom(dt => {
    if (widok === 'wozek') { z += ((dol ? -.09 : 0) - z) * (stoi ? 1 : Math.min(1, dt * 12)); p.pen.position.y = z; lampki(); return; }
    if (jedzie) { if (t < 1) { t = Math.min(1, t + dt / 70); p.ink(done, t); done = t; } else if ((hold += dt) > 6) { hold = 0; t = done = 0; p.blank(); } }
    dol = t < 1; p.pen.position.y = dol ? -.09 : 0; lampki(); p.pose(...p.pt(t));
  });
  // włączony ruch przy gotowym rysunku zaczyna od razu nowy
  return {ruch: wlacz => { jedzie = wlacz; if (wlacz && t >= 1) hold = 7; }, flamaster: d => { dol = !!d; }};
}

/* ---------- szafa z tych samych materiałów ---------- */
export function szafa(host) {
  // na wąskim ekranie drzwi stoją pod szafą, żeby części były większe
  const waski = host.clientWidth < 560;
  const S = scena(host, {az: .22, el: .1, dist: 25, look: [0, waski ? .45 : -.15, .3], waska: waski ? 1.08 : 1.75, obrot: .6, cienie: 2048}), {M, box, cyl, napis, grupa} = czesci();
  const root = grupa(S.scene, 0, .15, 0);
  cien(S.scene, waski ? -6.35 : -3.2, waski ? [[0, .2, 3.2, 1, 1.4, .22]] : [[-1.5, .2, 8, 1, 1.4, .22], [4.2, .2, 3.2, 1, 1.4, .22]], 18);
  // obudowa i płyta montażowa z dwiema szynami
  const tyl = grupa(root, waski ? 0 : -1.75, waski ? 3.3 : 0, 0);
  box(tyl, 8.2, 6, .2, 'top', 0, 0, -.2, .06); box(tyl, 7.7, 5.5, .1, 'white', 0, 0, -.04, .03);
  for (const [w, h, x, y] of [[8.2, .14, 0, 2.93], [8.2, .14, 0, -2.93], [.14, 6, -4.03, 0], [.14, 6, 4.03, 0]]) box(tyl, w, h, .9, 'top', x, y, .18, .05);
  for (const y of [1.35, -1.15]) { box(tyl, 7.5, .36, .08, 'steel', 0, y, .05, .01); for (let i = -7; i <= 7; i++) box(tyl, .16, .07, .02, 'dark', i * .48, y, .1, .005); }
  for (const x of [-3.7, 3.7]) for (const y of [-2.55, 2.55]) cyl(tyl, .07, .05, 'steel', x, y, .03, [Q, 0, 0]);
  // koryta kablowe
  for (const y of [.12, -2.42]) { box(tyl, 7.4, .3, .34, 'blank', 0, y, .18, .02); for (let i = -18; i <= 18; i++) box(tyl, .05, .31, .02, 'top', i * .2, y, .36, .004); }
  const zaciski = (g, n, w, y, z) => { for (let i = 0; i < n; i++) cyl(g, .045, .06, 'steel', (i - (n - 1) / 2) * w, y, z, [Q, 0, 0]); };
  const zasilacz = x => { const g = grupa(tyl, x, 1.45, .5); box(g, 1.35, 1.7, .8, 'alu', 0, 0, 0, .07); box(g, 1.2, .4, .82, 'dark', 0, .55, .01, .03); zaciski(g, 5, .2, .55, .43); box(g, 1.2, .26, .82, 'dark', 0, -.66, .01, .03); zaciski(g, 5, .2, -.66, .43); napis(g, '24 V', .9, .36, 0, -.02, .405, {size: .75}); cyl(g, .04, .03, 'green', .5, .25, .41, [Q, 0, 0]); return g; };
  const z1 = zasilacz(-2.9), z2 = zasilacz(-1.05);
  const przek = grupa(tyl, 1.3, 1.4, .5); box(przek, .75, 1.6, .75, 'yellow', 0, 0, 0, .07); box(przek, .62, .34, .77, 'dark', 0, .52, .01, .03); zaciski(przek, 3, .18, .52, .4); box(przek, .62, .34, .77, 'dark', 0, -.52, .01, .03); zaciski(przek, 3, .18, -.52, .4); cyl(przek, .09, .04, 'red', 0, 0, .39, [Q, 0, 0]);
  const ster = grupa(tyl, -2.75, -1.15, .55); box(ster, 1.6, 1.9, .9, 'dark', 0, 0, 0, .09); box(ster, 1.4, .5, .92, 'black', 0, -.55, .01, .03); for (const x of [-.36, .36]) box(ster, .5, .34, .06, 'steel', x, -.55, .47, .02);
  napis(ster, 'Lenze c520', 1.3, .3, 0, .66, .46, {color: '#e9ecf4'}); for (const [t, y, m] of [['RDY', .28, 'green'], ['ERR', .02, 'top']]) { cyl(ster, .06, .03, m, -.52, y, .46, [Q, 0, 0]); napis(ster, t, .5, .2, -.16, y, .46, {color: '#e9ecf4', size: .8, weight: 500}); }
  const moduly = [0, 1, 2].map(i => { const g = grupa(tyl, -1.6 + i * .5, -1.15, .5); box(g, .46, 1.9, .78, 'blank', 0, 0, 0, .05); box(g, .34, .5, .8, 'top', 0, -.55, .01, .03); for (let k = 0; k < 8; k++) cyl(g, .035, .03, [k === 4, [1, 1, 1, 1, 0, 1][k], k < 1][i] ? 'green' : 'top', 0, .72 - k * .12, .4, [Q, 0, 0]); return g; });
  const naped = (x, t) => { const g = grupa(tyl, x, -1.15, .55); box(g, 1.35, 1.9, .9, 'drive', 0, 0, 0, .09); box(g, 1.15, .42, .92, 'black', 0, -.6, .01, .03); zaciski(g, 6, .17, -.6, .48); box(g, 1.15, .24, .92, 'black', 0, .68, .01, .03); zaciski(g, 4, .17, .68, .48); napis(g, t, .6, .55, 0, .1, .46, {color: '#ffffff', size: .85}); return g; };
  const nx = naped(1.0, 'X'), ny = naped(2.75, 'Y');
  // przewody między rzędami
  const przewod = (pts, m) => { const o = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 40, .035, 8), M(m)); o.castShadow = true; tyl.add(o); };
  przewod([[1, -2.05, .9], [1.4, -2.3, .75], [2.3, -2.3, .75], [2.75, -2.05, .9]], 'yellow');
  przewod([[-2.6, -2.05, .9], [-2.3, -2.38, .7], [.4, -2.38, .7], [1, -2.05, .9]], 'green');
  for (const x of [-2.9, -1.05]) przewod([[x, .6, .7], [x + .1, .25, .55], [x + .5, .15, .45]], 'red');
  // drzwi z lampkami, przyciskami i STOP awaryjnym
  const drzwi = waski ? grupa(root, 0, -3.1, .15) : grupa(root, 4.25, 0, .15, [0, -.16, 0]);
  box(drzwi, 3.3, 6, .26, 'blank', 0, 0, 0, .09); box(drzwi, 3, 5.7, .05, 'white', 0, 0, .14, .02);
  const lampa = (x, m, t) => { cyl(drzwi, .26, .08, 'steel', x, 2.05, .2, [Q, 0, 0]); cyl(drzwi, .2, .16, m, x, 2.05, .27, [Q, 0, 0]); napis(drzwi, t, 1, .28, x, 1.6, .18); };
  lampa(-.6, 'green', 'praca'); lampa(.6, 'red', 'awaria');
  [['Bazuj', 'white'], ['Rysuj', 'green'], ['Stop', 'red'], ['Reset', 'blue']].forEach(([t, m], i) => { const x = -1.08 + i * .72; cyl(drzwi, .27, .1, 'steel', x, .55, .22, [Q, 0, 0]); cyl(drzwi, .2, .2, m, x, .55, .3, [Q, 0, 0]); napis(drzwi, t, .72, .26, x, .06, .18); });
  box(drzwi, 1.6, 1.6, .06, 'yellow', 0, -1.35, .19, .05); cyl(drzwi, .34, .3, 'steel', 0, -1.35, .34, [Q, 0, 0]); cyl(drzwi, .58, .26, 'red', 0, -1.35, .62, [Q, 0, 0], .46);
  napis(drzwi, 'STOP awaryjny', 2.2, .34, 0, -2.45, .18);
  S.opisy(S.numery([[12, z1, [-.45, .75, .42], -20, -46], [12, z2, [.45, .75, .42], 20, -46], [13, przek, [0, .75, .4], 8, -50], [9, ster, [-.6, -.9, .46], -26, 44],
    [10, moduly[1], [0, -.9, .4], 0, 52], [11, nx, [0, -.9, .46], 0, 52], [11, ny, [0, -.9, .46], 0, 52], [14, drzwi, [.6, -1.35, .7], 40, 24]]));
  S.uruchom(() => {});
}
