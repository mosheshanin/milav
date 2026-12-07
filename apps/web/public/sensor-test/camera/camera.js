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
    running = false;
    try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (hands) hands.close(); } catch (e) {}
    $('live').textContent = 'Камера выключена.';
  }

  window.addEventListener('error', function (e) { var s = $('status'); s.hidden = false; s.textContent += '\nОшибка: ' + e.message; });
  $('btnStart').onclick = start;
  $('btnChallenge').onclick = startChallenge;
  $('btnReport').onclick = report;
  $('btnStop').onclick = stop;
  $('btnCopy').onclick = function () {
    var t = $('report'); t.select(); var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden && running) stop(); });
})();
