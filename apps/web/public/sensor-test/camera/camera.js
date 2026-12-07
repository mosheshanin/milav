// Проба «жесты рук» (временная, docs/CHANGELOG.md, 03.12.2026).
// Распознаётся только рука (MediaPipe Hands, всё считается на телефоне), лицо не используется, видео не сохраняется и не уходит с устройства.
(function () {
  'use strict';

  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  function $(id) { return document.getElementById(id); }
  function now() { return performance.now(); }
  if (tg) {
    try {
      tg.ready(); tg.expand();
      if (tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(function () { window.location.href = '/sensor-test/'; }); }
    } catch (e) {}
  }
  function haptic(ok) { try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(ok ? 'success' : 'error'); } catch (e) {} }

  var video = $('video'), overlay = $('overlay'), ctx = null;
  var hands = null, stream = null, running = false, busy = false;
  var S = { frames: 0, withHand: 0, fpsCount: 0, fpsT0: 0, fps: 0, fpsSum: 0, fpsN: 0, loadMs: 0, startT: 0, first: false };

  // ---------- Геометрия руки ----------
  var W = 640, H = 480;
  function P(l, i) { return { x: l[i].x * W, y: l[i].y * H }; }
  function d(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  var FINGERS = [[5, 8], [9, 12], [13, 16], [17, 20]]; // основание и кончик
  var NAMES = ['большой', 'указат.', 'средний', 'безымян.', 'мизинец'];

  function analyze(l) {
    var wrist = P(l, 0);
    var scale = d(wrist, P(l, 9)) || 1;
    var ext = [false, false, false, false, false];
    var ratios = [];
    // большой палец: насколько кончик ушёл от основания указательного
    var tr = d(P(l, 4), P(l, 5)) / scale;
    ext[0] = tr > 0.62;
    ratios.push(tr);
    for (var i = 0; i < 4; i++) {
      var r = d(P(l, FINGERS[i][1]), wrist) / (d(P(l, FINGERS[i][0]), wrist) || 1);
      ext[i + 1] = r > 1.5;
      ratios.push(r);
    }
    var count = ext.filter(Boolean).length;
    var others = ext[1] || ext[2] || ext[3] || ext[4];
    var tip = P(l, 4), ip2 = P(l, 2);
    var name = 'none';
    if (ext[0] && !others) {
      if (tip.y < wrist.y - 0.6 * scale && tip.y < ip2.y) name = 'thumbUp';
      else if (tip.y > wrist.y + 0.6 * scale && tip.y > ip2.y) name = 'thumbDown';
      else name = 'n1';
    } else if (count === 0) name = 'fist';
    else if (!ext[0] && ext[1] && ext[2] && !ext[3] && !ext[4]) name = 'victory';
    else if (count === 5) name = 'palm';
    else name = 'n' + count;
    return { ext: ext, count: count, name: name, ratios: ratios, wristX: 1 - l[0].x };
  }

  var GNAME = {
    none: 'нет руки', fist: 'кулак', palm: 'ладонь (5)', victory: 'два пальца (победа)', thumbUp: 'большой вверх', thumbDown: 'большой вниз',
    n1: '1 палец', n2: '2 пальца', n3: '3 пальца', n4: '4 пальца', n5: '5 пальцев'
  };

  // Устойчивый жест: одно и то же название не меньше 0,28 с подряд (на 50 кадрах в секунду пять кадров были лишь 0,1 с).
  var HOLD_MS = 280;
  var cur = 'none', curSince = 0, stable = 'none', stableSince = 0, lastExt = '';
  function feedName(name, t, extStr) {
    if (name !== cur) { cur = name; curSince = t; }
    lastExt = extStr || '';
    if (t - curSince >= HOLD_MS && stable !== cur) { stable = cur; stableSince = t; onStable(stable, t); }
  }

  // Взмахи: положение запястья на экране (зеркально, вправо значит вправо для пользователя).
  var hist = [], swipeCool = 0;
  function feedSwipe(x, t) {
    hist.push({ t: t, x: x });
    while (hist.length && hist[0].t < t - 450) hist.shift();
    if (t < swipeCool || hist.length < 4) return;
    var mn = 9, mx = -9;
    hist.forEach(function (h) { if (h.x < mn) mn = h.x; if (h.x > mx) mx = h.x; });
    if (mx - mn > 0.3) {
      var dir = hist[hist.length - 1].x > hist[0].x ? 1 : -1;
      swipeCool = t + 900; hist = [];
      onSwipe(dir, t);
    }
  }

  // ---------- Результаты кадра ----------
  var lastLive = 0, lastInfo = '';
  function onResults(res) {
    var t = now();
    if (!S.first) { S.first = true; S.loadMs = Math.round(t - S.startT); }
    S.frames++;
    S.fpsCount++;
    if (!S.fpsT0) S.fpsT0 = t;
    if (t - S.fpsT0 >= 1000) { S.fps = S.fpsCount * 1000 / (t - S.fpsT0); S.fpsSum += S.fps; S.fpsN++; S.fpsCount = 0; S.fpsT0 = t; }

    ctx.clearRect(0, 0, overlay.width, overlay.height);
    var ls = res.multiHandLandmarks || [];
    recFeed(ls, t);
    var info;
    if (ls.length) {
      S.withHand++;
      var a = analyze(ls[0]);
      draw(ls);
      feedName(a.name, t, a.ext.map(function (e) { return e ? '1' : '0'; }).join(''));
      feedSwipe(a.wristX, t);
      info = 'рук: ' + ls.length + ' | жест: ' + GNAME[a.name] + ' | пальцы: ' + a.ext.map(function (e, i) { return e ? NAMES[i] : ''; }).filter(Boolean).join(', ') +
        '\nотношения: ' + a.ratios.map(function (r) { return r.toFixed(2); }).join(' ');
    } else {
      feedName('none', t, '');
      hist = [];
      info = 'руки не видно';
    }
    if (t - lastLive > 200) {
      $('live').textContent = 'кадров/с: ' + S.fps.toFixed(0) + ' | устойчивый жест: ' + GNAME[stable] + '\n' + info;
      lastLive = t;
    }
    checkChallenge(t);
  }

  var CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  function draw(ls) {
    ctx.lineWidth = 3; ctx.strokeStyle = '#2ee6a8'; ctx.fillStyle = '#ff3b6b';
    ls.forEach(function (l) {
      ctx.beginPath();
      CONN.forEach(function (c) { ctx.moveTo(l[c[0]].x * W, l[c[0]].y * H); ctx.lineTo(l[c[1]].x * W, l[c[1]].y * H); });
      ctx.stroke();
      l.forEach(function (p) { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 4, 0, 6.3); ctx.fill(); });
    });
  }

  // ---------- Задания ----------
  var TASKS = [
    { key: 'n1', he: 'אחת', ru: 'Покажите 1 палец', match: function (g) { return g === 'n1'; } },
    { key: 'n2', he: 'שתיים', ru: 'Покажите 2 пальца', match: function (g) { return g === 'n2' || g === 'victory'; } },
    { key: 'n3', he: 'שלוש', ru: 'Покажите 3 пальца', match: function (g) { return g === 'n3'; } },
    { key: 'n4', he: 'ארבע', ru: 'Покажите 4 пальца', match: function (g) { return g === 'n4'; } },
    { key: 'n5', he: 'חמש', ru: 'Покажите 5 пальцев (раскрытая ладонь)', match: function (g) { return g === 'n5' || g === 'palm'; } },
    { key: 'thumbUp', he: 'כן', ru: 'Большой палец вверх (да)', match: function (g) { return g === 'thumbUp'; } },
    { key: 'thumbDown', he: 'לא', ru: 'Большой палец вниз (нет)', match: function (g) { return g === 'thumbDown'; } },
    { key: 'fist', he: 'עצור', ru: 'Кулак (стоп)', match: function (g) { return g === 'fist'; } },
    { key: 'swipeR', he: 'ימינה', ru: 'Проведите рукой вправо', swipe: 1 },
    { key: 'swipeL', he: 'שמאלה', ru: 'Проведите рукой влево', swipe: -1 }
  ];
  var CH = null, results = [], confus = {};
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  function startChallenge() {
    results = []; confus = {};
    CH = { queue: shuffle(TASKS), i: -1, task: null, t0: 0, until: 0, pause: 0 };
    $('challengeBox').hidden = false;
    nextTask(now());
  }
  function nextTask(t) {
    CH.i++;
    if (CH.i >= CH.queue.length) { endChallenge(); return; }
    CH.task = CH.queue[CH.i];
    CH.t0 = t + 1000; CH.until = CH.t0 + 6000; CH.pause = 0;
    $('chHe').textContent = CH.task.he;
    $('chRu').textContent = CH.task.ru;
    $('chFb').textContent = ''; $('chFb').className = 'fb';
    $('chCount').textContent = 'Задание ' + (CH.i + 1) + ' из ' + CH.queue.length;
    stable = 'none'; hist = []; swipeCool = t + 1000;
  }
  function done(ok, t, seen) {
    var task = CH.task;
    results.push({ key: task.key, ok: ok, ms: Math.round(t - CH.t0) });
    haptic(ok);
    $('chFb').textContent = ok ? 'Есть!' : 'Не засчитано';
    $('chFb').className = 'fb ' + (ok ? 'ok' : 'err');
    CH.task = null; CH.pause = t + 1200;
  }
  function onStable(g, t) {
    if (!CH || !CH.task || t < CH.t0 || CH.task.swipe) return;
    if (g === 'none') return;
    if (CH.task.match(g)) done(true, t);
    else { var k = CH.task.key + ' -> ' + g + ' [пальцы ' + lastExt + ']'; confus[k] = (confus[k] || 0) + 1; }
  }
  function onSwipe(dir, t) {
    if (!CH || !CH.task || t < CH.t0 || !CH.task.swipe) return;
    if (dir === CH.task.swipe) done(true, t);
    else { var k = CH.task.key + ' -> swipe' + dir; confus[k] = (confus[k] || 0) + 1; }
  }
  function checkChallenge(t) {
    if (!CH) return;
    if (CH.task && t > CH.until) done(false, t);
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

  // ---------- Отчёт ----------
  function report() {
    var L = ['Проба «жесты рук», ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
      'Браузер: ' + navigator.userAgent,
      'Telegram: ' + (tg ? tg.platform + ' ' + tg.version : 'нет'),
      'Загрузка модели до первого кадра: ' + S.loadMs + ' мс',
      'Кадров/с среднее: ' + (S.fpsN ? (S.fpsSum / S.fpsN).toFixed(1) : '—') + ' | кадров всего: ' + S.frames +
        ' | с рукой: ' + (S.frames ? Math.round(100 * S.withHand / S.frames) : 0) + '%'];
    if (results.length) {
      L.push('Задания:');
      results.forEach(function (r) { L.push('  ' + r.key + ': ' + (r.ok ? 'да, ' + (r.ms / 1000).toFixed(1) + ' с' : 'нет')); });
      var ok = results.filter(function (r) { return r.ok; });
      L.push('Засчитано ' + ok.length + ' из ' + results.length + (ok.length ? ', среднее время ' + (ok.reduce(function (s, r) { return s + r.ms; }, 0) / ok.length / 1000).toFixed(1) + ' с' : ''));
      var ck = Object.keys(confus);
      if (ck.length) { L.push('Путаница (задание -> что увидел телефон [пальцы: большой, указ., средний, безымян., мизинец; 1 = поднят]):'); ck.forEach(function (k) { L.push('  ' + k + ' x' + confus[k]); }); }
    } else { L.push('Задания не проходились.'); }
    $('report').value = L.join('\n');
  }


  // ---------- Режим 3: записать и показать (проба «свой жест», 07.12.2026) ----------
  // Записываются только 21 точка руки (до двух рук) примерно 25 раз в секунду, без видео. Запись сглаживается, дырки (рука пропала) заполняются
  // по соседним кадрам, потом жест проигрывается схемой: кости, точки, след запястья. Координаты зеркальные, как видел себя ученик.
  var REC_MS = 3000, REC_STEP = 40;
  var rec = { state: 'idle', t0: 0, last: 0, frames: [], data: null, timer: 0 };
  var rp = { raf: 0, t0: 0 };

  function recFeed(ls, t) {
    if (rec.state !== 'rec') return;
    if (t - rec.last < REC_STEP) return;
    rec.last = t;
    var hs = ls.slice(0, 2).map(function (l) {
      return l.map(function (p) { return [1 - p.x, p.y]; });
    });
    hs.sort(function (a, b) { return a[0][0] - b[0][0]; });
    rec.frames.push({ t: Math.round(t - rec.t0), h: hs });
    var left = Math.max(0, REC_MS - (t - rec.t0));
    $('recMsg').textContent = 'Запись… ' + (left / 1000).toFixed(1) + ' с';
    if (t - rec.t0 >= REC_MS) finishRec();
  }

  function startRec() {
    if (!running) { $('recMsg').textContent = 'Сначала включите камеру.'; return; }
    stopReplay();
    rec.state = 'count'; rec.frames = []; rec.data = null;
    $('recBox').hidden = true;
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

  // Обе руки ищем по номеру в кадре; если руки в кадре нет, берём ближайший кадр, где она была.
  function fillAndSmooth(frames) {
    var out = frames.map(function (f) { return { t: f.t, h: f.h.slice() }; });
    var maxH = 0;
    frames.forEach(function (f) { if (f.h.length > maxH) maxH = f.h.length; });
    for (var k = 0; k < maxH; k++) {
      // заполнить пропуски соседним кадром (сначала вперёд, потом назад)
      var last = null, i;
      for (i = 0; i < out.length; i++) { if (out[i].h[k]) last = out[i].h[k]; else if (last) out[i].h[k] = last; }
      last = null;
      for (i = out.length - 1; i >= 0; i--) { if (out[i].h[k]) last = out[i].h[k]; else if (last) out[i].h[k] = last; }
      // скользящее среднее по трём кадрам
      var src = out.map(function (f) { return f.h[k]; });
      for (i = 0; i < out.length; i++) {
        var a = src[Math.max(0, i - 1)], b = src[i], c = src[Math.min(out.length - 1, i + 1)];
        if (!a || !b || !c) continue;
        out[i].h[k] = b.map(function (p, j) { return [(a[j][0] + p[0] + c[j][0]) / 3, (a[j][1] + p[1] + c[j][1]) / 3]; });
      }
    }
    return out;
  }

  function finishRec() {
    rec.state = 'idle';
    var withHand = rec.frames.filter(function (f) { return f.h.length; }).length;
    if (rec.frames.length < 8 || withHand < rec.frames.length * 0.3) {
      $('recMsg').textContent = 'Рука почти не была видна (кадров с рукой ' + withHand + ' из ' + rec.frames.length + '). Попробуйте ещё раз ближе к камере и при хорошем свете.';
      haptic(false); return;
    }
    var fr = fillAndSmooth(rec.frames);
    fr.forEach(function (f) { f.h = f.h.map(function (h) { return h.map(function (p) { return [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]; }); }); });
    rec.data = { v: 1, ms: fr[fr.length - 1].t, frames: fr };
    var bytes = JSON.stringify(rec.data).length;
    var hands = 0; fr.forEach(function (f) { if (f.h.length > hands) hands = f.h.length; });
    $('recMsg').textContent = 'Записано: кадров ' + fr.length + ', с рукой ' + withHand + ', рук ' + hands + ', ' + (rec.data.ms / 1000).toFixed(1) + ' с, размер ' + (bytes / 1024).toFixed(1) + ' КБ.';
    haptic(true);
    $('recBox').hidden = false;
    startReplay();
  }

  var RP = $('replay'), rctx = null;
  function fitBox(frames) {
    var mnx = 9, mny = 9, mxx = -9, mxy = -9;
    frames.forEach(function (f) { f.h.forEach(function (h) { h.forEach(function (p) {
      if (p[0] < mnx) mnx = p[0]; if (p[0] > mxx) mxx = p[0]; if (p[1] < mny) mny = p[1]; if (p[1] > mxy) mxy = p[1];
    }); }); });
    var w = Math.max(mxx - mnx, 0.05), h = Math.max(mxy - mny, 0.05);
    var size = RP.width, pad = size * 0.1;
    var sc = (size - 2 * pad) / Math.max(w, h);
    return { sc: sc, ox: pad + ((size - 2 * pad) - w * sc) / 2 - mnx * sc, oy: pad + ((size - 2 * pad) - h * sc) / 2 - mny * sc };
  }

  function drawHand(h, fb, color) {
    function X(p) { return p[0] * fb.sc + fb.ox; }
    function Y(p) { return p[1] * fb.sc + fb.oy; }
    // ладонь
    rctx.fillStyle = color + '33';
    rctx.beginPath();
    [0, 1, 5, 9, 13, 17].forEach(function (i, n) { if (n === 0) rctx.moveTo(X(h[i]), Y(h[i])); else rctx.lineTo(X(h[i]), Y(h[i])); });
    rctx.closePath(); rctx.fill();
    // кости
    rctx.lineWidth = 5; rctx.lineCap = 'round'; rctx.strokeStyle = color;
    rctx.beginPath();
    CONN.forEach(function (c) { rctx.moveTo(X(h[c[0]]), Y(h[c[0]])); rctx.lineTo(X(h[c[1]]), Y(h[c[1]])); });
    rctx.stroke();
    // суставы и кончики
    h.forEach(function (p, i) {
      var tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      rctx.fillStyle = tip ? '#ff3b6b' : '#fff';
      rctx.strokeStyle = color; rctx.lineWidth = 2;
      rctx.beginPath(); rctx.arc(X(p), Y(p), tip ? 6 : 4, 0, 6.3); rctx.fill(); rctx.stroke();
    });
  }

  function replayFrame(ts) {
    var data = rec.data;
    if (!data) return;
    rctx = rctx || RP.getContext('2d');
    var el = (ts - rp.t0) % (data.ms + 600);
    var tt = Math.min(el, data.ms);
    var fr = data.frames, i = 0;
    while (i < fr.length - 1 && fr[i + 1].t <= tt) i++;
    var f = fr[i];
    if (!rp.fb) rp.fb = fitBox(fr);
    var fb = rp.fb;
    rctx.clearRect(0, 0, RP.width, RP.height);
    rctx.fillStyle = '#10151c'; rctx.fillRect(0, 0, RP.width, RP.height);
    // след запястья
    var colors = ['#2ee6a8', '#4da3ff'];
    for (var k = 0; k < 2; k++) {
      rctx.strokeStyle = colors[k] + '66'; rctx.lineWidth = 3; rctx.beginPath(); var started = false;
      for (var j = 0; j <= i; j++) {
        var hh = fr[j].h[k]; if (!hh) continue;
        var px = hh[0][0] * fb.sc + fb.ox, py = hh[0][1] * fb.sc + fb.oy;
        if (!started) { rctx.moveTo(px, py); started = true; } else rctx.lineTo(px, py);
      }
      rctx.stroke();
    }
    f.h.forEach(function (h, k) { drawHand(h, fb, colors[k % 2]); });
    rctx.fillStyle = '#ffffff99'; rctx.font = '14px sans-serif';
    rctx.fillText((tt / 1000).toFixed(1) + ' / ' + (data.ms / 1000).toFixed(1) + ' с', 10, RP.height - 10);
    rp.raf = requestAnimationFrame(replayFrame);
  }
  function startReplay() { stopReplay(); if (!rec.data) return; rp.fb = null; rp.t0 = performance.now(); rp.raf = requestAnimationFrame(replayFrame); }
  function stopReplay() { if (rp.raf) cancelAnimationFrame(rp.raf); rp.raf = 0; }

  function copyJson() {
    if (!rec.data) return;
    var t = $('recJson'); t.hidden = false; t.value = JSON.stringify(rec.data); t.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
  }

  // ---------- Запуск ----------
  function status(text, bad) { var s = $('status'); s.hidden = false; s.textContent = text; }

  async function start() {
    $('btnStart').disabled = true;
    status('Запрашиваю камеру…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    } catch (e) {
      status('Камера не включилась: ' + e.name + ' ' + e.message); $('btnStart').disabled = false; return;
    }
    video.srcObject = stream;
    try { await video.play(); } catch (e) {}
    W = video.videoWidth || 640; H = video.videoHeight || 480;
    overlay.width = W; overlay.height = H; ctx = overlay.getContext('2d');
    $('s0').hidden = true; $('s1').hidden = false;
    $('live').textContent = 'Загружаю модель распознавания (около 12 МБ)…';
    S.startT = now();
    try {
      hands = new window.Hands({ locateFile: function (f) { return '/sensor-test/camera/mp/' + f; } });
      hands.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
      hands.onResults(onResults);
      await hands.initialize();
    } catch (e) {
      $('live').textContent = 'Модель не загрузилась: ' + (e && e.message ? e.message : e); return;
    }
    running = true;
    loop();
  }

  async function loop() {
    if (!running) return;
    if (!busy && video.readyState >= 2) {
      busy = true;
      try { await hands.send({ image: video }); } catch (e) { $('live').textContent = 'Ошибка распознавания: ' + e.message; }
      busy = false;
    }
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false; rec.state = 'idle'; clearInterval(rec.timer);
    try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (hands) hands.close(); } catch (e) {}
    $('live').textContent = 'Камера выключена.';
  }

  window.addEventListener('error', function (e) { var s = $('status'); s.hidden = false; s.textContent += '\nОшибка: ' + e.message; });
  $('btnStart').onclick = start;
  $('btnChallenge').onclick = startChallenge;
  $('btnReport').onclick = report;
  $('btnRec').onclick = startRec;
  $('btnReplay').onclick = startReplay;
  $('btnJson').onclick = copyJson;
  $('btnStop').onclick = stop;
  $('btnCopy').onclick = function () {
    var t = $('report'); t.select(); var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden && running) stop(); });
})();
