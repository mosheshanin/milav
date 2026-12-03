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
  var motion = {
    on: false, tgAccel: null, tgGyro: null, tgOri: null,
    accCount: 0, gyroCount: 0, oriCount: 0, startT: 0,
    brwAcc: 0, brwOri: 0,
    last: { acc: null, gyro: null, ori: null, bacc: null, bori: null },
    avg: 9.8, shakes: 0, lastShakeT: 0,
    headings: [], listeners: []
  };

  function fmt(v) { return (v == null || isNaN(v)) ? '—' : (Math.round(v * 100) / 100).toFixed(2); }

  function onAccelSample(x, y, z, source) {
    var m = Math.sqrt(x * x + y * y + z * z);
    motion.avg = motion.avg * 0.9 + m * 0.1;
    var dev = Math.abs(m - motion.avg);
    var now = Date.now();
    if (dev > 9 && now - motion.lastShakeT > 350) {
      motion.lastShakeT = now;
      motion.shakes++;
      if (motion.shakes >= 3) {
        setRes('motionRes', 'motion.shake', 'Встряхивание распознано (3 раза) через: ' + source, 'ok', 'Идеи со встряхиванием возможны');
      }
    }
  }

  function addHeading(h) {
    if (h == null || isNaN(h)) return;
    motion.headings.push(h);
    $('heading').textContent = Math.round(h) + '°';
    $('arrow').style.transform = 'rotate(' + (-h) + 'deg)';
    if (motion.headings.length > 10) {
      var mn = Math.min.apply(null, motion.headings), mx = Math.max.apply(null, motion.headings);
      if (mx - mn > 90 && mx - mn < 270) {
        setRes('motionRes', 'motion.compass', 'Компас (направление) работает', 'ok', 'Диапазон поворота ' + Math.round(mx - mn) + '°');
      }
    }
  }

  function updateLive() {
    if (!motion.on) return;
    var dt = (Date.now() - motion.startT) / 1000;
    var s = '';
    s += 'Акселерометр Telegram: ' + (motion.last.acc ? motion.last.acc.map(fmt).join(' ') : '—') + '  (' + (dt > 0 ? Math.round(motion.accCount / dt) : 0) + ' Гц)\n';
    s += 'Гироскоп Telegram:     ' + (motion.last.gyro ? motion.last.gyro.map(fmt).join(' ') : '—') + '  (' + (dt > 0 ? Math.round(motion.gyroCount / dt) : 0) + ' Гц)\n';
    s += 'Ориентация Telegram:   ' + (motion.last.ori ? motion.last.ori.map(fmt).join(' ') : '—') + '  (' + (dt > 0 ? Math.round(motion.oriCount / dt) : 0) + ' Гц)\n';
    s += 'Акселерометр браузера: ' + (motion.last.bacc ? motion.last.bacc.map(fmt).join(' ') : '—') + '  (' + (dt > 0 ? Math.round(motion.brwAcc / dt) : 0) + ' Гц)\n';
    s += 'Ориентация браузера:   ' + (motion.last.bori ? motion.last.bori.map(fmt).join(' ') : '—') + '\n';
    s += 'Встряхиваний: ' + motion.shakes;
    $('motionLive').textContent = s;

    if (motion.accCount > 10) setRes('motionRes', 'motion.tgacc', 'Акселерометр Telegram', 'ok', Math.round(motion.accCount / dt) + ' замеров в секунду');
    if (motion.gyroCount > 10) setRes('motionRes', 'motion.tggyro', 'Гироскоп Telegram', 'ok', Math.round(motion.gyroCount / dt) + ' замеров в секунду');
    if (motion.oriCount > 10) setRes('motionRes', 'motion.tgori', 'Ориентация Telegram', 'ok', Math.round(motion.oriCount / dt) + ' замеров в секунду');
    if (motion.brwAcc > 10) setRes('motionRes', 'motion.bacc', 'Акселерометр браузера (запасной путь)', 'ok', Math.round(motion.brwAcc / dt) + ' замеров в секунду');
  }

  function startTgSensor(name, evName, failKey, label) {
    var obj = tg && tg[name];
    if (!obj || !tgAtLeast('8.0')) {
      setRes('motionRes', failKey, label, tg ? 'fail' : 'na', tg ? 'Нет в этой версии Telegram' : 'нет Telegram');
      return;
    }
    try {
      var params = { refresh_rate: 50 };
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

  function startMotion() {
    stopMotion();
    motion.on = true;
    motion.startT = Date.now();
    motion.accCount = motion.gyroCount = motion.oriCount = motion.brwAcc = motion.brwOri = 0;
    motion.shakes = 0; motion.headings = []; motion.avg = 9.8;
    $('motionRes').innerHTML = '';

    // Telegram
    onTgEvent('accelerometerChanged', function () {
      var a = tg.Accelerometer; motion.accCount++;
      motion.last.acc = [a.x, a.y, a.z];
      onAccelSample(a.x, a.y, a.z, 'Telegram');
    });
    onTgEvent('gyroscopeChanged', function () {
      var g = tg.Gyroscope; motion.gyroCount++;
      motion.last.gyro = [g.x, g.y, g.z];
    });
    onTgEvent('deviceOrientationChanged', function () {
      var o = tg.DeviceOrientation; motion.oriCount++;
      motion.last.ori = [o.alpha, o.beta, o.gamma];
      if (o.absolute && o.alpha != null) addHeading((360 - o.alpha * 180 / Math.PI + 360) % 360);
    });
    ['accelerometerFailed', 'gyroscopeFailed', 'deviceOrientationFailed'].forEach(function (ev) {
      onTgEvent(ev, function (e) {
        setRes('motionRes', 'motion.fail.' + ev, 'Telegram: ' + ev, 'fail', JSON.stringify(e || {}));
      });
    });
    startTgSensor('Accelerometer', 'accelerometerChanged', 'motion.tgacc', 'Акселерометр Telegram');
    startTgSensor('Gyroscope', 'gyroscopeChanged', 'motion.tggyro', 'Гироскоп Telegram');
    startTgSensor('DeviceOrientation', 'deviceOrientationChanged', 'motion.tgori', 'Ориентация Telegram');

    // Браузер: запасной путь
    function startBrowser() {
      var dm = function (e) {
        var a = e.accelerationIncludingGravity;
        if (a && a.x != null) {
          motion.brwAcc++;
          motion.last.bacc = [a.x, a.y, a.z];
          if (!motion.accCount) onAccelSample(a.x, a.y, a.z, 'браузер');
        }
      };
      var dor = function (e) {
        motion.brwOri++;
        motion.last.bori = [e.alpha, e.beta, e.gamma];
        if (typeof e.webkitCompassHeading === 'number') addHeading(e.webkitCompassHeading);
        else if (e.absolute && e.alpha != null && !motion.oriCount) addHeading((360 - e.alpha) % 360);
      };
      window.addEventListener('devicemotion', dm);
      window.addEventListener('deviceorientation', dor);
      window.addEventListener('deviceorientationabsolute', dor);
      motion.listeners.push(['w', 'devicemotion', dm], ['w', 'deviceorientation', dor], ['w', 'deviceorientationabsolute', dor]);
    }
    var needPerm = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
    if (needPerm) {
      DeviceMotionEvent.requestPermission().then(function (r) {
        setRes('motionRes', 'motion.perm', 'Разрешение на датчики браузера (iPhone)', r === 'granted' ? 'ok' : 'fail', r);
        if (r === 'granted') {
          if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
            DeviceOrientationEvent.requestPermission().catch(function () {});
          }
          startBrowser();
        }
      }).catch(function (e) {
        setRes('motionRes', 'motion.perm', 'Разрешение на датчики браузера (iPhone)', 'fail', e.message);
      });
    } else {
      startBrowser();
    }
    motion.timer = setInterval(updateLive, 250);
  }

  function stopMotion() {
    motion.on = false;
    if (motion.timer) clearInterval(motion.timer);
    motion.listeners.forEach(function (l) {
      if (l[0] === 'w') window.removeEventListener(l[1], l[2]);
      else if (tg && tg.offEvent) tg.offEvent(l[0], l[1]);
    });
    motion.listeners = [];
    if (tg) {
      ['Accelerometer', 'Gyroscope', 'DeviceOrientation'].forEach(function (n) {
        try { if (tg[n] && tg[n].isStarted) tg[n].stop(); } catch (e) {}
      });
    }
  }

  // ---------- 3. Вибрация ----------
  var pendingHaptic = null;
  function haptic(kind) {
    var h = tg && tg.HapticFeedback;
    pendingHaptic = kind;
    try {
      if (kind === 'impact-light') h.impactOccurred('light');
      else if (kind === 'impact-heavy') h.impactOccurred('heavy');
      else if (kind === 'selection') h.selectionChanged();
      else if (kind === 'ok') h.notificationOccurred('success');
      else if (kind === 'err') h.notificationOccurred('error');
      else if (kind === 'vib') {
        if (!navigator.vibrate) { setRes('hapticRes', 'haptic.vib', 'Вибро браузера (navigator.vibrate)', 'fail', 'Нет в этом браузере (на iPhone так и бывает)'); return; }
        navigator.vibrate([60, 40, 60]);
      }
    } catch (e) {
      setRes('hapticRes', 'haptic.' + kind, 'Вибрация «' + kind + '»', 'fail', 'Ошибка: ' + e.message);
      return;
    }
    $('hapticAsk').hidden = false;
  }

  function hapticAnswer(yes) {
    if (!pendingHaptic) return;
    var names = { 'impact-light': 'Лёгкий удар', 'impact-heavy': 'Сильный удар', selection: 'Тик', ok: 'Сигнал «успех»', err: 'Сигнал «ошибка»', vib: 'Вибро браузера' };
    setRes('hapticRes', 'haptic.' + pendingHaptic, 'Вибрация: ' + names[pendingHaptic], yes ? 'ok' : 'fail', yes ? '' : 'не почувствовал');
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
    var lines = ['Тест датчиков Milav, ' + new Date().toISOString().slice(0, 16).replace('T', ' ')];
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
    $('btnMotionStop').onclick = function () { stopMotion(); $('motionLive').textContent = 'Остановлено'; };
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
