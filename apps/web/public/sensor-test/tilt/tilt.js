// Проба: викторина «верно / неверно» с ответом движением телефона (временная, docs/CHANGELOG.md, 03.12.2026).
// Направление и знак осей не угадываются: перед игрой телефон запоминает «покой» и то, как владелец делает движение «вправо»,
// и дальше всё меряется вдоль этого направления. Поэтому работает и на iPhone, и на Android, при любом угле руки.
(function () {
  'use strict';

  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  function $(id) { return document.getElementById(id); }
  function now() { return Date.now(); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  if (tg) {
    try {
      tg.ready(); tg.expand();
      if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
      if (tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(function () { window.location.href = '/sensor-test/'; }); }
    } catch (e) {}
  }

  // ---------- Слова ----------
  var WORDS = [
    ['מים', 'вода'], ['בית', 'дом'], ['כלב', 'собака'], ['חתול', 'кошка'], ['ספר', 'книга'], ['שולחן', 'стол'],
    ['כיסא', 'стул'], ['לחם', 'хлеб'], ['חלב', 'молоко'], ['שמש', 'солнце'], ['דלת', 'дверь'], ['חלון', 'окно']
  ];
  var DECK_SIZE = 10;

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function buildDeck() {
    var picked = shuffle(WORDS).slice(0, DECK_SIZE);
    var flags = shuffle([1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
    return picked.map(function (w, i) {
      var ok = !!flags[i];
      var shown = w[1];
      if (!ok) {
        var others = WORDS.filter(function (x) { return x[1] !== w[1]; });
        shown = others[Math.floor(Math.random() * others.length)][1];
      }
      return { he: w[0], ru: w[1], shown: shown, ok: ok };
    });
  }

  // ---------- Экраны ----------
  var SECTIONS = ['menu', 'cal', 'game', 'end'];
  function show(id) { SECTIONS.forEach(function (s) { $(s).hidden = s !== id; }); window.scrollTo(0, 0); }

  // ---------- Датчик ----------
  var SENS = { running: false, count: 0, lastT: 0, sm: null, subs: [], source: '' };

  function feed(x, y, z) {
    var t = now();
    var raw = [x, y, z];
    SENS.count++;
    SENS.lastT = t;
    if (!SENS.sm) SENS.sm = raw.slice();
    else for (var i = 0; i < 3; i++) SENS.sm[i] = SENS.sm[i] * 0.7 + raw[i] * 0.3;
    for (var k = 0; k < SENS.subs.length; k++) SENS.subs[k](raw, SENS.sm, t);
  }

  function sensorFail(text) {
    var el = $('sensorState');
    el.hidden = false;
    el.textContent = text;
  }

  // Вызывается из нажатия: на iPhone разрешение на датчики браузера можно спросить только так.
  function startSensors() {
    if (SENS.running) return;
    SENS.running = true;
    if (tg && tg.Accelerometer && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
      SENS.source = 'telegram';
      tg.onEvent('accelerometerChanged', function () { var a = tg.Accelerometer; feed(a.x, a.y, a.z); });
      try {
        tg.Accelerometer.start({ refresh_rate: 20 }, function (ok) { if (!ok) sensorFail('Telegram не запустил акселерометр.'); });
      } catch (e) { sensorFail('Ошибка акселерометра Telegram: ' + e.message); }
    } else if (typeof DeviceMotionEvent !== 'undefined') {
      SENS.source = 'browser';
      var go = function () {
        window.addEventListener('devicemotion', function (e) {
          var a = e.accelerationIncludingGravity;
          if (a && a.x != null) feed(a.x, a.y, a.z);
        });
      };
      if (typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission().then(function (r) { if (r === 'granted') go(); else sensorFail('Доступ к датчикам не разрешён.'); },
          function (e) { sensorFail('Не удалось спросить доступ: ' + e.message); });
      } else { go(); }
    } else {
      SENS.source = 'нет';
      sensorFail('Датчиков движения нет. Играть можно кнопками.');
    }
    setTimeout(function () {
      if (SENS.count === 0) sensorFail('Датчик не отвечает. Играть можно кнопками.');
    }, 2500);
  }

  // ---------- Состояние ----------
  var mode = 'tilt';
  var N = null;          // покой (вектор)
  var R = null;          // движение «вправо» при калибровке (вектор)
  var rn = 1;            // его длина
  var u = [1, 0, 0];     // единичное направление «вправо»
  var phase = 'menu';
  var cal = null;
  var G = null;
  var deck = [];
  var answers = [];
  var sessions = [];

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }

  var MODE_HINT = {
    tilt: 'Держите телефон перед собой и наклоняйте его вбок, как руль: вправо «верно», влево «неверно». После ответа верните телефон в центр.',
    flick: 'Резко двигайте телефон в сторону и сразу возвращайте: вправо «верно», влево «неверно». Пауза между ответами около секунды.'
  };
  var MODE_NAME = { tilt: 'Наклон', flick: 'Рывок', buttons: 'Только кнопки' };

  function selectMode(m) {
    mode = m;
    Array.prototype.forEach.call(document.querySelectorAll('.mode'), function (b) { b.classList.toggle('sel', b.getAttribute('data-mode') === m); });
    $('modeHint').textContent = MODE_HINT[m];
  }

  // ---------- Калибровка ----------
  function startCalibration() {
    phase = 'cal';
    show('cal');
    cal = { step: 'neutral', t0: now(), sum: [0, 0, 0], n: 0, buf: [], flickStart: 0, best: null, bestN: 0, stepT: 0 };
    $('calText').textContent = 'Возьмите телефон так, как вам удобно играть, и держите ровно. Запоминаю положение…';
  }

  function setCalStep(step, text) {
    cal.step = step; cal.stepT = now(); cal.buf = []; cal.flickStart = 0; cal.best = null; cal.bestN = 0;
    $('calText').textContent = text;
  }

  function calFeed(raw, sm, t) {
    if (!cal) return;
    if (cal.step === 'neutral') {
      for (var i = 0; i < 3; i++) cal.sum[i] += raw[i];
      cal.n++;
      $('calLive').textContent = 'замеров: ' + cal.n;
      if (t - cal.t0 > 1200 && cal.n >= 15) {
        N = [cal.sum[0] / cal.n, cal.sum[1] / cal.n, cal.sum[2] / cal.n];
        setCalStep('right', mode === 'tilt'
          ? 'Теперь наклоните телефон вправо, как руль, и подержите его там около секунды.'
          : 'Теперь резко двиньте телефон вправо и сразу верните обратно.');
      }
      return;
    }
    if (cal.step === 'right') {
      var d = sub(mode === 'tilt' ? sm : raw, N);
      var norm = len(d);
      $('calLive').textContent = 'отклонение: ' + norm.toFixed(1);
      if (t - cal.stepT > 12000) {
        setCalStep('right', 'Движение не засчитано. Попробуйте ещё раз, чуть сильнее, строго вправо.');
        return;
      }
      if (mode === 'tilt') {
        cal.buf.push({ t: t, v: d });
        while (cal.buf.length && cal.buf[0].t < t - 600) cal.buf.shift();
        if (cal.buf.length >= 15 && cal.buf[0].t <= t - 550) {
          var m = [0, 0, 0];
          cal.buf.forEach(function (b) { for (var i = 0; i < 3; i++) m[i] += b.v[i] / cal.buf.length; });
          var mn = len(m);
          var steady = cal.buf.every(function (b) { return len(sub(b.v, m)) < 0.35 * mn; });
          if (mn > 1.5 && steady) finishCalibration(m);
        }
      } else {
        if (!cal.flickStart && norm > 4) { cal.flickStart = t; cal.best = d; cal.bestN = norm; }
        else if (cal.flickStart) {
          if (norm > cal.bestN) { cal.best = d; cal.bestN = norm; }
          if (t - cal.flickStart > 200) finishCalibration(cal.best);
        }
      }
    }
  }

  function finishCalibration(vec) {
    R = vec; rn = len(vec); u = [vec[0] / rn, vec[1] / rn, vec[2] / rn];
    cal = null;
    $('calText').textContent = 'Запомнил. Начинаем.';
    setTimeout(startGame, 800);
  }

  // ---------- Игра ----------
  function startGame() {
    phase = 'game';
    show('game');
    deck = buildDeck();
    answers = [];
    G = { i: -1, cardReady: false, awaiting: false, locked: false, cooldownUntil: 0, holdStart: 0, shownAt: 0, base: N.slice(), p: 0, vis: 0, buttons: 0, centerWaits: 0 };
    $('modeLabel').textContent = MODE_NAME[mode];
    try { if (tg && tg.lockOrientation) tg.lockOrientation(); } catch (e) {}
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {}
    nextCard();
  }

  function nextCard() {
    G.i++;
    if (G.i >= deck.length) { endGame(); return; }
    var w = deck[G.i];
    $('he').textContent = w.he;
    $('ru').textContent = w.shown;
    $('count').textContent = (G.i + 1) + ' / ' + deck.length;
    var card = $('card');
    card.classList.remove('fly');
    card.style.transform = '';
    card.style.opacity = '1';
    $('fb').textContent = 'Верна ли пара?';
    $('fb').className = 'fb';
    G.cardReady = true;
    G.awaiting = false;
  }

  function haptic(ok) {
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(ok ? 'success' : 'error'); } catch (e) {}
  }

  function decide(dir, how) {
    if (phase !== 'game' || !G.awaiting) return;
    G.awaiting = false;
    var w = deck[G.i];
    var correct = (dir > 0) === w.ok;
    answers.push({ ok: correct, ms: now() - G.shownAt, how: how });
    if (how === 'button') G.buttons++;
    haptic(correct);
    var fb = $('fb');
    if (correct) { fb.textContent = 'Верно!'; fb.className = 'fb ok'; }
    else { fb.textContent = w.ok ? 'Ошибка: пара была верной (' + w.he + ' = ' + w.ru + ')' : 'Ошибка: на самом деле ' + w.he + ' = ' + w.ru; fb.className = 'fb err'; }
    var card = $('card');
    card.classList.add('fly');
    card.style.transform = 'translateX(' + (dir * $('stage').clientWidth * 1.1) + 'px) rotate(' + (dir * 25) + 'deg)';
    card.style.opacity = '0';
    G.locked = mode === 'tilt';
    G.cooldownUntil = now() + 900;
    G.holdStart = 0;
    setTimeout(nextCard, 900);
  }

  // Готовность карточки к ответу: проверяется и по замерам датчика, и по таймеру (чтобы кнопки работали без датчика).
  function readyCheck(t) {
    if (!G) return;
    if (G.locked && Math.abs(G.p) < 0.25) G.locked = false;
    if (G.cardReady && !G.awaiting) {
      if (!G.locked && t >= G.cooldownUntil) {
        G.awaiting = true; G.cardReady = false; G.shownAt = t; G.holdStart = 0;
        $('gameHint').textContent = '';
      } else if (G.locked) {
        $('gameHint').textContent = 'Верните телефон в исходное положение.';
      }
    }
  }

  function gameFeed(raw, sm, t) {
    if (phase !== 'game' || !G || mode === 'buttons') return;
    var p;
    if (mode === 'tilt') {
      p = dot(sub(sm, N), u) / rn;
    } else {
      for (var i = 0; i < 3; i++) G.base[i] = G.base[i] * 0.98 + raw[i] * 0.02;
      p = dot(sub(raw, G.base), u) / rn;
    }
    G.p = p;
    // Для показа: мёртвая зона (мелкая дрожь руки не двигает карточку) и сильное сглаживание. На решение это не влияет.
    var dz = 0.15;
    var tgt = Math.abs(p) < dz ? 0 : p - (p > 0 ? dz : -dz);
    G.vis += (tgt - G.vis) * (mode === 'tilt' ? 0.08 : 0.35);
    var pc = clamp(G.vis, -1.2, 1.2);
    $('needle').style.left = (50 + pc * 40) + '%';
    if (mode === 'tilt' && G.awaiting) {
      $('card').style.transform = 'translateX(' + (pc * $('stage').clientWidth * 0.22) + 'px) rotate(' + (pc * 6) + 'deg)';
    }
    readyCheck(t);
    if (!G.awaiting) return;

    if (Math.abs(p) >= 0.6) {
      if (mode === 'flick') { decide(p > 0 ? 1 : -1, 'flick'); return; }
      if (!G.holdStart) G.holdStart = t;
      if (t - G.holdStart >= 150) decide(p > 0 ? 1 : -1, 'tilt');
    } else {
      G.holdStart = 0;
    }
  }

  setInterval(function () {
    if (phase !== 'game' || !G) return;
    var t = now();
    if (!SENS.lastT || t - SENS.lastT > 600) G.p = 0;
    readyCheck(t);
  }, 100);

  // ---------- Итог ----------
  function endGame() {
    phase = 'end';
    try { if (tg && tg.unlockOrientation) tg.unlockOrientation(); } catch (e) {}
    var good = answers.filter(function (a) { return a.ok; }).length;
    var avg = answers.reduce(function (s, a) { return s + a.ms; }, 0) / Math.max(1, answers.length);
    sessions.push({
      mode: MODE_NAME[mode], rn: rn, source: SENS.source, good: good, total: answers.length,
      avg: avg, buttons: G.buttons, feel: ''
    });
    $('endStats').textContent = 'Верно ' + good + ' из ' + answers.length + '. Среднее время ответа ' + (avg / 1000).toFixed(1) + ' с.' +
      (G.buttons ? ' Кнопками: ' + G.buttons + '.' : '');
    renderReport();
    show('end');
  }

  function renderReport() {
    var lines = ['Проба «викторина движением», ' + new Date().toISOString().slice(0, 16).replace('T', ' ')];
    sessions.forEach(function (s, i) {
      lines.push((i + 1) + ') ' + s.mode + ' | датчик: ' + s.source + ' | сила калибровки: ' + s.rn.toFixed(1) +
        ' | верно ' + s.good + '/' + s.total + ' | среднее время ' + (s.avg / 1000).toFixed(1) + ' с | кнопками ' + s.buttons +
        ' | ощущение: ' + (s.feel || 'не указано'));
    });
    $('report').value = lines.join('\n');
  }

  // ---------- Привязки ----------
  function dispatch(raw, sm, t) {
    if (phase === 'cal') calFeed(raw, sm, t);
    else if (phase === 'game') gameFeed(raw, sm, t);
  }
  SENS.subs.push(dispatch);

  Array.prototype.forEach.call(document.querySelectorAll('.mode'), function (b) {
    b.onclick = function () { selectMode(b.getAttribute('data-mode')); };
  });
  $('btnStart').onclick = function () { if (mode === 'buttons') selectMode('tilt'); startSensors(); startCalibration(); };
  $('btnButtons').onclick = function () {
    mode = 'buttons'; N = [0, 9.8, 0]; R = [1, 0, 0]; rn = 1; u = [1, 0, 0];
    startGame();
  };
  $('btnCalCancel').onclick = function () { cal = null; phase = 'menu'; show('menu'); };
  $('btnRecal').onclick = function () {
    try { if (tg && tg.unlockOrientation) tg.unlockOrientation(); } catch (e) {}
    G = null; startCalibration();
  };
  $('btnYes').onclick = function () { decide(1, 'button'); };
  $('btnNo').onclick = function () { decide(-1, 'button'); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-feel]'), function (b) {
    b.onclick = function () { if (sessions.length) { sessions[sessions.length - 1].feel = b.getAttribute('data-feel'); renderReport(); } };
  });
  $('btnAgain').onclick = function () { phase = 'menu'; show('menu'); };
  $('btnCopy').onclick = function () {
    var t = $('report'); t.select();
    var done = false;
    try { done = document.execCommand('copy'); } catch (e) {}
    if (!done && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
  };

  selectMode('tilt');
  show('menu');
})();
