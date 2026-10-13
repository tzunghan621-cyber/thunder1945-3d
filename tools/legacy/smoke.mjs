// 整理後冒煙測試：載入無錯 + 玩家移動 + 發射 + boss 生成
export async function run(api) {
  const ev = (e) => api.eval(e);
  await api.sleep(800); // 等載入
  const hasG = await ev(`!!window.__G`);
  console.log('window.__G 存在:', hasG);

  // 進 playing
  await ev(`window.__G.state='playing';`);
  await api.sleep(300);

  // 玩家移動（按右鍵 0.5s）
  const x0 = await ev(`window.__G.px`);
  await ev(`window.__G.keys['ArrowRight']=true;`);
  await api.sleep(500);
  await ev(`window.__G.keys['ArrowRight']=false;`);
  const x1 = await ev(`window.__G.px`);
  console.log('玩家移動: x', x0.toFixed(2), '→', x1.toFixed(2), '(期望增加)');

  // 發射
  const bCount = await ev(`(function(){ window.__fire(); return window.__G.bullets.length; })()`);
  console.log('發射後子彈數:', bCount, '(期望 ≥1)');

  // boss 生成
  await ev(`(function(){ window.__G.enemies.length=0; window.__G.level=1; window.__spawnEnemy('boss'); return 1; })()`);
  await api.sleep(200);
  const boss = await ev(`(function(){ const b=window.__G.enemies.find(e=>e.type==='boss'); return b ? {hp:b.hp, maxHp:b.maxHp, radius:b.radius} : null; })()`);
  console.log('boss 生成:', JSON.stringify(boss), '(期望 hp=maxHp=50, radius=5)');

  // 跑 60 幀確認無崩潰
  await api.sleep(1000);
  const alive = await ev(`window.__G.state`);
  console.log('跑 1s 後 state:', alive, '(期望 playing)');
}