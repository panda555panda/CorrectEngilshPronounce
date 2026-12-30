const test = require('node:test');
const assert = require('node:assert');
const { analyze, createSmoother } = require('../js/formant.js');
const { list, locate } = require('../js/vowels.js');

// 声帯の音（パルス列）を共鳴器に通して母音を合成する。
function synth(formants, pitch, rate = 48000, sec = 0.5) {
  const n = Math.round(rate * sec);
  let x = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += pitch / rate;
    if (phase >= 1) {
      phase -= 1;
      x[i] = 1;
    }
  }
  // 声帯音源の傾き（-12dB/oct）と口からの放射（+6dB/oct）
  const p = Math.exp((-2 * Math.PI * 100) / rate);
  let s1 = 0;
  let s2 = 0;
  let prev = 0;
  x = x.map((v) => {
    s1 = v + p * s1;
    s2 = s1 + p * s2;
    const y = s2 - prev;
    prev = s2;
    return y;
  });
  const f3 = formants[2];
  [...formants, f3 * 1.35, f3 * 1.75].forEach((f, k) => {
    const r = Math.exp((-Math.PI * [60, 90, 130, 200, 250][k]) / rate);
    const b = 2 * r * Math.cos((2 * Math.PI * f) / rate);
    let y1 = 0;
    let y2 = 0;
    x = x.map((v) => {
      const y = (1 - b + r * r) * v + b * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      return y;
    });
  });
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return Float32Array.from(x, (v) => (v / peak) * 0.4);
}

function measure(signal, rate, voice) {
  const smooth = createSmoother(7);
  let f = null;
  for (let end = Math.round(rate * 0.2); end <= signal.length; end += Math.round(rate / 60)) {
    const r = analyze(signal.subarray(Math.max(0, end - 4096), end), rate, voice);
    if (r) f = smooth.push(r.f);
  }
  return f;
}

for (const [voice, pitch] of [['low', 120], ['high', 210], ['child', 250]]) {
  for (const v of list) {
    test(`${voice}: ${v.ipa} (${v.word}) を正しく判定する`, () => {
      const f = measure(synth(v[voice], pitch), 48000, voice);
      assert.ok(f, '母音として検出されない');
      assert.equal(locate(f, voice).ranked[0].vowel.ipa, v.ipa, `F=${f.map(Math.round)}`);
    });
  }
}

test('ɪ と ɛ の中間の音は、その2つの間に来る', () => {
  const [a, b] = ['ɪ', 'ɛ'].map((s) => list.find((v) => v.ipa === s));
  const mid = a.low.map((x, k) => Math.sqrt(x * b.low[k]));
  const r = locate(mid, 'low');
  assert.deepEqual(r.ranked.slice(0, 2).map((e) => e.vowel.ipa).sort(), ['ɛ', 'ɪ'].sort());
  assert.ok(Math.abs(r.ranked[0].weight - r.ranked[1].weight) < 0.1);
  assert.ok(r.y < a.y && r.y > b.y);
});

test('44.1kHzのマイクでも判定できる', () => {
  const v = list[0];
  assert.equal(locate(measure(synth(v.low, 120, 44100), 44100, 'low'), 'low').ranked[0].vowel.ipa, 'i');
});

test('無音と雑音は母音とみなさない', () => {
  assert.equal(analyze(new Float32Array(4096), 48000, 'low'), null);
  let seed = 1;
  const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
  assert.equal(analyze(noise, 48000, 'low'), null);
});
