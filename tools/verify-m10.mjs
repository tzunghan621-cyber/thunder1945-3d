// ============================================================
//  verify-m10.mjs — M10 回歸測試（有 assert，失敗 exit 1）。
//  用法：先開靜態伺服器，再
//    node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/verify-m10.mjs
//  每項測試獨立清場；印出 PASS/FAIL，最後有失敗就 throw（cdp.mjs 轉成 exit 1）。
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  const results = [];
  async function test(name, body, check) {
    let v, ok = false, err = '';
    try { v = await ev(body); ok = check(v); } catch (e) { err = String(e); }
    results.push({ name, ok, v: JSON.stringify(v), err });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(v)}${err ? ' ' + err : ''}`);
  }
  // 清場 + 玩家歸位（G.px 每幀由 player.pos 覆寫，要改 player.pos 本身）
  const clear = `__G.enemies.slice().forEach(e=>__killEnemy(e)); __G.enemyBullets.length=0; __G.enemyMissiles.length=0;
    __G.lives=99; __G.pInvincible=0; __player.pos.set(0,8,0); __G.px=0; __G.py=8; __G.keys={};`;
  // 等「遊戲幀」而非毫秒：headless SwiftShader 幀率低，毫秒等待不可靠
  const wait = (frames) => `{ const t0=__G.time; while (__G.time - t0 < ${frames}) await new Promise(r=>setTimeout(r,16)); }`;

  await ev(`__G.state='playing'; __G.debugNoWaves=true;`); // 停掉波次生成，各測試自己放敵機
  await api.sleep(500);

  // 1) 扇形彈真的展開（M10 前在正前方會疊成一發）
  await test('gunship 扇形彈在正前方仍展開',
    `${clear} const g=__spawnEnemy('gunship',{x:0,y:8,z:60}); g.fireTimer=999; ${wait(9)}
     const vs=__G.enemyBullets.map(b=>Math.atan2(b.vel.x,-b.vel.z)); return { n: vs.length, span: vs.length? Math.max(...vs)-Math.min(...vs) : 0 };`,
    v => v.n >= 5 && v.span > 0.4);

  // 2) 鎖定：按住掃到 3 架 → 放開齊射 → 擊落
  // 鎖定測試期間停掉機砲（機砲會先把正前方目標打掉，干擾計數）
  await test('按住鎖定 3 架、放開齊射全滅',
    `${clear} __G.gunTimer=1e9; __G.lockReload=0;
     for (const x of [-3,0,3]) { const e=__spawnEnemy('strafe',{x,y:8,z:70}); e.hp=2; }
     __G.lockHeld=true; ${wait(36)} const locks=__G.locks.length;
     const k0=__G.killCount; __G.lockHeld=false; ${wait(90)}
     __G.gunTimer=0; return { locks, kills: __G.killCount-k0 };`,
    v => v.locks === 3 && v.kills === 3);

  // 3) 鎖數上限 = 打死所需發數（hp 7 / 3 = 3 鎖），不浪費
  await test('同一目標最多鎖到致死所需發數',
    `${clear} __G.gunTimer=1e9; __G.lockReload=0; __G.powerLevel=3;
     const e=__spawnEnemy('gunship',{x:0,y:8,z:70}); e.hp=7; e.fireTimer=-9999;
     __G.lockHeld=true; ${wait(54)} const n=__G.locks.length, hp=e.hp; __G.locks.length=0; __G.lockHeld=false; __G.powerLevel=0; __G.gunTimer=0;
     return { locks: n, hp, need: Math.ceil(hp/3) };`,
    v => v.locks === v.need && v.need >= 2);

  // 4) 翻滾無敵：翻滾中被子彈穿過不扣命
  await test('翻滾無敵幀擋子彈',
    `${clear} __G.rollCd=0; __G.rollQueued=true; ${wait(3)}
     const lives=__G.lives; const inv=__G.rollInv;
     __spawnEnemy('turret',{x:0,y:8,z:6}).fireTimer=999; ${wait(12)}
     return { inv, lost: lives-__G.lives };`,
    v => v.inv > 0 && v.lost === 0);

  // 5) boss 裝甲：弱點在時核心減傷、核心不可鎖；弱點全毀 → 裝甲解除
  await test('boss 弱點/裝甲流程',
    `${clear} __G.level=1; const b=__spawnEnemy('boss'); ${wait(6)}
     const pods=__G.enemies.filter(e=>e.type==='pod'); const n=b.podsAlive; const hp0=b.hp;
     __fire(0, b, null); ${wait(90)} const armoredDmg=hp0-b.hp;
     pods.forEach(p=>__killEnemy(p)); ${wait(6)}
     const hp1=b.hp; __fire(0, b, null); ${wait(90)} const fullDmg=hp1-b.hp;
     return { n, alive: b.podsAlive, armoredDmg: +armoredDmg.toFixed(2), fullDmg: +fullDmg.toFixed(2), armor: b.armorMesh.visible };`,
    v => v.n === 3 && v.alive === 0 && v.armoredDmg > 0 && v.armoredDmg < v.fullDmg && v.armor === false);

  // 6) 波次等清場：這波敵機還在場 → 不推進
  await test('波次等這波敵機離場才推進',
    `${clear} __G.debugNoWaves=false; __jumpWave(0); ${wait(150)} const tag=__G.waveTag; const alive=__G.enemies.filter(e=>e.waveTag===tag).length;
     ${wait(90)} __G.debugNoWaves=true; return { tag0: tag, tag1: __G.waveTag, alive };`,
    v => v.alive > 0 && v.tag0 === v.tag1);

  // 7) 道具不再自動飛向玩家
  await test('道具隨世界漂來、遠處不吸附',
    `${clear} __spawnPU('shield', 20, 8, 60); const p=__G.powerups[__G.powerups.length-1];
     ${wait(30)} return { x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(1) };`,
    v => v.x === 20 && v.z < 60);

  const fails = results.filter(r => !r.ok);
  const errs = api.errors();
  console.log(`\n${results.length - fails.length}/${results.length} PASS, console errors: ${errs.length}`);
  if (fails.length || errs.length) throw new Error('verify-m10 failed: ' + fails.map(f => f.name).join(', ') + (errs.length ? ' | ' + errs.slice(0, 3).join(' / ') : ''));
}
