// ============================================================
//  perf-breakdown.mjs — 逐項關閉場景元件，量每項的幀時間/draw call 成本。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/perf-breakdown.mjs
//  環境變數 LEVEL=1..6（預設 4）。
// ============================================================
export async function run(api) {
  const L = +(process.env.LEVEL || 4);
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  await ev(`__G.state='playing'; __G.lives=999; __G.debugNoWaves=true; __resetWaves(${L}); __setEnvLevel(${L});
    __G.enemies.slice().forEach(e=>__killEnemy(e)); __G.paused=true;
    let calls = 0; window.__calls = () => { const c = calls; calls = 0; return c; };
    for (const C of [WebGLRenderingContext, window.WebGL2RenderingContext].filter(Boolean))
      for (const m of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const f = C.prototype[m]; if (!f || f.__wrapped) continue;
        C.prototype[m] = function (...a) { calls++; return f.apply(this, a); }; C.prototype[m].__wrapped = true; }
    window.__measure = async (ms) => { const fr = []; let last = performance.now(); const t0 = last; let cs = 0, n = 0; __calls();
      await new Promise(res => { function t(now){ fr.push(now-last); last=now; cs += __calls(); n++; if (now-t0<ms) requestAnimationFrame(t); else res(); } requestAnimationFrame(t); });
      fr.shift(); const avg = fr.reduce((a,b)=>a+b,0)/fr.length; return { ms: +avg.toFixed(1), calls: Math.round(cs/n) }; };
    return 1;`);
  await api.sleep(800);
  const steps = [
    ['全部', ''],
    ['關天空穹頂', `__scene.children.filter(o=>o.isMesh&&o.material.side===1&&o.geometry.type==='SphereGeometry').forEach(o=>o.visible=false);`],
    ['再關地面', `__scene.children.filter(o=>o.isMesh&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===640).forEach(o=>o.visible=false);`],
    ['再關雲', `__scene.children.filter(o=>o.isPoints&&o.material.uniforms&&o.material.uniforms.uCol).forEach(o=>o.visible=false);`],
    ['再關場景道具', `__scene.children.filter(o=>o.isGroup&&o.children.length&&o.children.every(c=>c.isMesh&&!c.userData.shared)&&Math.abs(o.position.x)>20).forEach(o=>o.visible=false);`],
  ];
  const rows = [];
  for (const [name, js] of steps) {
    const r = await ev(`${js} return await __measure(2500);`);
    rows.push({ step: name, ...r });
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  console.table(rows);
}
