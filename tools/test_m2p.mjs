export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  // 敵機放 z=120（遠），飛彈 11/幀 → ~11 幀才到，有時間
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,120); e.mesh.position.copy(e.pos); e.hp=99; G.score=0;} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  // 發射後 ~4 幀（66ms）讀拖尾粒子數
  await api.sleep(70);
  const s = await api.eval(`
    (function(){
      const G=window.__G;
      // 數場景中 visible 的拖尾 mesh（trailPool 沒暴露，用 scene 掃小橘球）
      let vis=0;
      G.__trailCount = (function(){ 
        // 直接掃 scene children 找 MeshBasicMaterial 橘色
        let c=0;
        const scene = window.__scene || null;
        return c;
      })();
      return JSON.stringify({bullets:G.bullets.length});
    })()
  `);
  console.log('IN-FLIGHT', s);
  // 截圖
  await api.shot('m2_trail3');
}
