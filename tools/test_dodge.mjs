// diver 閃避測試（真實按鍵移動）：
// diver 從 (0,8,140) 直線衝向玩家初始位置 (0,8,0)。
// 玩家用方向鍵往 x 側移，應能閃開 diver（diver 直線飛不跟）。
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies){e.mesh.visible=false; e.mesh.parent&&e.mesh.parent.remove(e.mesh);} G.enemies.length=0; G.bullets.length=0; G.px=0; G.py=8; G.pz=0; window.__player.pos.set(0,8,0); return 1; })()`);
  // 生成 diver 在玩家正前方
  await api.eval(`(function(){ const e=window.__spawnEnemy('diver',{x:0,y:8}); window.__G._div=e; return e?e.pos.z:'none'; })()`);
  // 持續往螢幕右（世界 -x）移動閃避
  await api.key('keyDown', 'ArrowRight', 'ArrowRight', 39);
  let outcome = 'NOT_DONE';
  let hit = false;
  for (let i = 0; i < 120; i++) {
    const s = await api.eval(`(function(){ const G=window.__G; const e=G._div;
      if(!e || !G.enemies.includes(e)) return JSON.stringify({gone:true, lives:G.lives, state:G.state});
      return JSON.stringify({x:+e.pos.x.toFixed(1), z:+e.pos.z.toFixed(1), px:+G.px.toFixed(1), lives:G.lives, state:G.state}); })()`);
    const o = JSON.parse(s);
    if (i % 20 === 0) console.log('f' + i, s);
    if (o.state === 'gameover') { outcome = 'GAMEOVER'; break; }
    if (o.lives < 3) { outcome = 'HIT lives=' + o.lives; hit = true; break; }
    if (o.gone) { outcome = 'GONE(閃過)'; break; }
    await api.sleep(15);
  }
  await api.key('keyUp', 'ArrowRight', 'ArrowRight', 39);
  console.log('DODGE', outcome, hit ? '（被撞到）' : '（沒被撞到）');
}