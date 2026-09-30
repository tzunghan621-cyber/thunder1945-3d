// M2 驗證：開始遊戲 → 等敵機生成 → 確認子彈發射 → 確認碰撞/得分
export async function run(api) {
  // 確認初始狀態
  const s0 = await api.state();
  console.log('INIT', s0);

  // 開始遊戲
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(500);

  const s1 = await api.state();
  console.log('PLAYING', s1);

  // 等敵機生成（spawnInterval=110 幀 ≈ 1.8s，等 3s 應該有敵機）
  await api.sleep(3000);

  const s2 = await api.eval('window.__G ? JSON.stringify({state:__G.state, score:__G.score, bullets:__G.bullets.length, enemies:__G.enemies.length, lives:__G.lives}) : "noG"');
  console.log('AFTER 3s', s2);

  // 再等 3s 讓子彈有機會擊中
  await api.sleep(3000);
  const s3 = await api.eval('window.__G ? JSON.stringify({state:__G.state, score:__G.score, bullets:__G.bullets.length, enemies:__G.enemies.length, lives:__G.lives}) : "noG"');
  console.log('AFTER 6s', s3);

  await api.shot('m2_gameplay');
}