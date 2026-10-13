// 驗證 M9.11：門推進+clamp、島嶼回收兩側、空白鍵 e.repeat 不切換
export async function run(api) {
  // ---- 1. L5 門推進速度 + clamp ----
  api.eval(`(function(){ window.__G.state = 'playing'; window.__G.level = 5; window.__G.enemies.length = 0; window.__spawnEnemy('boss'); return 1; })()`);
  await api.sleep(400);
  const z0 = await api.eval(`window.__G.enemies.find(e=>e.type==='boss').pos.z`);
  await api.sleep(3000);
  const z1 = await api.eval(`window.__G.enemies.find(e=>e.type==='boss').pos.z`);
  console.log('GATE z0=', z0, 'z1=', z1, 'delta=', (z0 - z1).toFixed(2), '(3s=180f, 期望 ~9 = 0.05*180)');

  // clamp：門放 z=13，跑 5s 應停在 12
  await api.eval(`window.__G.enemies.find(e=>e.type==='boss').pos.z = 13`);
  await api.sleep(5000);
  const z2 = await api.eval(`window.__G.enemies.find(e=>e.type==='boss').pos.z`);
  console.log('GATE clamp z=', z2, '(期望 ≈12，不再下降)');

  // ---- 2. 島嶼回收兩側 ----
  await api.eval(`window.__islands.forEach(i=>{ i.position.z = -70; })`);
  await api.sleep(300);
  const xs = await api.eval(`window.__islands.map(i=>i.position.x)`);
  const minAbs = Math.min(...xs.map(x => Math.abs(x)));
  console.log('ISLANDS xs=', xs.map(x => x.toFixed(1)).join(','), 'minAbsX=', minAbs.toFixed(1), '(期望全 ≥28)');

  // ---- 3. 空白鍵 e.repeat 不切換 ----
  api.eval(`window.__G.state = 'playing'; window.__G.paused = false; window.__G.fireHeld = false;`);
  const rep = await api.eval(`
    (function(){
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true }));
      return window.__G.fireHeld;
    })()
  `);
  console.log('REPEAT fireHeld=', rep, '(期望 false)');
  const norm = await api.eval(`
    (function(){
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: false, bubbles: true }));
      return window.__G.fireHeld;
    })()
  `);
  console.log('NORMAL fireHeld=', norm, '(期望 true)');
}