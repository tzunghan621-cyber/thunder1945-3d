// 驗證 M9.12：飛彈單發 2 + 遠距離衰減
export async function run(api) {
  const ev = (e) => api.eval(e);
  api.eval(`window.__G.state = 'playing'; window.__G.enemies.length = 0;`);

  async function testHit(z) {
    // 清場 + 玩家回中
    await ev(`(function(){ window.__G.enemies.length = 0; window.__G.px=0; window.__G.py=8; window.__G.pz=0; window.__player.pos.set(0,8,0); return 1; })()`);
    // strafe hp=2，放 (0,8,z)
    await ev(`(function(){ window.__spawnEnemy('strafe', {x:0, y:8, z:${z}}); return 1; })()`);
    const hp0 = await ev(`window.__G.enemies.find(e=>e.type==='strafe').hp`);
    // 發一發
    await ev(`(function(){ window.__fire(); return 1; })()`);
    await api.sleep(1200); // 讓飛彈飛到 + 命中
    const hp1 = await ev(`(function(){ const e=window.__G.enemies.find(e=>e.type==='strafe'); return e ? e.hp : 'DEAD'; })()`);
    const dmg = hp1 === 'DEAD' ? hp0 : (hp0 - hp1);
    // 理論值
    const d = z; // 玩家 0 → 敵機 z
    const mult = Math.max(1 - (Math.min(d,140)/140)*0.5, 0.5);
    const expect = 2 * mult;
    console.log(`z=${z}: hp ${hp0}→${hp1} dmg=${typeof dmg==='number'?dmg.toFixed(2):dmg} 理論=${expect.toFixed(2)}`);
  }

  await testHit(20);   // 近距
  await testHit(70);   // 中距
  await testHit(130);  // 遠距
}