# tools/legacy

M3~M9 時期的測試/驗證腳本，對應的是 **M10 以前的機制**（連射 toggle、自動鎖最近敵機、
遠距傷害衰減、舊 boss 血量…），M10 起已不適用，**不再維護、不保證能跑**。
留著是當歷史參考（某個 bug 當初怎麼驗的）。

現行測試請用 `tools/verify-m10.mjs`（有 assert，失敗 exit 1），見 `docs/DEV-GUIDE.md`。
