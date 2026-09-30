export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  const r = await api.eval(`
    (function(){
      const G=window.__G;
      if(!G.enemies.length) return 'NO ENEMY';
      const e=G.enemies[0];
      e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=5;
      const t = window.__findLock();
      return JSON.stringify({findLock: t?'found':'null', enemyHp:e.hp, bullets:G.bullets.length});
    })()
  `);
  console.log('FINDLOCK', r);
  // 等子彈
  await api.sleep(2000);
  const r2 = await api.eval(`JSON.stringify({score:window.__G.score, enemies:window.__G.enemies.length, locked:window.__G.bullets.filter(b=>b.target).length})`);
  console.log('AFTER', r2);
}
