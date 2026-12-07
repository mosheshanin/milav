// Огонь для карточки «Быстрого круга» при неверном ответе (07.12.2026).
// Шейдер взят из компонента «Burn Confirm» (Louis Studios, https://studios.lou15.com), присланного владельцем для
// интеграции: огонь «съедает» страницу кругом от точки нажатия. Единственное изменение: внутри кольца шейдер прозрачный (в оригинале там закрашенная страница).
export const BURN_VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
export const BURN_FRAG = `
precision highp float;
uniform vec2 u_res; uniform vec2 u_org; uniform float u_s; uniform float u_t; uniform float u_r;
uniform float u_heat; uniform float u_mode; uniform float u_fl; uniform float u_smoke; uniform float u_stars; uniform float u_seed;
uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3; uniform vec3 u_glow; uniform vec3 u_dark; uniform vec3 u_paper;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s / 0.9375; }
float speck(vec2 q, float sc, float sp, float sd, float dens, out float r2){
  vec2 g = q * sc + vec2(sin(u_t * 0.6 + sd) * 0.2, u_t * sp) + sd * 13.7;
  vec2 c = floor(g); vec2 f = fract(g) - 0.5;
  float r = hash(c + sd); r2 = hash(c * 1.7 + sd + 5.3);
  vec2 o = (vec2(hash(c + 1.3), hash(c + 7.9)) - 0.5) * 0.6;
  float sz = mix(0.045, 0.21, r2 * r2);
  float an = r * 6.2832 + u_t * (r2 - 0.5) * 2.0; vec2 v = f - o; v = mat2(cos(an), -sin(an), sin(an), cos(an)) * v;
  float chip = length(v * vec2(1.0, 1.0 + 0.7 * r)) + 0.16 * sz * sin(atan(v.y, v.x) * (2.0 + floor(r2 * 3.0)) + r * 21.0);
  float m = 1.0 - smoothstep(sz * 0.35, sz, chip);
  return m * step(r, dens);
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 q = (px - u_org) / u_s;
  vec2 qs = q * vec2(0.86, 1.0);
  float d = length(qs);
  vec2 dir = qs / max(d, 1e-4);
  float pxs = 1.0 / u_s;
  float lob = fbm(dir * 1.7 + u_seed + vec2(u_r * 0.9, -u_r * 0.5));
  float det = fbm(q * 7.0 + u_seed * 1.7 + vec2(0.0, u_t * 0.03));
  float fine = noise(q * 46.0 + 3.1 + u_t * 0.4);
  float grow = smoothstep(0.0, 0.1, u_r);
  float edge = u_r * (1.0 + 0.34 * (lob - 0.47)) + grow * (0.085 * (det - 0.47) + 0.014 * (fine - 0.5));
  float e = d - edge;
  float down = smoothstep(-0.3, 0.65, dir.y);
  vec3 hot = u_c3;
  vec3 pink = mix(u_c1, vec3(1.0, 0.72, 0.84), 0.45); // ls:keep
  vec3 col = vec3(0.0); float a = 0.0;
  if (e < 0.0) {
    float t = -e;
    float wob = fbm(q * 5.0 + vec2(u_seed, u_t * 0.35));
    float wh = (0.008 + 0.03 * wob) * mix(0.55 + 1.1 * down, 1.7 + 1.2 * down, u_mode) * grow;
    float f = t < wh ? 1.0 : exp(-(t - wh) / ((0.014 + 0.02 * lob) * (1.0 - 0.35 * u_mode)));
    vec3 rim = mix(u_dark, u_glow * 0.5, smoothstep(0.03, 0.4, f));
    rim = mix(rim, u_glow, smoothstep(0.35, 0.62, f));
    rim = mix(rim, pink, smoothstep(0.6, 0.84, f));
    rim = mix(rim, mix(hot, vec3(1.0), 0.6), smoothstep(0.84, 0.98, f)); // ls:keep
    // flames climbing from the lower rim
    float cn = fbm(vec2(q.x * 6.2 + u_seed, u_t * 0.45));
    float hF = (0.035 + 0.46 * u_r) * (0.04 + 2.5 * cn * cn);
    float lick = fbm(vec2(q.x * 7.5 + u_seed, q.y * 4.0 + u_t * 1.25));
    float lick2 = fbm(vec2(q.x * 15.0, q.y * 7.0 + u_t * 2.1));
    float fl = (1.0 - t / max(hF, 1e-3)) * 0.95 + (lick - 0.5) * 1.3 + (lick2 - 0.5) * 0.25;
    fl = clamp(fl, 0.0, 1.0) * down * u_fl;
    vec3 flame = mix(u_dark, u_c0, smoothstep(0.0, 0.16, fl));
    flame = mix(flame, u_c1, smoothstep(0.06, 0.3, fl));
    flame = mix(flame, pink, smoothstep(0.2, 0.42, fl));
    flame = mix(flame, mix(hot, vec3(1.0), 0.6), smoothstep(0.36, 0.56, fl)); // ls:keep
    col = mix(rim, flame, smoothstep(0.0, 0.16, fl) * (1.0 - smoothstep(0.9, 1.0, f) * 0.5));
    // stars and embers on the dark side
    float inner = smoothstep(0.0, 0.05, t);
    float up = 1.0 - down;
    float dens = inner * (0.035 + 0.07 * u_stars) + u_fl * exp(-t / 0.06) * (0.1 + 1.2 * up * up);
    float r2; float m;
    float sm = 0.0;
    float lit = smoothstep(0.55, 0.9, dot(col, vec3(0.333))); // ash reads dark against the white heat
    vec3 ashc = vec3(0.3, 0.22, 0.1); // ls:keep
    m = speck(q, 30.0, 0.22, 1.0, dens * 1.3, r2); sm = max(sm, m); col = mix(col, mix(mix(u_c2, hot, r2), ashc, lit), m * mix(0.55 + 0.45 * sin(u_t * 3.0 + r2 * 40.0), 0.9, lit));
    m = speck(q, 52.0, 0.34, 2.0, dens, r2); sm = max(sm, m); col = mix(col, mix(mix(u_c2, hot, r2 * 0.8), ashc * 0.7, lit), m * 0.9);
    m = speck(q, 88.0, 0.15, 3.0, dens * 0.8, r2); sm = max(sm, m); col = mix(col, mix(hot, u_c2, r2 * 0.6), m * (0.5 + 0.5 * sin(u_t * 2.0 + r2 * 31.0)) * (1.0 - lit));
    // Изменение для «Быстрого круга»: внутри кольца прозрачно (интерфейс виден), непрозрачны только кромка, пламя и искры.
    float depth = 1.0 - smoothstep(0.015, 0.16, t);
    a = clamp(max(max(depth, sm * 0.95), smoothstep(0.02, 0.25, fl) * (1.0 - smoothstep(0.08, 0.4, t))), 0.0, 1.0);
    col *= a;
  } else {
    // smoke left on the paper
    float sm = fbm(q * 2.2 + vec2(fbm(q * 3.0 + u_t * 0.08) * 1.6, -u_t * 0.12) + u_seed);
    float sa = u_smoke * smoothstep(0.3, 0.75, sm) * 0.55 * exp(-length(vec2(q.x * 2.0, (q.y - 0.16) * 1.05)) * 1.9);
    col = vec3(0.56, 0.56, 0.58) * sa; a = sa; // ls:keep
    // streaks thrown outwards while the page grows back
    float ang = atan(q.x, q.y);
    float st = fbm(vec2(ang * 4.2 + u_seed, d * 1.1 - u_t * 0.45) + 0.6 * fbm(q * 3.0 + u_t * 0.1));
    float sta = u_mode * u_fl * smoothstep(0.3, 0.85, st) * exp(-e / 0.34) * 0.42 * (0.08 + 0.92 * down * down);
    vec3 stc = mix(vec3(0.62, 0.62, 0.66), pink, smoothstep(0.55, 0.85, st) * exp(-e / 0.12)); // ls:keep
    col = col * (1.0 - sta) + stc * sta; a = a + sta * (1.0 - a);
    // plume drifting above the fire
    float pl = fbm(vec2(q.x * 3.2 + u_seed, q.y * 2.2 + u_t * 0.55));
    float pla = grow * u_fl * (1.0 - u_mode) * smoothstep(0.4, 0.75, pl) * exp(-e / 0.11) * (1.0 - down) * 0.34;
    vec3 plc = mix(pink, u_glow, 0.3 + 0.4 * noise(q * 4.0 + u_t * 0.2));
    col = col * (1.0 - pla) + plc * pla; a = a + pla * (1.0 - a);
    // scorched paper next to the edge
    float sc = grow * (0.07 + 1.7 * u_mode) * smoothstep(0.0, 0.006, e) * exp(-e / (0.05 + 0.04 * lob)) * (0.5 + 0.7 * det) * (1.0 - 0.6 * u_mode * down);
    sc = clamp(sc, 0.0, 0.96);
    vec3 scc = mix(u_c0 * 0.25 + vec3(0.1, 0.055, 0.015), mix(u_c2, vec3(0.8, 0.6, 0.38), 0.4), smoothstep(0.0, 0.1, e) * (0.5 + 0.7 * det)); // ls:keep
    col = col * (1.0 - sc) + scc * sc; a = a + sc * (1.0 - a);
    // white heat that washes the page out just ahead of the fire
    float bw = 0.016 + 0.012 * det + 0.03 * u_mode * down;
    float bl = exp(-e / bw) * grow * (1.0 - 0.8 * u_mode * (1.0 - down));
    // the first flare over the button, before the hole opens
    float dp = length(vec2(qs.x + 0.02 * sin(q.y * 26.0 - u_t * 7.0) * u_heat, qs.y * (qs.y < 0.0 ? 0.4 : 1.2)));
    float pw = 0.012 + 0.1 * u_heat * (0.75 + 0.5 * fbm(vec2(q.x * 6.0, q.y * 5.0 + u_t * 1.6)));
    float pre = u_heat * (1.0 - grow) * (1.0 - smoothstep(pw * 0.45, pw, dp));
    float tint = u_heat * (1.0 - grow) * (1.0 - smoothstep(pw * 0.8, pw * 1.35, dp)) * 0.3;
    vec3 tc = mix(u_glow, pink, 0.6 + 0.4 * sin(ang * 3.0 + u_t));
    col = col * (1.0 - tint) + mix(u_paper, tc, 0.55) * tint; a = a + tint * (1.0 - a);
    float w = clamp(max(bl, pre), 0.0, 1.0);
    col = col * (1.0 - w) + mix(u_paper, hot, 0.5) * w; a = a + w * (1.0 - a);
    // cool halo and the charred line at the paper's edge
    float halo = exp(-e / 0.011) * 0.45 * grow;
    col = col * (1.0 - halo) + mix(u_glow, pink, 0.35 * det) * halo; a = a + halo * (1.0 - a);
    float line = (1.0 - smoothstep(0.0, 1.8 * pxs, abs(e - 1.2 * pxs))) * grow * 0.9;
    vec3 lc = mix(u_glow * 0.7, u_c0 * 0.6, step(0.5, noise(q * 26.0 + u_seed)));
    col = col * (1.0 - line) + lc * line; a = a + line * (1.0 - a);
    // ash thrown up over the page
    float up = 1.0 - down;
    float dens = clamp(grow * u_fl * exp(-e / (0.03 + 0.06 * u_r)) * up * up * 2.2, 0.0, 0.85);
    float r2; float m;
    m = speck(q, 24.0, 0.3, 4.0, dens, r2); vec3 ac = mix(vec3(0.16, 0.11, 0.06), mix(u_c2, vec3(0.78, 0.66, 0.36), 0.7), r2 * r2); // ls:keep col = col * (1.0 - m) + ac * m; a = a + m * (1.0 - a);
    m = speck(q, 40.0, 0.42, 5.0, dens * 0.9, r2); ac = mix(vec3(0.12, 0.09, 0.07), mix(u_c2, vec3(0.7, 0.6, 0.34), 0.7), r2 * r2); col = col * (1.0 - m) + ac * m; a = a + m * (1.0 - a); // ls:keep
  }
  gl_FragColor = vec4(col, a);
}`;
