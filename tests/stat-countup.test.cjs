const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const script = fs.readFileSync(require("node:path").join(__dirname, "../js/stat-countup.js"), "utf8");
function setup(values, reduced = false, block = null) {
  let now = 0, id = 0, view, band, group, running = new Map();
  const nodes = values.map(textContent => ({
    textContent, attributes: new Map(), row: null, matches: () => false,
    closest(selector) { return selector === ".ab-counts" ? block : this.row; },
    setAttribute(k,v) { this.attributes.set(k,v); },
    getAttribute(k) { return this.attributes.get(k); },
    removeAttribute(k) { this.attributes.delete(k); },
    animate() { this.glows = (this.glows || 0) + 1; }
  }));
  class IntersectionObserver {
    constructor(cb, options) { if (!options) view = cb; else if (Array.isArray(options.threshold)) group = cb; else band = cb; }
    observe() {} unobserve() {} disconnect() {}
  }
  class MutationObserver {
    constructor(cb) { this.cb = cb; }
    observe(node) { node.change = this.cb; }
    disconnect() {}
  }
  const motion = { matches: reduced, addEventListener(_,fn) { this.change=fn; }, removeEventListener() {} };
  const context = {
    IntersectionObserver, MutationObserver, window:{IntersectionObserver,MutationObserver,matchMedia:()=>motion,innerHeight:800,scrollY:0,addEventListener(){}},
    matchMedia:()=>motion, CSS:{supports:()=>true}, Intl, getComputedStyle:()=>({color:"rgb(164, 228, 76)"}),
    location:{hash:"",pathname:"/"},
    document:{documentElement:{lang:"ko-KR",scrollHeight:8000},querySelectorAll:()=>nodes,hidden:false,addEventListener(){}},
    performance:{now:()=>now}, requestAnimationFrame(fn){running.set(++id,fn);return id;},
    cancelAnimationFrame(key){running.delete(key);}
  };
  vm.runInNewContext(script,context);
  return {
    nodes,motion,
    onScreen(node, flag=true, top=2000){view?.([{target:node,isIntersecting:flag,boundingClientRect:{top,height:40}}]);},
    centered(node, flag=true){band?.([{target:node,isIntersecting:flag,intersectionRatio:flag?1:0}]);},
    grouped(target, ratio){group([{target,isIntersecting:ratio>0,intersectionRatio:ratio,boundingClientRect:{height:240},rootBounds:{height:600}}]);},
    visible(node, flag=true){this.onScreen(node,flag);this.centered(node,flag);},
    step(time){now=time;const frames=[...running.values()];running.clear();frames.forEach(fn=>fn(time));},
    update(node,text){node.textContent=text;node.change?.();}
  };
}
const attr="data-sss-count-frame";
test("waits for viewport, leaves real value intact, eases and glows once per visit",()=>{
  const env=setup(["65"]);const [n]=env.nodes;
  assert.equal(n.getAttribute(attr),undefined);
  env.visible(n);
  assert.equal(n.getAttribute(attr),"0");
  env.step(300);assert.ok(+n.getAttribute(attr)>30);assert.equal(n.textContent,"65");
  env.step(1800);assert.equal(n.getAttribute(attr),undefined);assert.equal(n.glows,1);
  env.update(n,"66");
  assert.equal(n.getAttribute(attr),undefined);assert.equal(n.textContent,"66");
});
test("waits for live data and handles a new target mid-animation",()=>{
  const env=setup(["—"]);const [n]=env.nodes;env.visible(n);
  assert.equal(n.getAttribute(attr),undefined);
  env.update(n,"1,234");assert.equal(n.getAttribute(attr),"0");
  env.step(200);env.update(n,"1,250");env.step(600);
  assert.ok(Number(n.getAttribute(attr).replaceAll(",",""))>1000);
  env.step(1800);assert.equal(n.textContent,"1,250");assert.equal(n.getAttribute(attr),undefined);
});
test("reduced motion, zero, invalid data and departing viewport leave number alone",()=>{
  let env=setup(["65"],true);assert.equal(env.nodes[0].getAttribute(attr),undefined);
  env=setup(["0","—","290"]);const [zero,invalid,n]=env.nodes;
  env.visible(zero);env.visible(invalid);assert.equal(zero.getAttribute(attr),undefined);assert.equal(invalid.getAttribute(attr),undefined);
  env.visible(n);env.step(100);env.visible(n,false);assert.equal(n.getAttribute(attr),undefined);assert.equal(n.textContent,"290");
});
test("does not start at the screen edge, only in the middle",()=>{
  const env=setup(["290"]);const [n]=env.nodes;
  env.onScreen(n);assert.equal(n.getAttribute(attr),undefined);
  env.centered(n);assert.equal(n.getAttribute(attr),"0");
});
test("replays after leaving the screen, not after a small move",()=>{
  const env=setup(["290"]);const [n]=env.nodes;
  env.visible(n);env.step(1800);assert.equal(n.glows,1);
  env.centered(n,false);env.centered(n);assert.equal(n.getAttribute(attr),undefined);
  env.visible(n,false);env.visible(n);assert.equal(n.getAttribute(attr),"0");
  env.step(3600);assert.equal(n.glows,2);assert.equal(n.textContent,"290");
});
test("counts on sight when the page edge keeps it out of the middle",()=>{
  const env=setup(["9","65"]);const [top,bottom]=env.nodes;
  env.onScreen(top,true,60);assert.equal(top.getAttribute(attr),"0");
  env.onScreen(bottom,true,7900);assert.equal(bottom.getAttribute(attr),"0");
});
test("a totals block starts together only when all of it is in view",()=>{
  const block={},env=setup(["290","65","9"],false,block);
  env.onScreen(block);env.grouped(block,.6);
  assert.ok(env.nodes.every(n=>n.getAttribute(attr)===undefined));
  env.grouped(block,1);assert.ok(env.nodes.every(n=>n.getAttribute(attr)==="0"));
  env.step(1800);assert.deepEqual(env.nodes.map(n=>n.glows),[1,1,1]);
});
test("single digits keep their pace; larger totals slow down, hold, then glow together",()=>{
  const env=setup(["4","26","44","264"]);env.nodes.forEach(n=>env.visible(n));
  const seen=env.nodes.map(()=>[]);
  for(let t=1;t<=1800;t++){
    env.step(t);
    env.nodes.forEach((n,i)=>{
      const v=n.getAttribute(attr);
      if(v!==undefined&&seen[i].at(-1)?.v!==+v)seen[i].push({v:+v,t});
    });
    if(t===899)assert.equal(env.nodes[0].getAttribute(attr),"3");
    if(t===900)assert.equal(env.nodes[0].glows,1);
    if(t===1799)env.nodes.slice(1).forEach(n=>assert.equal(n.glows,undefined));
  }
  env.nodes.forEach((n,i)=>{
    const target=+n.textContent,steps=seen[i];
    assert.equal(n.glows,1);assert.equal(steps.at(-1).v,target-1);
    for(let k=1;k<steps.length;k++)assert.ok(steps[k].v>steps[k-1].v);
    const hold=(target<10?900:1800)-steps.at(-1).t;
    assert.ok(hold>=560&&hold<=570,`${target} holds ${hold}ms`);
    if(target>=10){
      const gaps=[3,2,1].map(k=>steps.at(-k).t-steps.at(-k-1).t);
      assert.ok(gaps[0]>=60&&gaps[0]<gaps[1]&&gaps[1]<gaps[2]&&gaps[2]<hold,`${target}: ${gaps}`);
    }
  });
});
test("a single digit beside larger totals finishes with its row",()=>{
  const env=setup(["60","9","268"]);
  const row={querySelectorAll:()=>env.nodes};
  env.nodes.forEach(n=>{n.row=row;env.visible(n);});
  env.step(1799);assert.deepEqual(env.nodes.map(n=>n.getAttribute(attr)),["59","8","267"]);
  env.step(1800);assert.deepEqual(env.nodes.map(n=>n.glows),[1,1,1]);
});
