import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import makeHome from "./home.js";

const V2 = (x, y) => new THREE.Vector2(x, y);
function lathe(pts, seg = 72, smooth = true) {
  let p = pts.map((a) => V2(a[0], a[1]));
  if (smooth) { const c = new THREE.SplineCurve(p); p = c.getPoints(pts.length * 10); p[0].x = Math.max(0, p[0].x); p[p.length - 1].x = Math.max(0, p[p.length - 1].x); }
  return new THREE.LatheGeometry(p, seg);
}
const plain = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.18, ...o });
// Два цвета логотипа, разделённые резкой диагональной гранью, как в буквах Milav.
const tt = (a, b, dir = [1, 0.75, 0], off = 0.05, o = {}) => {
  const m = plain(a, o);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uA = { value: new THREE.Color(a) }; sh.uniforms.uB = { value: new THREE.Color(b) };
    sh.uniforms.uDir = { value: new THREE.Vector3(...dir).normalize() }; sh.uniforms.uOff = { value: off };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; uniform vec3 uA; uniform vec3 uB; uniform vec3 uDir; uniform float uOff;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(uB, uA, step(0.0, dot(vWP, uDir) - uOff));");
  };
  m.customProgramCacheKey = () => "tt";
  return m;
};
const pl = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, ...o });
const mt = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0.95, clearcoat: 0.6, clearcoatRoughness: 0.15, ...o });
const cr = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
const glass = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0, transmission: 0.62, thickness: 1.4, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.08, attenuationColor: new THREE.Color(color), attenuationDistance: 0.35, ...o });
const sf = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, metalness: 0, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(color), clearcoat: 0.25, clearcoatRoughness: 0.35, ...o });
// Чёрная контурная обводка (как у букв логотипа): выпуклая копия, видимая только с обратной стороны.
function outline(root, thick) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: thick } }, vertexShader: "uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }", fragmentShader: "void main(){ gl_FragColor = vec4(0.078,0.078,0.078,1.0); }" });
  const list = []; root.traverse((o) => { if (o.isMesh && !o.userData.noOutline) list.push(o); });
  for (const o of list) {
    let g = o.geometry.clone(); g.deleteAttribute("uv"); g.deleteAttribute("normal"); if (g.index) g = g.toNonIndexed(); g = mergeVertices(g, 1e-3); g.computeVertexNormals();
    const h = new THREE.Mesh(g, mat); h.userData.noOutline = true; o.add(h);
  }
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const s = new THREE.Mesh(g, m); s.position.set(x, y, z); return s; }
const sphere = (r, m, x, y, z) => mesh(new THREE.SphereGeometry(r, 48, 32), m, x, y, z);
const torus = (R, r, m, y) => { const t = mesh(new THREE.TorusGeometry(R, r, 24, 72), m, 0, y, 0); t.rotation.x = Math.PI / 2; return t; };

const BASE = [[0,0],[0.66,0],[0.70,0.05],[0.66,0.13],[0.52,0.19],[0.40,0.26]];

function pawn(m) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.27,0.42],[0.21,0.7],[0.2,0.88],[0.3,0.96],[0.3,1.0],[0.2,1.04],[0,1.04]]), m));
  g.add(torus(0.3, 0.07, m, 0.99));
  g.add(sphere(0.34, m, 0, 1.28, 0));
  return g;
}
function rook(m) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.34,0.5],[0.32,1.0],[0.46,1.14],[0.5,1.2],[0.5,1.3],[0,1.3]]), m));
  g.add(torus(0.4, 0.07, m, 1.17));
  const N = 5;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / 10;
    const b = mesh(new RoundedBoxGeometry(0.27, 0.34, 0.3, 4, 0.06), m, Math.cos(a) * 0.36, 1.42, Math.sin(a) * 0.36);
    b.rotation.y = -a; g.add(b);
  }
  return g;
}
function bishop(m, dark) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.27,0.5],[0.18,0.85],[0.3,1.0],[0.37,1.2],[0.37,1.45],[0.28,1.72],[0.12,1.95],[0,1.99]]), m));
  g.add(torus(0.3, 0.07, m, 0.97));
  g.add(sphere(0.13, m, 0, 2.06, 0));
  const slit = mesh(new THREE.SphereGeometry(0.2, 24, 16), dark, 0.0, 1.58, 0.17); slit.scale.set(0.2, 1, 0.14); slit.rotation.z = -0.7; g.add(slit);
  return g;
}
function queen(m, gem) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.27,0.5],[0.19,0.9],[0.3,1.05],[0.34,1.2],[0.3,1.5],[0.38,1.8],[0.44,2.0],[0.36,2.04],[0,2.04]]), m));
  g.add(torus(0.3, 0.07, m, 1.02));
  g.add(torus(0.4, 0.06, m, 1.97));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g.add(sphere(0.095, gem || m, Math.cos(a) * 0.4, 2.12, Math.sin(a) * 0.4)); }
  g.add(sphere(0.16, gem || m, 0, 2.18, 0));
  return g;
}
function king(m, gem) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.27,0.5],[0.19,0.9],[0.3,1.05],[0.34,1.2],[0.31,1.5],[0.38,1.78],[0.42,1.95],[0.28,2.0],[0,2.02]]), m));
  g.add(torus(0.3, 0.07, m, 1.02));
  g.add(torus(0.36, 0.06, m, 1.9));
  g.add(sphere(0.2, m, 0, 2.12, 0));
  g.add(mesh(new RoundedBoxGeometry(0.15, 0.56, 0.15, 4, 0.05), gem || m, 0, 2.5, 0));
  g.add(mesh(new RoundedBoxGeometry(0.44, 0.15, 0.15, 4, 0.05), gem || m, 0, 2.55, 0));
  return g;
}
function knight(m, dark) {
  const g = new THREE.Group();
  g.add(mesh(lathe([...BASE,[0.55,0.3],[0.55,0.34],[0,0.34]]), m));
  const s = new THREE.Shape();
  s.moveTo(0.52, 0.3);
  s.bezierCurveTo(0.56, 0.8, 0.5, 1.25, 0.22, 1.62);
  s.lineTo(0.2, 1.95);
  s.lineTo(-0.02, 1.76);
  s.bezierCurveTo(-0.25, 1.82, -0.62, 1.58, -0.86, 1.15);
  s.bezierCurveTo(-0.97, 1.0, -0.97, 0.86, -0.84, 0.8);
  s.bezierCurveTo(-0.68, 0.78, -0.58, 0.9, -0.46, 0.95);
  s.bezierCurveTo(-0.32, 1.0, -0.18, 0.92, -0.14, 0.82);
  s.bezierCurveTo(-0.34, 0.6, -0.5, 0.42, -0.52, 0.3);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.12, bevelSegments: 10, curveSegments: 40 });
  geo.translate(0, 0, -0.17);
  const h = mesh(geo, m, 0.05, 0.1, 0); g.add(h);
  g.add(sphere(0.07, dark, -0.42, 1.4, 0.36));
  g.add(sphere(0.07, dark, -0.42, 1.4, -0.36));
  g.add(sphere(0.045, dark, -0.82, 0.98, 0.22));
  g.add(sphere(0.045, dark, -0.82, 0.98, -0.22));
  return g;
}
function gear(m, hub) {
  const g = new THREE.Group();
  const N = 8, Ro = 1.0, Ri = 0.74;
  const s = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, w = (Math.PI * 2) / N;
    const pts = [[a0 + w * 0.0, Ri], [a0 + w * 0.2, Ri], [a0 + w * 0.3, Ro], [a0 + w * 0.7, Ro], [a0 + w * 0.8, Ri], [a0 + w, Ri]];
    pts.forEach(([a, r], j) => { const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y); });
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.32, 0, Math.PI * 2, true); s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 8, curveSegments: 48 });
  geo.translate(0, 0, -0.17);
  g.add(mesh(geo, m));
  const ring = mesh(new THREE.TorusGeometry(0.5, 0.06, 20, 64), hub, 0, 0, 0.27); g.add(ring);
  g.rotation.set(-0.5, 0.55, 0.0);
  return g;
}
function star(m) {
  const g = new THREE.Group();
  const s = new THREE.Shape(); const N = 5, Ro = 1, Ri = 0.5;
  for (let i = 0; i < N * 2; i++) { const r = i % 2 ? Ri : Ro, a = Math.PI / 2 + (i * Math.PI) / N; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) s.moveTo(x, y); else s.lineTo(x, y); }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.16, bevelSegments: 12 });
  geo.translate(0, -0.08, -0.1);
  g.add(mesh(geo, m)); g.rotation.set(-0.25, 0.5, 0.1); return g;
}
function trophy(m, base) {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0,0],[0.62,0],[0.66,0.05],[0.62,0.18],[0.5,0.24],[0,0.24]]), base));
  g.add(mesh(lathe([[0,0],[0.4,0],[0.44,0.04],[0.34,0.12],[0.12,0.22],[0.1,0.55],[0.2,0.68],[0.5,0.82],[0.62,1.12],[0.6,1.48],[0.52,1.62],[0,1.62]]), m, 0, 0.22, 0));
  for (const sx of [-1, 1]) { const t = mesh(new THREE.TorusGeometry(0.27, 0.065, 20, 48), m, sx * 0.72, 1.28, 0); g.add(t); }
  g.rotation.y = 0;
  return g;
}
function medal(m, ribbonA, ribbonB, inner) {
  const g = new THREE.Group();
  const disc = mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.22, 72), m); disc.rotation.x = Math.PI / 2; g.add(disc);
  const rim = mesh(new THREE.TorusGeometry(0.8, 0.07, 24, 80), m, 0, 0, 0); g.add(rim);
  const face = mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.26, 72), inner); face.rotation.x = Math.PI / 2; g.add(face);
  g.add(star2(m));
  for (const [sx, c] of [[-1, ribbonA], [1, ribbonB]]) { const r = mesh(new RoundedBoxGeometry(0.42, 1.1, 0.08, 3, 0.03), c, sx * 0.3, 1.15, -0.04); r.rotation.z = -sx * 0.32; g.add(r); }
  g.position.y = -0.2; g.rotation.set(-0.15, 0.45, 0); return g;
}
function star2(m) { const s = new THREE.Shape(); const N = 5, Ro = 0.4, Ri = 0.2;
  for (let i = 0; i < N * 2; i++) { const r = i % 2 ? Ri : Ro, a = Math.PI / 2 + (i * Math.PI) / N; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) s.moveTo(x, y); else s.lineTo(x, y); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 4 }); geo.translate(0, -0.03, 0.12); return mesh(geo, m); }
function gem(m) {
  const g = new THREE.Group();
  const pts = [[0,-1],[0.25,-0.62],[0.86,0.12],[0.86,0.16],[0.66,0.52],[0.4,0.52],[0,0.52]];
  g.add(mesh(new THREE.LatheGeometry(pts.map(a=>V2(a[0],a[1])), 6), m));
  g.rotation.set(-0.12, 0.5, 0); return g;
}


const rb = (w,h,d,m,x=0,y=0,z=0,r=0.08)=>mesh(new RoundedBoxGeometry(w,h,d,5,r),m,x,y,z);
const shapeExt=(s,depth,bt,bs,m)=>{const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:bt,bevelSize:bs,bevelSegments:8,curveSegments:32});g.translate(0,0,-depth/2);return mesh(g,m);};
function alef(m){ const g=new THREE.Group();
  const d=rb(0.4,2.1,0.42,m,0,0,0,0.18); d.rotation.z=-0.62; g.add(d);
  const a=rb(0.36,1.0,0.42,m,-0.4,0.6,0,0.18); a.rotation.z=0.7; g.add(a);
  const b=rb(0.36,1.0,0.42,m,0.4,-0.6,0,0.18); b.rotation.z=0.7; g.add(b);
  g.rotation.y=-0.35; return g; }
function dice(m,k){ const g=new THREE.Group(); g.add(rb(1.3,1.3,1.3,m,0,0,0,0.2));
  const dot=(x,y,z)=>sphere(0.1,k,x,y,z);
  [[-0.3,0.3],[0.3,-0.3]].forEach(([a,b])=>g.add(dot(a,0.64,b)));g.children[g.children.length-1];
  g.add(dot(0,0.66,0));
  [[-0.3,-0.3],[0.3,0.3]].forEach(([a,b])=>g.add(dot(a,b,0.64)));
  [[-0.3,-0.3],[0,0],[0.3,0.3],[-0.3,0.3],[0.3,-0.3]].forEach(([a,b])=>g.add(dot(0.64,a,b)));
  g.rotation.set(0.45,-0.6,0); return g; }
function clock(m,face,hand){ const g=new THREE.Group();
  const d=mesh(new THREE.CylinderGeometry(1,1,0.3,72),m); d.rotation.x=Math.PI/2; g.add(d);
  g.add(mesh(new THREE.TorusGeometry(1,0.1,24,80),m));
  const f=mesh(new THREE.CylinderGeometry(0.82,0.82,0.34,72),face); f.rotation.x=Math.PI/2; g.add(f);
  for(let i=0;i<4;i++){const a=i*Math.PI/2; const t=rb(0.1,0.2,0.08,hand,Math.cos(a)*0.64,Math.sin(a)*0.64,0.2,0.03); t.rotation.z=a+Math.PI/2; g.add(t);}
  const h1=rb(0.12,0.5,0.1,hand,0,0.22,0.22,0.05); g.add(h1);
  const h2=rb(0.12,0.4,0.1,hand,0.17,-0.03,0.22,0.05); h2.rotation.z=-1.2; g.add(h2);
  g.add(sphere(0.1,hand,0,0,0.24)); g.rotation.set(-0.1,0.45,0); return g; }
function paw(m){ const g=new THREE.Group(); const p=sphere(1,m,0,-0.3,0); p.scale.set(0.62,0.52,0.4); g.add(p);
  [[-0.62,0.22,0.2],[-0.22,0.62,0.05],[0.22,0.62,-0.05],[0.62,0.22,-0.2]].forEach(([x,y,r])=>{const t=sphere(1,m,x,y,0); t.scale.set(0.2,0.27,0.2); t.rotation.z=r; g.add(t);});
  g.rotation.set(-0.15,0.4,0); return g; }
function apple(m,stem,leaf){ const g=new THREE.Group();
  g.add(mesh(lathe([[0,-0.78],[0.38,-0.8],[0.78,-0.5],[0.9,0.05],[0.72,0.55],[0.38,0.62],[0.12,0.5],[0,0.42]],72),m));
  const s=mesh(new THREE.CylinderGeometry(0.05,0.07,0.34,16),stem,0.02,0.62,0); s.rotation.z=-0.15; g.add(s);
  const l=sphere(1,leaf,0.3,0.78,0); l.scale.set(0.3,0.1,0.16); l.rotation.z=0.5; g.add(l);
  g.rotation.set(0.1,0.3,0); return g; }
function house(m,roof,door,win){ const g=new THREE.Group();
  g.add(rb(1.5,0.95,1.2,m,0,-0.1,0,0.1));
  const s=new THREE.Shape(); s.moveTo(-0.95,0); s.lineTo(0,0.72); s.lineTo(0.95,0); s.closePath();
  const r=shapeExt(s,1.3,0.08,0.08,roof); r.position.set(0,0.4,0); g.add(r);
  g.add(rb(0.34,0.56,0.1,door,-0.25,-0.3,0.62,0.05)); g.add(rb(0.34,0.34,0.1,win,0.3,-0.05,0.62,0.05));
  g.rotation.set(0.05,-0.5,0); return g; }
function palette(m,c1,c2,c3,hole){ const g=new THREE.Group();
  const s=new THREE.Shape(); s.absellipse(0,0,1.1,0.85,0,Math.PI*2,false,0.2);
  const h=new THREE.Path(); h.absellipse(0.55,-0.35,0.22,0.2,0,Math.PI*2,true,0); s.holes.push(h);
  g.add(shapeExt(s,0.12,0.08,0.08,m));
  [[ -0.55,0.3,c1],[-0.05,0.5,c2],[0.5,0.3,c3],[-0.6,-0.25,c2]].forEach(([x,y,c])=>{const b=sphere(0.2,c,x,y,0.16); b.scale.z=0.55; g.add(b);});
  g.rotation.set(-0.2,0.45,0.15); return g; }
function heart(m){ const g=new THREE.Group(); const s=new THREE.Shape();
  s.moveTo(0,-0.9); s.bezierCurveTo(-1.1,-0.15,-1.0,0.75,-0.5,0.8); s.bezierCurveTo(-0.2,0.8,0,0.55,0,0.4); s.bezierCurveTo(0,0.55,0.2,0.8,0.5,0.8); s.bezierCurveTo(1.0,0.75,1.1,-0.15,0,-0.9);
  g.add(shapeExt(s,0.25,0.3,0.25,m)); g.rotation.set(-0.15,0.4,0); return g; }
function city(m,m2,win){ const g=new THREE.Group();
  g.add(rb(0.7,1.9,0.7,m,-0.55,0.15,0,0.08)); g.add(rb(0.75,1.3,0.75,m2,0.25,-0.15,0.2,0.08)); g.add(rb(0.6,0.9,0.6,m,0.85,-0.35,-0.1,0.08));
  for(let r=0;r<4;r++){g.add(rb(0.14,0.14,0.05,win,-0.7,0.75-r*0.38,0.37,0.02));g.add(rb(0.14,0.14,0.05,win,-0.4,0.75-r*0.38,0.37,0.02));}
  for(let r=0;r<3;r++){g.add(rb(0.14,0.14,0.05,win,0.1,0.3-r*0.38,0.6,0.02));g.add(rb(0.14,0.14,0.05,win,0.42,0.3-r*0.38,0.6,0.02));}
  g.rotation.set(0,-0.45,0); return g; }
function person(m,m2){ const g=new THREE.Group();
  g.add(sphere(0.38,m,0,0.78,0)); g.add(mesh(lathe([[0,-0.6],[0.55,-0.6],[0.62,-0.45],[0.55,0.1],[0.3,0.3],[0,0.32]],48),m2));
  g.rotation.set(0.05,-0.4,0); return g; }
function bricks(m,m2,m3){ const g=new THREE.Group();
  const brick=(mm,x,y)=>{const b=new THREE.Group(); b.add(rb(1.05,0.5,0.7,mm,0,0,0,0.07)); [-0.26,0.26].forEach(sx=>{const st=mesh(new THREE.CylinderGeometry(0.13,0.13,0.1,24),mm,sx,0.29,0); b.add(st);}); b.position.set(x,y,0); return b;};
  g.add(brick(m,-0.55,-0.55)); g.add(brick(m2,0.55,-0.55)); g.add(brick(m3,0,0.02)); g.rotation.set(0.35,-0.5,0); return g; }
function box(m,lid,tape){ const g=new THREE.Group();
  g.add(rb(1.5,1.1,1.5,m,0,-0.1,0,0.08)); g.add(rb(1.64,0.28,1.64,lid,0,0.55,0,0.08)); g.add(rb(0.32,0.3,1.66,tape,0,0.55,0,0.03));
  g.rotation.set(0.35,-0.55,0); return g; }
function bolt(m){ const s=new THREE.Shape(); s.moveTo(0.3,1); s.lineTo(-0.6,-0.1); s.lineTo(-0.1,-0.1); s.lineTo(-0.35,-1); s.lineTo(0.62,0.2); s.lineTo(0.1,0.2); s.closePath();
  const g=new THREE.Group(); g.add(shapeExt(s,0.25,0.14,0.1,m)); g.rotation.set(-0.15,0.4,0.1); return g; }
function rainbow(c1,c2,c3,cloud){ const g=new THREE.Group();
  [[1.0,c1],[0.74,c2],[0.48,c3]].forEach(([R,c])=>{ g.add(mesh(new THREE.TorusGeometry(R,0.13,20,64,Math.PI),c)); });
  [-0.72,0.72].forEach(x=>{ g.add(sphere(0.3,cloud,x,-0.05,0.05)); g.add(sphere(0.22,cloud,x+(x<0?0.3:-0.3),-0.1,0.1)); g.add(sphere(0.2,cloud,x+(x<0?-0.26:0.26),-0.12,0)); });
  g.rotation.set(-0.1,0.3,0); return g; }
function book(m,pages,band){ const g=new THREE.Group();
  g.add(rb(1.2,1.6,0.34,m,0,0,0,0.07)); g.add(rb(1.08,1.5,0.26,pages,0.06,0,0.02,0.03)); g.add(rb(1.2,1.6,0.06,m,0,0,0.2,0.03)); g.add(rb(0.12,1.62,0.38,band,-0.5,0,0,0.04));
  g.rotation.set(-0.1,-0.55,0.05); return g; }

const Y="#ffc000", O="#ff7a00", R="#ff4a14", G="#00923c", GD="#0a6a2e", N="#005484", S="#0090cc", K="#141414";
const GEMO = { flatShading: true, side: THREE.DoubleSide };
const THEMES = {
  classic: { tone: "aces", exp: 0.95, env: 0.55, key: 2.2, rim: 1.0, rimColor: 0xbfd8ff, outline: 0, spec: {
    pawn: () => pawn(pl("#8e9cb5")), knight: () => knight(pl("#ef7b2c"), pl("#2a2230", { roughness: 0.2 })),
    bishop: () => bishop(pl("#22b873"), pl("#17402c", { roughness: 0.3 })), rook: () => rook(pl("#2c7bf5")),
    queen: () => queen(pl("#9340ee"), mt("#ffd24a", { roughness: 0.2 })), king: () => king(mt("#ffc93a", { roughness: 0.16 }), pl("#e0402f")),
    gear: () => gear(mt("#aab6c9", { roughness: 0.28 }), pl("#4f93ff")), star: () => star(pl("#ffb300", { roughness: 0.22 })),
    trophy: () => trophy(mt("#ffc93a", { roughness: 0.18 }), pl("#6a4a2f")), medalgold: () => medal(pl("#ffc21f"), pl("#e0402f"), pl("#3f7be8"), pl("#ffd95a")), medalsilver: () => medal(pl("#c3cddc"), pl("#e0402f"), pl("#3f7be8"), pl("#e6ecf5")), medalbronze: () => medal(pl("#d9813c"), pl("#e0402f"), pl("#3f7be8"), pl("#eca45f")), medal: () => medal(mt("#ffc93a", { roughness: 0.2 }), pl("#e0402f"), pl("#3f7be8"), mt("#ffd869", { roughness: 0.3 })),
    gem: () => gem(pl("#17b0e8", { roughness: 0.06, ...GEMO })) } },
  stickers: { tone: "none", exp: 1, env: 0.5, key: 1.5, rim: 0.5, rimColor: 0xffffff, outline: 0.05, spec: {
    pawn: () => pawn(tt(S, N)), knight: () => knight(tt(G, GD), plain(K)), bishop: () => bishop(tt(Y, O), plain(K)), rook: () => rook(tt(O, R)),
    queen: () => queen(tt(R, Y), plain(Y)), king: () => king(tt(Y, O), plain(R)), gear: () => gear(tt(S, N), plain(Y)), star: () => star(tt(Y, O)),
    trophy: () => trophy(tt(Y, O), plain(N)), medalgold: () => medal(plain("#ffc22e"), plain(R), plain(S), plain("#ffc22e")), medalsilver: () => medal(plain("#b7c4d6"), plain(R), plain(S), plain("#b7c4d6")), medalbronze: () => medal(plain("#c97a3d"), plain(R), plain(S), plain("#c97a3d")), medal: () => medal(tt(Y, O), plain(R), plain(S), plain(O)),
    gem: () => gem(tt(S, N, [0.6, 1, 0.4], -0.05, { ...GEMO, roughness: 0.15 })) } },
  chrome: { tone: "aces", exp: 1.0, env: 1.35, key: 1.1, rim: 1.2, rimColor: 0xdfeaff, outline: 0, spec: {
    pawn: () => pawn(cr("#5b6575")), knight: () => knight(cr("#3b73b0"), pl("#0f1a2a", { roughness: 0.2 })),
    bishop: () => bishop(cr("#a9bdd3"), pl("#1f2a38", { roughness: 0.3 })), rook: () => rook(cr("#eef2f7")),
    queen: () => queen(cr("#eef2f7"), cr("#2f6197")), king: () => king(cr("#e9b93c", { roughness: 0.14 }), cr("#2f6197")),
    gear: () => gear(cr("#d3dae4"), cr("#2f6197")), star: () => star(cr("#e9b93c", { roughness: 0.14 })),
    trophy: () => trophy(cr("#e9b93c", { roughness: 0.14 }), cr("#5b6575")), medalgold: () => medal(cr("#ffc22e", { roughness: 0.14 }), cr("#2f6197"), cr("#a9bdd3"), cr("#ffc22e")), medalsilver: () => medal(cr("#b7c4d6", { roughness: 0.14 }), cr("#2f6197"), cr("#a9bdd3"), cr("#b7c4d6")), medalbronze: () => medal(cr("#c97a3d", { roughness: 0.14 }), cr("#2f6197"), cr("#a9bdd3"), cr("#c97a3d")), medal: () => medal(cr("#e9b93c", { roughness: 0.14 }), cr("#2f6197"), cr("#a9bdd3"), cr("#f1d67a")),
    gem: () => gem(cr("#7fb4e6", { roughness: 0.08, ...GEMO })) } },
  frost: { tone: "aces", exp: 1.0, env: 1.1, key: 1.7, rim: 1.3, rimColor: 0xffffff, outline: 0, transmission: true, spec: {
    pawn: () => pawn(glass("#a9d6f5")), knight: () => knight(glass("#5fb4ee"), pl("#0d2236", { roughness: 0.2 })),
    bishop: () => bishop(glass("#3ec9e0"), pl("#0d2236", { roughness: 0.3 })), rook: () => rook(glass("#2f84dc")),
    queen: () => queen(glass("#6f74ee"), glass("#ffe08a")), king: () => king(glass("#ffc233"), glass("#2f84dc")),
    gear: () => gear(glass("#a9d3f2"), glass("#1f6aa5")), star: () => star(glass("#ffc233")),
    trophy: () => trophy(glass("#ffc233"), glass("#2f84dc")), medalgold: () => medal(glass("#ffc22e"), glass("#2f84dc"), glass("#a9d3f2"), glass("#ffc22e")), medalsilver: () => medal(glass("#b7c4d6"), glass("#2f84dc"), glass("#a9d3f2"), glass("#b7c4d6")), medalbronze: () => medal(glass("#c97a3d"), glass("#2f84dc"), glass("#a9d3f2"), glass("#c97a3d")), medal: () => medal(glass("#ffc233"), glass("#2f84dc"), glass("#a9d3f2"), glass("#ffe7a8")),
    gem: () => gem(glass("#6fc3f5", { ...GEMO, roughness: 0.15 })) } },
  zefir: { tone: "aces", exp: 0.8, env: 0.55, key: 1.2, rim: 0.6, rimColor: 0xfff0ff, outline: 0, spec: {
    pawn: () => pawn(sf("#b7a4f4")), knight: () => knight(sf("#ff9a76"), sf("#3a2a55")), bishop: () => bishop(sf("#7fdcae"), sf("#2f5a45")),
    rook: () => rook(sf("#7cb9ff")), queen: () => queen(sf("#ff93c8"), sf("#ffe083")), king: () => king(sf("#ffd25e"), sf("#ff9a76")),
    gear: () => gear(sf("#c3b3f7"), sf("#ff9a76")), star: () => star(sf("#ffd25e")), trophy: () => trophy(sf("#ffd25e"), sf("#c3b3f7")),
    medalgold: () => medal(sf("#ffc22e"), sf("#ff9a76"), sf("#7cb9ff"), sf("#ffc22e")), medalsilver: () => medal(sf("#b7c4d6"), sf("#ff9a76"), sf("#7cb9ff"), sf("#b7c4d6")), medalbronze: () => medal(sf("#c97a3d"), sf("#ff9a76"), sf("#7cb9ff"), sf("#c97a3d")), medal: () => medal(sf("#ffd25e"), sf("#ff9a76"), sf("#7cb9ff"), sf("#ffe083")), gem: () => gem(sf("#8fd3ff", GEMO)) } },
};

// Цвета по ролям: модель просит роль («red»), схема выдаёт материал. Так одна модель рисуется во всех схемах.
const HEX = { red:"#ef3b3b", orange:"#ff8a2b", yellow:"#ffc21a", green:"#2fb872", blue:"#2c7bf5", sky:"#5bb8f0", purple:"#9340ee", pink:"#ff6f9c", brown:"#a8693b", tan:"#d9a56a", gray:"#8e9cb5", white:"#fbfbfd", cream:"#fff3d6", skin:"#ffc7a0", dark:"#2a2230", gold:"#ffc93a", navy:"#24408f" };
const mix = (hex, k) => { const c = new THREE.Color(hex); c.lerp(new THREE.Color("#ffffff"), k); return "#" + c.getHexString(); };
const STK = { red:[R,O], orange:[O,R], yellow:[Y,O], green:[G,GD], blue:[S,N], sky:["#4cc3ff",S], purple:["#9b6cf5","#5a3cc8"], pink:["#ff8ab0",R], brown:["#c0762f","#7d4a1f"], tan:[Y,"#c98a54"], gray:["#b5bdca","#7f8898"], skin:["#ffd2ae","#f2a974"], gold:[Y,O], navy:[N,"#003454"] };
const COLOR_MAKERS = {
  classic: (r) => pl(HEX[r], r === "gold" ? { metalness: 0.9, roughness: 0.2 } : {}),
  stickers: (r) => r === "white" ? plain("#ffffff") : r === "cream" ? plain("#fff4d0") : r === "dark" ? plain(K) : tt(STK[r][0], STK[r][1]),
  chrome: (r) => r === "dark" ? pl("#1f2a38", { roughness: 0.25 }) : (r === "white" || r === "cream") ? pl(HEX[r], { roughness: 0.2 }) : cr(r === "gold" ? "#e9b93c" : mix(HEX[r], 0.1), { roughness: 0.14 }),
  frost: (r) => r === "dark" ? pl("#0d2236", { roughness: 0.25 }) : glass(r === "white" ? "#e6f2ff" : HEX[r]),
  zefir: (r) => sf(r === "dark" ? "#3a2a55" : mix(HEX[r], r === "white" ? 0 : 0.18)),
};
const HOME = makeHome({ THREE, V2, lathe, mesh, sphere, torus, rb, shapeExt, RoundedBoxGeometry, mergeVertices, alef, dice, clock, paw, apple, house, palette, heart, city, person, bricks, box, bolt, rainbow, book, gem, medal, trophy, star });
window.homeNames = Object.keys(HOME);

const YAW = { pawn: -0.5, rook: -0.5, bishop: -0.5, queen: -0.5, king: -0.5, knight: -0.55, trophy: -0.5, gear: 0, star: 0, medal: 0, medalgold: 0, medalsilver: 0, medalbronze: 0, gem: 0 };

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(512, 512); renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const pm = new THREE.PMREMGenerator(renderer);
const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;

window.render = (theme, name, bg) => {
  const T = THEMES[theme];
  renderer.toneMapping = T.tone === "aces" ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = T.exp;
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = T.env;
  const key = new THREE.DirectionalLight(0xffffff, T.key); key.position.set(-3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(T.rimColor, T.rim); rim.position.set(4, 2, -3); scene.add(rim);
  const obj = T.spec[name] ? T.spec[name]() : HOME[name](COLOR_MAKERS[theme]); const holder = new THREE.Group(); holder.add(obj); holder.rotation.y = theme === "stickers" ? (YAW[name] ?? 0) : (YAW[name] ?? 0); scene.add(holder);
  if (T.outline) outline(holder, T.outline);
  const box = new THREE.Box3().setFromObject(holder); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
  holder.position.sub(c);
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
  const R = Math.max(sz.x, sz.y, sz.z);
  const dist = (R / 2) / Math.tan((22 / 2) * Math.PI / 180) * 1.28;
  cam.position.set(0, dist * 0.32, dist); cam.lookAt(0, 0, 0);
  if (bg === null || bg === undefined) { renderer.setClearColor(0x000000, 0); } else { renderer.setClearColor(bg, 1); }
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL("image/png");
};
window.names2 = ["alef","dice","clock","paw","apple","house","palette","heart","city","person","bricks","box","bolt","rainbow","book"];
window.names = ["pawn","knight","bishop","rook","queen","king","gear","star","trophy","medal","medalgold","medalsilver","medalbronze","gem"];
window.themes = Object.keys(THEMES);
