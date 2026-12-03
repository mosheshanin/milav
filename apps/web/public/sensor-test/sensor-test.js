(function () {
  'use strict';
  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    try {
      tg.ready(); tg.expand();
      if (tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(function () { window.location.href = '/'; }); }
    } catch (e) {}
  }

  var results = {}; // key -> {label, status, note}
  var order = [];
  var containers = {};
  var ICON = { ok: '✅', fail: '❌', na: '➖', pending: '⏳' };

  function $(id) { return document.getElementById(id); }

  function setRes(container, key, label, status, note) {
    if (!results[key]) order.push(key);
    results[key] = { label: label, status: status, note: note || '' };
    containers[key] = container;
    renderRow(key);
  }

  function renderRow(key) {
    var r = results[key];
    var box = $(containers[key]);
    var el = box.querySelector('[data-key="' + key + '"]');
    if (!el) {
      el = document.createElement('div');
      el.className = 'row';
      el.setAttribute('data-key', key);
      el.innerHTML = '<span class="icon"></span><span class="name"></span>';
      box.appendChild(el);
    }
    el.querySelector('.icon').textContent = ICON[r.status] || '';
    var name = el.querySelector('.name');
    name.textContent = r.label;
    if (r.note) {
      var n = document.createElement('span');
      n.className = 'note';
      n.textContent = r.note;
      name.appendChild(n);
    }
  }

  function tgAtLeast(v) {
    try { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; }
  }

  // ---------- 1. Окружение ----------
  function envInfo() {
    var inTg = !!(tg && tg.initData !== undefined && tg.platform && tg.platform !== 'unknown');
    setRes('env', 'env.tg', 'Запущено как мини-приложение Telegram', inTg ? 'ok' : 'fail',
      inTg ? ('платформа: ' + tg.platform + ', версия Telegram API: ' + tg.version)
           : 'Страница открыта не как мини-приложение (возможно, просто в браузере). Тест Telegram-датчиков будет неполным.');
    var feats = [
      ['Датчики движения Telegram (нужен API 8.0)', '8.0'],
      ['Вибрация Telegram (API 6.1)', '6.1'],
      ['Сканер QR (API 6.4)', '6.4'],
      ['Поделиться в сторис (API 7.8)', '7.8'],
      ['Полный экран и блокировка поворота (API 8.0)', '8.0'],
      ['Геолокация Telegram (API 8.0)', '8.0']
    ];
    feats.forEach(function (f, i) {
      var ok = tgAtLeast(f[1]);
      setRes('env', 'env.v' + i, f[0], tg ? (ok ? 'ok' : 'fail') : 'na', tg ? '' : 'нет Telegram');
    });
    setRes('env', 'env.ua', 'Система', 'na', navigator.userAgent);
    setRes('env', 'env.screen', 'Экран', 'na',
      window.screen.width + '×' + window.screen.height + ', окно ' + window.innerWidth + '×' + window.innerHeight +
      ', плотность ' + (window.devicePixelRatio || 1));
  }

  // ---------- 2. Движение ----------
  var motion = null;

  function fmt(v) { return (v == null || isNaN(v)) ? '—' : (Math.round(v * 100) / 100).toFixed(2); }

  // Распознаватель встряхивания. Не зависит от единиц (м/с² или g) и от того, есть ли в данных сила тяжести:
  // порог считается от базовой линии (медленного среднего длины вектора).
  function makeDetector() { return { base: null, peak: 0, maxMag: 0, shakes: 0, lastT: 0, n: 0 }; }
  function feedShake(d, x, y, z) {
    var m = Math.sqrt(x * x + y * y + z * z);
    d.n++;
    if (d.base === null) d.base = m;
    d.base = d.base * 0.95 + m * 0.05;
    var dev = Math.abs(m - d.base);
    if (m > d.maxMag) d.maxMag = m;
    if (dev > d.peak) d.peak = dev;
    var thr = 0.45 * Math.max(d.base, 1);
    var now = Date.now();
    if (d.n > 20 && dev > thr && now - d.lastT > 300) { d.lastT = now; d.shakes++; }
  }

  function feedHeading(list, h) {
    if (h == null || isNaN(h)) return;
    list.push(((h % 360) + 360) % 360);
    if (list.length > 600) list.shift();
  }
  // Наименьшая дуга (в градусах), которая покрывает все замеренные направления.
  function spread(list) {
    if (list.length < 5) return 0;
    var a = list.slice().sort(function (p, q) { return p - q; });
    var maxGap = 0;
    for (var i = 0; i < a.length; i++) {
      var next = i === a.length - 1 ? a[0] + 360 : a[i + 1];
      if (next - a[i] > maxGap) maxGap = next - a[i];
    }
    return 360 - maxGap;
  }

  function newMotion() {
    return {
      on: true, startT: Date.now(), timer: 0, listeners: [],
      cnt: { tgAcc: 0, tgGyro: 0, tgOri: 0, brAcc: 0, brOri: 0, brHead: 0 },
      last: { tgAcc: null, tgGyro: null, tgOri: null, brAcc: null, brOri: null },
      det: { tg: makeDetector(), br: makeDetector() },
      heads: { tg: [], br: [] }, tgAbs: null, brAccuracy: null
    };
  }

  function updateLive() {
    var m = motion;
    if (!m || !m.on) return;
    var dt = (Date.now() - m.startT) / 1000;
    function hz(n) { return dt > 0 ? Math.round(n / dt) : 0; }
    var s = '';
    s += 'Акселерометр Telegram: ' + (m.last.tgAcc ? m.last.tgAcc.map(fmt).join(' ') : '—') + '  (' + hz(m.cnt.tgAcc) + ' Гц)\n';
    s += '  основа ' + fmt(m.det.tg.base) + ', пик отклонения ' + fmt(m.det.tg.peak) + ', встряхиваний ' + m.det.tg.shakes + '\n';
    s += 'Гироскоп Telegram:     ' + (m.last.tgGyro ? m.last.tgGyro.map(fmt).join(' ') : '—') + '  (' + hz(m.cnt.tgGyro) + ' Гц)\n';
    s += 'Ориентация Telegram:   ' + (m.last.tgOri ? m.last.tgOri.map(fmt).join(' ') : '—') + '  (' + hz(m.cnt.tgOri) + ' Гц, absolute=' + m.tgAbs + ')\n';
    s += 'Акселерометр браузера: ' + (m.last.brAcc ? m.last.brAcc.map(fmt).join(' ') : '—') + '  (' + hz(m.cnt.brAcc) + ' Гц)\n';
    s += '  основа ' + fmt(m.det.br.base) + ', пик отклонения ' + fmt(m.det.br.peak) + ', встряхиваний ' + m.det.br.shakes + '\n';
    s += 'Компас браузера: ' + (m.heads.br.length ? Math.round(m.heads.br[m.heads.br.length - 1]) + '°' : '—') + ', охвачено ' + Math.round(spread(m.heads.br)) + '°\n';
    s += 'Компас Telegram: ' + (m.heads.tg.length ? Math.round(m.heads.tg[m.heads.tg.length - 1]) + '°' : '—') + ', охвачено ' + Math.round(spread(m.heads.tg)) + '°';
    $('motionLive').textContent = s;

    var h = m.heads.br.length ? m.heads.br[m.heads.br.length - 1] : (m.heads.tg.length ? m.heads.tg[m.heads.tg.length - 1] : null);
    if (h != null) { $('heading').textContent = Math.round(h) + '°'; $('arrow').style.transform = 'rotate(' + (-h) + 'deg)'; }

    if (m.cnt.tgAcc > 10) setRes('motionRes', 'motion.tgacc', 'Акселерометр Telegram', 'ok', hz(m.cnt.tgAcc) + ' замеров в секунду');
    if (m.cnt.tgGyro > 10) setRes('motionRes', 'motion.tggyro', 'Гироскоп Telegram', 'ok', hz(m.cnt.tgGyro) + ' замеров в секунду');
    if (m.cnt.tgOri > 10) setRes('motionRes', 'motion.tgori', 'Ориентация Telegram', 'ok', hz(m.cnt.tgOri) + ' замеров в секунду, absolute=' + m.tgAbs);
    if (m.cnt.brAcc > 10) setRes('motionRes', 'motion.bacc', 'Акселерометр браузера', 'ok', hz(m.cnt.brAcc) + ' замеров в секунду');
    if (m.det.tg.shakes >= 3) setRes('motionRes', 'motion.shake.tg', 'Встряхивание через Telegram: распознано', 'ok', 'пик ' + fmt(m.det.tg.peak) + ', основа ' + fmt(m.det.tg.base));
    if (m.det.br.shakes >= 3) setRes('motionRes', 'motion.shake.br', 'Встряхивание через браузер: распознано', 'ok', 'пик ' + fmt(m.det.br.peak) + ', основа ' + fmt(m.det.br.base));
    if (spread(m.heads.br) > 60) setRes('motionRes', 'motion.compass.br', 'Компас браузера (webkitCompassHeading)', 'ok', 'охват ' + Math.round(spread(m.heads.br)) + '°');
    if (spread(m.heads.tg) > 60) setRes('motionRes', 'motion.compass.tg', 'Компас Telegram (ориентация)', 'ok', 'охват ' + Math.round(spread(m.heads.tg)) + '°, absolute=' + m.tgAbs);
  }

  // Что не подтвердилось, записывается в отчёт с цифрами: по ним видно, ошибка ли это теста.
  function finalizeMotion() {
    var m = motion;
    if (!m) return;
    function miss(key, label, note) { if (!results[key]) setRes('motionRes', key, label, 'fail', note); }
    miss('motion.shake.tg', 'Встряхивание через Telegram', m.cnt.tgAcc ? 'не набралось 3 встряхиваний: пик ' + fmt(m.det.tg.peak) + ', основа ' + fmt(m.det.tg.base) + ', макс. длина ' + fmt(m.det.tg.maxMag) + ', замеров ' + m.cnt.tgAcc : 'нет данных акселерометра Telegram');
    miss('motion.shake.br', 'Встряхивание через браузер', m.cnt.brAcc ? 'не набралось 3 встряхиваний: пик ' + fmt(m.det.br.peak) + ', основа ' + fmt(m.det.br.base) + ', макс. длина ' + fmt(m.det.br.maxMag) + ', замеров ' + m.cnt.brAcc : 'нет данных акселерометра браузера');
    miss('motion.compass.br', 'Компас браузера (webkitCompassHeading)', m.cnt.brHead ? 'охват только ' + Math.round(spread(m.heads.br)) + '°, замеров ' + m.cnt.brHead : 'направление не приходило (замеров ориентации: ' + m.cnt.brOri + ')');
    miss('motion.compass.tg', 'Компас Telegram (ориентация)', m.cnt.tgOri ? 'охват только ' + Math.round(spread(m.heads.tg)) + '°, absolute=' + m.tgAbs + ', замеров ' + m.cnt.tgOri : 'ориентация Telegram не приходила');
  }

  function startTgSensor(name, failKey, label) {
    var obj = tg && tg[name];
    if (!obj || !tgAtLeast('8.0')) {
      setRes('motionRes', failKey, label, tg ? 'fail' : 'na', tg ? 'Нет в этой версии Telegram' : 'нет Telegram');
      return;
    }
    try {
      var params = { refresh_rate: 20 };
      if (name === 'DeviceOrientation') params.need_absolute = true;
      obj.start(params, function (started) {
        if (!started) setRes('motionRes', failKey, label, 'fail', 'Telegram не смог запустить датчик');
      });
    } catch (e) {
      setRes('motionRes', failKey, label, 'fail', 'Ошибка: ' + e.message);
    }
  }

  function onTgEvent(ev, fn) {
    if (!tg || !tg.onEvent) return;
    tg.onEvent(ev, fn);
    motion.listeners.push([ev, fn]);
  }

  function startBrowser(m) {
    var dm = function (e) {
      var a = e.accelerationIncludingGravity;
      if (a && a.x != null) { m.cnt.brAcc++; m.last.brAcc = [a.x, a.y, a.z]; feedShake(m.det.br, a.x, a.y, a.z); }
    };
    var dor = function (e) {
      m.cnt.brOri++;
      m.last.brOri = [e.alpha, e.beta, e.gamma];
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
        m.cnt.brHead++; m.brAccuracy = e.webkitCompassAccuracy; feedHeading(m.heads.br, e.webkitCompassHeading);
      } else if (e.absolute && e.alpha != null) {
        m.cnt.brHead++; feedHeading(m.heads.br, 360 - e.alpha);
      }
    };
    window.addEventListener('devicemotion', dm);
    window.addEventListener('deviceorientation', dor);
    window.addEventListener('deviceorientationabsolute', dor);
    m.listeners.push(['w', 'devicemotion', dm], ['w', 'deviceorientation', dor], ['w', 'deviceorientationabsolute', dor]);
  }

  function startMotion() {
    stopMotion();
    // старые строки раздела убираем, чтобы в отчёте не было вчерашнего
    order = order.filter(function (k) { if (containers[k] === 'motionRes') { delete results[k]; return false; } return true; });
    $('motionRes').innerHTML = '';
    motion = newMotion();
    var m = motion;

    onTgEvent('accelerometerChanged', function () {
      var a = tg.Accelerometer; m.cnt.tgAcc++; m.last.tgAcc = [a.x, a.y, a.z]; feedShake(m.det.tg, a.x, a.y, a.z);
    });
    onTgEvent('gyroscopeChanged', function () {
      var g = tg.Gyroscope; m.cnt.tgGyro++; m.last.tgGyro = [g.x, g.y, g.z];
    });
    onTgEvent('deviceOrientationChanged', function () {
      var o = tg.DeviceOrientation; m.cnt.tgOri++; m.last.tgOri = [o.alpha, o.beta, o.gamma]; m.tgAbs = o.absolute;
      if (o.alpha != null) feedHeading(m.heads.tg, 360 - o.alpha * 180 / Math.PI);
    });
    ['accelerometerFailed', 'gyroscopeFailed', 'deviceOrientationFailed'].forEach(function (ev) {
      onTgEvent(ev, function (e) { setRes('motionRes', 'motion.fail.' + ev, 'Telegram: ' + ev, 'fail', JSON.stringify(e || {})); });
    });
    startTgSensor('Accelerometer', 'motion.tgacc', 'Акселерометр Telegram');
    startTgSensor('Gyroscope', 'motion.tggyro', 'Гироскоп Telegram');
    startTgSensor('DeviceOrientation', 'motion.tgori', 'Ориентация Telegram');

    // Браузер: запросы разрешений вызываем сразу, в том же нажатии (иначе iPhone откажет).
    var needPerm = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
    if (needPerm) {
      var wrap = function (p) { return p.then(function (r) { return r; }, function (e) { return 'ошибка: ' + e.message; }); };
      var p1 = wrap(DeviceMotionEvent.requestPermission());
      var p2 = (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function')
        ? wrap(DeviceOrientationEvent.requestPermission()) : Promise.resolve('не нужно');
      Promise.all([p1, p2]).then(function (rs) {
        var ok = rs[0] === 'granted';
        setRes('motionRes', 'motion.perm', 'Разрешение на датчики браузера (iPhone)', ok ? 'ok' : 'fail', 'движение: ' + rs[0] + ', ориентация: ' + rs[1]);
        if (ok && motion === m) startBrowser(m);
      });
    } else {
      startBrowser(m);
    }
    m.timer = setInterval(updateLive, 250);
  }

  function stopMotion() {
    var m = motion;
    if (!m) return;
    m.on = false;
    if (m.timer) clearInterval(m.timer);
    m.listeners.forEach(function (l) {
      if (l[0] === 'w') window.removeEventListener(l[1], l[2]);
      else if (tg && tg.offEvent) tg.offEvent(l[0], l[1]);
    });
    m.listeners = [];
    if (tg) {
      ['Accelerometer', 'Gyroscope', 'DeviceOrientation'].forEach(function (n) {
        try { if (tg[n] && tg[n].isStarted) tg[n].stop(); } catch (e) {}
      });
    }
  }

  // ---------- 3. Вибрация ----------
  var pendingHaptic = null, pendingSeries = null;
  var HNAMES = {
    'impact-light': 'Лёгкий удар', 'impact-medium': 'Средний удар', 'impact-heavy': 'Сильный удар',
    'impact-rigid': 'Жёсткий удар', 'impact-soft': 'Мягкий удар', selection: 'Тик',
    ok: 'Сигнал «успех»', err: 'Сигнал «ошибка»', vib: 'Вибро браузера'
  };

  function series(n, gap) {
    var h = tg && tg.HapticFeedback;
    if (!h) { setRes('hapticRes', 'haptic.series' + n, 'Серия из ' + n + ' ударов', 'fail', 'Нет Telegram HapticFeedback'); return; }
    pendingSeries = { n: n, gap: gap };
    $('hapticAsk').hidden = true;
    $('hapticCount').hidden = true;
    for (var i = 0; i < n; i++) {
      (function (k) { setTimeout(function () { try { h.impactOccurred('light'); } catch (e) {} }, k * gap); })(i);
    }
    setTimeout(function () { $('hapticCount').hidden = false; }, n * gap + 300);
  }

  function seriesAnswer(c) {
    if (!pendingSeries) return;
    var p = pendingSeries;
    setRes('hapticRes', 'haptic.series' + p.n, 'Серия из ' + p.n + ' лёгких ударов, интервал ' + p.gap + ' мс', c === p.n ? 'ok' : 'fail', 'почувствовал ' + c + ' из ' + p.n);
    pendingSeries = null;
    $('hapticCount').hidden = true;
  }

  function haptic(kind) {
    var h = tg && tg.HapticFeedback;
    if (kind === 'series4') return series(4, 250);
    if (kind === 'series6') return series(6, 120);
    $('hapticCount').hidden = true;
    pendingHaptic = kind;
    try {
      if (kind.indexOf('impact-') === 0) h.impactOccurred(kind.slice(7));
      else if (kind === 'selection') h.selectionChanged();
      else if (kind === 'ok') h.notificationOccurred('success');
      else if (kind === 'err') h.notificationOccurred('error');
      else if (kind === 'vib') {
        if (!navigator.vibrate) { setRes('hapticRes', 'haptic.vib', 'Вибро браузера (navigator.vibrate)', 'fail', 'Нет в этом браузере (на iPhone так и бывает)'); pendingHaptic = null; return; }
        navigator.vibrate([60, 40, 60]);
      }
    } catch (e) {
      setRes('hapticRes', 'haptic.' + kind, 'Вибрация: ' + HNAMES[kind], 'fail', 'Ошибка: ' + e.message);
      pendingHaptic = null;
      return;
    }
    $('hapticAsk').hidden = false;
  }

  function hapticAnswer(yes) {
    if (!pendingHaptic) return;
    setRes('hapticRes', 'haptic.' + pendingHaptic, 'Вибрация: ' + HNAMES[pendingHaptic], yes ? 'ok' : 'fail', yes ? '' : 'не почувствовал');
    pendingHaptic = null;
    $('hapticAsk').hidden = true;
  }

  // ---------- 4. Микрофон ----------
  var mic = { stream: null, ctx: null, raf: 0, max: 0, low: 0 };
  function startMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRes('micRes', 'mic.api', 'Микрофон', 'fail', 'getUserMedia недоступен'); return;
    }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      mic.stream = stream;
      setRes('micRes', 'mic.perm', 'Доступ к микрофону получен', 'ok', '');
      var AC = window.AudioContext || window.webkitAudioContext;
      mic.ctx = new AC();
      if (mic.ctx.resume) mic.ctx.resume();
      var src = mic.ctx.createMediaStreamSource(stream);
      var an = mic.ctx.createAnalyser(); an.fftSize = 2048;
      src.connect(an);
      var buf = new Float32Array(an.fftSize);
      var freq = new Uint8Array(an.frequencyBinCount);
      mic.max = 0; mic.low = 0;
      var t0 = Date.now(), breathHits = 0, voiceHits = 0;
      function tick() {
        an.getFloatTimeDomainData(buf);
        var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        var rms = Math.sqrt(sum / buf.length);
        an.getByteFrequencyData(freq);
        // шум дыхания: много энергии в верхних частотах, мало в низких
        var low = 0, high = 0, nb = freq.length;
        for (var k = 2; k < nb * 0.12; k++) low += freq[k];
        for (var j = Math.floor(nb * 0.25); j < nb * 0.7; j++) high += freq[j];
        low /= (nb * 0.12); high /= (nb * 0.45);
        if (rms > mic.max) mic.max = rms;
        var lvl = Math.min(1, rms * 8);
        $('micBar').style.width = Math.round(lvl * 100) + '%';
        if (rms > 0.05) { if (low > high * 1.4) voiceHits++; else if (high > low * 0.9) breathHits++; }
        $('micLive').textContent = 'Громкость (макс.): ' + fmt(mic.max) + '\nГолос: ' + voiceHits + ' кадров, шум выдоха: ' + breathHits + ' кадров\nЧастота дискретизации: ' + mic.ctx.sampleRate + ' Гц';
        if (mic.max > 0.05) setRes('micRes', 'mic.level', 'Микрофон слышит звук', 'ok', 'пик ' + fmt(mic.max));
        if (voiceHits > 15 && breathHits > 15) setRes('micRes', 'mic.breath', 'Голос и выдох различаются (идея «запотевшее стекло»)', 'ok', 'голос ' + voiceHits + ', выдох ' + breathHits);
        mic.raf = requestAnimationFrame(tick);
      }
      tick();
      setTimeout(function () {
        if (mic.max <= 0.05) setRes('micRes', 'mic.level', 'Микрофон слышит звук', 'fail', 'Тишина за 10 секунд. Говорили ли вы?');
      }, 10000);
    }).catch(function (e) {
      setRes('micRes', 'mic.perm', 'Доступ к микрофону', 'fail', e.name + ': ' + e.message);
    });
  }

  // ---------- 5. Камера ----------
  var cam = { stream: null };
  function stopCam() {
    if (cam.stream) cam.stream.getTracks().forEach(function (t) { t.stop(); });
    cam.stream = null;
    $('video').srcObject = null;
  }
  function startCam(facing) {
    stopCam();
    var label = facing === 'user' ? 'Фронтальная камера' : 'Задняя камера';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRes('camRes', 'cam.' + facing, label, 'fail', 'getUserMedia недоступен'); return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 } }, audio: false }).then(function (stream) {
      cam.stream = stream;
      var v = $('video'); v.srcObject = stream; v.play().catch(function () {});
      var tr = stream.getVideoTracks()[0];
      var s = tr.getSettings ? tr.getSettings() : {};
      var caps = tr.getCapabilities ? tr.getCapabilities() : {};
      var note = (s.width || '?') + '×' + (s.height || '?') + ', ' + Math.round(s.frameRate || 0) + ' кадров/с';
      if (facing !== 'user') note += '; фонарик: ' + (caps.torch ? 'есть' : 'нет доступа') + '; зум: ' + (caps.zoom ? 'есть' : 'нет');
      setRes('camRes', 'cam.' + facing, label + ' работает', 'ok', note);
      $('camLive').textContent = JSON.stringify(s);
    }).catch(function (e) {
      setRes('camRes', 'cam.' + facing, label, 'fail', e.name + ': ' + e.message);
    });
  }

  // ---------- 6. Геолокация ----------
  function geo() {
    var done = false;
    function show(src, c) {
      $('geoLive').textContent = src + ': точность ' + (c.accuracy != null ? Math.round(c.accuracy) + ' м' : '—') +
        (c.speed != null ? ', скорость ' + c.speed : '') + '\n(координаты на странице не показываются)';
    }
    var tgLM = tg && tg.LocationManager;
    if (tgLM && tgAtLeast('8.0')) {
      try {
        tgLM.init(function () {
          if (!tgLM.isLocationAvailable) {
            setRes('geoRes', 'geo.tg', 'Геолокация Telegram', 'fail', 'Недоступна на этом устройстве');
            return;
          }
          tgLM.getLocation(function (loc) {
            if (loc) { setRes('geoRes', 'geo.tg', 'Геолокация Telegram', 'ok', 'точность ' + (loc.horizontal_accuracy != null ? Math.round(loc.horizontal_accuracy) + ' м' : '—')); show('Telegram', { accuracy: loc.horizontal_accuracy, speed: loc.speed }); }
            else setRes('geoRes', 'geo.tg', 'Геолокация Telegram', 'fail', 'Отказано или не определилось');
          });
        });
      } catch (e) { setRes('geoRes', 'geo.tg', 'Геолокация Telegram', 'fail', e.message); }
    } else {
      setRes('geoRes', 'geo.tg', 'Геолокация Telegram', tg ? 'fail' : 'na', tg ? 'Нужна версия API 8.0' : 'нет Telegram');
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (p) {
        setRes('geoRes', 'geo.brw', 'Геолокация браузера', 'ok', 'точность ' + Math.round(p.coords.accuracy) + ' м');
        show('Браузер', p.coords);
      }, function (e) {
        setRes('geoRes', 'geo.brw', 'Геолокация браузера', 'fail', e.message);
      }, { enableHighAccuracy: true, timeout: 12000 });
    } else {
      setRes('geoRes', 'geo.brw', 'Геолокация браузера', 'fail', 'Нет navigator.geolocation');
    }
  }

  // ---------- 7. Возможности ----------
  function caps() {
    var c = document.createElement('canvas');
    function yn(key, label, ok, note) { setRes('capsRes', key, label, ok ? 'ok' : 'fail', note || ''); }
    yn('cap.webgl2', 'WebGL 2 (3D-графика)', !!(c.getContext && c.getContext('webgl2')));
    yn('cap.wasm', 'WebAssembly (отслеживание рук и лица на телефоне)', typeof WebAssembly === 'object');
    yn('cap.recorder', 'Запись звука (MediaRecorder)', typeof MediaRecorder !== 'undefined');
    var AC = window.AudioContext || window.webkitAudioContext;
    var panner = false;
    try { var ctx = new AC(); panner = !!(ctx.createPanner); ctx.close && ctx.close(); } catch (e) {}
    yn('cap.panner', 'Объёмный звук (PannerNode, идея «Слова вокруг»)', panner);
    yn('cap.wake', 'Не гасить экран (Wake Lock)', !!(navigator.wakeLock));
    yn('cap.speech', 'Речь устройства (speechSynthesis)', 'speechSynthesis' in window);
    yn('cap.offscreen', 'OffscreenCanvas', typeof OffscreenCanvas !== 'undefined');
    yn('cap.share', 'Telegram: поделиться в сторис (функция есть)', !!(tg && tg.shareToStory));
    yn('cap.fs', 'Telegram: полный экран и блокировка поворота', !!(tg && tg.requestFullscreen && tg.lockOrientation));
    yn('cap.home', 'Telegram: ярлык на экран «Домой»', !!(tg && tg.addToHomeScreen));
  }

  function qr() {
    if (!tg || !tg.showScanQrPopup) { setRes('capsRes', 'cap.qr', 'Сканер QR Telegram', tg ? 'fail' : 'na', tg ? 'нет в этой версии' : 'нет Telegram'); return; }
    try {
      tg.showScanQrPopup({ text: 'Наведите на любой QR-код' }, function (data) {
        setRes('capsRes', 'cap.qr', 'Сканер QR Telegram прочитал код', 'ok', 'длина текста ' + String(data).length + ' символов');
        return true;
      });
    } catch (e) { setRes('capsRes', 'cap.qr', 'Сканер QR Telegram', 'fail', e.message); }
  }

  // ---------- 8. Отчёт ----------
  function report() {
    finalizeMotion();
    var lines = ['Тест датчиков Milav v2, ' + new Date().toISOString().slice(0, 16).replace('T', ' ')];
    var sections = { env: 'Окружение', motionRes: 'Движение', hapticRes: 'Вибрация', micRes: 'Микрофон', camRes: 'Камера', geoRes: 'Геолокация', capsRes: 'Возможности' };
    Object.keys(sections).forEach(function (sec) {
      var keys = order.filter(function (k) { return containers[k] === sec; });
      lines.push('', '== ' + sections[sec] + ' ==');
      if (!keys.length) lines.push('(не проверялось)');
      keys.forEach(function (k) {
        var r = results[k];
        var mark = r.status === 'ok' ? 'ДА' : r.status === 'fail' ? 'НЕТ' : r.status === 'na' ? '-' : '...';
        lines.push(mark + ' | ' + r.label + (r.note ? ' | ' + r.note : ''));
      });
    });
    $('report').value = lines.join('\n');
  }

  // ---------- Привязка ----------
  function ready() {
    // env контейнер для строк env.*
    envInfo();
    caps();
    $('btnMotion').onclick = startMotion;
    $('btnMotionStop').onclick = function () { stopMotion(); finalizeMotion(); $('motionLive').textContent += '\n(остановлено)'; };
    Array.prototype.forEach.call(document.querySelectorAll('[data-n]'), function (b) {
      b.onclick = function () { seriesAnswer(parseInt(b.getAttribute('data-n'), 10)); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-h]'), function (b) {
      b.onclick = function () { haptic(b.getAttribute('data-h')); };
    });
    $('hYes').onclick = function () { hapticAnswer(true); };
    $('hNo').onclick = function () { hapticAnswer(false); };
    $('btnMic').onclick = startMic;
    $('btnCamBack').onclick = function () { startCam('environment'); };
    $('btnCamFront').onclick = function () { startCam('user'); };
    $('btnCamStop').onclick = stopCam;
    $('btnGeo').onclick = geo;
    $('btnQr').onclick = qr;
    $('btnReport').onclick = report;
    $('btnCopy').onclick = function () {
      var t = $('report');
      if (!t.value) report();
      t.select();
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) {}
      if (!done && navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
    };
    window.addEventListener('error', function (e) {
      setRes('capsRes', 'js.error.' + order.length, 'Ошибка на странице', 'fail', e.message);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
