// ============================================================
//  shots-levels.mjs — 6 關場景截圖（一般波次 + boss），視覺回歸用。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/shots-levels.mjs
//  環境變數 TAG=xxx 加在檔名後（before/after 比較）。截圖存 cdp.mjs 的 SCRATCH 目錄。
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  const wait = (f) => `{ const t0=__G.time, r0=Date.now(); while (__G.time - t0 < ${f} && Date.now()-r0<25000) await new Promise(r=>setTimeout(r,16)); }`;
  const tag = process.env.TAG ? '-' + process.env.TAG : '';
  await ev(`__G.state='playing'; return 1;`);
  for (let L = 1; L <= 6; L++) {
    await ev(`__restart(true); __resetWaves(${L}); __setEnvLevel(${L}); __G.lives=99; __G.powerLevel=2; __jumpWave(3); ${wait(240)} return 1;`);
    await api.shot(`lvl${L}-wave${tag}`);
    await ev(`__G.enemies.slice().forEach(e=>__killEnemy(e)); __jumpWave(5); ${wait(260)} return 1;`);
    await api.shot(`lvl${L}-boss${tag}`);
  }
  // 渲染統計（draw calls / 三角形）
  console.log('RENDER', JSON.stringify(await ev(`const r=__renderer.info.render; return { calls: r.calls, tris: r.triangles, geos: __renderer.info.memory.geometries, tex: __renderer.info.memory.textures };`)));
}
