// test_env.mjs — M5 環境細化冒煙測試
export async function run(api) {
  await api.sleep(1500);
  const r = await api.eval(`(function(){
    const G = window.__G;
    return JSON.stringify({
      state: G.state,
      level: G.level,
      islands: (window.__islands||[]).length,
      islandsWithVeg: (window.__islands||[]).filter(i=>i.userData.veg).length,
    });
  })()`);
  console.log('ENV ' + r);
  await api.sleep(1500);
  const alive = await api.eval(`(function(){ return window.__G.state; })()`);
  console.log('AFTER_TICK state=' + alive);
}