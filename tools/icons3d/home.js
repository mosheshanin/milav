// Объёмные модели значков главной и бейджей. Каждая модель получает C(роль) и возвращает группу three.js.
export default function (H) {
  const { THREE, mesh, sphere, torus, rb, shapeExt, lathe } = H;
  const PI = Math.PI;
  const cap = (r, l, m, x = 0, y = 0, z = 0) => mesh(new THREE.CapsuleGeometry(r, l, 8, 20), m, x, y, z);
  const cyl = (rt, rbm, h, m, x = 0, y = 0, z = 0, seg = 48) => mesh(new THREE.CylinderGeometry(rt, rbm, h, seg), m, x, y, z);
  const cone = (r, h, m, x = 0, y = 0, z = 0) => mesh(new THREE.ConeGeometry(r, h, 32), m, x, y, z);
  const ell = (rx, ry, rz, m, x = 0, y = 0, z = 0) => { const s = sphere(1, m, x, y, z); s.scale.set(rx, ry, rz); return s; };
  const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const G = (...a) => { const g = new THREE.Group(); a.flat().forEach((c) => g.add(c)); return g; };
  const R = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
  const P = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
  const arc = (R_, r, a, m, x = 0, y = 0, z = 0, rz = 0) => { const t = mesh(new THREE.TorusGeometry(R_, r, 14, 40, a), m, x, y, z); t.rotation.z = rz; return t; };
  const star4 = (R_, r_, depth, bev, m) => {
    const pts = []; for (let i = 0; i < 8; i++) { const rr = i % 2 ? r_ : R_, a = PI / 2 + (i * PI) / 4; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return shapeExt(poly(pts), depth, bev, bev, m);
  };
  const cloud = (m, k = 1) => { const g = G(sphere(0.4 * k, m, -0.5 * k, -0.05 * k, 0), sphere(0.55 * k, m, 0, 0.12 * k, 0), sphere(0.42 * k, m, 0.55 * k, -0.04 * k, 0), R(cap(0.3 * k, 0.9 * k, m, 0, -0.18 * k, 0), 0, 0, PI / 2)); return g; };
  const heartShape = () => { const s = new THREE.Shape(); s.moveTo(0, -0.9); s.bezierCurveTo(-1.1, -0.15, -1.0, 0.75, -0.5, 0.8); s.bezierCurveTo(-0.2, 0.8, 0, 0.55, 0, 0.4); s.bezierCurveTo(0, 0.55, 0.2, 0.8, 0.5, 0.8); s.bezierCurveTo(1.0, 0.75, 1.1, -0.15, 0, -0.9); return s; };
  const heartM = (m, k = 1) => { const h = shapeExt(heartShape(), 0.25, 0.28, 0.24, m); h.scale.setScalar(k); return h; };
  // Семисегментная цифра.
  const SEG = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  const digit = (d, m) => {
    const g = new THREE.Group(); const L = 0.5, T = 0.2;
    const pos = { a: [0, L, 0, 0], b: [L / 2 + 0.02, L / 2, 1], c: [L / 2 + 0.02, -L / 2, 1], d: [0, -L, 0], e: [-L / 2 - 0.02, -L / 2, 1], f: [-L / 2 - 0.02, L / 2, 1], g: [0, 0, 0] };
    for (const k of SEG[d]) { const [x, y, v] = pos[k]; g.add(rb(v ? T : L, v ? L : T, 0.2, m, x, y, 0, 0.06)); }
    return g;
  };
  const numberText = (str, mats) => { const g = new THREE.Group(); const w = 0.95; str.split("").forEach((ch, i) => { const d = digit(+ch, mats[i % mats.length]); d.position.x = (i - (str.length - 1) / 2) * w; g.add(d); }); return g; };
  const handBase = (C, motion) => {
    const s = C("skin"); const g = new THREE.Group();
    g.add(rb(0.95, 0.85, 0.34, s, 0, -0.2, 0, 0.2));
    [[-0.34, 0.5, 0.08, 0.5], [-0.11, 0.62, 0.03, 0.62], [0.12, 0.62, -0.03, 0.58], [0.35, 0.5, -0.1, 0.46]].forEach(([x, y, a, l]) => { g.add(R(cap(0.14, l, s, x, y + 0.1, 0), 0, 0, a)); });
    g.add(R(cap(0.15, 0.4, s, -0.66, -0.05, 0), 0, 0, 1.0));
    if (motion) { g.add(arc(0.3, 0.05, PI * 0.9, C("sky"), 0.95, 0.75, 0, -1.3)); g.add(arc(0.48, 0.05, PI * 0.9, C("sky"), 0.95, 0.75, 0, -1.3)); }
    g.rotation.set(0, -0.3, -0.12); return g;
  };
  const foot = (m, x, y, rz) => { const g = G(ell(0.3, 0.5, 0.14, m, 0, -0.1, 0), ell(0.22, 0.26, 0.14, m, 0, -0.5, 0)); [[-0.2, 0.52, 0.11], [-0.07, 0.64, 0.1], [0.07, 0.65, 0.09], [0.2, 0.6, 0.085], [0.3, 0.5, 0.075]].forEach(([tx, ty, tr]) => g.add(ell(tr, tr, 0.1, m, tx - 0.02, ty - 0.12, 0))); g.position.set(x, y, 0); g.rotation.z = rz; return g; };
  const face = (C, col = "yellow") => G(sphere(0.95, C(col), 0, 0, 0));
  const eyeDot = (C, x, y) => ell(0.09, 0.15, 0.07, C("dark"), x, y, 0.86);
  const tshirtShape = () => poly([[-0.25, 0.85], [-0.12, 0.76], [0.12, 0.76], [0.25, 0.85], [0.7, 0.68], [1.08, 0.22], [0.86, -0.06], [0.56, 0.12], [0.56, -0.9], [-0.56, -0.9], [-0.56, 0.12], [-0.86, -0.06], [-1.08, 0.22], [-0.7, 0.68]]);

  const M = {
    // ===== разделы и общие =====
    wave: (C) => { const g = handBase(C, true); return g; },
    hand: (C) => handBase(C, false),
    thumb: (C) => {
      const s = C("skin"); const g = new THREE.Group();
      g.add(rb(1.0, 0.9, 0.75, s, 0.2, -0.1, 0, 0.22));
      g.add(R(cap(0.18, 0.5, s, 0.1, 0.62, 0), 0, 0, -0.15));
      for (let i = 0; i < 4; i++) g.add(R(cap(0.15, 0.5, s, 0.22, 0.12 - i * 0.26, 0.38), 0, 0, PI / 2));
      g.add(rb(0.36, 1.0, 0.85, C("blue"), -0.6, -0.12, 0, 0.1));
      g.rotation.set(0, -0.5, 0); return g;
    },
    target: (C) => {
      const g = new THREE.Group(); const cols = ["red", "white", "red", "white", "red"];
      [1.0, 0.8, 0.6, 0.4, 0.2].forEach((r, i) => g.add(R(cyl(r, r, 0.12, C(cols[i]), 0, 0, i * 0.025, 72), PI / 2, 0, 0)));
      const d = new THREE.Vector3(0.5, 0.5, 0.75).normalize();
      const sh = cyl(0.04, 0.04, 1.4, C("tan")); sh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); sh.position.copy(d.clone().multiplyScalar(0.75)).add(new THREE.Vector3(0, 0, 0.1)); g.add(sh);
      const tip = cone(0.07, 0.2, C("dark")); tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().negate()); tip.position.set(0, 0, 0.16); g.add(tip);
      for (const o of [-0.1, 0.1]) { const f = rb(0.04, 0.32, 0.2, C("blue"), 0, 0, 0, 0.015); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); f.position.copy(d.clone().multiplyScalar(1.38)).add(new THREE.Vector3(o * 0.3, -o * 0.3, 0.1)); g.add(f); }
      g.rotation.set(-0.25, 0.45, 0); return g;
    },
    eye: (C) => G(ell(1.1, 0.72, 0.55, C("white")), ell(0.42, 0.42, 0.22, C("blue"), 0, 0, 0.45), ell(0.2, 0.2, 0.1, C("dark"), 0, 0, 0.62), sphere(0.07, C("white"), 0.12, 0.12, 0.7)),
    eyes: (C) => { const e = (x) => { const g = G(ell(0.62, 0.78, 0.4, C("white")), ell(0.3, 0.34, 0.16, C("blue"), 0, -0.05, 0.34), ell(0.15, 0.17, 0.08, C("dark"), 0, -0.05, 0.46), sphere(0.05, C("white"), 0.07, 0.05, 0.52)); g.position.x = x; return g; }; return R(G(e(-0.7), e(0.7)), 0, 0.15, 0); },
    footprints: (C) => R(G(foot(C("tan"), -0.5, -0.15, 0.2), foot(C("brown"), 0.5, 0.35, 0.2)), -0.4, 0.2, 0),
    sprout: (C) => {
      const g = new THREE.Group();
      g.add(ell(0.95, 0.3, 0.7, C("brown"), 0, -0.75, 0));
      g.add(cap(0.11, 0.8, C("green"), 0, -0.2, 0));
      g.add(R(ell(0.55, 0.2, 0.3, C("green"), -0.45, 0.35, 0), 0, 0, 0.55));
      g.add(R(ell(0.62, 0.22, 0.33, C("green"), 0.5, 0.62, 0), 0, 0, -0.5));
      g.rotation.set(0.1, 0.4, 0); return g;
    },
    flag: (C) => {
      const g = new THREE.Group();
      g.add(cyl(0.05, 0.05, 2.1, C("gray"), -0.8, 0, 0)); g.add(sphere(0.1, C("gold"), -0.8, 1.08, 0));
      g.add(rb(1.5, 0.95, 0.06, C("white"), 0, 0.5, 0, 0.02));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) g.add(rb(0.375, 0.3167, 0.09, C("dark"), -0.375 * 1.5 + c * 0.375 + 0, 0.5 + 0.3167 - r * 0.3167, 0, 0.01));
      g.rotation.set(0, -0.5, 0); return g;
    },
    pants: (C) => {
      const g = new THREE.Group();
      g.add(rb(1.15, 0.25, 0.55, C("navy"), 0, 0.85, 0, 0.06));
      g.add(R(rb(0.56, 1.7, 0.5, C("blue"), -0.29, 0, 0, 0.1), 0, 0, 0.03)); g.add(R(rb(0.56, 1.7, 0.5, C("blue"), 0.29, 0, 0, 0.1), 0, 0, -0.03));
      g.add(sphere(0.09, C("gold"), 0, 0.85, 0.3)); g.add(rb(0.04, 0.9, 0.52, C("navy"), 0, 0.2, 0.01, 0.01));
      g.rotation.set(0.05, -0.4, 0); return g;
    },
    tshirt: (C) => {
      const g = new THREE.Group();
      g.add(shapeExt(tshirtShape(), 0.32, 0.12, 0.1, C("blue")));
      g.add(R(arc(0.27, 0.06, PI, C("sky"), 0, 0.8, 0.12, PI), 0, 0, 0));
      g.rotation.set(0, -0.35, 0); return g;
    },
    shirttie: (C) => {
      const g = new THREE.Group();
      g.add(shapeExt(tshirtShape(), 0.32, 0.12, 0.1, C("white")));
      g.add(shapeExt(poly([[-0.34, 0.8], [0, 0.55], [0.34, 0.8], [0.12, 0.2], [-0.12, 0.2]]), 0.06, 0.03, 0.03, C("white"), 0, 0, 0.24));
      g.children[g.children.length - 1].position.z = 0.28;
      g.add(rb(0.2, 0.2, 0.1, C("red"), 0, 0.5, 0.36, 0.04));
      const tie = shapeExt(poly([[-0.09, 0.42], [0.09, 0.42], [0.2, -0.45], [0, -0.62], [-0.2, -0.45]]), 0.06, 0.03, 0.03, C("red")); tie.position.z = 0.3; g.add(tie);
      g.rotation.set(0, -0.35, 0); return g;
    },
    dress: (C) => {
      const g = new THREE.Group();
      g.add(mesh(lathe([[0, -1.0], [0.95, -1.0], [0.86, -0.75], [0.5, -0.1], [0.32, 0.25], [0.34, 0.6], [0, 0.6]]), C("pink")));
      g.add(arc(0.2, 0.05, PI, C("pink"), -0.18, 0.6, 0, 0)); g.add(arc(0.2, 0.05, PI, C("pink"), 0.18, 0.6, 0, 0));
      g.add(torus(0.34, 0.06, C("red"), 0.15));
      g.rotation.set(0.05, -0.4, 0); return g;
    },
    sneaker: (C) => {
      const g = new THREE.Group(); const sh = new THREE.Shape();
      sh.moveTo(-1.0, -0.15); sh.lineTo(-1.0, 0.75); sh.bezierCurveTo(-0.95, 0.9, -0.55, 0.9, -0.45, 0.78); sh.bezierCurveTo(-0.35, 0.55, -0.1, 0.45, 0.25, 0.5);
      sh.bezierCurveTo(0.7, 0.55, 1.1, 0.4, 1.14, 0.1); sh.lineTo(1.14, -0.15); sh.closePath();
      g.add(shapeExt(sh, 0.4, 0.2, 0.17, C("red")));
      g.add(rb(2.45, 0.28, 0.95, C("white"), 0.07, -0.32, 0, 0.13));
      g.add(ell(0.42, 0.3, 0.5, C("white"), 0.9, 0.15, 0));
      for (let i = 0; i < 3; i++) g.add(R(rb(0.1, 0.08, 0.7, C("white"), -0.1 + i * 0.25, 0.7 - i * 0.07, 0, 0.03), 0, 0, -0.45));
      g.rotation.set(0.12, -0.7, 0); return g;
    },
    question: (C) => {
      const g = new THREE.Group();
      g.add(arc(0.44, 0.15, PI * 1.5, C("blue"), 0, 0.45, 0, -PI / 2));
      g.add(cap(0.15, 0.22, C("blue"), 0, -0.15, 0)); g.add(sphere(0.17, C("blue"), 0, -0.72, 0));
      g.rotation.set(0, -0.3, 0); return g;
    },
    num10: (C) => R(numberText("10", [C("orange"), C("red")]), 0, -0.3, 0),
    num100: (C) => { const g = numberText("100", [C("red")]); g.add(rb(2.6, 0.1, 0.2, C("red"), 0, -0.82, 0, 0.04)); return R(g, 0, -0.3, 0); },
    num123: (C) => R(numberText("123", [C("blue"), C("green"), C("orange")]), 0, -0.3, 0),
    check: (C) => {
      const g = new THREE.Group();
      g.add(rb(1.7, 1.7, 0.3, C("green"), 0, 0, 0, 0.36));
      g.add(R(rb(0.2, 0.62, 0.12, C("white"), -0.3, -0.12, 0.2, 0.08), 0, 0, 0.78)); g.add(R(rb(0.2, 1.1, 0.12, C("white"), 0.22, 0.08, 0.2, 0.08), 0, 0, -0.65));
      g.rotation.set(-0.1, -0.35, 0); return g;
    },
    sun: (C) => {
      const g = new THREE.Group(); g.add(sphere(0.62, C("yellow")));
      for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; const c = cone(0.13, 0.4, C("orange"), Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0); c.rotation.z = a - PI / 2; g.add(c); }
      g.rotation.set(-0.2, 0.3, 0); return g;
    },
    cloudsun: (C) => {
      const g = new THREE.Group(); const s = new THREE.Group(); s.add(sphere(0.5, C("yellow")));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; const c = cone(0.1, 0.3, C("orange"), Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0); c.rotation.z = a - PI / 2; s.add(c); }
      s.position.set(-0.45, 0.5, -0.3); g.add(s); const c = cloud(C("white"), 1.0); c.position.set(0.15, -0.25, 0.3); g.add(c);
      g.rotation.set(-0.1, 0.3, 0); return g;
    },
    sunrise: (C) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.SphereGeometry(0.75, 48, 24, 0, PI * 2, 0, PI / 2), C("yellow")));
      for (let i = 0; i < 7; i++) { const a = (i / 6) * PI; const c = cone(0.1, 0.34, C("orange"), Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0); c.rotation.z = a - PI / 2; g.add(c); }
      g.add(rb(2.4, 0.2, 0.9, C("blue"), 0, -0.12, 0, 0.08)); g.add(rb(2.0, 0.14, 0.7, C("sky"), 0, -0.34, 0.05, 0.06)); g.add(rb(1.5, 0.12, 0.55, C("orange"), 0, -0.52, 0.08, 0.05));
      g.rotation.set(-0.2, 0.3, 0); return g;
    },
    smile: (C) => {
      const g = G(face(C), eyeDot(C, -0.33, 0.25), eyeDot(C, 0.33, 0.25), arc(0.46, 0.06, PI, C("dark"), 0, 0.02, 0.84, PI)); g.rotation.set(-0.1, 0.35, 0); return g;
    },
    cry: (C) => {
      const g = G(face(C), eyeDot(C, -0.33, 0.25), eyeDot(C, 0.33, 0.25), arc(0.34, 0.06, PI, C("dark"), 0, -0.3, 0.84, 0),
        R(rb(0.34, 0.07, 0.1, C("dark"), -0.33, 0.52, 0.8, 0.03), 0, 0, 0.35), R(rb(0.34, 0.07, 0.1, C("dark"), 0.33, 0.52, 0.8, 0.03), 0, 0, -0.35));
      const tear = ell(0.1, 0.18, 0.08, C("sky"), -0.42, -0.02, 0.84); g.add(tear); g.add(ell(0.08, 0.14, 0.06, C("sky"), -0.44, -0.3, 0.82));
      g.rotation.set(-0.1, 0.35, 0); return g;
    },
    hearteyes: (C) => {
      const g = G(face(C), R(P(heartM(C("red"), 0.2), -0.33, 0.25, 0.84), 0, 0, PI), R(P(heartM(C("red"), 0.2), 0.33, 0.25, 0.84), 0, 0, PI), ell(0.42, 0.25, 0.1, C("dark"), 0, -0.3, 0.83), ell(0.3, 0.1, 0.05, C("pink"), 0, -0.42, 0.88));
      g.rotation.set(-0.1, 0.35, 0); return g;
    },
    twohearts: (C) => G(R(P(heartM(C("red"), 0.85), -0.45, -0.15, 0), 0, 0.2, 0.2), R(P(heartM(C("pink"), 0.6), 0.55, 0.4, 0.2), 0, 0.2, -0.25)),
    ring: (C) => {
      const g = new THREE.Group(); g.add(torus(0.7, 0.14, C("gold"), 0)); g.children[0].rotation.set(0, 0, 0); g.children[0].rotation.x = 0.0;
      const gm = H.gem(C("sky")); gm.scale.setScalar(0.42); gm.position.set(0, 0.95, 0); gm.rotation.set(0, 0, 0); g.add(gm);
      g.rotation.set(0.2, 0.45, 0); g.children[0].rotation.x = 0; return g;
    },
    sparkles: (C) => G(P(star4(0.9, 0.24, 0.16, 0.12, C("yellow")), -0.2, -0.1, 0), P(star4(0.45, 0.13, 0.1, 0.07, C("white")), 0.7, 0.7, 0.1), P(star4(0.34, 0.1, 0.08, 0.05, C("orange")), 0.6, -0.7, 0)),
    pin: (C) => {
      const g = new THREE.Group();
      g.add(mesh(lathe([[0, -1.0], [0.1, -0.6], [0.34, -0.1], [0.46, 0.3], [0.34, 0.68], [0, 0.78]], 56), C("red"), 0, 0.15, 0));
      g.add(ell(0.2, 0.2, 0.12, C("white"), 0, 0.4, 0.32)); g.rotation.set(0.1, 0.4, 0); return g;
    },
    pushpin: (C) => {
      const g = new THREE.Group();
      g.add(cyl(0.45, 0.45, 0.14, C("red"), 0, 0.55, 0)); g.add(cyl(0.28, 0.4, 0.5, C("red"), 0, 0.25, 0)); g.add(cyl(0.5, 0.5, 0.1, C("red"), 0, -0.02, 0));
      g.add(cone(0.06, 0.8, C("gray"), 0, -0.45, 0)); g.children[g.children.length - 1].rotation.z = PI;
      g.rotation.set(0.15, 0.3, 0.55); return g;
    },

    chain: (C) => { const l1 = mesh(new THREE.TorusGeometry(0.5, 0.17, 20, 56), C("gray"), -0.45, 0, 0); l1.scale.set(1.35, 0.8, 1); const l2 = mesh(new THREE.TorusGeometry(0.5, 0.17, 20, 56), C("blue"), 0.45, 0, 0); l2.scale.set(1.35, 0.8, 1); l2.rotation.x = PI / 2; return R(G(l1, l2), 0.3, -0.4, 0.3); },
    alarm: (C) => {
      const g = new THREE.Group(); g.add(H.clock(C("red"), C("cream"), C("dark")));
      g.children[0].rotation.set(0, 0, 0);
      [-1, 1].forEach((sx) => { const b = mesh(new THREE.SphereGeometry(0.34, 32, 16, 0, PI * 2, 0, PI / 2), C("yellow"), sx * 0.75, 0.85, 0); b.rotation.z = -sx * 0.6; g.add(b); g.add(R(cone(0.1, 0.42, C("gray"), sx * 0.7, -1.05, 0), 0, 0, sx * 0.5)); });
      g.add(cyl(0.05, 0.05, 0.28, C("gray"), 0, 1.12, 0)); g.rotation.set(-0.1, 0.4, 0); return g;
    },
    hourglass: (C) => G(mesh(lathe([[0.0, -1.0], [0.6, -1.0], [0.62, -0.88], [0.32, -0.25], [0.08, -0.02], [0.32, 0.25], [0.62, 0.88], [0.6, 1.0], [0, 1.0]], 48, false), C("sky")), ell(0.28, 0.2, 0.28, C("yellow"), 0, -0.82, 0), R(cone(0.2, 0.3, C("yellow"), 0, 0.5, 0), PI, 0, 0), cyl(0.78, 0.78, 0.14, C("brown"), 0, 1.06, 0), cyl(0.78, 0.78, 0.14, C("brown"), 0, -1.06, 0), R(G(), 0, 0, 0)),
    handshake: (C) => {
      const g = new THREE.Group();
      g.add(rb(0.38, 0.95, 0.7, C("blue"), -1.05, -0.05, 0, 0.08)); g.add(rb(0.38, 0.95, 0.7, C("green"), 1.05, -0.05, 0, 0.08));
      g.add(R(rb(1.0, 0.55, 0.62, C("skin"), -0.45, 0.0, 0, 0.2), 0, 0, 0.12)); g.add(R(rb(1.0, 0.55, 0.62, C("skin"), 0.45, 0.0, 0.0, 0.2), 0, 0, -0.12));
      for (let i = 0; i < 4; i++) g.add(R(cap(0.12, 0.34, C("skin"), -0.2 + i * 0.2, -0.02, 0.38), 0, 0, 0.05));
      g.add(R(cap(0.13, 0.4, C("skin"), -0.1, 0.36, 0.2), 0, 0, 1.3));
      g.rotation.set(0.1, -0.3, 0); return g;
    },
    plate: (C) => {
      const g = new THREE.Group();
      g.add(cyl(0.95, 0.95, 0.1, C("white"), 0, 0, 0, 64)); g.add(mesh(new THREE.TorusGeometry(0.95, 0.06, 12, 64), C("sky"), 0, 0.05, 0)); g.children[1].rotation.x = PI / 2;
      g.add(cyl(0.6, 0.6, 0.12, C("cream"), 0, 0.02, 0, 48));
      g.add(rb(0.12, 0.08, 1.2, C("gray"), -1.45, 0.02, 0, 0.03)); for (let i = -1; i <= 1; i++) g.add(rb(0.05, 0.06, 0.45, C("gray"), -1.45 + i * 0.1, 0.02, -0.82, 0.02));
      g.add(rb(0.2, 0.08, 1.7, C("gray"), 1.45, 0.02, 0, 0.04));
      g.rotation.set(0.95, 0, 0); return R(G(g), 0, -0.1, 0);
    },
    family: (C) => {
      const mk = (skin, body, k, x) => { const g = G(sphere(0.34, C(skin), 0, 0.72, 0), mesh(lathe([[0, -0.6], [0.5, -0.6], [0.58, -0.45], [0.5, 0.1], [0.28, 0.3], [0, 0.32]], 40), C(body))); g.scale.setScalar(k); g.position.x = x; return g; };
      const g = G(mk("skin", "blue", 1, -0.85), mk("skin", "pink", 0.92, 0.85), mk("skin", "green", 0.6, 0)); g.children[2].position.set(0, -0.25, 0.35); g.rotation.set(0.05, -0.2, 0); return g;
    },
    cart: (C) => {
      const g = new THREE.Group();
      const bs = mesh(new THREE.CylinderGeometry(1.05, 0.75, 0.75, 4, 1), C("red"), 0.1, 0, 0); bs.rotation.y = PI / 4; bs.scale.z = 0.7; g.add(bs);
      g.add(arc(0.5, 0.07, PI * 0.8, C("gray"), -1.0, 0.5, 0, PI * 0.6)); g.add(R(cap(0.07, 0.5, C("gray"), -1.25, 0.9, 0), 0, 0, 0.5));
      g.add(sphere(0.3, C("dark"), -0.35, -0.7, 0.35)); g.add(sphere(0.3, C("dark"), 0.55, -0.7, 0.35)); g.add(sphere(0.3, C("dark"), -0.35, -0.7, -0.35)); g.add(sphere(0.3, C("dark"), 0.55, -0.7, -0.35));
      g.add(sphere(0.3, C("green"), 0.0, 0.45, 0.1)); g.add(sphere(0.28, C("yellow"), 0.55, 0.45, -0.1));
      g.rotation.set(0.15, -0.45, 0); return g;
    },
    thought: (C) => G(P(cloud(C("white"), 1.35), 0, 0.35, 0), sphere(0.2, C("white"), -0.5, -0.65, 0.1), sphere(0.11, C("white"), -0.85, -0.95, 0.1), sphere(0.13, C("sky"), 0.1, 0.4, 0.62), sphere(0.13, C("sky"), 0.45, 0.4, 0.58), sphere(0.13, C("sky"), -0.25, 0.4, 0.64)),
    body: (C) => {
      const g = G(sphere(0.34, C("skin"), 0, 1.05, 0), cap(0.4, 0.6, C("blue"), 0, 0.35, 0), cap(0.12, 0.7, C("blue"), -0.55, 0.3, 0), cap(0.12, 0.7, C("blue"), 0.55, 0.3, 0), cap(0.17, 0.7, C("navy"), -0.2, -0.7, 0), cap(0.17, 0.7, C("navy"), 0.2, -0.7, 0));
      g.children[2].rotation.z = 0.2; g.children[3].rotation.z = -0.2; g.rotation.set(0, -0.35, 0); return g;
    },
    raincloud: (C) => { const g = G(cloud(C("gray"), 1.2)); g.children[0].position.y = 0.4; [-0.6, 0, 0.6].forEach((x, i) => g.add(R(mesh(lathe([[0, -0.3], [0.1, -0.15], [0.17, 0.05], [0.1, 0.2], [0, 0.26]], 24), C("sky"), x, -0.5 - (i % 2) * 0.25, 0.1), 0, 0, 0))); g.rotation.set(-0.1, 0.3, 0); return g; },
    columns: (C) => {
      const g = new THREE.Group();
      g.add(rb(2.3, 0.2, 1.0, C("cream"), 0, -0.9, 0, 0.05)); g.add(rb(2.0, 0.2, 0.8, C("cream"), 0, -0.72, 0, 0.05));
      [-0.78, -0.26, 0.26, 0.78].forEach((x) => g.add(cyl(0.15, 0.17, 1.2, C("white"), x, -0.02, 0, 28)));
      g.add(rb(2.1, 0.18, 0.8, C("cream"), 0, 0.68, 0, 0.05)); g.add(shapeExt(poly([[-1.15, 0], [1.15, 0], [0, 0.6]]), 0.5, 0.06, 0.06, C("tan"))); g.children[g.children.length - 1].position.set(0, 0.8, 0);
      g.rotation.set(0.05, -0.4, 0); return g;
    },
    scales: (C) => {
      const g = new THREE.Group();
      g.add(cyl(0.07, 0.07, 1.9, C("gold"), 0, 0, 0)); g.add(cyl(0.5, 0.6, 0.15, C("gold"), 0, -0.98, 0)); g.add(rb(2.1, 0.1, 0.1, C("gold"), 0, 0.9, 0, 0.04)); g.add(sphere(0.12, C("gold"), 0, 0.98, 0));
      [-1, 1].forEach((sx) => { const x = sx * 0.98; g.add(mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.08, 36), C("yellow"), x, -0.1, 0)); g.add(R(cyl(0.015, 0.015, 1.0, C("gray"), x - sx * 0.2, 0.4, 0), 0, 0, sx * 0.4)); g.add(R(cyl(0.015, 0.015, 1.0, C("gray"), x + sx * 0.2, 0.4, 0), 0, 0, -sx * 0.4)); });
      g.rotation.set(0.05, -0.35, 0); return g;
    },
    pencil: (C) => {
      const g = new THREE.Group();
      g.add(cyl(0.2, 0.2, 1.7, C("yellow"), 0, 0.1, 0, 6)); g.add(cone(0.2, 0.5, C("tan"), 0, -0.99, 0)); g.children[g.children.length - 1].rotation.z = PI; g.add(cone(0.07, 0.16, C("dark"), 0, -1.17, 0)); g.children[g.children.length - 1].rotation.z = PI;
      g.add(cyl(0.21, 0.21, 0.16, C("gray"), 0, 1.05, 0, 24)); g.add(cap(0.2, 0.06, C("pink"), 0, 1.22, 0));
      g.rotation.set(0.1, -0.3, 0.7); return g;
    },
    speech: (C) => {
      const g = new THREE.Group(); g.add(rb(2.0, 1.3, 0.4, C("blue"), 0, 0.15, 0, 0.4)); const t = cone(0.3, 0.55, C("blue"), -0.55, -0.7, 0); t.rotation.set(0, 0, 0.35); t.rotation.z = PI + 0.35; g.add(t);
      [-0.45, 0, 0.45].forEach((x) => g.add(sphere(0.12, C("white"), x, 0.15, 0.28)));
      g.rotation.set(-0.05, 0.35, 0); return g;
    },
    rocket: (C) => {
      const g = new THREE.Group();
      g.add(mesh(lathe([[0, -0.9], [0.32, -0.9], [0.5, -0.3], [0.5, 0.4], [0.35, 0.85], [0, 1.2]], 40), C("white"))); g.add(cone(0.34, 0.6, C("red"), 0, 1.15, 0));
      g.add(sphere(0.2, C("sky"), 0, 0.25, 0.42)); g.add(torus(0.2, 0.05, C("gray"), 0.25)); g.children[g.children.length - 1].rotation.set(0, 0, 0); g.children[g.children.length - 1].position.set(0, 0.25, 0.42);
      [-1, 1].forEach((sx) => g.add(shapeExt(poly([[0, 0], [0.5 * sx, -0.45], [0.5 * sx, -0.9], [0, -0.5]]), 0.1, 0.04, 0.04, C("red"), 0, 0, 0)));
      g.add(cone(0.24, 0.6, C("orange"), 0, -1.2, 0)); g.children[g.children.length - 1].rotation.z = PI;
      g.rotation.set(0, -0.3, -0.7); return g;
    },
    refresh: (C) => {
      const g = new THREE.Group();
      g.add(arc(0.8, 0.16, PI * 0.85, C("green"), 0, 0, 0, 0.35)); g.add(arc(0.8, 0.16, PI * 0.85, C("blue"), 0, 0, 0, 0.35 + PI));
      const head = (ang, c) => { const m = cone(0.3, 0.5, C(c)); m.position.set(Math.cos(ang) * 0.8, Math.sin(ang) * 0.8, 0); m.rotation.z = ang; return m; };
      g.add(head(0.35 + PI * 0.85, "green")); g.add(head(0.35 + PI + PI * 0.85, "blue"));
      g.rotation.set(-0.2, 0.3, 0); return g;
    },
    leaf: (C) => {
      const g = new THREE.Group(); const s = new THREE.Shape(); s.moveTo(0, -1); s.bezierCurveTo(0.9, -0.4, 0.8, 0.6, 0, 1.1); s.bezierCurveTo(-0.8, 0.6, -0.9, -0.4, 0, -1);
      g.add(shapeExt(s, 0.1, 0.12, 0.1, C("green"))); g.add(R(rb(0.06, 1.7, 0.08, C("white"), 0, 0.05, 0.16, 0.03), 0, 0, 0)); g.add(cap(0.05, 0.4, C("brown"), 0, -1.15, 0));
      g.rotation.set(0, -0.4, 0.5); return g;
    },
    autumnleaf: (C) => {
      const g = new THREE.Group(); const s = new THREE.Shape(); s.moveTo(0, -1);
      [[0.35, -0.5], [0.8, -0.55], [0.55, -0.1], [0.95, 0.25], [0.45, 0.35], [0.55, 0.85], [0, 0.55], [-0.55, 0.85], [-0.45, 0.35], [-0.95, 0.25], [-0.55, -0.1], [-0.8, -0.55], [-0.35, -0.5]].forEach(([x, y]) => s.lineTo(x, y)); s.closePath();
      g.add(shapeExt(s, 0.1, 0.1, 0.08, C("orange"))); g.add(cap(0.05, 0.4, C("brown"), 0, -1.1, 0)); g.rotation.set(0, -0.4, 0.4); return g;
    },
    abacus: (C) => {
      const g = new THREE.Group();
      g.add(rb(2.2, 0.14, 0.3, C("brown"), 0, 0.95, 0, 0.05)); g.add(rb(2.2, 0.14, 0.3, C("brown"), 0, -0.95, 0, 0.05)); g.add(rb(0.14, 2.04, 0.3, C("brown"), -1.03, 0, 0, 0.05)); g.add(rb(0.14, 2.04, 0.3, C("brown"), 1.03, 0, 0, 0.05));
      const cols = ["red", "yellow", "green", "blue"];
      [0.6, 0.2, -0.2, -0.6].forEach((y, r) => { g.add(R(cyl(0.025, 0.025, 2.0, C("gray"), 0, y, 0), 0, 0, PI / 2)); for (let i = 0; i < 4; i++) g.add(ell(0.17, 0.17, 0.17, C(cols[r]), -0.75 + i * 0.36 + (r % 2 ? 0.5 : 0), y, 0)); });
      g.rotation.set(0.1, -0.4, 0); return g;
    },
    calendar: (C) => {
      const g = new THREE.Group(); g.add(rb(1.7, 1.8, 0.3, C("white"), 0, -0.05, 0, 0.14)); g.add(rb(1.7, 0.5, 0.34, C("red"), 0, 0.7, 0, 0.14));
      [-0.5, 0.5].forEach((x) => g.add(cyl(0.07, 0.07, 0.4, C("gray"), x, 0.98, 0.05)));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.add(rb(0.24, 0.24, 0.08, C(r === 1 && c === 2 ? "red" : "sky"), -0.58 + c * 0.39, 0.2 - r * 0.38, 0.18, 0.04));
      g.rotation.set(-0.1, -0.4, 0); return g;
    },
    tulip: (C) => {
      const g = new THREE.Group(); g.add(cap(0.06, 1.2, C("green"), 0, -0.45, 0));
      g.add(R(ell(0.5, 0.2, 0.28, C("green"), -0.3, -0.5, 0), 0, 0, 0.6)); g.add(R(ell(0.5, 0.2, 0.28, C("green"), 0.3, -0.6, 0), 0, 0, -0.6));
      g.add(sphere(0.4, C("red"), 0, 0.5, 0)); [-0.22, 0, 0.22].forEach((x, i) => { const p = ell(0.18, 0.5, 0.2, C("red"), x, 0.78, 0); p.rotation.z = -x * 1.3; g.add(p); });
      g.rotation.set(0.05, -0.3, 0); return g;
    },
    watermelon: (C) => {
      const g = new THREE.Group(); const half = (r) => { const s = new THREE.Shape(); s.absarc(0, 0, r, PI, PI * 2, false); s.closePath(); return s; };
      g.add(shapeExt(half(1.1), 0.3, 0.08, 0.06, C("green"))); const w = shapeExt(half(1.0), 0.3, 0.05, 0.04, C("white")); w.position.z = 0.12; g.add(w); const rd = shapeExt(half(0.88), 0.3, 0.05, 0.04, C("red")); rd.position.z = 0.22; g.add(rd);
      [[-0.45, -0.3], [0, -0.5], [0.45, -0.3], [-0.2, -0.2], [0.25, -0.15]].forEach(([x, y]) => g.add(ell(0.07, 0.11, 0.05, C("dark"), x, y, 0.5)));
      g.position.y = 0.4; const o = G(g); o.rotation.set(-0.2, -0.3, 0); return o;
    },
    moneybag: (C) => {
      const g = new THREE.Group(); g.add(mesh(lathe([[0, -0.95], [0.6, -0.9], [0.95, -0.4], [0.8, 0.2], [0.35, 0.55], [0.3, 0.7], [0, 0.7]], 48), C("tan")));
      g.add(torus(0.34, 0.08, C("red"), 0.62)); g.add(R(cone(0.4, 0.5, C("tan"), 0, 0.98, 0), PI, 0, 0)); g.children[g.children.length - 1].scale.set(1, 1, 0.6);
      g.add(R(cyl(0.4, 0.4, 0.1, C("gold"), 0, -0.2, 0.95, 36), PI / 2, 0, 0)); g.add(R(cyl(0.27, 0.27, 0.12, C("yellow"), 0, -0.2, 0.96, 36), PI / 2, 0, 0));
      g.rotation.set(0.05, -0.2, 0); return g;
    },
    compass: (C) => {
      const g = new THREE.Group(); g.add(R(cyl(1.0, 1.0, 0.24, C("gold"), 0, 0, 0, 64), PI / 2, 0, 0)); g.add(R(cyl(0.84, 0.84, 0.28, C("cream"), 0, 0, 0, 64), PI / 2, 0, 0));
      [0, 1, 2, 3].forEach((i) => { const a = i * PI / 2; g.add(R(rb(0.07, 0.16, 0.08, C("dark"), Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.18, 0.02), 0, 0, a + PI / 2)); });
      const n = cone(0.17, 0.8, C("red"), 0.28, 0.28, 0.2); n.rotation.z = -PI / 4; g.add(n); const so = cone(0.17, 0.8, C("white"), -0.28, -0.28, 0.2); so.rotation.z = PI - PI / 4; g.add(so); g.add(sphere(0.1, C("gold"), 0, 0, 0.26));
      g.rotation.set(-0.2, 0.4, 0); return g;
    },
    chart: (C) => {
      const g = new THREE.Group(); g.add(rb(2.2, 1.9, 0.2, C("white"), 0, 0, -0.15, 0.14));
      [["blue", 0.5], ["green", 0.95], ["orange", 1.4]].forEach(([c, h], i) => g.add(rb(0.5, h, 0.3, C(c), -0.65 + i * 0.65, -0.8 + h / 2, 0.05, 0.08)));
      g.rotation.set(-0.1, -0.4, 0); return g;
    },
    trafficlight: (C) => {
      const g = new THREE.Group(); g.add(rb(0.95, 2.1, 0.7, C("dark"), 0, 0, 0, 0.25));
      [["red", 0.7], ["yellow", 0], ["green", -0.7]].forEach(([c, y]) => { g.add(sphere(0.28, C(c), 0, y, 0.34)); g.add(R(cyl(0.34, 0.34, 0.2, C("dark"), 0, y + 0.1, 0.4, 24), 0.5, 0, 0)); });
      g.rotation.set(0, -0.4, 0); return g;
    },
    pray: (C) => {
      const g = new THREE.Group(); const s = C("skin");
      g.add(rb(1.7, 0.3, 1.0, s, 0, -0.5, 0, 0.14)); g.add(R(cap(0.16, 0.6, s, -0.15, -0.5, 0.6), 0.3, 0, PI / 2 - 0.2)); for (let i = 0; i < 4; i++) g.add(cap(0.12, 0.5, s, -0.55 + i * 0.28, -0.5, -0.7)).rotation.x = PI / 2;
      const h = heartM(C("red"), 0.62); h.position.set(0, 0.35, 0); g.add(h);
      g.rotation.set(0.35, -0.4, 0); return g;
    },
    speakhead: (C) => {
      const g = G(sphere(0.8, C("skin"), -0.4, 0, 0), ell(0.09, 0.14, 0.07, C("dark"), -0.15, 0.2, 0.72), ell(0.09, 0.14, 0.07, C("dark"), -0.62, 0.2, 0.7), ell(0.2, 0.14, 0.08, C("dark"), -0.4, -0.25, 0.72), ell(0.85, 0.5, 0.75, C("brown"), -0.4, 0.55, -0.05));
      g.add(arc(0.35, 0.06, PI * 0.8, C("sky"), 0.55, 0, 0, -PI * 0.4)); g.add(arc(0.6, 0.06, PI * 0.8, C("sky"), 0.55, 0, 0, -PI * 0.4)); g.add(arc(0.85, 0.06, PI * 0.8, C("sky"), 0.55, 0, 0, -PI * 0.4));
      g.rotation.set(0, 0.2, 0); return g;
    },
    dog: (C) => {
      const g = G(sphere(0.85, C("tan")), R(ell(0.28, 0.6, 0.2, C("brown"), -0.85, 0.05, 0), 0, 0, 0.3), R(ell(0.28, 0.6, 0.2, C("brown"), 0.85, 0.05, 0), 0, 0, -0.3), ell(0.45, 0.34, 0.38, C("cream"), 0, -0.3, 0.62), sphere(0.15, C("dark"), 0, -0.12, 0.98), ell(0.09, 0.13, 0.07, C("dark"), -0.34, 0.2, 0.78), ell(0.09, 0.13, 0.07, C("dark"), 0.34, 0.2, 0.78), ell(0.11, 0.2, 0.06, C("pink"), 0, -0.62, 0.86));
      g.rotation.set(-0.1, 0.4, 0); return g;
    },

    baguette: (C) => { const g = new THREE.Group(); const b = cap(0.36, 1.9, C("tan")); b.scale.z = 0.8; g.add(b); for (let i = 0; i < 5; i++) g.add(R(rb(0.1, 0.42, 0.06, C("cream"), 0.0, -0.8 + i * 0.4, 0.29, 0.03), 0, 0, 0.9)); g.rotation.set(0.1, -0.2, 0.9); return g; },
    cup: (C) => {
      const g = new THREE.Group(); g.add(mesh(lathe([[0, -0.6], [0.45, -0.6], [0.55, -0.45], [0.72, 0.45], [0.72, 0.5], [0, 0.5]], 56, false), C("white")));
      g.add(cyl(0.68, 0.68, 0.06, C("brown"), 0, 0.43, 0, 48)); g.add(arc(0.32, 0.08, PI * 1.3, C("white"), 0.78, 0.05, 0, -PI * 0.65));
      g.add(cyl(1.0, 0.95, 0.1, C("sky"), 0, -0.68, 0, 56)); g.rotation.set(0.25, 0.3, 0); return g;
    },
    honey: (C) => {
      const g = new THREE.Group(); g.add(mesh(lathe([[0, -0.85], [0.7, -0.85], [0.85, -0.6], [0.85, 0.35], [0.6, 0.6], [0.5, 0.7], [0, 0.7]], 56), C("yellow")));
      g.add(cyl(0.58, 0.58, 0.25, C("brown"), 0, 0.82, 0, 40)); g.add(rb(0.95, 0.65, 0.05, C("cream"), 0, -0.1, 0.8, 0.05)); g.add(ell(0.2, 0.2, 0.05, C("orange"), 0, -0.1, 0.84));
      g.rotation.set(0.05, 0.3, 0); return g;
    },
    peach: (C) => { const g = G(ell(0.95, 0.88, 0.88, C("orange")), R(arc(0.8, 0.04, PI * 0.8, C("red"), 0, 0, 0.84, 0), 0, 0, 0.8), R(ell(0.5, 0.18, 0.25, C("green"), 0.4, 1.0, 0), 0, 0, 0.5), cap(0.05, 0.2, C("brown"), 0, 0.9, 0)); g.rotation.set(0.1, 0.3, 0); return g; },
    couple: (C) => {
      const man = G(sphere(0.34, C("skin"), 0, 0.72, 0), mesh(lathe([[0, -0.6], [0.5, -0.6], [0.58, -0.45], [0.5, 0.1], [0.28, 0.3], [0, 0.32]], 40), C("blue")));
      const wom = G(sphere(0.34, C("skin"), 0, 0.72, 0), ell(0.4, 0.2, 0.4, C("brown"), 0, 0.9, -0.05), mesh(lathe([[0, -0.6], [0.7, -0.6], [0.45, 0.0], [0.25, 0.28], [0, 0.3]], 40), C("pink")));
      man.position.x = -0.55; wom.position.x = 0.55; return R(G(man, wom), 0.05, -0.2, 0);
    },
    baby: (C) => G(sphere(0.9, C("skin")), R(torus(0.18, 0.06, C("brown"), 0.92), 0, 0, 0), ell(0.09, 0.13, 0.07, C("dark"), -0.32, 0.1, 0.8), ell(0.09, 0.13, 0.07, C("dark"), 0.32, 0.1, 0.8), ell(0.15, 0.1, 0.05, C("pink"), -0.52, -0.18, 0.7), ell(0.15, 0.1, 0.05, C("pink"), 0.52, -0.18, 0.7), arc(0.2, 0.045, PI, C("dark"), 0, -0.22, 0.86, PI), ell(0.14, 0.16, 0.1, C("skin"), -0.9, 0, 0), ell(0.14, 0.16, 0.1, C("skin"), 0.9, 0, 0)),
    door: (C) => { const g = new THREE.Group(); g.add(rb(1.5, 2.1, 0.2, C("brown"), 0, 0, -0.12, 0.05)); g.add(rb(1.2, 1.9, 0.18, C("orange"), 0, -0.02, 0.0, 0.05)); [[-0.28, 0.5], [0.28, 0.5], [-0.28, -0.4], [0.28, -0.4]].forEach(([x, y]) => g.add(rb(0.4, 0.62, 0.06, C("yellow"), x, y, 0.1, 0.04))); g.add(sphere(0.09, C("gold"), 0.45, -0.05, 0.14)); g.rotation.set(0, -0.4, 0); return g; },
    sofa: (C) => { const g = new THREE.Group(); g.add(rb(2.2, 0.55, 0.9, C("blue"), 0, -0.3, 0, 0.18)); g.add(rb(2.2, 0.85, 0.35, C("blue"), 0, 0.2, -0.28, 0.18)); g.add(rb(0.4, 0.8, 0.9, C("navy"), -1.0, -0.05, 0, 0.16)); g.add(rb(0.4, 0.8, 0.9, C("navy"), 1.0, -0.05, 0, 0.16)); g.add(rb(0.85, 0.28, 0.7, C("sky"), -0.42, 0.06, 0.08, 0.12)); g.add(rb(0.85, 0.28, 0.7, C("sky"), 0.42, 0.06, 0.08, 0.12)); [-0.9, 0.9].forEach((x) => g.add(cyl(0.07, 0.05, 0.2, C("brown"), x, -0.7, 0.3))); g.rotation.set(0.2, -0.4, 0); return g; },
    basket: (C) => { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(1.0, 0.78, 0.95, 40, 1, true), C("tan"))); g.add(cyl(0.78, 0.78, 0.06, C("tan"), 0, -0.47, 0)); g.add(torus(1.0, 0.07, C("brown"), 0.47)); [-0.2, 0.15].forEach((y) => g.add(torus(0.92 - y * -0.15, 0.04, C("brown"), y))); g.add(ell(0.8, 0.3, 0.7, C("sky"), 0, 0.4, 0)); g.add(R(arc(0.9, 0.05, PI, C("brown"), 0, 0.5, 0, 0), 0, 0, 0)); g.rotation.set(0.3, 0.3, 0); return g; },
    phone: (C) => { const g = new THREE.Group(); g.add(rb(1.25, 2.25, 0.3, C("navy"), 0, 0, 0, 0.22)); g.add(rb(1.05, 1.8, 0.06, C("sky"), 0, 0.02, 0.16, 0.08)); g.add(rb(0.36, 0.09, 0.05, C("white"), 0, 0.99, 0.17, 0.03)); g.add(sphere(0.07, C("white"), 0, -0.99, 0.15)); [[-0.27, 0.5, "yellow"], [0.27, 0.5, "white"], [-0.27, -0.02, "white"], [0.27, -0.02, "yellow"]].forEach(([x, y, c]) => g.add(rb(0.36, 0.36, 0.07, C(c), x, y, 0.21, 0.1))); g.rotation.set(0.08, -0.4, 0.1); return g; },
    office: (C) => { const g = new THREE.Group(); g.add(rb(1.5, 2.2, 1.1, C("sky"), 0, 0, 0, 0.1)); for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) g.add(rb(0.28, 0.2, 0.06, C("white"), -0.45 + c * 0.45, 0.85 - r * 0.33, 0.56, 0.03)); g.add(rb(0.35, 0.4, 0.06, C("navy"), 0, -0.95, 0.56, 0.03)); g.rotation.set(0.05, -0.45, 0); return g; },
    store: (C) => { const g = new THREE.Group(); g.add(rb(1.9, 1.4, 1.1, C("cream"), 0, -0.2, 0, 0.1)); for (let i = 0; i < 6; i++) { const a = rb(0.34, 0.1, 0.9, C(i % 2 ? "white" : "red"), -0.85 + i * 0.34, 0.52, 0.62, 0.03); a.rotation.x = -0.75; g.add(a); } g.add(rb(0.5, 0.8, 0.06, C("blue"), -0.5, -0.4, 0.56, 0.04)); g.add(rb(0.65, 0.5, 0.06, C("sky"), 0.5, -0.2, 0.56, 0.04)); g.rotation.set(0.1, -0.4, 0); return g; },
    bus: (C) => { const g = new THREE.Group(); g.add(rb(2.3, 1.15, 0.95, C("blue"), 0, 0.05, 0, 0.25)); for (let i = 0; i < 4; i++) g.add(rb(0.38, 0.38, 0.05, C("white"), -0.75 + i * 0.5, 0.35, 0.5, 0.05)); g.add(rb(0.34, 0.55, 0.05, C("white"), 1.0, 0.25, 0.5, 0.05)); g.add(rb(2.3, 0.1, 0.96, C("yellow"), 0, -0.22, 0, 0.03));[-0.7, 0.7].forEach((x) => g.add(R(cyl(0.28, 0.28, 0.2, C("dark"), x, -0.6, 0.5, 28), PI / 2, 0, 0))); g.add(sphere(0.09, C("yellow"), 1.15, -0.1, 0.3)); g.rotation.set(0.12, -0.5, 0); return g; },
    car: (C) => { const g = new THREE.Group(); g.add(rb(2.2, 0.62, 1.0, C("red"), 0, -0.1, 0, 0.2)); g.add(rb(1.2, 0.55, 0.92, C("red"), -0.1, 0.45, 0, 0.2)); g.add(rb(0.45, 0.36, 0.95, C("sky"), 0.22, 0.46, 0, 0.08)); g.add(rb(0.45, 0.36, 0.95, C("sky"), -0.42, 0.46, 0, 0.08)); [-0.7, 0.7].forEach((x) => [0.5, -0.5].forEach((z) => { g.add(R(cyl(0.3, 0.3, 0.2, C("dark"), x, -0.42, z, 28), PI / 2, 0, 0)); g.add(R(cyl(0.14, 0.14, 0.22, C("gray"), x, -0.42, z, 20), PI / 2, 0, 0)); })); g.add(sphere(0.12, C("yellow"), 1.1, -0.02, 0.32)); g.add(sphere(0.12, C("yellow"), 1.1, -0.02, -0.32)); g.rotation.set(0.15, -0.55, 0); return g; },
    mall: (C) => { const g = new THREE.Group(); g.add(rb(2.3, 1.5, 1.0, C("cream"), 0, -0.15, 0, 0.1)); g.add(rb(2.4, 0.4, 1.05, C("purple"), 0, 0.7, 0, 0.08)); g.add(R(cyl(0.2, 0.2, 0.06, C("yellow"), 0, 0.7, 0.55), PI / 2, 0, 0)); for (let i = 0; i < 3; i++) g.add(rb(0.5, 0.45, 0.06, C("sky"), -0.75 + i * 0.75, 0.1, 0.51, 0.04)); g.add(rb(0.8, 0.5, 0.06, C("navy"), 0, -0.62, 0.51, 0.04)); g.rotation.set(0.1, -0.4, 0); return g; },
    bags: (C) => { const mk = (c, x, h, rz) => { const b = new THREE.Group(); b.add(rb(0.95, h, 0.5, C(c), 0, 0, 0, 0.06)); b.add(arc(0.28, 0.04, PI, C("white"), 0, h / 2, 0, 0)); b.position.x = x; b.rotation.z = rz; return b; }; return R(G(mk("red", -0.5, 1.3, 0.08), mk("blue", 0.5, 1.5, -0.08)), 0.05, -0.35, 0); },
    ruler: (C) => { const g = new THREE.Group(); g.add(rb(2.4, 0.55, 0.12, C("yellow"), 0, 0, 0, 0.05)); for (let i = 0; i < 12; i++) g.add(rb(0.04, i % 4 === 0 ? 0.26 : 0.16, 0.05, C("dark"), -1.05 + i * 0.19, 0.12 - (i % 4 === 0 ? 0.0 : 0.05), 0.08, 0.01)); g.rotation.set(-0.1, -0.2, 0.4); return g; },
    key: (C) => { const g = new THREE.Group(); g.add(mesh(new THREE.TorusGeometry(0.42, 0.14, 20, 48), C("gold"), -0.7, 0, 0)); g.add(R(cap(0.1, 1.3, C("gold"), 0.35, 0, 0), 0, 0, PI / 2)); [0.7, 1.05].forEach((x) => g.add(rb(0.16, 0.34, 0.16, C("gold"), x, -0.25, 0, 0.04))); g.rotation.set(0.1, -0.3, 0.45); return g; },
    oldkey: (C) => { const g = new THREE.Group(); [[-0.8, 0.3], [-1.1, -0.1], [-0.8, -0.3], [-0.55, 0.0]].forEach(([x, y]) => g.add(sphere(0.26, C("orange"), x, y * 0.9, 0))); g.add(R(cap(0.09, 1.5, C("orange"), 0.25, 0, 0), 0, 0, PI / 2)); [0.6, 0.85, 1.05].forEach((x, i) => g.add(rb(0.14, 0.3 + (i % 2) * 0.12, 0.14, C("orange"), x, -0.22, 0, 0.04))); g.rotation.set(0.1, -0.3, 0.45); return g; },
    puzzle: (C) => { const g = new THREE.Group(); g.add(rb(1.3, 1.3, 0.35, C("green"), 0, 0, 0, 0.1)); g.add(ell(0.28, 0.28, 0.17, C("green"), 0, 0.82, 0)); g.add(ell(0.28, 0.28, 0.17, C("green"), 0.82, 0, 0)); g.add(ell(0.28, 0.28, 0.2, C("dark"), -0.65, 0, 0)); g.rotation.set(-0.1, -0.4, 0.15); return g; },
    telescope: (C) => { const g = new THREE.Group(); const t = new THREE.Group(); t.add(cyl(0.34, 0.34, 1.0, C("blue"), 0, 0, 0)); t.add(cyl(0.26, 0.26, 0.9, C("gray"), 0, 0.85, 0)); t.add(cyl(0.2, 0.2, 0.7, C("blue"), 0, 1.55, 0)); t.add(torus(0.36, 0.05, C("gold"), -0.5)); t.rotation.z = -1.0; t.position.set(0.1, 0.35, 0); g.add(t);[[-0.5, -0.9, 0.3], [0.3, -0.9, 0.3], [0, -0.9, -0.4]].forEach(([x, y, z]) => g.add(R(cap(0.05, 1.2, C("brown"), x * 0.5, -0.3, z * 0.4), 0.1 * z, 0, -x * 0.5))); g.rotation.set(0, -0.4, 0); return g; },
    triangle: (C) => { const g = new THREE.Group(); const s = poly([[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.9]]); const h = new THREE.Path(); [[-0.6, -0.55], [0.5, -0.55], [-0.6, 0.45]].forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); s.holes.push(h); g.add(shapeExt(s, 0.1, 0.05, 0.05, C("orange"))); for (let i = 0; i < 6; i++) g.add(rb(0.2, 0.04, 0.05, C("dark"), -0.8 + 0.1, -0.78 + 0.02 + 0, 0.1, 0.01)); g.rotation.set(-0.1, -0.4, 0.1); return g; },
    redball: (C) => G(sphere(1, C("red")), ell(0.22, 0.12, 0.1, C("white"), -0.4, 0.5, 0.78)),
    biceps: (C) => { const s = C("skin"); const g = G(R(cap(0.3, 1.1, s, -0.35, -0.55, 0), 0, 0, PI / 2 + 0.1), sphere(0.42, s, -0.2, -0.2, 0), R(cap(0.26, 0.9, s, 0.55, 0.1, 0), 0, 0, -0.15), rb(0.62, 0.55, 0.55, s, 0.6, 0.85, 0, 0.2)); for (let i = 0; i < 3; i++) g.add(cap(0.08, 0.1, s, 0.45 + i * 0.15, 0.85, 0.32)); g.rotation.set(0, -0.3, 0); return g; },
    pill: (C) => { const g = new THREE.Group(); g.add(cap(0.36, 0.55, C("red"), 0, 0.45, 0)); g.add(cap(0.36, 0.55, C("white"), 0, -0.45, 0)); g.rotation.set(0.1, 0, 0.8); const t = cyl(0.42, 0.42, 0.22, C("yellow"), 0.9, -0.7, 0.2, 36); t.rotation.x = 0.7; const o = G(g, t); o.rotation.set(0, -0.2, 0); return o; },
    thermometer: (C) => { const g = new THREE.Group(); g.add(cap(0.22, 1.5, C("white"), 0, 0.2, 0)); g.add(sphere(0.38, C("red"), 0, -0.95, 0)); g.add(cap(0.08, 1.0, C("red"), 0, -0.2, 0.18)); for (let i = 0; i < 5; i++) g.add(rb(i % 2 ? 0.1 : 0.16, 0.03, 0.05, C("dark"), 0.16, 0.3 + i * 0.22, 0.2, 0.01)); g.rotation.set(0.1, -0.3, 0.7); return g; },
    ambulance: (C) => { const g = new THREE.Group(); g.add(rb(1.7, 1.1, 0.95, C("white"), -0.2, 0.1, 0, 0.18)); g.add(rb(0.75, 0.8, 0.95, C("white"), 1.0, -0.05, 0, 0.18)); g.add(rb(0.35, 0.3, 0.97, C("sky"), 1.12, 0.12, 0, 0.06)); g.add(rb(0.62, 0.18, 0.05, C("red"), -0.35, 0.15, 0.49, 0.02)); g.add(rb(0.18, 0.62, 0.05, C("red"), -0.35, 0.15, 0.49, 0.02)); g.add(rb(1.7, 0.14, 0.96, C("red"), -0.2, -0.3, 0, 0.03)); g.add(rb(0.4, 0.16, 0.3, C("blue"), -0.2, 0.72, 0, 0.06)); [-0.7, 0.9].forEach((x) => g.add(R(cyl(0.27, 0.27, 0.2, C("dark"), x, -0.52, 0.5, 28), PI / 2, 0, 0))); g.rotation.set(0.12, -0.5, 0); return g; },
    brain: (C) => { const g = new THREE.Group(); const pts = [[-0.6, 0.2, 0.0], [-0.2, 0.45, 0.1], [0.3, 0.45, 0.0], [0.65, 0.15, 0.1], [-0.75, -0.2, 0.15], [-0.35, -0.1, 0.3], [0.15, 0.05, 0.3], [0.6, -0.2, 0.2], [-0.3, -0.45, 0.1], [0.1, -0.45, 0.2], [0.45, -0.5, 0.0], [-0.1, 0.1, -0.2], [0.0, -0.1, -0.1]]; pts.forEach(([x, y, z]) => g.add(sphere(0.4, C("pink"), x, y, z))); g.add(rb(0.06, 0.8, 0.5, C("red"), 0, 0.0, 0.1, 0.02)); g.rotation.set(0.1, -0.3, 0); return g; },
    passport: (C) => { const g = new THREE.Group(); g.add(rb(1.35, 1.85, 0.26, C("navy"), 0, 0, 0, 0.08)); g.add(rb(1.2, 1.7, 0.2, C("cream"), 0.04, 0, 0.0, 0.04)); g.add(rb(1.35, 1.85, 0.06, C("navy"), 0, 0, 0.17, 0.08)); g.add(R(cyl(0.34, 0.34, 0.05, C("gold"), 0, 0.3, 0.22, 32), PI / 2, 0, 0)); g.add(rb(0.7, 0.06, 0.04, C("gold"), 0, -0.4, 0.21, 0.02)); g.add(rb(0.5, 0.06, 0.04, C("gold"), 0, -0.55, 0.21, 0.02)); g.rotation.set(-0.1, -0.5, 0.05); return g; },
    hospital: (C) => { const g = new THREE.Group(); g.add(rb(2.0, 1.5, 1.1, C("white"), 0, -0.15, 0, 0.1)); g.add(rb(0.85, 0.28, 0.1, C("red"), 0, 0.85, 0.56, 0.03)); g.add(rb(0.28, 0.85, 0.1, C("red"), 0, 0.85, 0.56, 0.03)); for (let i = 0; i < 3; i++) g.add(rb(0.4, 0.4, 0.06, C("sky"), -0.65 + i * 0.65, 0.05, 0.56, 0.04)); g.add(rb(0.55, 0.55, 0.06, C("blue"), 0, -0.65, 0.56, 0.04)); g.rotation.set(0.1, -0.4, 0); return g; },
    elephant: (C) => { const g = new THREE.Group(); g.add(sphere(0.8, C("gray"))); [-1, 1].forEach((sx) => { g.add(R(ell(0.18, 0.85, 0.72, C("gray"), sx * 0.9, 0.0, -0.05), 0, 0, sx * 0.15)); g.add(R(ell(0.1, 0.6, 0.5, C("pink"), sx * 0.95, 0.0, 0.03), 0, 0, sx * 0.15)); g.add(ell(0.08, 0.12, 0.06, C("dark"), sx * 0.34, 0.2, 0.7)); g.add(R(cone(0.08, 0.5, C("white"), sx * 0.42, -0.5, 0.58), -2.4, 0, sx * 0.3)); }); const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1, 0.7), new THREE.Vector3(0, -0.55, 0.95), new THREE.Vector3(0.05, -1.0, 0.9), new THREE.Vector3(0.3, -1.25, 0.8)]); g.add(mesh(new THREE.TubeGeometry(curve, 24, 0.2, 16), C("gray"))); g.rotation.set(-0.1, 0.35, 0); return g; },
    turtle: (C) => { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(1.0, 40, 20, 0, PI * 2, 0, PI / 2), C("green")));  g.children[0].scale.set(1, 0.75, 0.85); g.add(ell(1.0, 0.12, 0.85, C("tan"), 0, 0, 0)); [[-0.35, 0.5, 0], [0.3, 0.52, 0.1], [0, 0.3, 0.55]].forEach(([x, y, z]) => g.add(ell(0.22, 0.1, 0.2, C("yellow"), x, y, z))); g.add(sphere(0.36, C("sky"), 1.15, 0.2, 0)); g.add(sphere(0.06, C("dark"), 1.35, 0.32, 0.2)); [[-0.6, 0.55], [0.6, 0.55], [-0.6, -0.55], [0.6, -0.55]].forEach(([x, z]) => g.add(ell(0.22, 0.2, 0.22, C("sky"), x, -0.1, z * 1.0))); g.add(R(cone(0.12, 0.35, C("sky"), -1.1, 0.0, 0), 0, 0, PI / 2)); g.position.y = -0.1; const o = G(g); o.rotation.set(0.2, -0.4, 0); return o; },
    arrows: (C) => { const g = new THREE.Group(); g.add(rb(1.5, 0.28, 0.28, C("blue"), 0, 0, 0, 0.1)); [-1, 1].forEach((sx) => g.add(R(cone(0.42, 0.7, C("blue"), sx * 1.1, 0, 0), 0, 0, -sx * PI / 2))); g.rotation.set(-0.2, 0.3, 0); return g; },
    raisedhands: (C) => { const g = new THREE.Group(); [-1, 1].forEach((sx) => { const h = handBase(C, false); h.scale.setScalar(1.0); h.position.set(sx * 0.8, 0, 0); h.rotation.set(0, sx * 0.3, sx * -0.18); g.add(h); }); return g; },
    crystal: (C) => { const g = new THREE.Group(); g.add(sphere(0.95, C("purple"), 0, 0.2, 0)); g.add(mesh(lathe([[0, -0.2], [0.7, -0.2], [0.55, 0.05], [0.4, 0.25], [0, 0.25]]), C("gold"), 0, -0.95, 0)); g.add(P(star4(0.3, 0.09, 0.06, 0.04, C("white")), -0.3, 0.55, 0.85)); g.add(P(star4(0.18, 0.06, 0.05, 0.03, C("white")), 0.35, 0.1, 0.9)); g.rotation.set(0.1, 0.3, 0); return g; },
    briefcase: (C) => { const g = new THREE.Group(); g.add(rb(2.0, 1.4, 0.7, C("brown"), 0, -0.1, 0, 0.18)); g.add(arc(0.38, 0.07, PI, C("brown"), 0, 0.6, 0, 0)); g.add(rb(2.0, 0.06, 0.72, C("tan"), 0, 0.12, 0, 0.02)); g.add(rb(0.3, 0.22, 0.1, C("gold"), 0, 0.1, 0.38, 0.04)); g.rotation.set(0.1, -0.4, 0); return g; },
    play: (C) => { const g = new THREE.Group(); g.add(rb(1.8, 1.8, 0.3, C("blue"), 0, 0, 0, 0.4)); const t = shapeExt(poly([[-0.3, 0.5], [-0.3, -0.5], [0.55, 0]]), 0.12, 0.08, 0.08, C("white")); t.position.z = 0.15; g.add(t); g.rotation.set(-0.1, -0.35, 0); return g; },
    masks: (C) => { const mk = (c, sad) => { const g = G(ell(0.7, 0.9, 0.22, C(c)), R(ell(0.16, 0.08, 0.1, C("dark"), -0.28, 0.2, 0.17), 0, 0, 0.3), R(ell(0.16, 0.08, 0.1, C("dark"), 0.28, 0.2, 0.17), 0, 0, -0.3), arc(0.28, 0.05, PI, C("dark"), 0, sad ? -0.45 : -0.2, 0.2, sad ? 0 : PI)); return g; }; const a = mk("yellow", false); a.position.set(-0.45, 0.1, 0.1); a.rotation.z = 0.2; const b = mk("purple", true); b.position.set(0.5, -0.1, -0.1); b.rotation.z = -0.2; return R(G(b, a), 0, -0.2, 0); },
    loveletter: (C) => { const g = new THREE.Group(); g.add(rb(2.0, 1.4, 0.25, C("cream"), 0, 0, 0, 0.08)); const f = shapeExt(poly([[-1.0, 0.7], [1.0, 0.7], [0, -0.1]]), 0.06, 0.04, 0.04, C("pink")); f.position.z = 0.15; g.add(f); const h = heartM(C("red"), 0.3); h.position.set(0, -0.05, 0.3); g.add(h); g.rotation.set(-0.15, -0.3, 0.08); return g; },
    gift: (C) => { const g = new THREE.Group(); g.add(rb(1.6, 1.2, 1.4, C("red"), 0, -0.25, 0, 0.08)); g.add(rb(1.75, 0.35, 1.55, C("red"), 0, 0.5, 0, 0.08)); g.add(rb(0.3, 1.2, 1.42, C("yellow"), 0, -0.25, 0, 0.04)); g.add(rb(0.3, 0.37, 1.57, C("yellow"), 0, 0.5, 0, 0.04)); [-1, 1].forEach((sx) => { const l = mesh(new THREE.TorusGeometry(0.28, 0.1, 14, 32), C("yellow"), sx * 0.3, 0.92, 0); l.rotation.set(0.2, sx * 0.7, sx * 0.3); g.add(l); }); g.add(sphere(0.14, C("yellow"), 0, 0.82, 0)); g.rotation.set(0.35, -0.5, 0); return g; },
    // ===== бейджи =====
    openbook: (C) => { const g = new THREE.Group(); [-1, 1].forEach((sx) => { const p = new THREE.Group(); p.add(rb(1.1, 1.5, 0.12, C("white"), 0, 0, 0, 0.05)); p.add(rb(1.2, 1.6, 0.1, C("blue"), 0, 0, -0.1, 0.05)); for (let i = 0; i < 3; i++) p.add(rb(0.7, 0.05, 0.03, C("gray"), 0, 0.35 - i * 0.3, 0.08, 0.01)); p.position.set(sx * 0.58, 0, 0); p.rotation.y = -sx * 0.45; g.add(p); }); g.rotation.set(0.35, 0, 0); return g; },
    layers: (C) => { const g = new THREE.Group(); const d = (c, y) => { const m = shapeExt(poly([[0, 1.0], [1.3, 0], [0, -1.0], [-1.3, 0]]), 0.18, 0.06, 0.06, C(c)); m.rotation.x = -PI / 2; m.position.y = y; return m; }; g.add(d("blue", -0.55)); g.add(d("sky", -0.05)); g.add(d("white", 0.45)); g.rotation.set(0.4, 0.2, 0); return g; },
    castle: (C) => { const g = new THREE.Group(); g.add(rb(1.7, 1.1, 0.9, C("gray"), 0, -0.4, 0, 0.06)); [-0.95, 0.95].forEach((x) => { g.add(cyl(0.42, 0.42, 1.8, C("tan"), x, -0.05, 0, 28)); g.add(cone(0.55, 0.6, C("red"), x, 1.15, 0)); }); [-0.4, 0, 0.4].forEach((x) => g.add(rb(0.22, 0.24, 0.3, C("gray"), x, 0.28, 0.3, 0.03))); g.add(rb(0.5, 0.7, 0.06, C("brown"), 0, -0.6, 0.46, 0.2)); g.add(cap(0.02, 0.5, C("dark"), 0.95, 1.8, 0)); g.rotation.set(0.1, -0.4, 0); return g; },
    crown: (C) => { const g = new THREE.Group(); g.add(shapeExt(poly([[-1.0, -0.6], [1.0, -0.6], [1.05, 0.4], [0.5, -0.05], [0, 0.65], [-0.5, -0.05], [-1.05, 0.4]]), 0.4, 0.1, 0.08, C("gold"))); g.children[0].position.z = 0; [[-1.05, 0.5, "red"], [0, 0.75, "sky"], [1.05, 0.5, "green"]].forEach(([x, y, c]) => g.add(sphere(0.15, C(c), x, y, 0))); [-0.55, 0, 0.55].forEach((x, i) => g.add(sphere(0.14, C(["red", "blue", "green"][i]), x, -0.35, 0.3))); g.add(rb(2.1, 0.2, 0.55, C("yellow"), 0, -0.68, 0, 0.06)); g.rotation.set(-0.1, 0.4, 0); return g; },
    languages: (C) => { const g = new THREE.Group(); const b = (c, x, y, rz) => { const m = new THREE.Group(); m.add(rb(1.4, 1.0, 0.3, C(c), 0, 0, 0, 0.3)); m.add(R(cone(0.2, 0.4, C(c), rz > 0 ? -0.4 : 0.4, -0.6, 0), 0, 0, PI)); [-0.3, 0, 0.3].forEach((dx) => m.add(sphere(0.09, C("white"), dx, 0, 0.18))); m.position.set(x, y, 0); return m; }; g.add(b("blue", -0.45, 0.3, 1)); g.add(b("orange", 0.45, -0.35, -1)); g.children[1].position.z = 0.35; g.rotation.set(-0.05, 0.3, 0); return g; },
    award: (C) => { const g = new THREE.Group(); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; g.add(sphere(0.22, C("red"), Math.cos(a) * 0.72, Math.sin(a) * 0.72 + 0.3, 0)); } g.add(R(cyl(0.7, 0.7, 0.2, C("gold"), 0, 0.3, 0.05, 40), PI / 2, 0, 0)); g.add(R(cyl(0.5, 0.5, 0.24, C("yellow"), 0, 0.3, 0.06, 40), PI / 2, 0, 0)); g.add(P(star4(0.3, 0.14, 0.05, 0.03, C("white")), 0, 0.3, 0.2)); [-1, 1].forEach((sx) => { const r = rb(0.38, 1.0, 0.08, C("blue"), sx * 0.3, -0.9, -0.05, 0.03); r.rotation.z = sx * 0.2; g.add(r); }); g.rotation.set(-0.1, 0.3, 0); return g; },
    shield: (C) => { const g = new THREE.Group(); const s = new THREE.Shape(); s.moveTo(-0.9, 0.9); s.lineTo(0.9, 0.9); s.lineTo(0.9, 0.1); s.bezierCurveTo(0.9, -0.6, 0.4, -0.95, 0, -1.2); s.bezierCurveTo(-0.4, -0.95, -0.9, -0.6, -0.9, 0.1); s.closePath(); g.add(shapeExt(s, 0.2, 0.1, 0.09, C("blue"))); const s2 = new THREE.Shape(); s2.moveTo(-0.62, 0.62); s2.lineTo(0.62, 0.62); s2.lineTo(0.62, 0.1); s2.bezierCurveTo(0.62, -0.4, 0.3, -0.7, 0, -0.9); s2.bezierCurveTo(-0.3, -0.7, -0.62, -0.4, -0.62, 0.1); s2.closePath(); const i = shapeExt(s2, 0.1, 0.06, 0.05, C("sky")); i.position.z = 0.14; g.add(i); g.add(P(star4(0.4, 0.17, 0.06, 0.04, C("white")), 0, 0.05, 0.36)); g.rotation.set(0, -0.35, 0); return g; },
    calendardays: (C) => { const g = new THREE.Group(); g.add(rb(1.7, 1.8, 0.3, C("white"), 0, -0.05, 0, 0.14)); g.add(rb(1.7, 0.5, 0.34, C("blue"), 0, 0.7, 0, 0.14)); [-0.5, 0.5].forEach((x) => g.add(cyl(0.07, 0.07, 0.4, C("gray"), x, 0.98, 0.05))); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.add(rb(0.24, 0.24, 0.08, C(["green", "sky", "orange"][(r + c) % 3]), -0.58 + c * 0.39, 0.2 - r * 0.38, 0.18, 0.04)); g.rotation.set(-0.1, -0.4, 0); return g; },
    calendarcheck: (C) => { const g = new THREE.Group(); g.add(rb(1.7, 1.8, 0.3, C("white"), 0, -0.05, 0, 0.14)); g.add(rb(1.7, 0.5, 0.34, C("green"), 0, 0.7, 0, 0.14)); [-0.5, 0.5].forEach((x) => g.add(cyl(0.07, 0.07, 0.4, C("gray"), x, 0.98, 0.05))); g.add(R(cyl(0.55, 0.55, 0.14, C("green"), 0, -0.2, 0.22, 36), PI / 2, 0, 0)); g.add(R(rb(0.12, 0.34, 0.08, C("white"), -0.14, -0.3, 0.32, 0.04), 0, 0, 0.78)); g.add(R(rb(0.12, 0.62, 0.08, C("white"), 0.12, -0.18, 0.32, 0.04), 0, 0, -0.65)); g.rotation.set(-0.1, -0.4, 0); return g; },
    waves: (C) => { const g = new THREE.Group(); ["sky", "blue", "navy"].forEach((c, i) => { const pts = []; for (let k = 0; k <= 40; k++) { const x = -1.2 + (k / 40) * 2.4; pts.push(new THREE.Vector3(x, Math.sin(x * 2.6 + i) * 0.22 - i * 0.55 + 0.5, 0)); } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.16, 14), C(c))); }); g.rotation.set(-0.15, 0.3, 0); return g; },
    goal: (C) => { const g = new THREE.Group(); const b = sphere(0.55, C("white"), 0.35, -0.45, 0.4); g.add(b); [[0, 0.5, 0.45], [-0.5, 0, 0.3], [0.45, 0, 0.35], [0.0, -0.45, 0.5]].forEach(([x, y, z]) => g.add(ell(0.16, 0.16, 0.05, C("dark"), 0.35 + x * 0.8, -0.45 + y * 0.8, 0.4 + 0.5 + z * 0.0))); g.children[g.children.length - 1].visible = true; g.add(cyl(0.06, 0.06, 1.7, C("white"), -1.0, 0.2, 0)); g.add(cyl(0.06, 0.06, 1.7, C("white"), 1.0, 0.2, 0)); g.add(R(cyl(0.06, 0.06, 2.1, C("white"), 0, 1.05, 0), 0, 0, PI / 2)); for (let i = 0; i < 6; i++) g.add(R(cyl(0.012, 0.012, 1.7, C("gray"), -0.8 + i * 0.32, 0.2, -0.1), 0, 0, 0)); g.rotation.set(0.1, -0.35, 0); return g; },
    shuffle: (C) => { const g = new THREE.Group(); [["orange", 0.5, -0.5, 0.45], ["blue", -0.5, 0.5, -0.45]].forEach(([c, y0, y1, a]) => { const b = rb(2.1, 0.26, 0.26, C(c), 0, 0, 0, 0.1); b.rotation.z = (y1 - y0) / 2.1 * 1.0; b.position.set(0, (y0 + y1) / 2, c === "orange" ? 0.1 : -0.1); g.add(b); const h = cone(0.34, 0.6, C(c), 1.2, y1 * 1.12, c === "orange" ? 0.1 : -0.1); h.rotation.z = -PI / 2 + (y1 - y0) / 2.1 * 1.0; g.add(h); }); g.rotation.set(-0.1, 0.2, 0); return g; },
    network: (C) => { const g = new THREE.Group(); const N = [[0, 0, "blue", 0.42], [-1.0, 0.6, "green", 0.3], [1.0, 0.6, "orange", 0.3], [-0.8, -0.7, "red", 0.3], [0.9, -0.65, "purple", 0.3]]; N.slice(1).forEach(([x, y]) => { const len = Math.hypot(x, y); const c = cyl(0.05, 0.05, len, C("gray"), x / 2, y / 2, 0, 12); c.rotation.z = Math.atan2(y, x) - PI / 2; g.add(c); }); N.forEach(([x, y, c, r]) => g.add(sphere(r, C(c), x, y, 0))); g.rotation.set(-0.15, 0.3, 0); return g; },
    grid: (C) => { const g = new THREE.Group(); [["blue", -0.55, 0.55], ["green", 0.55, 0.55], ["orange", -0.55, -0.55], ["purple", 0.55, -0.55]].forEach(([c, x, y]) => g.add(rb(0.95, 0.95, 0.3, C(c), x, y, 0, 0.25))); g.rotation.set(-0.15, -0.35, 0); return g; },
    history: (C) => { const g = new THREE.Group(); const c = H.clock(C("blue"), C("cream"), C("dark")); c.rotation.set(0, 0, 0); c.scale.setScalar(0.85); g.add(c); g.add(arc(1.22, 0.1, PI * 1.1, C("orange"), 0, 0, 0.05, PI * 0.45)); const h = cone(0.26, 0.45, C("orange"), -0.1, 1.25, 0.05); h.rotation.z = PI / 2 + 0.1; h.position.set(-0.15, 1.22, 0.05); g.add(h); g.rotation.set(-0.1, 0.35, 0); return g; },
    anchor: (C) => { const g = new THREE.Group(); g.add(torus(0.25, 0.08, C("navy"), 1.15)); g.children[0].rotation.set(0, 0, 0); g.add(cyl(0.09, 0.09, 2.0, C("navy"), 0, 0.1, 0, 20)); g.add(rb(1.1, 0.16, 0.16, C("navy"), 0, 0.7, 0, 0.06)); g.add(arc(0.85, 0.1, PI * 1.0, C("navy"), 0, -0.6, 0, PI)); [-1, 1].forEach((sx) => g.add(R(cone(0.17, 0.4, C("navy"), sx * 0.85, -0.45, 0), 0, 0, -sx * 0.4))); g.rotation.set(0, -0.4, 0); return g; },
    gradcap: (C) => { const g = new THREE.Group(); g.add(cyl(0.7, 0.8, 0.6, C("navy"), 0, -0.3, 0, 40)); const t = rb(2.2, 0.12, 2.2, C("dark"), 0, 0.15, 0, 0.04); t.rotation.y = PI / 4; g.add(t); g.add(sphere(0.1, C("gold"), 0, 0.25, 0)); g.add(cap(0.025, 0.9, C("gold"), 0.9, -0.05, 0)); g.add(sphere(0.12, C("gold"), 0.9, -0.62, 0)); g.rotation.set(0.45, -0.4, 0); return g; },
    // ===== старые модели (перенесены сюда ради ролей цвета) =====
    alef: (C) => H.alef(C("blue")),
    dice: (C) => H.dice(C("red"), C("white")),
    clock: (C) => H.clock(C("purple"), C("cream"), C("dark")),
    paw: (C) => H.paw(C("brown")),
    apple: (C) => H.apple(C("red"), C("brown"), C("green")),
    house: (C) => H.house(C("cream"), C("red"), C("blue"), C("sky")),
    palette: (C) => H.palette(C("yellow"), C("red"), C("blue"), C("green")),
    heart: (C) => H.heart(C("pink")),
    city: (C) => H.city(C("gray"), C("blue"), C("yellow")),
    person: (C) => H.person(C("skin"), C("green")),
    bricks: (C) => H.bricks(C("red"), C("yellow"), C("blue")),
    box: (C) => H.box(C("tan"), C("brown"), C("cream")),
    bolt: (C) => H.bolt(C("yellow")),
    rainbow: (C) => H.rainbow(C("red"), C("yellow"), C("blue"), C("white")),
    book: (C) => H.book(C("blue"), C("cream"), C("yellow")),
  };
  return M;
}
