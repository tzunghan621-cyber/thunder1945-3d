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

  // 7) 道具送上門（M12）：掉在遠處也會在 ~2 秒內飛到玩家身上被拾取
  await test('道具會送到玩家身上',
    `${clear} __G.shield=false; __spawnPU('shield', 20, 14, 80); ${wait(150)}
     return { left: __G.powerups.length, shield: __G.shield };`,
    v => v.left === 0 && v.shield === true);

  // 8) 機砲瞄準輔助（M12；M12.1 收窄到 ±5°）：偏 4° 的敵機（直線彈道打不到）打得到；偏 10° 的不會被輔助
  await test('機砲瞄準輔助：偏 4° 打得到、偏 10° 不輔助',
    `${clear} const e=__spawnEnemy('strafe',{x:-4,y:8,z:60}); e.hp=3; ${wait(90)} const near=!__G.enemies.includes(e);
     __G.enemies.slice().forEach(x=>__killEnemy(x)); __player.pos.set(0,8,0);
     const f=__spawnEnemy('strafe',{x:-11,y:8,z:60}); f.hp=999; ${wait(30)} const far=f.hp;
     return { nearKilled: near, farHp: far };`,
    v => v.nearKilled === true && v.farHp === 999);

  // 8b) 準星連動（M12.1）：輔助抓到目標 → 遠框滑到目標身上
  await test('準星連動到輔助目標',
    `${clear} const e=__spawnEnemy('gunship',{x:-3,y:9,z:70}); e.hp=9999; e.fireTimer=-9999; ${wait(40)}
     const a=__aim(); return { d: +Math.hypot(a.x-e.pos.x, a.y-e.pos.y, a.z-e.pos.z).toFixed(1) };`,
    v => v.d < 4);

  // 9) 觸控：右半屏輕點 = 翻滾；按住 = 鎖定、放開 = 齊射（真的派 CDP touch 事件，走 input.js）
  const W = await ev(`return innerWidth;`), H = await ev(`return innerHeight;`);
  const pt = [{ x: Math.round(W * 0.8), y: Math.round(H * 0.5), id: 1 }];
  // headless 軟體渲染下 CDP 派送的觸控間隔可達數秒，做不出真正的 180ms 輕點 → 測試時放寬門檻，只驗證程式路徑
  const rc0 = await ev(`${clear} __G.rollCd=0; __G.gunTimer=1e9; window.__tap0=__config.INPUT.tapMs; __config.INPUT.tapMs=1e6; return __G.rollCount;`);
  await api.cdpTouch('touchStart', pt); await api.sleep(60); await api.cdpTouch('touchEnd', []);
  // headless 幀率低，翻滾/冷卻可能在 eval 往返間就跑完 → 看累計次數
  await test('觸控輕點右半屏 → 翻滾', `${wait(3)} return { rolls: __G.rollCount - ${rc0}, locks: __G.locks.length };`, v => v.rolls === 1 && v.locks === 0);
  await ev(`${clear} __config.INPUT.tapMs=0; __G.lockReload=0; for (const x of [-2,2]) { const e=__spawnEnemy('strafe',{x,y:8,z:70}); e.hp=2; } return 1;`);
  await api.cdpTouch('touchStart', pt);
  await test('觸控按住右半屏 → 鎖定', `${wait(30)} return { held: __G.lockHeld, locks: __G.locks.length };`, v => v.held && v.locks === 2);
  await api.cdpTouch('touchEnd', []);
  // 飛彈幾幀就命中消失、裝填也可能在 eval 往返間跑完 → 看鎖定的兩架是否被擊落（機砲已停）
  await test('觸控放開 → 齊射擊落', `${wait(30)} const left=__G.enemies.filter(e=>e.type==='strafe').length; __G.gunTimer=0; return { left, held: __G.lockHeld };`, v => !v.held && v.left === 0);
  await ev(`__config.INPUT.tapMs=window.__tap0; return 1;`);

  // 10) 暫停按鈕（右上角，真的派 CDP 觸控到按鈕上）
  const btn = await ev(`const r=document.getElementById('pause').getBoundingClientRect(); __G.paused=false; return { x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2) };`);
  await api.cdpTouch('touchStart', [{ x: btn.x, y: btn.y, id: 3 }]); await api.cdpTouch('touchEnd', []);
  const p1 = await ev(`return __G.paused;`);
  await api.cdpTouch('touchStart', [{ x: btn.x, y: btn.y, id: 4 }]); await api.cdpTouch('touchEnd', []);
  await test('暫停按鈕：按一下暫停、再按繼續', `return { first: ${p1}, second: __G.paused };`, v => v.first === true && v.second === false);

  const fails = results.filter(r => !r.ok);
  const errs = api.errors();
  console.log(`\n${results.length - fails.length}/${results.length} PASS, console errors: ${errs.length}`);
  if (fails.length || errs.length) throw new Error('verify-m10 failed: ' + fails.map(f => f.name).join(', ') + (errs.length ? ' | ' + errs.slice(0, 3).join(' / ') : ''));
}
