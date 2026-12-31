(() => {
  const turn = (layer, bone, a, delay = 0) => ({ layer, bone, a, delay });
  const lift = (layer, bone, dy, delay = 0, dx = 0) => ({ layer, bone, dx, dy, delay });
  const expand = (layer, bone, sx, delay = 0, sy = sx) => ({ layer, bone, sx, sy, delay });
  const ripple = (layer, bone, ax, ay, delay = 0) => ({ layer, bone, ax, ay, delay });
  const arc = u => Math.sin(Math.PI * u) ** 2;
  const swing = u => Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * u);
  const flutter = u => Math.sin(Math.PI * u) * Math.sin(4 * Math.PI * u);
  const beat = u => Math.sin(2 * Math.PI * u) ** 2 * (1 - .5 * u);
  const action = (name, duration, curve, ...tracks) => ({ name, duration, curve, tracks });
  const sequence = (n, make) => Array.from({ length: n }, (_, i) => make(i));

  const profiles = {
    'T-00': action('白犬雀跃', 1.25, flutter, turn('dog', 1, -.12), turn('dog', 2, -.09, .09), turn('fig', 4, .07, .22)),
    'T-01': action('无限升腾', 1.9, arc, lift('inf', 1, -12), expand('inf', 0, .065, .12), turn('fig', 3, -.018)),
    'T-02': action('面纱拂月', 3.2, swing, ripple('fig', 0, 4, 2), turn('fig', 1, .035, .16)),
    'T-03': action('麦浪起伏', 2.4, swing, ...sequence(3, i => ripple('wheat' + i, 0, 6, 2, i * .12)), turn('treeR', 0, .019, .3)),
    'T-04': action('颔首沉思', 2.6, arc, turn('fig', 1, -.03), ripple('fig', 0, 2, 3, .18)),
    'T-05': action('举手赐福', 2.25, arc, turn('pope', 0, -.048), turn('accL', 0, .03, .25), turn('accR', 0, -.03, .32)),
    'T-06': action('双翼相拥', 2.8, swing, turn('wingL', 0, -.03), turn('wingR', 0, .03), ripple('hair', 0, 4, 3, .18)),
    'T-07': action('双兽回望', 2.2, arc, turn('sphB', 0, .035), turn('sphW', 0, -.035, .25), expand('driver', 0, .007)),
    'T-08': action('驯狮低首', 2, swing, turn('lion', 2, -.042), turn('fig', 1, .03, .1), turn('lion', 0, .085, .2)),
    'T-09': action('提灯探路', 2.9, swing, turn('lan', 0, .095), turn('fig', 1, -.034, .18)),
    'T-10': action('轮盘回旋', 3.1, arc, turn('wheel', 0, .35), lift('top', 1, -7, .12)),
    'T-11': action('天平复衡', 2.35, swing, turn('scale', 1, .06), turn('scale', 0, -.09, .16)),
    'T-12': action('悬身轻摆', 3.8, swing, turn('body', 1, .012), ripple('leafL', 0, 4, 2, .14)),
    'T-13': action('黑旗过境', 2.1, swing, ripple('flag', 0, 5, 3), turn('horse', 0, .028, .22)),
    'T-14': action('双杯流转', 2.7, arc, ripple('stream', 0, 2, 2), turn('wingL', 0, -.02, .08), turn('wingR', 0, .02, .08)),
    'T-15': action('火炬腾焰', 1.55, beat, expand('torch', 1, .025, 0, .075), ripple('torch', 0, 5, 3, .12)),
    'T-16': action('塔冠震落', 1.3, flutter, turn('crown', 0, -.072), ...sequence(3, i => ripple('fw' + (i + 1), 0, 4, 4, .1 + i * .08))),
    'T-17': action('七星次第闪耀', 2.55, arc, expand('big', 0, .048), ...sequence(7, i => expand('s' + (i + 1), 0, .095, .09 + i * .09))),
    'T-18': action('双声望月', 3, arc, turn('dog', 0, .06), turn('wolf', 0, -.055, .23), expand('moon', 0, .023, .34)),
    'T-19': action('向日而舞', 2, swing, ...sequence(4, i => turn('flowers', i, .06, i * .1)), ripple('flag', 0, 5, 3, .2)),
    'T-20': action('号角回响', 2.6, arc, turn('wingL', 0, -.025), turn('wingR', 0, .025), ...sequence(3, i => turn('risen', i, .055, .14 + i * .1))),
    'T-21': action('花环旋舞', 3, swing, turn('dancer', 2, .024), lift('dancer', 3, -9, .12), ripple('dancer', 1, 4, 3, .25)),

    'W-0A': action('新芽舒展', 1.8, arc, lift('hand', 1, -6), lift('leaves', 2, -6), ripple('leaves', 0, 4, 3, .18)),
    'W-02': action('临风远眺', 2.9, swing, turn('fig', 0, -.042), ripple('hem', 0, 4, 2, .17)),
    'W-03': action('披风迎海', 2.45, arc, ripple('fig', 0, 6, 3), turn('fig', 1, .028, .16)),
    'W-04': action('花彩欢庆', 1.95, swing, ripple('garland', 0, 4, 4), turn('ribbon', 0, .065, .1), turn('people', 0, -.055, .17), turn('people', 1, .055, .23)),
    'W-05': action('杖影交错', 1.45, flutter, turn('s1', 0, .022), turn('s2', 0, -.023, .1), turn('s3', 0, .021, .24)),
    'W-06': action('桂冠凯旋', 2.25, swing, turn('wreath', 1, .045), turn('horse', 0, .034, .2)),
    'W-07': action('高地应战', 1.65, beat, turn('arm', 0, -.035), ...sequence(6, i => lift('p' + (i + 1), 0, -6, .05 * i))),
    'W-08': action('疾风掠空', 1.6, arc, ...sequence(7, i => lift('w' + (i + 1), 1, 4, i * .085, 10))),
    'W-09': action('警觉侧首', 1.85, swing, turn('guard', 0, .044), expand('guard', 2, .004, .12, .009)),
    'W-10': action('负重前行', 2.15, beat, lift('man', 2, 6), turn('man', 1, .009, .08)),
    'W-J1': action('嫩叶传信', 1.9, swing, ripple('staff', 0, 6, 3), turn('fig', 1, .036, .2)),
    'W-J2': action('骏马扬鬃', 1.65, arc, turn('main', 6, .009), ripple('main', 2, 5, 4, .12), ripple('main', 0, 4, 3, .22)),
    'W-QU': action('黑猫探首', 1.8, swing, turn('cat', 0, -.085), turn('flower', 0, .036, .23)),
    'W-KI': action('蜥尾轻摆', 1.5, flutter, turn('lizard', 0, .14), turn('lizard', 1, -.06, .12)),

    'C-0A': action('白鸽振翅', 1.85, flutter, turn('dove', 0, .075), turn('dove', 1, -.075), lift('dove', 2, 7, .1)),
    'C-02': action('相向致意', 2.45, arc, turn('woman', 0, .04), turn('man', 0, -.04, .14), turn('lion', 0, .05, .23), turn('lion', 1, -.05, .23)),
    'C-03': action('举杯共舞', 2.05, swing, turn('arms', 0, .04), turn('arms', 1, -.04, .12), turn('arms', 2, -.045, .24)),
    'C-04': action('云中献杯', 2.65, arc, lift('hand', 1, -7, 0, 6), turn('man', 0, -.032, .28)),
    'C-05': action('黑袍临水', 3.6, swing, ripple('fig', 0, 4, 2), expand('fig', 1, .004, .2, .008)),
    'C-06': action('花杯相赠', 2.5, arc, turn('boy', 0, .034), turn('girl', 0, -.034, .22), ...sequence(6, i => turn('fl' + i, 0, .055, i * .07))),
    'C-07': action('七象浮现', 3.3, arc, ...['head', 'veil', 'snake', 'castle', 'jewel', 'laurel', 'dragon'].map((l, i) => lift(l, 0, -11, i * .09))),
    'C-08': action('月下辞行', 2.9, swing, lift('fig', 0, -5, 0, 4), turn('fig', 1, .014, .08), expand('moon', 0, .018, .22)),
    'C-09': action('满愿颔首', 2.15, beat, turn('man', 0, .032), expand('man', 1, .006, .15, .009)),
    'C-10': action('彩虹下嬉戏', 1.8, beat, lift('kids', 0, -8), lift('kids', 1, -7, .18), turn('armL', 0, -.03), turn('armR', 0, .03)),
    'C-J1': action('杯鱼跃动', 1.35, arc, lift('fish', 0, -12), turn('fish', 1, .14, .12), turn('head', 2, -.03, .2)),
    'C-J2': action('缓辔点头', 2.4, arc, turn('rider', 2, .034), turn('rider', 1, .07, .17)),
    'C-QU': action('垂首观杯', 3.15, arc, turn('queen', 0, -.035), expand('queen', 1, .004, .2, .007)),
    'C-KI': action('随潮静坐', 3.45, swing, turn('king', 0, .032), expand('king', 1, .004, .15, .009)),

    'S-0A': action('冠叶乘风', 2.1, swing, lift('sword', 1, -6), ripple('leafL', 0, 5, 2, .12), ripple('leafR', 0, 4, 3, .21)),
    'S-02': action('静海深息', 3.8, arc, expand('figure', 0, .005, 0, .009)),
    'S-03': action('雨中心跳', 1.12, beat, expand('heart', 0, .032)),
    'S-04': action('长眠吐息', 4.1, arc, expand('statue', 0, 0, 0, .016)),
    'S-05': action('回望远影', 2.35, swing, turn('man', 0, -.044), expand('far1', 0, .005, .21, .01)),
    'S-06': action('渡舟摇曳', 3.2, swing, turn('boat', 0, .035), turn('boat', 1, -.009, .12), lift('boat', 2, -6, .2)),
    'S-07': action('疾步回眸', 1.8, arc, turn('fig', 0, .046), lift('fig', 2, -6, .2)),
    'S-08': action('轻探前路', 2.85, swing, turn('woman', 0, -.032), expand('woman', 2, .005, .17, .007)),
    'S-09': action('梦中惊颤', 1.45, flutter, lift('fig', 1, -4), turn('fig', 0, .026, .12)),
    'S-10': action('天际破晓', 4.2, arc),
    'S-J1': action('风起群鸟', 2.05, swing, ripple('fig', 0, 5, 3), lift('birds', 0, -7, .24, 6)),
    'S-J2': action('逆风驰骋', 1.4, beat, lift('rider', 3, -6), ripple('rider', 0, 6, 4, .16), ripple('trees', 0, 5, 2, .25)),
    'S-QU': action('举手唤风', 2.55, arc, turn('hand', 0, -.054), lift('bird', 0, -9, .23, -5)),
    'S-KI': action('林间听风', 2.75, swing, ripple('trees', 0, 4, 3), ripple('trees', 1, 5, 2, .12), turn('king', 0, .032, .21)),

    'P-0A': action('掌中托金', 2.5, arc, lift('hand', 1, -8), ripple('garden', 0, 4, 2, .22)),
    'P-02': action('双币轮舞', 2.2, swing, lift('coinL', 0, -10), lift('figure', 1, -10), lift('coinR', 0, 10), lift('figure', 2, 10)),
    'P-03': action('匠人示意', 1.95, beat, turn('arm', 0, .045), lift('monks', 1, 4, .21)),
    'P-04': action('拥币入怀', 2.2, arc, expand('fig', 0, -.009, 0, -.005), turn('fig', 1, -.026, .13)),
    'P-05': action('踏雪相伴', 2.35, beat, lift('man', 0, -6), lift('woman', 0, -5, .2)),
    'P-06': action('施予与平衡', 2.25, swing, turn('hand', 0, .046), turn('scale', 0, -.046, .21)),
    'P-07': action('俯看新绿', 3.15, arc, turn('man', 0, -.034), ripple('vine', 0, 5, 3, .22)),
    'P-08': action('匠心锤炼', 1.35, beat, turn('man', 0, -.045)),
    'P-09': action('猎鹰点头', 1.7, beat, turn('hawk', 0, -.095), turn('lady', 0, .028, .2)),
    'P-10': action('双犬迎归', 1.75, flutter, turn('dogs', 0, .13), turn('dogs', 1, -.13, .1), turn('dogs', 2, .05, .18)),
    'P-J1': action('星币浮光', 2.4, arc, expand('coin', 0, .055), turn('coin', 1, .12), turn('fig', 2, .026, .19)),
    'P-J2': action('驻马俯首', 2.85, arc, turn('fig', 1, .04), turn('fig', 0, -.06, .1), turn('fig', 3, .024, .2)),
    'P-QU': action('玫瑰轻拂', 3.25, swing, ripple('roses', 0, 5, 3), turn('queen', 0, -.03, .24)),
    'P-KI': action('葡藤垂落', 3.05, arc, turn('vine', 1, .028), ripple('vine', 0, 4, 3, .12), turn('king', 0, -.03, .26)),
  };

  const controls = {
    strength: ['待机幅度', .25, 1.5],
    accent: ['专属动作', 0, 1.5],
    speed: ['播放速度', .5, 1.75],
    follow: ['指针跟随', 0, 1.35],
    light: ['光影特效', 0, 1],
  };
  const key = stem => 'tarot.motion.v1.' + stem;
  function normalize(raw) {
    const result = { mode: ['on', 'off'].includes(raw?.mode) ? raw.mode : 'auto' };
    for (const [k, [, min, max]] of Object.entries(controls)) {
      const v = raw?.[k];
      result[k] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 1;
    }
    return result;
  }
  function read(stem) {
    try { return normalize(JSON.parse(localStorage.getItem(key(stem)))); }
    catch { return normalize(); }
  }
  function save(stem, value) {
    try {
      if (value) localStorage.setItem(key(stem), JSON.stringify(normalize(value)));
      else localStorage.removeItem(key(stem));
      return true;
    } catch { return false; }
  }

  /* Lucide icons (ISC), Copyright (c) 2026 Lucide Icons and Contributors.
   * Permission to use, copy, modify, and/or distribute this software for any
   * purpose with or without fee is hereby granted, provided that the above
   * copyright notice and this permission notice appear in all copies.
   * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
   * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
   * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
   * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
   * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
   * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
   * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
   */
  const icon = path => `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const play = icon('M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z');
  const sliders = icon('M10 5H3 M12 19H3 M14 3v4 M16 17v4 M21 12h-9 M21 19h-5 M21 5h-7 M8 10v4 M8 12H3');
  const reset = icon('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5');

  function bind(host, inst, sync) {
    if (!inst.profile || inst.signal.aborted) return;
    const { name, tracks } = inst.profile;
    host.className = 'motion';
    host.innerHTML = `
      <div class="motion-bar">
        <button type="button" class="motion-play" title="预览本牌动作">${play}${name}</button>
        <button type="button" class="motion-toggle" aria-expanded="false">${sliders}调节动效</button>
      </div>
      <div class="motion-panel" hidden>
        <div class="motion-mode" role="group" aria-label="本牌播放模式">
          <button type="button" data-mode="auto">随系统</button>
          <button type="button" data-mode="on">动态</button>
          <button type="button" data-mode="off">静态</button>
        </div>
        ${Object.entries(controls).map(([k, [title, min, max]]) => `
          <label><span>${title}</span><input type="range" name="${k}" min="${min}" max="${max}" step="0.05"><output></output></label>`).join('')}
        <div class="motion-bar">
          <span class="motion-status" role="status">仅限本牌</span>
          <button type="button" class="motion-reset" title="恢复本牌默认动效">${reset}恢复默认</button>
        </div>
      </div>`;
    const toggle = host.querySelector('.motion-toggle'), panel = host.querySelector('.motion-panel');
    const preview = host.querySelector('.motion-play'), status = host.querySelector('.motion-status');
    const modes = host.querySelectorAll('[data-mode]'), inputs = host.querySelectorAll('input');
    function render() {
      const { still, motion } = inst;
      for (const button of modes) button.setAttribute('aria-pressed', button.dataset.mode === motion.mode);
      for (const input of inputs) {
        const k = input.name, v = motion[k];
        input.value = v;
        input.disabled = still;
        const text = k === 'speed' ? v.toFixed(2) + '×' : Math.round(v * 100) + '%';
        input.nextElementSibling.value = text;
        input.setAttribute('aria-valuetext', text);
      }
      preview.disabled = still || !motion.accent || (!tracks.length && !motion.light);
      preview.title = still ? '当前为静态' : preview.disabled ? '动作强度或光影为零' : '预览本牌动作';
      toggle.lastChild.textContent = still ? '静态 · 调节' : '调节动效';
    }
    function update(patch) {
      inst.setMotion(patch || normalize());
      sync?.(inst.motion);
      const saved = save(inst.stem, patch ? inst.motion : null);
      status.textContent = saved ? (patch ? '本牌已保存' : '已恢复默认') : '仅本次生效，未能保存';
      status.classList.toggle('unsaved', !saved);
    }
    toggle.onclick = () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', !panel.hidden);
    };
    preview.onclick = inst.play;
    for (const button of modes) button.onclick = () => update({ mode: button.dataset.mode });
    for (const input of inputs) {
      input.oninput = () => update({ [input.name]: input.valueAsNumber });
      if (input.name === 'accent') input.onchange = inst.play;
    }
    host.querySelector('.motion-reset').onclick = () => update(null);
    inst.onMotionChange = render;
    render();
  }

  window.CardMotion = { profiles, normalize, key, read, save, bind };
})();
