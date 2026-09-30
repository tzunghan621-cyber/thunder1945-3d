export async function run(api) {
  const t = await api.eval(`
    (function(){
      try {
        const scene = window.__scene;
        let m=null;
        for(const o of scene.children){ if(o.isMesh && o.material && o.material.color.getHex()===0xffaa44){ m=o; break; } }
        if(!m) return 'no mesh';
        m.visible = true;
        m.position.set(0,8,30);
        return 'set visible ok, now visible='+m.visible;
      } catch(e){ return 'ERR: '+e.message; }
    })()
  `);
  console.log('MANUAL VISIBLE', t);
}
