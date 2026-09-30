export async function run(api) {
  const before = await api.eval(`window.__countTrail()`);
  const call = await api.eval(`(function(){ try { window.__spawnTrail(0,8,30,0xffaa44); return 'ok'; } catch(e){ return 'ERR:'+e.message; } })()`);
  const after = await api.eval(`window.__countTrail()`);
  console.log('BEFORE', before, 'CALL', call, 'AFTER', after);
}
