(function () {
  const { list, locate } = Vowels;
  const R = 205;
  const $ = (id) => document.getElementById(id);
  const color = (hue, alpha = 1) => `oklch(var(--ringL) var(--ringC) ${hue} / ${alpha})`;
  const px = (p) => [p.x * R, -p.y * R];

  function svg(tag, attrs, parent, text) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }

  // 角度から色相を求める。隣り合う母音の色を混ぜ、中間の音は中間の色にする。
  const outer = list.filter((v) => !v.inner);
  const turn = (d) => ((d % 360) + 360) % 360;
  const angle = (p) => turn((Math.atan2(p.y, p.x) * 180) / Math.PI);
  function hueAt(deg) {
    const pos = turn(deg - 112.5) / 45;
    const i = Math.floor(pos) % 8;
    const a = outer[i].hue;
    let diff = outer[(i + 1) % 8].hue - a;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return turn(a + diff * (pos - Math.floor(pos)));
  }

  function drawRing() {
    for (let d = 0; d < 360; d += 3) {
      const p = [d - 0.3, d + 3.3].map((g) => {
        const r = (g * Math.PI) / 180;
        return `${(Math.cos(r) * R).toFixed(2)} ${(-Math.sin(r) * R).toFixed(2)}`;
      });
      svg('path', { d: `M${p[0]}A${R} ${R} 0 0 0 ${p[1]}`, fill: 'none', 'stroke-width': 20, style: `stroke:${color(hueAt(d + 1.5))}` }, $('band'));
    }
    for (const v of list) {
      const [x, y] = px(v);
      const c = v.inner ? 'var(--soft)' : color(v.hue);
      v.node = svg('circle', { class: 'node', cx: x, cy: y, r: v.inner ? 7 : 15, fill: 'var(--bg)', 'stroke-width': v.inner ? 3 : 6, style: `stroke:${c}` }, $('nodes'));
      const k = v.inner ? 0 : 1.26;
      const [lx, ly] = v.inner ? [x + 34, y - 6] : [x * k, y * k];
      svg('text', { class: 'sym ipa', x: lx, y: ly - 11 }, $('nodes'), v.ipa);
      svg('text', { class: 'word', x: lx, y: ly + 19 }, $('nodes'), v.word);
    }
    svg('text', { class: 'axis', x: 0, y: -165 }, $('nodes'), '口を閉じる');
    svg('text', { class: 'axis', x: 0, y: 172 }, $('nodes'), '口を開く');
    svg('text', { class: 'axis', x: -152, y: 0 }, $('nodes'), '舌が前');
    svg('text', { class: 'axis', x: 148, y: 0 }, $('nodes'), '舌が後ろ');
  }

  function describe(ranked) {
    const [a, b] = ranked;
    if (a.weight >= 0.6 || b.weight < a.weight * 0.45) {
      return { big: a.vowel.ipa, note: `${a.vowel.word} の母音に近い音です。` };
    }
    const side = a.weight - b.weight < 0.12 ? 'ほぼ中間' : `間で、${a.vowel.word} 寄り`;
    return { big: `${a.vowel.ipa} – ${b.vowel.ipa}`, note: `${a.vowel.word} と ${b.vowel.word} の${side}の音です。` };
  }

  const smoother = Formant.createSmoother(9);
  const mark = $('mark');
  let dot = null;
  let trail = [];
  let lastHeard = 0;
  let lastText = 0;

  function show(f, now) {
    const r = locate(f, voice());
    dot = dot ? { x: dot.x + (r.x - dot.x) * 0.3, y: dot.y + (r.y - dot.y) * 0.3 } : { x: r.x, y: r.y };
    const [x, y] = px(dot);
    // 中央に近い音ほど色を薄くする
    const sat = Math.min(1, Math.hypot(dot.x, dot.y) * 1.3);
    const fill = `oklch(var(--ringL) calc(var(--ringC) * ${sat.toFixed(2)}) ${hueAt(angle(dot)).toFixed(0)})`;
    mark.setAttribute('cx', x);
    mark.setAttribute('cy', y);
    mark.style.fill = fill;
    mark.setAttribute('opacity', 1);

    trail.push([x, y, fill]);
    if (trail.length > 40) trail.shift();
    $('trail').replaceChildren();
    trail.forEach(([tx, ty, c], i) => svg('circle', { cx: tx, cy: ty, r: 3 + (i / 40) * 5, opacity: (i / trail.length) * 0.45, style: `fill:${c}` }, $('trail')));

    if (now - lastText < 120) return;
    lastText = now;
    const t = describe(r.ranked);
    $('big').textContent = t.big;
    $('note').textContent = t.note;
    $('hz').textContent = `F1 ${Math.round(f[0])} Hz、F2 ${Math.round(f[1])} Hz`;
    $('bars').replaceChildren(...r.ranked.slice(0, 3).map(({ vowel, weight }) => {
      const li = document.createElement('li');
      const s = document.createElement('span');
      s.className = 'ipa';
      s.textContent = vowel.ipa;
      const w = document.createElement('span');
      const bar = document.createElement('i');
      bar.style.width = `${weight * 100}%`;
      bar.style.background = vowel.inner ? 'var(--soft)' : color(vowel.hue);
      w.append(bar);
      const n = document.createElement('b');
      n.textContent = `${Math.round(weight * 100)}%`;
      li.append(s, w, n);
      return li;
    }));
  }

  function quiet(now) {
    if (now - lastHeard < 250) return;
    smoother.reset();
    dot = null;
    trail = [];
    $('trail').replaceChildren();
    mark.setAttribute('opacity', lastHeard ? 0.35 : 0);
  }

  const voice = () => document.querySelector('[name=voice]:checked').value;
  let mic = null;

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      $('note').textContent = 'このページではマイクを使えません。https:// のURLか、パソコンのChromeで開いてください。';
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    ctx.resume();
    $('go').disabled = true;
    try {
      // 通話用の音声補正は母音の特徴を変えてしまうので切る
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const node = ctx.createAnalyser();
      node.fftSize = 4096;
      ctx.createMediaStreamSource(stream).connect(node);
      mic = { ctx, stream, node, buf: new Float32Array(4096), raf: 0 };
      stream.getAudioTracks()[0].onended = stop;
      lastHeard = 0;
      $('go').textContent = 'マイクを停止';
      $('note').textContent = '母音を1秒ほど伸ばしてください。';
      loop();
    } catch (e) {
      ctx.close();
      $('note').textContent = e.name === 'NotAllowedError'
        ? 'マイクが許可されていません。ブラウザの設定でこのページのマイクを許可してから、もう一度開始してください。'
        : e.name === 'NotFoundError'
          ? 'マイクが見つかりません。接続を確認してください。'
          : `マイクを開始できません（${e.name}）。ほかのアプリがマイクを使っていないか確認してください。`;
    }
    $('go').disabled = false;
  }

  function stop() {
    if (!mic) return;
    cancelAnimationFrame(mic.raf);
    mic.stream.getTracks().forEach((t) => t.stop());
    mic.ctx.close();
    mic = null;
    lastHeard = lastHeard && 1;
    quiet(performance.now());
    $('go').textContent = 'マイクを開始';
  }

  function loop() {
    mic.raf = requestAnimationFrame(loop);
    const now = performance.now();
    mic.node.getFloatTimeDomainData(mic.buf);
    const r = Formant.analyze(mic.buf, mic.ctx.sampleRate, voice());
    if (!r) return quiet(now);
    lastHeard = now;
    const f = smoother.push(r.f);
    if (smoother.ready) show(f, now);
  }

  drawRing();
  $('go').addEventListener('click', () => (mic ? stop() : start()));
  document.addEventListener('visibilitychange', () => document.hidden && stop());
  document.querySelectorAll('[name=voice]').forEach((el) => {
    try {
      if (localStorage.getItem('voice') === el.value) el.checked = true;
    } catch {}
    el.addEventListener('change', () => {
      smoother.reset();
      try {
        localStorage.setItem('voice', el.value);
      } catch {}
    });
  });
})();
