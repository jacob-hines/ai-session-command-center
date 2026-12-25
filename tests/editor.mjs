#!/usr/bin/env node
// Plays thousands of random keys, pastes and deletions in the note editor and in Chrome's own text box, side by side, and compares the
// text, what is on screen, and the cursor after each one. Then it checks lists, ticking, undo and input methods.
// Usage: node editor.mjs [extension folder] [rounds, default 25] [a number to start the dice with]
import http from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module";
import { EXT } from "./harness.mjs";
let chromium; try { ({ chromium } = await import("playwright")); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright")); }
const types = { js: "text/javascript", css: "text/css" }, ROUNDS = Number(process.argv[3]) || 25; let seed = Number(process.argv[4]) || 20261225;
const page=`<!doctype html><meta charset=utf8><link rel=stylesheet href=/theme.css><link rel=stylesheet href=/dashboard.css><body style="display:block;overflow:auto"><div id=toasts></div><div id=a style="width:420px;height:300px;display:flex"></div><textarea id=ref style="width:420px;height:300px;display:block"></textarea><script src=/lib/diagram-source.js></script><script type=module>import {editor} from "/dashboard/editor.js"; window.n=0; window.ed=editor({value:"",label:"Text",placeholder:"Write",oninput:()=>window.n++}); a.append(ed.root); window.ready=1;</script>`;
const srv=http.createServer((q,r)=>{ if(q.url==="/") {r.writeHead(200,{"content-type":"text/html"}); return r.end(page);} try{ const b=readFileSync(EXT + q.url); r.writeHead(200,{"content-type":types[q.url.split(".").pop()]||"text/plain"}); r.end(b);}catch{r.writeHead(404);r.end();} }); await new Promise(o=>srv.listen(0,o));
const b=await chromium.launch({ channel: process.env.CHROMIUM_PATH ? undefined : "chromium", executablePath: process.env.CHROMIUM_PATH }); const p=await b.newPage({viewport:{width:900,height:700}}); p.on("pageerror",e=>console.log("ERR",e.message)); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction("window.ready");
const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff;}, pick=(a)=>a[Math.floor(rnd()*a.length)];
const T=(sel)=>p.evaluate((s)=>{ if(s==="ref"){const t=document.querySelector("#ref"); return {v:t.value,a:t.selectionStart,b:t.selectionEnd};} const v=ed.value, bx=document.querySelector(".live"); const S=getSelection(); const off=(n,o)=>{let l=n;if(n===bx){let k=0;for(let i=0;i<o;i++)k+=bx.childNodes[i].textContent.length+1;return Math.min(v.length,k);}while(l.parentNode!==bx)l=l.parentNode;let k=0;for(const c of bx.childNodes){if(c===l)break;k+=c.textContent.length+1;}const r=document.createRange();r.setStart(l,0);r.setEnd(n,o);return k+r.toString().length;}; const x=off(S.anchorNode,S.anchorOffset),y=off(S.focusNode,S.focusOffset); const dom=[...bx.childNodes].map(c=>c.textContent).join("\n"); return {v,a:Math.min(x,y),b:Math.max(x,y),dom};},sel);
// words that are not markup, so both boxes should behave the same
const words=["a","Zq","one two","hello","ก","กำ","ที่นี่","é","😀","👩‍👩‍👧","  ","x.y","(","*","**b**","`c`","#","[","]","# "];
const keys=["ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","Backspace","Backspace","Delete","Enter","Shift+ArrowLeft","Shift+ArrowRight","Control+Backspace","Control+Delete","Shift+Enter"];
let bad=0, steps=0;
for (let round=0; round<ROUNDS && !bad; round++) {
  const ops=[]; for (let i=0;i<60;i++) ops.push(rnd()<0.5?{t:pick(words)}:rnd()<0.12?{ins:pick(["one\ntwo","\n\n","p\n","línea\nกข\n😀 z"])}:{k:pick(keys)});
  await p.evaluate(()=>{ ed.set(" "); ed.set(""); document.querySelector("#ref").value=""; });
  for (const [i,o] of ops.entries()) {
    const out={};
    for (const s of ["ed","ref"]) { // each keeps its own selection
      await p.evaluate((s)=>{ s==="ed"?ed.focus():document.querySelector("#ref").focus(); },s);
      if(o.k) await p.keyboard.press(o.k); else if(o.t) await p.keyboard.insertText(o.t); else await p.evaluate(([s,t])=>{ if(s==="ref") document.execCommand("insertText",false,t); else { const d=new DataTransfer(); d.setData("text/plain",t); document.querySelector(".live").dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,cancelable:true,bubbles:true})); } },[s,o.ins]);
      out[s]=await T(s);
    }
    steps++;
    const e=out.ed,r=out.ref;
    if(e.v!==r.v||e.dom!==e.v||e.a!==r.a||e.b!==r.b){ bad++; console.log("DIFF round",round,"step",i,JSON.stringify(o),"before",JSON.stringify(ops.slice(Math.max(0,i-3),i)),"\n ed ",JSON.stringify(e),"\n ref",JSON.stringify(r)); break; }
  }
}
let pass = bad ? 0 : 1, fail = bad ? 1 : 0; console.log(`${bad ? "FAIL" : "PASS"}  ${steps} random steps give the same text, screen and cursor as Chrome's own text box`);
const v=()=>p.evaluate(()=>ed.value), k=(x)=>p.keyboard.press(x), t=(x)=>p.keyboard.type(x); const is=async(n,want)=>{const g=await v(); g===want?pass++:fail++; console.log(`${g===want?"PASS":"FAIL"}  ${n}${g===want?"":"\n      -> "+JSON.stringify(g)}`);};
await p.evaluate(()=>ed.set("")); await p.click(".live"); await t("## Friday"); await k("Enter"); await t("[] Call the bank"); await k("Enter"); await t("Send it"); await is("list goes on","## Friday\n- [ ] Call the bank\n- [ ] Send it");
await k("ControlOrMeta+Enter"); await is("ctrl enter ticks","## Friday\n- [ ] Call the bank\n- [x] Send it"); await k("Enter"); await is("new box unticked","## Friday\n- [ ] Call the bank\n- [x] Send it\n- [ ] "); await k("Enter"); await is("empty ends list","## Friday\n- [ ] Call the bank\n- [x] Send it\n");
await p.locator(".tick").first().click(); await is("click ticks","## Friday\n- [x] Call the bank\n- [x] Send it\n"); await t("1. one"); await k("Enter"); await t("two"); await is("numbers and cursor kept","## Friday\n- [x] Call the bank\n- [x] Send it\n1. one\n2. two");
await k("ControlOrMeta+z"); await k("ControlOrMeta+z"); await k("ControlOrMeta+z"); await k("ControlOrMeta+z"); await is("undo to tick","## Friday\n- [ ] Call the bank\n- [x] Send it\n"); await k("ControlOrMeta+Shift+z"); await is("redo","## Friday\n- [x] Call the bank\n- [x] Send it\n");
await p.evaluate(()=>ed.set("a\n- [ ] todo")); await k("Control+End"); for(let i=0;i<4;i++) await k("ArrowLeft"); await k("Backspace"); await is("backspace takes box","a\ntodo"); await p.evaluate(()=>ed.set("a\n- [ ] todo")); await k("Control+Home"); await k("ArrowRight"); await k("ArrowRight"); await t("X"); await is("arrow steps over box","a\n- [ ] Xtodo"); await k("Home"); await t("Y"); await is("typing at home goes behind box","a\n- [ ] YXtodo"); await k("ArrowLeft"); await k("ArrowLeft"); await t("b"); await is("left steps out","ab\n- [ ] YXtodo");
await p.evaluate(()=>{ed.set("one\ntwo\n- three")}); await k("ControlOrMeta+a"); await p.evaluate(()=>ed.checklist()); await is("checklist many","- [ ] one\n- [ ] two\n- [ ] three"); await p.evaluate(()=>ed.checklist()); await is("and back","one\ntwo\nthree");
await k("ControlOrMeta+a"); await k("ControlOrMeta+c"); await k("ArrowRight"); await k("Enter"); await k("ControlOrMeta+v"); await is("copy paste","one\ntwo\nthree\none\ntwo\nthree"); await k("Shift+Home"); await k("ControlOrMeta+x"); await is("cut","one\ntwo\nthree\none\ntwo\n");
await p.evaluate(()=>ed.set("```\n- a")); await k("Control+End"); await k("Enter"); await is("no list in code","```\n- a\n");
// an input method
const c=await p.context().newCDPSession(p); await p.evaluate(()=>ed.set("- [ ] ab")); await k("Control+End"); await c.send("Input.imeSetComposition",{text:"ni",selectionStart:2,selectionEnd:2}); await c.send("Input.imeSetComposition",{text:"你",selectionStart:1,selectionEnd:1}); await c.send("Input.insertText",{text:"你好"}); await is("input method","- [ ] ab你好"); await t("!"); await is("typing after it","- [ ] ab你好!");
await p.evaluate(()=>ed.set("")); await c.send("Input.imeSetComposition",{text:"´",selectionStart:1,selectionEnd:1}); await c.send("Input.insertText",{text:"é"}); await is("accent in an empty box","é");
// pasted web page: words only
await p.evaluate(()=>{ed.set(""); const d=new DataTransfer(); d.setData("text/html","<img src=x onerror=alert(1)><b>hi</b>"); d.setData("text/plain","<b>hi</b>"); document.querySelector(".live").dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,cancelable:true,bubbles:true}));}); await is("html is words","<b>hi</b>"); const kids=await p.evaluate(()=>document.querySelectorAll(".live b, .live img").length); kids===0?pass++:fail++; console.log(`${kids===0?"PASS":"FAIL"}  and nothing of it became part of the page`);
// written into the page by a tool
await p.evaluate(()=>{ed.set("# Title\nabc"); const l=document.querySelector(".live"); l.lastChild.firstChild.data="abc def"; l.dispatchEvent(new InputEvent("input",{bubbles:true}));}); await is("a tool wrote","# Title\nabc def");
// a very long text gets the plain box, and goes back when it is short again
const kind=()=>p.evaluate(()=>document.querySelector(".note-text").tagName); await p.evaluate(()=>ed.set("x".repeat(60001))); const k1=await kind(); await p.evaluate(()=>ed.set("small")); const k2=await kind(); const good=k1==="TEXTAREA"&&k2==="DIV"; good?pass++:fail++; console.log(`${good?"PASS":"FAIL"}  a very long text gets Chrome's plain text box`);
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
