// 在 /app/ 中加载后执行 await checkMotion({ render: true })，省略参数则只检查配置。
window.checkMotion = async ({ render = false } = {}) => {
  const deck = await (await fetch('../data/deck.json')).json();
  const load = src => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(src));
    document.head.appendChild(s);
  });
  if (!window.CardMotion) await load('../engine/card-motion.js');
  const { profiles, normalize } = CardMotion;
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  async function checkPixels(stem, profile) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;top:0;left:0;width:300px;height:500px;pointer-events:none';
    document.body.appendChild(host);
    const inst = Live2DCard.mount(host, {
      stem, img: `../assets/cards/${stem}.jpg`, baked: `../assets/baked/${stem}`, maxDpr: 1,
      motion: { ...normalize(), mode: 'on', follow: 0 },
    });
    try {
      await inst.ready;
      check(inst.source === 'baked', `${stem} 未加载烘焙资源`);
      const gl = host.querySelector('.l2d-gl').getContext('webgl');
      const fx = host.querySelector('.l2d-fx').getContext('2d');
      const pixels = () => {
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        if (!profile.tracks.length) return fx.getImageData(0, 0, w, h).data;
        const rgba = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return rgba;
      };
      // 两次绘制使用同一时间戳，剔除待机、弹簧和指针造成的像素差。
      inst.play();
      const steps = Math.ceil(profile.duration * 4);
      const now = profile.duration * 370;
      for (let k = 0; k <= steps; k++) inst._frame(now * k / steps);
      const active = pixels();
      inst.setMotion({ accent: 0 });
      inst._frame(now);
      const idle = pixels();
      check(gl.getError() === gl.NO_ERROR && active.some((v, i) => Math.abs(v - idle[i]) > 3), `${stem} 专属动作未改变画面`);
    } finally {
      inst.destroy();
      host.remove();
    }
  }
  const names = new Set();
  let total = 0;
  check(deck.length === 78 && Object.keys(profiles).length === deck.length, '动效总数');
  for (const { stem } of deck) {
    if (!Live2DCard.rigs[stem]) await load(`../engine/rigs/${stem}.js`);
    const cfg = Live2DCard.rig(stem);
    const meta = await (await fetch(`../assets/baked/${stem}/meta.json`)).json();
    check(meta.hash === Live2DCard.rigHash(cfg), `${stem} 烘焙哈希`);
    const p = profiles[stem.slice(5)];
    check(p?.name && !names.has(p.name) && p.duration > 0, `${stem} 动作缺失或重复`);
    names.add(p.name);
    check(p.tracks.length || cfg.glows.some(g => g.a({ t: 1, amp: 1, pulse: 1 }) > g.a({ t: 1, amp: 1, pulse: 0 })), `${stem} 无动作`);
    check(Math.abs(p.curve(0)) + Math.abs(p.curve(1)) < 1e-8, `${stem} 非零起止`);
    const used = new Set();
    for (const t of p.tracks) {
      const id = `${stem} ${t.layer}:${t.bone}`;
      const b = cfg.layers.find(l => l.name === t.layer)?.bones?.[t.bone];
      check(!used.has(id) && b && t.delay >= 0 && t.delay < 1, id);
      used.add(id);
      const values = b.rot ? [t.a] : b.scale ? [t.sx, t.sy] : b.move ? [t.dx, t.dy] : [t.ax, t.ay];
      check(values.every(Number.isFinite) && values.some(Boolean), id);
      total++;
    }
    if (render) await checkPixels(stem, p);
  }
  const bad = normalize({ mode: 'bad', speed: -1, accent: Infinity, light: 10, follow: 0, strength: null });
  check(bad.mode === 'auto' && bad.speed === .5 && bad.accent === 1 && bad.light === 1 && bad.follow === 0 && bad.strength === 1, '偏好边界');
  return { cards: names.size, tracks: total };
};
