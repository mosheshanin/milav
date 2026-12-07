// Проба «выражения лица» (временная, docs/CHANGELOG.md, 07.12.2026).
// MediaPipe Face Landmarker (Apache-2.0): всё считается на телефоне. Берутся только 52 числа выражения лица (blendshapes),
// из них рисуется условное лицо. Видео, снимки и числа лица никуда не уходят и не сохраняются (живут в памяти страницы).
import { FaceLandmarker, FilesetResolver } from '/sensor-test/face/mp/vision_bundle.mjs';

var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
function $(id) { return document.getElementById(id); }
function now() { return performance.now(); }
if (tg) {
  try {
    tg.ready(); tg.expand();
    if (tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(function () { window.location.href = '/sensor-test/camera/'; }); }
  } catch (e) {}
}
function haptic(ok) { try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(ok ? 'success' : 'error'); } catch (e) {} }

var MP = '/sensor-test/face/mp';
var video = $('video');
var landmarker = null, stream = null, running = false, lastVideoTime = -1;
var S = { frames: 0, withFace: 0, fpsCount: 0, fpsT0: 0, fps: 0, fpsSum: 0, fpsN: 0, loadMs: 0, startT: 0, first: false, delegate: '' };

// ---------- Числа выражения ----------
var B = {};            // текущие значения по названиям (сырые)
var NAMES = [];        // порядок названий из модели
var base = {};         // «спокойное лицо» этого человека
function v(n) { return Math.max(0, (B[n] || 0) - (base[n] || 0)); }
function avg2(a, b) { return (v(a) + v(b)) / 2; }

function derived() {
  return {
    smile: avg2('mouthSmileLeft', 'mouthSmileRight'),
    frown: avg2('mouthFrownLeft', 'mouthFrownRight'),
    browUp: Math.max(v('browInnerUp'), avg2('browOuterUpLeft', 'browOuterUpRight')),
    browDown: avg2('browDownLeft', 'browDownRight'),
    jaw: v('jawOpen'),
    wide: avg2('eyeWideLeft', 'eyeWideRight'),
    squint: avg2('eyeSquintLeft', 'eyeSquintRight'),
    press: avg2('mouthPressLeft', 'mouthPressRight'),
    shrug: Math.max(v('mouthShrugLower'), v('mouthRollLower')),
    stretch: avg2('mouthStretchLeft', 'mouthStretchRight')
  };
}

// Пороги подобраны без живых лиц и могут потребовать правки по отчёту.
function classify(d) {
  if (d.jaw > 0.25 && d.browUp > 0.25 && d.smile < 0.3) return 'surprise';
  if (d.smile > 0.35) return 'joy';
  if (d.browDown > 0.3 && d.smile < 0.2) return 'anger';
  // грусть: у многих выражена слабо, поэтому пороги низкие; сначала всё более явное выше
  if (d.jaw < 0.2 && d.smile < 0.15 && ((d.browUp > 0.08 && (d.frown > 0.06 || d.press > 0.1 || d.shrug > 0.12)) || d.browUp > 0.3)) return 'sad';
  return 'neutral';
}
var GNAME = { none: 'нет лица', neutral: 'спокойное', joy: 'радость', sad: 'грусть', surprise: 'удивление', anger: 'злость' };

var HOLD_MS = 350;
var cur = 'none', curSince = 0, stable = 'none', lastD = null;
function feed(name, t) {
  if (name !== cur) { cur = name; curSince = t; }
  if (t - curSince >= HOLD_MS && stable !== cur) { stable = cur; onStable(stable, t); }
}

// ---------- Условное лицо ----------
// Левое и правое у модели — как у самого человека; в зеркале (как он видит себя) его левая сторона слева на экране.
function drawFace(cv, get) {
  var c = cv.getContext('2d'), s = cv.width, k = s / 360;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 360, 360);
  c.fillStyle = '#10151c'; c.fillRect(0, 0, 360, 360);
  var cx = 180, cy = 185;
  c.fillStyle = '#ffd166'; c.beginPath(); c.arc(cx, cy, 135, 0, 6.3); c.fill();
  c.lineCap = 'round'; c.lineJoin = 'round';
  [[-1, 'Left'], [1, 'Right']].forEach(function (sd) {
    var sg = sd[0], L = sd[1];
    var ex = cx + sg * 48, ey = cy - 28;
    var blink = get('eyeBlink' + L), wide = get('eyeWide' + L), sq = get('eyeSquint' + L);
    var rx = 23, ry = Math.max(1.5, 17 * (1 + wide * 0.7) * (1 - blink * 0.92) * (1 - sq * 0.35));
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.3); c.fill();
    if (ry > 4) { c.fillStyle = '#243b53'; c.beginPath(); c.arc(ex, ey, Math.min(9, ry * 0.6), 0, 6.3); c.fill(); }
    // бровь: внутренний край ближе к носу
    var inner = get('browInnerUp') * 20 - get('browDown' + L) * 18;
    var outer = get('browOuterUp' + L) * 16 - get('browDown' + L) * 6;
    var by = ey - 36;
    c.strokeStyle = '#5b3a1b'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(ex - sg * 26, by - inner); c.lineTo(ex + sg * 26, by - outer); c.stroke();
  });
  // рот
  var smile = (get('mouthSmileLeft') + get('mouthSmileRight')) / 2;
  var frown = (get('mouthFrownLeft') + get('mouthFrownRight')) / 2;
  var jaw = get('jawOpen'), pucker = get('mouthPucker'), funnel = get('mouthFunnel');
  var w = 58 * (1 - pucker * 0.55 + smile * 0.4);
  var my = cy + 68;
  var cornerY = my - smile * 22 + frown * 24;
  var open = jaw * 62 + funnel * 12;
  c.fillStyle = open > 3 ? '#7a1f2b' : 'rgba(0,0,0,0)';
  c.strokeStyle = '#7a1f2b'; c.lineWidth = 6;
  c.beginPath();
  c.moveTo(cx - w, cornerY);
  var topY = my + smile * 20 - frown * 20;
  c.quadraticCurveTo(cx, topY, cx + w, cornerY);
  c.quadraticCurveTo(cx, topY + 8 + open * 1.6, cx - w, cornerY);
  if (open > 3) c.fill();
  c.stroke();
}

function getLive(n) { return v(n); }

// ---------- Кадры ----------
var lastLive = 0;
function onFrame(t, cats) {
  if (!S.first) { S.first = true; S.loadMs = Math.round(t - S.startT); }
  S.frames++; S.fpsCount++;
  if (!S.fpsT0) S.fpsT0 = t;
  if (t - S.fpsT0 >= 1000) { S.fps = S.fpsCount * 1000 / (t - S.fpsT0); S.fpsSum += S.fps; S.fpsN++; S.fpsCount = 0; S.fpsT0 = t; }
  var info;
  if (cats) {
    S.withFace++;
    if (!NAMES.length) NAMES = cats.map(function (c) { return c.categoryName; });
    cats.forEach(function (c) { B[c.categoryName] = c.score; });
    if (calib) calib.add(t);
    var d = derived(); lastD = d;
    if (CH && CH.task && t >= CH.t0) { CH.peak = CH.peak || {}; for (var pk in d) if (!(CH.peak[pk] >= d[pk])) CH.peak[pk] = d[pk]; }
    var name = classify(d);
    feed(name, t);
    recFeed(t);
    drawFace($('avatar'), getLive);
    info = 'выражение: ' + GNAME[name] + '\nулыбка ' + d.smile.toFixed(2) + ' | хмурый рот ' + d.frown.toFixed(2) + ' | брови вверх ' + d.browUp.toFixed(2) +
      ' | брови вниз ' + d.browDown.toFixed(2) + '\nрот открыт ' + d.jaw.toFixed(2) + ' | глаза шире ' + d.wide.toFixed(2) + ' | прищур ' + d.squint.toFixed(2) + ' | губы сжаты ' + d.press.toFixed(2);
  } else {
    feed('none', t);
    info = 'лица не видно';
  }
  if (t - lastLive > 200) {
    $('live').textContent = 'кадров/с: ' + S.fps.toFixed(0) + ' | устойчиво: ' + GNAME[stable] + (base.__set ? '' : ' (спокойное лицо не запомнено)') + '\n' + info;
    lastLive = t;
  }
  checkChallenge(t);
}

// ---------- Спокойное лицо ----------
var calib = null;
function startCalib(ms, done) {
  var sum = {}, n = 0, t0 = now();
  calib = {
    add: function (t) {
      for (var k in B) sum[k] = (sum[k] || 0) + B[k];
      n++;
      if (t - t0 >= ms) {
        calib = null;
        var b = {};
        if (n) for (var k2 in sum) b[k2] = sum[k2] / n;
        b.__set = true; base = b;
        done();
      }
    }
  };
}

// ---------- Задания ----------
var TASKS = [
  { key: 'joy', he: 'שמח', ru: 'Радость: улыбнитесь' },
  { key: 'sad', he: 'עצוב', ru: 'Грусть: брови домиком, уголки рта вниз' },
  { key: 'surprise', he: 'מופתע', ru: 'Удивление: брови вверх, рот открыт' },
  { key: 'anger', he: 'כועס', ru: 'Злость: брови нахмурены' }
];
var CH = null, results = [], confus = {};
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

function startChallenge() {
  if (!running) return;
  results = []; confus = {};
  $('challengeBox').hidden = false;
  $('chHe').textContent = ''; $('chFb').textContent = ''; $('chFb').className = 'fb';
  $('chRu').textContent = 'Спокойное лицо: смотрите в камеру, не улыбайтесь…';
  $('chCount').textContent = '2 секунды';
  CH = { queue: [], i: -1, task: null, t0: 0, until: 0, pause: 0, wait: true };
  startCalib(2000, function () {
    CH.queue = shuffle(TASKS); CH.wait = false;
    nextTask(now());
  });
}
function nextTask(t) {
  CH.i++;
  if (CH.i >= CH.queue.length) { endChallenge(); return; }
  CH.task = CH.queue[CH.i];
  CH.t0 = t + 1200; CH.until = CH.t0 + 6000; CH.pause = 0;
  $('chHe').textContent = CH.task.he;
  $('chRu').textContent = CH.task.ru;
  $('chFb').textContent = ''; $('chFb').className = 'fb';
  $('chCount').textContent = 'Задание ' + (CH.i + 1) + ' из ' + CH.queue.length;
  stable = 'none'; CH.peak = {};
}
function done(ok, t) {
  results.push({ key: CH.task.key, ok: ok, ms: Math.round(t - CH.t0) });
  haptic(ok);
  $('chFb').textContent = ok ? 'Есть!' : 'Не засчитано';
  $('chFb').className = 'fb ' + (ok ? 'ok' : 'err');
  CH.task = null; CH.pause = t + 1200;
}
function onStable(g, t) {
  if (!CH || !CH.task || t < CH.t0) return;
  if (g === 'none' || g === 'neutral') return;
  if (g === CH.task.key) done(true, t);
  else {
    var d = lastD || {};
    var k = CH.task.key + ' -> ' + g + ' [улыбка ' + (d.smile || 0).toFixed(2) + ', хмурый рот ' + (d.frown || 0).toFixed(2) + ', брови вверх ' + (d.browUp || 0).toFixed(2) +
      ', вниз ' + (d.browDown || 0).toFixed(2) + ', рот ' + (d.jaw || 0).toFixed(2) + ']';
    confus[k] = (confus[k] || 0) + 1;
  }
}
function checkChallenge(t) {
  if (!CH || CH.wait) return;
  // жест уже устойчив с начала задания (человек показал эмоцию заранее)
  if (CH.task && t >= CH.t0 && stable === CH.task.key) { done(true, t); return; }
  if (CH.task && t > CH.until) {
    var pk2 = CH.peak || {};
    var k = CH.task.key + ' -> нет эмоции, пики за 6 с [' + Object.keys(pk2).map(function (n) { return n + ' ' + pk2[n].toFixed(2); }).join(', ') + ']';
    confus[k] = (confus[k] || 0) + 1;
    done(false, t);
  }
  if (!CH.task && CH.pause && t > CH.pause) { CH.pause = 0; nextTask(t); }
}
function endChallenge() {
  var ok = results.filter(function (r) { return r.ok; }).length;
  $('chHe').textContent = '';
  $('chRu').textContent = 'Готово: засчитано ' + ok + ' из ' + results.length;
  $('chFb').textContent = ''; $('chCount').textContent = 'Нажмите «Составить отчёт».';
  CH = null;
  report();
}

// ---------- Запись и показ (только в памяти) ----------
var REC_MS = 3000, REC_STEP = 40;
var rec = { state: 'idle', t0: 0, last: 0, frames: [], data: null, timer: 0 };
var rp = { raf: 0, t0: 0 };

function recFeed(t) {
  if (rec.state !== 'rec') return;
  if (t - rec.last < REC_STEP) return;
  rec.last = t;
  rec.frames.push({ t: Math.round(t - rec.t0), b: NAMES.map(function (n) { return v(n); }) });
  $('recMsg').textContent = 'Запись… ' + (Math.max(0, REC_MS - (t - rec.t0)) / 1000).toFixed(1) + ' с';
  if (t - rec.t0 >= REC_MS) finishRec();
}
function startRec() {
  if (!running || !NAMES.length) { $('recMsg').textContent = 'Сначала включите камеру и покажите лицо.'; return; }
  stopReplay();
  rec.state = 'count'; rec.frames = []; rec.data = null; $('recBox').hidden = true;
  var n = 3;
  $('recMsg').textContent = 'Приготовьтесь: ' + n;
  clearInterval(rec.timer);
  rec.timer = setInterval(function () {
    n--;
    if (n > 0) { $('recMsg').textContent = 'Приготовьтесь: ' + n; return; }
    clearInterval(rec.timer);
    rec.state = 'rec'; rec.t0 = now(); rec.last = 0;
    $('recMsg').textContent = 'Запись… 3.0 с';
  }, 1000);
}
function finishRec() {
  rec.state = 'idle';
  if (rec.frames.length < 8) { $('recMsg').textContent = 'Лицо почти не было видно. Попробуйте ещё раз.'; haptic(false); return; }
  // скользящее среднее по трём кадрам
  var fr = rec.frames, out = fr.map(function (f, i) {
    var a = fr[Math.max(0, i - 1)].b, b = f.b, c = fr[Math.min(fr.length - 1, i + 1)].b;
    return { t: f.t, b: b.map(function (x, j) { return Math.round((a[j] + x + c[j]) / 3 * 100) / 100; }) };
  });
  rec.data = { names: NAMES.slice(), ms: out[out.length - 1].t, frames: out };
  $('recMsg').textContent = 'Записано: кадров ' + out.length + ', ' + (rec.data.ms / 1000).toFixed(1) + ' с, размер ' + (JSON.stringify(rec.data).length / 1024).toFixed(1) + ' КБ (только в памяти страницы).';
  haptic(true);
  $('recBox').hidden = false;
  startReplay();
}
function replayFrame(ts) {
  var data = rec.data; if (!data) return;
  var el = (ts - rp.t0) % (data.ms + 600), tt = Math.min(el, data.ms), fr = data.frames, i = 0;
  while (i < fr.length - 1 && fr[i + 1].t <= tt) i++;
  var f = fr[i], idx = {};
  data.names.forEach(function (n, j) { idx[n] = j; });
  drawFace($('replay'), function (n) { return idx[n] === undefined ? 0 : f.b[idx[n]]; });
  var c = $('replay').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#ffffff99'; c.font = '14px sans-serif'; c.fillText((tt / 1000).toFixed(1) + ' / ' + (data.ms / 1000).toFixed(1) + ' с', 10, $('replay').height - 10);
  rp.raf = requestAnimationFrame(replayFrame);
}
function startReplay() { stopReplay(); if (!rec.data) return; rp.t0 = performance.now(); rp.raf = requestAnimationFrame(replayFrame); }
function stopReplay() { if (rp.raf) cancelAnimationFrame(rp.raf); rp.raf = 0; }

// ---------- Отчёт ----------
function report() {
  var L = ['Проба «выражения лица», ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
    'Браузер: ' + navigator.userAgent,
    'Telegram: ' + (tg ? tg.platform + ' ' + tg.version : 'нет'),
    'Загрузка модели до первого кадра: ' + S.loadMs + ' мс, режим: ' + S.delegate,
    'Кадров/с среднее: ' + (S.fpsN ? (S.fpsSum / S.fpsN).toFixed(1) : '—') + ' | кадров: ' + S.frames + ' | с лицом: ' + (S.frames ? Math.round(100 * S.withFace / S.frames) : 0) + '%'];
  if (results.length) {
    L.push('Задания:');
    results.forEach(function (r) { L.push('  ' + r.key + ': ' + (r.ok ? 'да, ' + (r.ms / 1000).toFixed(1) + ' с' : 'нет')); });
    var ok = results.filter(function (r) { return r.ok; });
    L.push('Засчитано ' + ok.length + ' из ' + results.length);
    var ck = Object.keys(confus);
    if (ck.length) { L.push('Путаница (задание -> что увидел телефон [значения выражения]):'); ck.forEach(function (k) { L.push('  ' + k + ' x' + confus[k]); }); }
  } else { L.push('Задания не проходились.'); }
  $('report').value = L.join('\n');
}

// ---------- Запуск ----------
function status(text) { var s = $('status'); s.hidden = false; s.textContent = text; }

async function start() {
  $('btnStart').disabled = true;
  status('Запрашиваю камеру…');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  } catch (e) { status('Камера не включилась: ' + e.name + ' ' + e.message); $('btnStart').disabled = false; return; }
  video.srcObject = stream;
  try { await video.play(); } catch (e) {}
  $('s0').hidden = true; $('s1').hidden = false;
  $('live').textContent = 'Загружаю модель распознавания лица…';
  S.startT = now();
  try {
    var vision = await FilesetResolver.forVisionTasks(MP);
    var opts = function (delegate) {
      return { baseOptions: { modelAssetPath: MP + '/face_landmarker.task', delegate: delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true };
    };
    try { landmarker = await FaceLandmarker.createFromOptions(vision, opts('GPU')); S.delegate = 'GPU'; }
    catch (e1) { landmarker = await FaceLandmarker.createFromOptions(vision, opts('CPU')); S.delegate = 'CPU (GPU не вышел: ' + (e1 && e1.message ? e1.message : e1) + ')'; }
  } catch (e) {
    $('live').textContent = 'Модель не загрузилась: ' + (e && e.message ? e.message : e) + '\nНужен файл ' + MP + '/face_landmarker.task';
    return;
  }
  running = true;
  loop();
}

function loop() {
  if (!running) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    var t = now(), cats = null;
    try {
      var res = landmarker.detectForVideo(video, t);
      if (res && res.faceBlendshapes && res.faceBlendshapes.length) cats = res.faceBlendshapes[0].categories;
    } catch (e) { $('live').textContent = 'Ошибка распознавания: ' + e.message; }
    onFrame(t, cats);
  }
  requestAnimationFrame(loop);
}

function stop() {
  running = false; rec.state = 'idle'; clearInterval(rec.timer); stopReplay();
  try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
  try { if (landmarker) landmarker.close(); } catch (e) {}
  $('live').textContent = 'Камера выключена.';
}

window.addEventListener('error', function (e) { var s = $('status'); s.hidden = false; s.textContent += '\nОшибка: ' + e.message; });
$('btnStart').onclick = start;
$('btnChallenge').onclick = startChallenge;
$('btnRec').onclick = startRec;
$('btnReplay').onclick = startReplay;
$('btnReport').onclick = report;
$('btnStop').onclick = stop;
$('btnCopy').onclick = function () {
  var t = $('report'); t.select(); var ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
};
document.addEventListener('visibilitychange', function () { if (document.hidden && running) stop(); });
