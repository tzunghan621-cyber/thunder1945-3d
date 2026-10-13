// test_levels.mjs — 驗證 6 關推進 + 接關
export async function run(api) {
  const ev = (expr) => api.eval(`(function(){ return ${expr}; })()`);
  await api.sleep(1500);
  const out = {};

  // 1. 初始：level 1
  out.init_level = await ev('window.__G.level');
  out.init_state = await ev('window.__G.state');

  // 2. 推進到 level 2（levelclear → advanceLevel）
  await api.eval("window.__G.state='levelclear'");
  await api.sleep(50);
  await api.eval("window.__advanceLevel()");
  await api.sleep(100);
  out.after_advance_level = await ev('window.__G.level');
  out.after_advance_state = await ev('window.__G.state');

  // 3. 推進到 level 6
  for (let i = 0; i < 4; i++) {
    await api.eval("window.__G.state='levelclear'");
    await api.sleep(50);
    await api.eval("window.__advanceLevel()");
    await api.sleep(50);
  }
  out.level6 = await ev('window.__G.level');

  // 4. level 6 → victory
  await api.eval("window.__G.level=6; window.__G.state='victory'");
  await api.sleep(100);
  out.victory_state = await ev('window.__G.state');

  // 5. victory → restart(fresh=true) → level 1, score 0
  await api.eval("window.__G.score=9999; window.__G.powerLevel=3; window.__G.shield=true");
  await api.eval("window.__restart(true)");
  await api.sleep(100);
  out.fresh_level = await ev('window.__G.level');
  out.fresh_score = await ev('window.__G.score');
  out.f_pw = await ev('window.__G.powerLevel');
  out.f_sh = await ev('window.__G.shield');
  out.f_state = await ev('window.__G.state');

  // 6. 接關：level 3 死掉 → restart(fresh=false) → 保留 level 3 + score
  await api.eval("window.__G.level=3; window.__G.score=5000; window.__G.powerLevel=2; window.__G.shield=true");
  await api.eval("window.__G.state='gameover'");
  await api.eval("window.__restart(false)");
  await api.sleep(100);
  out.cont_level = await ev('window.__G.level');
  out.cont_score = await ev('window.__G.score');
  out.cont_pw = await ev('window.__G.powerLevel');
  out.cont_shield = await ev('window.__G.shield');
  out.cont_lives = await ev('window.__G.lives');
  out.cont_state = await ev('window.__G.state');

  console.log('LEVELS ' + JSON.stringify(out));
}