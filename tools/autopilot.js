// ============================================================
//  autopilot.js — 自動駕駛 bot（平衡測試用，?debug=1 下注入頁面）。
//  不是 AI 玩家，是「普通水準」的規則型玩家，用來量化：
//  打一隻 boss 要多久、一關會掉幾命、鎖定齊射平均幾架。
//  用法（頁面 console 或 CDP eval）：
//    const s = document.createElement('script'); s.src = 'tools/autopilot.js'; document.head.appendChild(s);
//    __autopilot.start({ reaction: 8 });   // reaction = 反應延遲（幀），越大越笨
//    __autopilot.stats()                   // 讀統計
//    __autopilot.stop()
//  只操作 G.keys / G.lockHeld / G.rollQueued（跟真人輸入同一條路），不改遊戲狀態。
// ============================================================
(function () {
  const G = window.__G;
  if (!G) { console.error('autopilot: 需要 ?debug=1'); return; }
  let raf = 0, frame = 0, opts = {};
  const st = { salvos: 0, salvoKills: 0, rolls: 0, livesLost: 0, startScore: 0, startTime: 0 };
  let lastLives = G.lives, lockStart = -1;

  function setKey(k, v) { G.keys[k] = v; }

  /** 預測物體到玩家 z 平面時的 x/y 偏差與剩餘幀數。 */
  function predict(p, v) {
    if (v.z >= -0.05) return null;
    const t = (G.pz - p.z) / v.z;
    if (t < 0 || t > 40) return null;
    return { t, d: Math.hypot(p.x + v.x * t - G.px, p.y + v.y * t - G.py), x: p.x + v.x * t, y: p.y + v.y * t };
  }

  function threats() {
    const list = [];
    for (const b of G.enemyBullets) { const r = predict(b.pos, b.vel); if (r && r.d < 2.2) list.push(r); }
    for (const b of G.enemyMissiles) { const r = predict(b.pos, b.vel); if (r && r.d < 2.5) list.push(r); }
    for (const e of G.enemies) {
      if (e.type === 'pod' || e.type === 'boss') continue;
      const dz = e.pos.z - G.pz;
      if (dz > 0 && dz < 25 && Math.hypot(e.pos.x - G.px, e.pos.y - G.py) < e.radius + 2.5) list.push({ t: dz, x: e.pos.x, y: e.pos.y });
    }
    return list;
  }

  function pickTarget() {
    let best = null, bestScore = Infinity;
    for (const e of G.enemies) {
      if (e.pos.z < 8 || e.pos.z > 130) continue;
      if (e.type === 'boss' && e.podsAlive > 0) continue;
      const score = e.pos.z * 0.3 + Math.hypot(e.pos.x - G.px, e.pos.y - G.py) + (e.type === 'pod' ? -20 : 0);
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    if (G.state !== 'playing' || G.paused) return;
    frame++;
    if (G.lives < lastLives) st.livesLost += lastLives - G.lives;
    lastLives = G.lives;
    if (frame % Math.max(1, opts.reaction) !== 0) return; // 反應延遲：每 N 幀才更新一次決策

    // 1) 閃避：有威脅 → 朝遠離方向移動；很近就翻滾
    const th = threats();
    let tx = G.px, ty = G.py, dodging = false;
    if (th.length) {
      const near = th.reduce((a, b) => (a.t < b.t ? a : b));
      const ax = G.px - near.x || (Math.random() - 0.5), ay = G.py - near.y || (Math.random() - 0.5);
      const m = Math.hypot(ax, ay) || 1;
      tx = G.px + ax / m * 6; ty = G.py + ay / m * 6;
      dodging = true;
      if (near.t < 10 && G.rollCd <= 0) { G.rollQueued = true; st.rolls++; }
    } else {
      // 2) 對準：機砲直線 → 把機頭對到目標 x/y
      const t = pickTarget();
      if (t) { tx = t.pos.x; ty = t.pos.y; }
    }
    ty = Math.max(1.5, Math.min(17, ty));
    const dx = tx - G.px, dy = ty - G.py;
    setKey('ArrowLeft', dx > 0.6);   // 螢幕左 = 世界 +x
    setKey('ArrowRight', dx < -0.6);
    setKey('ArrowUp', dy > 0.6);
    setKey('ArrowDown', dy < -0.6);

    // 3) 鎖定：按住 ~0.6s 掃 → 放開齊射（閃避時也照鎖，真人常這樣）
    if (G.lockReload <= 0 && !G.lockHeld && G.enemies.length) { G.lockHeld = true; lockStart = frame; }
    if (G.lockHeld && (frame - lockStart > 36 || G.locks.length >= 8)) {
      if (G.locks.length) st.salvos++;
      G.lockHeld = false;
    }
  }

  window.__autopilot = {
    start(o = {}) {
      opts = { reaction: 6, ...o };
      st.startScore = G.score; st.startTime = G.time; lastLives = G.lives;
      if (!raf) raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf); raf = 0;
      for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) G.keys[k] = false;
      G.lockHeld = false;
    },
    stats() {
      return { ...st, seconds: +((G.time - st.startTime) / 60).toFixed(1), score: G.score - st.startScore };
    },
  };
})();
