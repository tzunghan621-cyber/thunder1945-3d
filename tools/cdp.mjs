#!/usr/bin/env node
// ============================================================
//  cdp.mjs — 3D 遊戲自測 harness（Chrome 除錯版 + SwiftShader 軟體渲染）
//
//  用途：headless 環境無 GPU，用 SwiftShader 軟體跑 WebGL，
//        透過 CDP 真正操作遊戲（按鍵/觸控）+ 截圖，讓 agent 能「看到」畫面。
//
//  用法：
//    node tools/cdp.mjs <url> <actionfile.mjs>
//    - actionfile.mjs 匯出 async function run(api)，api 提供：
//        api.shot(name)        截圖存到 scratch/<name>.png
//        api.key(type,key,code,vk)  鍵盤事件
//        api.eval(expr)            執行 JS 回傳值
//        api.sleep(ms)
//        api.state             回傳 {px,py,state,...}（需 ?debug=1）
//
//  環境：Chrome 預設 C:\Program Files\Google\Chrome\Application\chrome.exe（CHROME 環境變數可改）
//        截圖存 SCRATCH（預設 系統暫存/stormstrike-cdp），每次跑完會印出路徑
// ============================================================

import { spawn, execSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
// 環境變數可覆寫：CHROME（Chrome 執行檔）、CDP_PORT（除錯埠，同時跑兩個要錯開）、SCRATCH（截圖/暫存目錄）
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = process.env.CDP_PORT || '9333';
const SCRATCH = process.env.SCRATCH || path.join(os.tmpdir(), 'stormstrike-cdp');
fs.mkdirSync(SCRATCH, { recursive: true });
const USERDATA = path.join(SCRATCH, 'cdp-chrome-' + Date.now());

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json`);
      const targets = await r.json();
      const page = targets.find(t => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(500);
  }
  throw new Error('no CDP page target on port ' + PORT);
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function main() {
  const url = process.argv[2] || 'http://localhost:8011/index.html?debug=1';
  const actionFile = process.argv[3];
  if (!actionFile) { console.error('usage: node cdp.mjs <url> <actionfile.mjs>'); process.exit(2); }

  const chrome = spawn(CHROME, [
    '--headless=new',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--no-sandbox', '--disable-gpu-sandbox',
    `--user-data-dir=${USERDATA}`,
    `--remote-debugging-port=${PORT}`,
    '--window-size=900,1400',
    'about:blank',
  ], { stdio: 'ignore', detached: true });
  chrome.unref();

  try {
    const wsUrl = await getWsUrl();
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDP(ws);
    const errors = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'exception');
      }
      if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'warning')) {
        errors.push((msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' '));
      }
      if (msg.id && cdp.pending.has(msg.id)) {
        const { res, rej } = cdp.pending.get(msg.id);
        cdp.pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      }
    };

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Page.navigate', { url });
    await sleep(6000); // three.js init + 前幾幀

    const api = {
      shot: async (name) => {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        const p = path.join(SCRATCH, `${name}.png`);
        fs.writeFileSync(p, Buffer.from(data, 'base64'));
        console.log('SHOT', p);
      },
      key: (type, key, code, vk) =>
        cdp.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk }),
      cdpTouch: (type, points) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }),
      eval: async (expr) => (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value,
      sleep: sleep,
    };
    // state helper
    api.state = async () => api.eval('window.__G ? JSON.stringify({state:__G.state,px:__G.px,py:__G.py}) : "noG"');
    api.errors = () => errors;

    const mod = await import('file:///' + path.resolve(actionFile).replace(/\\/g, '/'));
    await mod.run(api);

    console.log('CONSOLE_ERRORS ' + (errors.length ? JSON.stringify(errors.slice(0, 10)) : 'none'));

    ws.close();
  } finally {
    // 殺整個 process tree：chrome.kill() 在 Windows 只殺主程序，
    // detached 的 renderer/GPU 子程序（SwiftShader 吃 CPU）會殘留。
    // taskkill /T 連子程序一起殺；再掃 user-data-dir 標記兜底清殘留。
    try {
      if (chrome.pid) {
        execSync(`taskkill /PID ${chrome.pid} /T /F`, { stdio: 'ignore' });
      }
    } catch {}
    try {
      execSync(
        `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name='chrome.exe'\\" | Where-Object { \$_.CommandLine -like '*${path.basename(USERDATA)}*' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force }"`,
        { stdio: 'ignore' }
      );
    } catch {}
    await sleep(300);
  }
}

main().catch(e => { console.error('ERR', e); process.exit(1); });