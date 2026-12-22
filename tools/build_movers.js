// The train, plane and boats on the map home (web/src/home/movers.ts), as seen from straight above: small models made and lit
// here, drawn large and shrunk, so they sit on the map like things in an aerial photograph. Runs in a page of the dev
// server (it needs three.js and a canvas); build_movers.mjs opens one and writes web/public/data/goa/movers/*.webp.
async function buildMovers() {
  const T = await import('/node_modules/three/build/three.module.js');
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const mat = (c, r = 0.75) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.05 });
  const box = (g, c, l, h, w, x, y, z, r) => { const m = new T.Mesh(new T.BoxGeometry(l, h, w), mat(c, r)); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const flat = (g, c, pts, h, y, r) => { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), e = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 16 }); e.rotateX(Math.PI / 2); e.translate(0, y + h, 0); const m = new T.Mesh(e, mat(c, r)); m.material.side = 2; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const hull = (L, W, bow, k = 1) => { const p = [[-L / 2, -W * 0.42 * k], [-L / 2 + W * 0.25, -W / 2 * k]], n = 14; for (let i = 0; i <= n; i++) { const t = i / n; p.push([L / 2 - bow + bow * t, -W / 2 * k * Math.sqrt(Math.max(0, 1 - t ** 1.9))]); } return p.concat(p.slice(0, -1).reverse().map(q => [q[0], -q[1]])); };

  const cargo = () => { const g = new T.Group(), L = 190, W = 30;
    flat(g, 0x5a2620, hull(L, W, 34), 10, 0); flat(g, 0x7d4a3c, hull(L - 3, W - 2.4, 33), 0.5, 10);
    for (let b = 0; b < 11; b++) { const x = -52 + b * 12.4; for (let r = 0; r < 10; r++) { const w = 2.5, z = (r - 4.5) * 2.62; if (b > 9 && (r < 2 || r > 7)) continue; const n = 2 + Math.floor(rnd() * 3.2); box(g, pick([0x8c3a2c, 0x7a2f28, 0x2f5573, 0x3d6a86, 0x8f8a7e, 0xa9a698, 0x4d6a4c, 0xa8703a, 0x6b6f74]), 11.6, n * 2.5, w, x, 10.5, z); } }
    box(g, 0xe4e2da, 9, 24, 27, -70, 10); box(g, 0xcfcdc4, 6, 3, 31, -69, 32); box(g, 0x2a3036, 1.4, 1.6, 26, -65.6, 31); box(g, 0x9a3b2a, 6, 9, 6, -82, 14); box(g, 0x2a2a2a, 3, 1, 3, -82, 23); box(g, 0xd8d6cc, 1, 14, 1, 82, 10);
    return [g, L]; };
  const liner = () => { const g = new T.Group(), L = 210, W = 30;
    flat(g, 0xdfe3e6, hull(L, W, 46), 12, 0, 0.5); flat(g, 0xb99a72, hull(L - 4, W - 3, 45), 0.4, 12);
    flat(g, 0xf1f2f0, hull(L - 44, W - 2, 26), 7, 12.4, 0.5).position.x = -6; flat(g, 0xe9ebea, hull(L - 60, W - 6, 22), 5, 19.4, 0.5).position.x = -8; flat(g, 0xdcd6c8, hull(L - 64, W - 8, 21), 0.4, 24.4).position.x = -9;
    box(g, 0x3fa3b8, 17, 0.5, 8, 12, 24.8, 0, 0.2); box(g, 0xf4f4f0, 20, 0.3, 11, 12, 24.7, 0); box(g, 0x3fa3b8, 7, 0.5, 6, -66, 24.8, 0, 0.2);
    box(g, 0xf4f4f2, 34, 5, 17, -26, 24.8, 0, 0.5); box(g, 0x24486a, 13, 9, 7, -34, 29.8, 0); box(g, 0x1c2024, 9, 0.6, 4, -34, 38.8, 0); box(g, 0xf4f4f2, 12, 5, 23, 47, 24.8, 0, 0.5); box(g, 0x26323c, 2, 2.4, 24, 53, 27, 0); box(g, 0xe8e8e4, 3, 9, 3, 40, 29, 0);
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) box(g, 0xd0702e, 6.4, 2, 2.2, -72 + i * 9.6, 17, s * 14.6);
    for (let i = 0; i < 46; i++) box(g, pick([0xf2f2ee, 0x6f93a8]), 1.5, 0.4, 0.8, -58 + rnd() * 92, 24.9, (rnd() < 0.5 ? -1 : 1) * (6.4 + rnd() * 3.4));
    flat(g, 0x55744e, Array.from({ length: 20 }, (_, i) => [78 + 6 * Math.cos(i / 20 * 6.283), 6 * Math.sin(i / 20 * 6.283)]), 0.3, 12.4);
    return [g, L]; };
  const trawler = () => { const g = new T.Group(), L = 24, W = 7;
    flat(g, 0x24567a, hull(L, W, 9), 2.6, 0); flat(g, 0x9a7650, hull(L - 1, W - 0.9, 8.6), 0.2, 2.5);
    box(g, 0xeceae2, 5.4, 2.6, 4, -3, 2.7, 0); box(g, 0xc9c6ba, 6.2, 0.25, 4.8, -3, 5.3, 0); box(g, 0x2a5a46, 4, 0.9, 4.2, -8.6, 2.7, 0); box(g, 0x8a4a2c, 1.8, 1, 1.8, 3, 2.7, 1); box(g, 0x3a6a8a, 1.6, 1, 1.4, 3.4, 2.7, -1.2);
    box(g, 0x6a5a44, 0.35, 0.35, 15, 0.8, 6, 0); box(g, 0x6a5a44, 9, 0.3, 0.3, -7, 6.2, 0); return [g, L]; };
  const plane = () => { const g = new T.Group(), white = 0xe9ecee;
    const tube = new T.Mesh(new T.CapsuleGeometry(2, 28, 12, 28), mat(white, 0.45)); tube.rotation.z = Math.PI / 2; tube.position.set(1, 4, 0); const cone = new T.Mesh(new T.ConeGeometry(1.95, 9, 28), mat(white, 0.45)); cone.rotation.z = Math.PI / 2; cone.position.set(-17.5, 4.5, 0); for (const m of [tube, cone]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    for (const s of [1, -1]) { flat(g, 0xc6ccd0, [[5.5, 1.4 * s], [-1.2, 17.4 * s], [-2.9, 17.4 * s], [-2.6, 6.4 * s], [-3.6, 1.4 * s]], 0.5, 3.1, 0.5); flat(g, 0x9aa2a8, [[-2.5, 6.4 * s], [-2.8, 14 * s], [-3.4, 14 * s], [-3.6, 6.4 * s], [-4.4, 1.8 * s], [-3.4, 1.8 * s]], 0.3, 3.2, 0.6); flat(g, 0xc6ccd0, [[-15, 1 * s], [-18.3, 6.2 * s], [-19.6, 6.2 * s], [-19, 0.8 * s]], 0.4, 4.8, 0.5); box(g, 0x23406a, 1.8, 1.8, 0.3, -2, 3.6, 17.3 * s);
      const e = new T.Mesh(new T.CylinderGeometry(1.25, 1, 4.6, 20), mat(0xdfe3e6, 0.4)); e.rotation.z = -Math.PI / 2; e.position.set(4.6, 2, 5.7 * s); e.castShadow = true; g.add(e); }
    const fin = flat(g, 0x23406a, [[-13.5, 0], [-18.6, 6], [-20.4, 6], [-19.6, 0]], 0.5, 0); fin.rotation.x = -Math.PI / 2 * 0.999; fin.position.set(0, 5.6, 0.25); box(g, 0x23406a, 6.5, 0.6, 0.55, -16.8, 6.2, 0); box(g, 0x20272e, 1.3, 0.7, 2.3, 15.6, 5.1, 0); return [g, 37]; };
  // twice as wide as a real coach, or it is a thread at this size; one plain red with a rounded roof, so it reads as a train and not as a road
  const coach = front => () => { const g = new T.Group(), n = 12, r = front ? 5 : 1.1, end = (x, s, r) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [x + s * r * Math.sin(a), -s * 3.3 * Math.cos(a)]; }), p = [...end(11.6 - r, 1, r), ...end(-10.5, -1, 1.1)];
    const lay = (c, k, h, y) => flat(g, c, p.map(q => [q[0] * (1 - (1 - k) * 0.35), q[1] * k]), h, y, 0.6);
    lay(0x6e1712, 1, 2, 0.6); lay(0x9c2318, 0.93, 1, 2.6); lay(0xa92a1d, 0.74, 0.5, 3.6); lay(0xb23626, 0.46, 0.3, 4.1);
    if (front) { box(g, 0x1a2026, 1.8, 0.6, 3.8, 7.4, 3.7, 0, 0.3); box(g, 0xe9c46a, 9, 0.2, 1.1, -3.5, 4.4, 0); } else for (const x of [-7, 7]) box(g, 0x7d2018, 2.6, 0.4, 2, x, 4.3, 0); return [g, 23.2]; };

  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.95; R.setClearColor(0, 0);
  const shot = (make, wide, high, px, wake) => {    // wide, high: how much is in the picture, in lengths of the thing; px: the picture's width
    const [g, L] = make(), W = L * wide, H = L * high, w = px * 3, h = Math.round(w * H / W), s = new T.Scene(); s.add(g, new T.HemisphereLight(0xdfeaf2, 0x4a5a58, 1.5));
    const sun = new T.DirectionalLight(0xfff0d8, 2.8); sun.position.set(-0.3 * L, 1.4 * L, -0.45 * L); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -L * 0.7, right: L * 0.7, top: L * 0.7, bottom: -L * 0.7, near: 0.1, far: L * 4 }); sun.shadow.radius = 5; sun.shadow.normalBias = L * 0.0015; s.add(sun);
    const c = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, L * 4); c.position.set(0, L * 2, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0); R.setSize(w, h, false); R.render(s, c);
    const o = document.createElement('canvas'); o.width = px; o.height = Math.round(h / 3); const x = o.getContext('2d'); x.imageSmoothingQuality = 'high';
    if (wake) wake(x, px, o.height, px / wide); else { x.filter = `blur(${px * 0.02}px)`; x.globalAlpha = 0.5; const q = document.createElement('canvas'); q.width = w; q.height = h; const y = q.getContext('2d'); y.drawImage(R.domElement, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#04100c'; y.fillRect(0, 0, w, h); if (make !== plane) x.drawImage(q, px * 0.02, o.height * 0.12, px, o.height); x.filter = 'none'; x.globalAlpha = 1; }
    x.drawImage(R.domElement, 0, 0, px, o.height); return o; };
  // the foam: a churned trail behind, thinning out, and the two arms of the bow wave
  const wake = beam => (x, w, h, L) => { const cx = w / 2, cy = h / 2, stern = cx - L / 2, bow = cx + L / 2, dot = (X, Y, r, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(226,240,244,${a})`); g.addColorStop(1, 'rgba(226,240,244,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); };
    for (let i = 0; i < 1500; i++) { const t = rnd() ** 1.25, X = stern + L * 0.03 - t * (stern - 4), sp = L * beam * (0.3 + t * 0.75); dot(X, cy + (rnd() + rnd() - 1) * sp, L * beam * (0.05 + rnd() * 0.16), 0.32 * (1 - t) ** 1.4); }
    for (let i = 0; i < 1100; i++) { const t = rnd() ** 1.1, X = bow - L * 0.08 - t * (bow - 8), Y = L * beam * 0.35 + t * w * 0.105; for (const s of [-1, 1]) dot(X + rnd() * 4, cy + s * (Y + (rnd() - 0.5) * L * beam * (0.12 + t * 0.4)), L * beam * (0.05 + rnd() * 0.1), 0.26 * (1 - t) ** 1.7); } };
  const plain = 1.08, out = { cargo: shot(cargo, 3.4, 0.95, 640, wake(0.16)), liner: shot(liner, 3.4, 0.95, 640, wake(0.145)), trawler: shot(trawler, 3.6, 1.1, 320, wake(0.3)), plane: shot(plane, plain, plain, 256), engine: shot(coach(true), 1.12, 0.44, 96), coach: shot(coach(false), 1.12, 0.44, 96) };
  // the plane's shadow on the ground, soft
  const p = out.plane, q = document.createElement('canvas'); q.width = q.height = 128; const y = q.getContext('2d'); y.filter = 'blur(3px)'; y.drawImage(p, 0, 0, 128, 128); y.filter = 'none'; y.globalCompositeOperation = 'source-in'; y.fillStyle = 'rgba(4,16,14,.42)'; y.fillRect(0, 0, 128, 128); out.shade = q;
  return Object.fromEntries(Object.entries(out).map(([k, c]) => [k, c.toDataURL('image/webp', 0.9)]));
}
