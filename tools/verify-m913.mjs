// 驗證 M9.13：鎖定圓錐 ±45°（±55° 外不鎖）
export async function run(api) {
  const ev = (e) => api.eval(e);
  await ev(`(function(){ window.__G.state='playing'; window.__G.enemies.length=0; window.__G.px=0; window.__G.py=8; window.__G.pz=0; window.__player.pos.set(0,8,0); return 1; })()`);

  // 31° 敵機（應鎖到）：x=30, z=50 → atan(30/50)=31°
  await ev(`(function(){ window.__spawnEnemy('strafe', {x:30, y:8, z:50}); return 1; })()`);
  const lock31 = await ev(`(function(){ const t=window.__findLock(); return t ? 'LOCKED' : 'none'; })()`);
  console.log('31° 敵機:', lock31, '(期望 LOCKED)');

  // 46° 敵機（±45° 外、舊 ±55° 內 → 關鍵區分點）：x=52, z=50 → atan(52/50)=46.2°
  await ev(`(function(){ window.__G.enemies.length=0; window.__spawnEnemy('strafe', {x:52, y:8, z:50}); return 1; })()`);
  const lock46 = await ev(`(function(){ const t=window.__findLock(); return t ? 'LOCKED' : 'none'; })()`);
  console.log('46° 敵機(52,50):', lock46, '(期望 none；舊 ±55° 會 LOCKED)');

  // 51° 敵機：x=58, z=47 → atan(58/47)=51°
  await ev(`(function(){ window.__G.enemies.length=0; window.__spawnEnemy('strafe', {x:58, y:8, z:47}); return 1; })()`);
  const lock51 = await ev(`(function(){ const t=window.__findLock(); return t ? 'LOCKED' : 'none'; })()`);
  console.log('51° 敵機(58,47):', lock51, '(期望 none)');

  // 冷卻驗證：tryFireMissile 設 pShootTimer（PW0 應 24 幀、PW3 應 12 幀）
  const cds = await ev(`(async function(){
    const pl = await import('/src/player.js');
    const out = [];
    for (const pw of [0, 3]) {
      window.__G.powerLevel = pw; window.__G.pShootTimer = 0; window.__G.cooldownBuff = 0;
      pl.tryFireMissile();
      out.push(window.__G.pShootTimer);
    }
    return out;
  })()`);
  console.log('冷卻 PW0/PW3 =', cds, '幀 (期望 [24, 12])');
}