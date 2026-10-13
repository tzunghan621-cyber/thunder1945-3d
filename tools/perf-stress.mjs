// ============================================================
//  perf-stress.mjs — 壓力場景效能量測（新舊版本對比用）。
//  場景：L4 + 15 架敵機 + 持續補到 ~50 發敵彈 + 每 0.5s 一團爆炸，量 4 秒：
//  每幀 draw call（攔截 WebGL draw*）、平均/最差幀時間（headless SwiftShader = 軟體渲染，
//  趨勢接近低階 GPU）。用法：
//    node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/perf-stress.mjs
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  await ev(`__G.state='playing'; __G.lives=999; return 1;`);
  await api.sleep(1500);
  const r = await ev(`
    // 攔截 draw call（WebGL1/2 都包）
    let calls = 0;
    for (const C of [WebGLRenderingContext, window.WebGL2RenderingContext].filter(Boolean)) {
      for (const m of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const f = C.prototype[m]; if (!f || f.__wrapped) continue;
        C.prototype[m] = function (...a) { calls++; return f.apply(this, a); };
        C.prototype[m].__wrapped = true;
      }
    }
    if (window.__resetWaves) { __resetWaves(4); }
    if (window.__setEnvLevel) __setEnvLevel(4);
    __G.debugNoWaves = true;
    const types = ['strafe','diver','weaver','missile','gunship','drone','sweeper','turret'];
    __G.enemies.slice().forEach(e => __killEnemy(e));
    for (let i = 0; i < 15; i++) { const e = __spawnEnemy(types[i % types.length], { x: (i % 5 - 2) * 8, y: 4 + (i % 3) * 4, z: 60 + i * 6 }); e.hp = 9999; }
    const exp = (await import('./src/particles.js'));
    const eb = (await import('./src/enemyBullets.js'));
    const frames = []; const callsPer = [];
    let last = performance.now(), t0 = last, lastExp = 0;
    await new Promise(res => {
      function tick(now) {
        frames.push(now - last); last = now;
        callsPer.push(calls); calls = 0;
        while (__G.enemyBullets.length < 50) eb.fireSingle((Math.random()-0.5)*30, 4+Math.random()*10, 90, 0, 0, -1, 0.6);
        if (now - lastExp > 500) { lastExp = now; exp.spawnExplosion((Math.random()-0.5)*20, 8, 40, 0xff8844); }
        __G.lives = 999;
        if (now - t0 < 4000) requestAnimationFrame(tick); else res();
      }
      requestAnimationFrame(tick);
    });
    frames.shift(); callsPer.shift();
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const sorted = frames.slice().sort((a, b) => a - b);
    return { frames: frames.length, avgMs: +avg(frames).toFixed(1), p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
             avgCalls: Math.round(avg(callsPer)), maxCalls: Math.max(...callsPer), enemies: __G.enemies.length, bullets: __G.enemyBullets.length };`);
  console.log('PERF', JSON.stringify(r));
}
