// M2 精準驗證：把敵機放玩家正前方，確認子彈命中 + 得分 + 粒子
export async function run(api) {
  // 開始遊戲
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);

  // 清空現有敵機，放一架在玩家正前方 (0,8,40)
  await api.eval(`
    (function(){
      const G = window.__G;
      // 清空
      G.enemies.length = 0;
      // 手動放一架
      const THREE = null; // 不用 THREE，直接構造
      // 用 enemies.js 的 spawnEnemy 不行（位置隨機），直接改現有
      // 先 spawn 再改位置
    })()
  `);

  // 用 spawnEnemy 生成再改位置到正前方
  const placed = await api.eval(`
    (function(){
      const G = window.__G;
      // 調用模組內的 spawnEnemy 不可行（沒暴露），改用：直接改第一架敵機位置
      // 先等自然生成
      return G.enemies.length;
    })()
  `);
  console.log('enemies before', placed);

  // 等自然生成一架
  await api.sleep(2000);
  // 把第一架敵機移到玩家正前方
  await api.eval(`
    (function(){
      const G = window.__G;
      if (G.enemies.length > 0) {
        const e = G.enemies[0];
        e.pos.set(0, 8, 40);
        e.mesh.position.copy(e.pos);
        e.hp = 1; // 一發就死
      }
      return G.enemies.length;
    })()
  `);
  console.log('enemy placed at (0,8,40)');

  // 等子彈飛到 z=40（(40-2)/14 ≈ 3 幀 ≈ 50ms，等 1s 保險）
  await api.sleep(1000);
  const after = await api.eval('window.__G ? JSON.stringify({score:__G.score, enemies:__G.enemies.length, bullets:__G.bullets.length}) : "noG"');
  console.log('AFTER HIT', after);

  // 再測玩家碰撞：把敵機放玩家身上
  await api.sleep(2000);
  await api.eval(`
    (function(){
      const G = window.__G;
      // 清敵機
      G.enemies.length = 0;
      return 'cleared';
    })()
  `);
  await api.sleep(2000); // 等新一架
  await api.eval(`
    (function(){
      const G = window.__G;
      if (G.enemies.length > 0) {
        const e = G.enemies[0];
        e.pos.set(0, 8, 2); // 貼玩家
        e.mesh.position.copy(e.pos);
      }
      return G.enemies.length;
    })()
  `);
  await api.sleep(500);
  const afterHit = await api.eval('window.__G ? JSON.stringify({lives:__G.lives, invincible:__G.pInvincible, state:__G.state}) : "noG"');
  console.log('AFTER PLAYER HIT', afterHit);

  await api.shot('m2_hit');
}