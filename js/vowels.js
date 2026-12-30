// アメリカ英語の母音の基準値（F1, F2, F3 / Hz）。
// Peterson & Barney (1952) の76人分の実測値を、話者グループごとに平均したもの。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Vowels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // x, y はリング上の位置（中心が0、半径1、yは上が正）。
  // 上ほど口が閉じ、下ほど開く。左ほど舌が前、右ほど後ろ。
  const at = (deg) => {
    const r = (deg * Math.PI) / 180;
    return { x: Math.cos(r), y: Math.sin(r) };
  };
  const list = [
    { ipa: 'i', word: 'beat', ...at(112.5), hue: 262, low: [267, 2294, 2937], high: [310, 2783, 3312], child: [360, 3178, 3763] },
    { ipa: 'ɪ', word: 'bit', ...at(157.5), hue: 217, low: [392, 1993, 2569], high: [441, 2474, 3063], child: [534, 2744, 3604] },
    { ipa: 'ɛ', word: 'bet', ...at(202.5), hue: 172, low: [526, 1854, 2481], high: [608, 2334, 2999], child: [700, 2616, 3564] },
    { ipa: 'æ', word: 'bat', ...at(247.5), hue: 127, low: [664, 1727, 2420], high: [863, 2049, 2832], child: [1017, 2334, 3366] },
    { ipa: 'ɑ', word: 'hot', ...at(292.5), hue: 82, low: [718, 1091, 2442], high: [864, 1229, 2783], child: [1030, 1383, 3188] },
    { ipa: 'ɔ', word: 'bought', ...at(337.5), hue: 45, low: [568, 836, 2403], high: [587, 915, 2736], child: [694, 1064, 3263] },
    { ipa: 'ʊ', word: 'book', ...at(22.5), hue: 12, low: [437, 1023, 2245], high: [469, 1162, 2685], child: [560, 1402, 3332] },
    { ipa: 'u', word: 'boot', ...at(67.5), hue: 322, low: [307, 876, 2239], high: [378, 961, 2666], child: [432, 1193, 3250] },
    { ipa: 'ʌ', word: 'but', x: 0.2, y: -0.42, inner: true, low: [631, 1192, 2377], high: [758, 1409, 2768], child: [855, 1592, 3328] },
    { ipa: 'ɝ', word: 'bird', x: 0, y: 0.14, inner: true, low: [489, 1360, 1709], high: [503, 1641, 1977], child: [569, 1806, 2194] },
  ];

  // 同じ母音でも人によってばらつく幅（対数Hzの標準偏差の目安）。
  const SPREAD = [0.12, 0.1, 0.16];

  // 測った共鳴周波数が各母音にどれだけ近いかを、合計1の重みで返す。
  // 位置は重みの平均なので、2つの母音の中間の音は2点の間に来る。
  function locate(f, voice) {
    const d = list.map((v) => {
      let s = 0;
      for (let k = 0; k < 3; k++) {
        if (!f[k]) continue;
        const z = Math.log(f[k] / v[voice][k]) / SPREAD[k];
        s += z * z;
      }
      return Math.sqrt(s);
    });
    // 近い3つの母音だけで混ぜる。4番目との差を使うので、候補が入れ替わっても位置は飛ばない。
    const fourth = [...d].sort((a, b) => a - b)[3];
    const raw = d.map((x) => (Math.max(0, fourth - x) / (x + 0.05)) ** 2);
    const sum = raw.reduce((a, b) => a + b, 0);
    const weights = raw.map((w) => w / sum);
    let x = 0;
    let y = 0;
    weights.forEach((w, i) => {
      x += w * list[i].x;
      y += w * list[i].y;
    });
    const ranked = list
      .map((v, i) => ({ vowel: v, weight: weights[i] }))
      .sort((a, b) => b.weight - a.weight);
    return { x, y, ranked, distance: Math.min(...d) };
  }

  return { list, locate };
});
