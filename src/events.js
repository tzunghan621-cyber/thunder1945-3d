// ============================================================
//  events.js — 極簡事件匯流排（M10）。
//  取代 main.js「每幀比對 G.xxxCount 增量」的偵測寫法：
//  遊戲邏輯 emit，表現層（音效/震動/toast）on。邏輯模組不必 import ui/audio，
//  也不會因為多一種回饋就多一個 _prevXxx 變數。
// ============================================================
const handlers = new Map();

/** 註冊事件處理。 */
export function on(name, fn) {
  if (!handlers.has(name)) handlers.set(name, []);
  handlers.get(name).push(fn);
}

/** 發送事件（同步呼叫所有處理）。 */
export function emit(name, data) {
  const list = handlers.get(name);
  if (list) for (const fn of list) fn(data);
}
