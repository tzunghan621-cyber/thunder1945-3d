// diver 衝鋒競賽：diver 從 z=140 衝來，玩家全力發射（每冷卻一發），
// 用 G._div 引用跟蹤那架 diver（防 wave 生成的其他敵機蓋過）。
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  // 清場
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies){e.mesh.visible=false;} G.enemies.length=0; G.bullets.length=0; return 1; })()`);
  // 生成 diver 在 z=140，存引用
  await api.eval(`(function(){ const e=window.__spawnEnemy('diver', {x:0, y:8}); window.__G._div=e; return e?e.pos.z:'none'; })()`);
  let outcome = '?';
  for (let i = 0; i < 120; i++) {
    const s = await api.eval(`(function(){ const G=window.__G; const e=G._div;
      if(!e || !G.enemies.includes(e)) return JSON.stringify({gone:true});
      return JSON.stringify({z:+e.pos.z.toFixed(1), hp:e.hp, lives:G.lives, state:G.state, bullets:G.bullets.length}); })()`);
    const o = JSON.parse(s);
    if (i % 15 === 0) console.log('f' + i, s);
    if (o.gone) { outcome = 'KILLED at frame~' + i; break; }
    if (o.state === 'gameover') { outcome = 'GAMEOVER (diver 衝到)'; break; }
    if (o.lives < 3) { outcome = 'HIT (diver 撞上, lives=' + o.lives + ')'; break; }
    await api.key('keyDown', ' ', 'Space', 32);
    await api.key('keyUp', ' ', 'Space', 32);
    await api.sleep(15);
  }
  console.log('RACE', outcome);
}