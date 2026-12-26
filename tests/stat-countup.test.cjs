const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const script = fs.readFileSync(require("node:path").join(__dirname, "../js/stat-countup.js"), "utf8");
function setup(values, reduced = false) {
  let now = 0, id = 0, intersect, running = new Map();
  const nodes = values.map(textContent => ({
    textContent, attributes: new Map(),
    setAttribute(k,v) { this.attributes.set(k,v); },
    getAttribute(k) { return this.attributes.get(k); },
    removeAttribute(k) { this.attributes.delete(k); },
    animate() { this.glows = (this.glows || 0) + 1; }
  }));
  class IntersectionObserver {
    constructor(cb) { intersect = cb; }
    observe() {} unobserve() {} disconnect() {}
  }
  class MutationObserver {
    constructor(cb) { this.cb = cb; }
    observe(node) { node.change = this.cb; }
    disconnect() {}
  }
  const motion = { matches: reduced, addEventListener(_,fn) { this.change=fn; }, removeEventListener() {} };
  const context = {
    IntersectionObserver, MutationObserver, window:{IntersectionObserver,MutationObserver,matchMedia:()=>motion},
    matchMedia:()=>motion, CSS:{supports:()=>true}, Intl,
    document:{documentElement:{lang:"ko-KR"},querySelectorAll:()=>nodes,hidden:false},
    performance:{now:()=>now}, requestAnimationFrame(fn){running.set(++id,fn);return id;},
    cancelAnimationFrame(key){running.delete(key);}
  };
  vm.runInNewContext(script,context);
  return {
    nodes,motion,
    visible(node, flag=true){intersect?.([{target:node,isIntersecting:flag,intersectionRatio:flag?1:0}]);},
    step(time){now=time;const frames=[...running.values()];running.clear();frames.forEach(fn=>fn(time));},
    update(node,text){node.textContent=text;node.change?.();}
  };
}
const attr="data-sss-count-frame";
test("waits for viewport, leaves real value intact, eases and glows once",()=>{
  const env=setup(["65"]);const [n]=env.nodes;
  assert.equal(n.getAttribute(attr),undefined);
  env.visible(n);
  assert.equal(n.getAttribute(attr),"0");
  env.step(300);assert.ok(+n.getAttribute(attr)>30);assert.equal(n.textContent,"65");
  env.step(900);assert.equal(n.getAttribute(attr),undefined);assert.equal(n.glows,1);
  env.visible(n,false);env.visible(n);env.update(n,"66");
  assert.equal(n.getAttribute(attr),undefined);assert.equal(n.textContent,"66");
});
test("waits for live data and handles a new target mid-animation",()=>{
  const env=setup(["—"]);const [n]=env.nodes;env.visible(n);
  assert.equal(n.getAttribute(attr),undefined);
  env.update(n,"1,234");assert.equal(n.getAttribute(attr),"0");
  env.step(200);env.update(n,"1,250");env.step(600);
  assert.ok(Number(n.getAttribute(attr).replaceAll(",",""))>1000);
  env.step(900);assert.equal(n.textContent,"1,250");assert.equal(n.getAttribute(attr),undefined);
});
test("reduced motion, zero, invalid data and departing viewport leave number alone",()=>{
  let env=setup(["65"],true);assert.equal(env.nodes[0].getAttribute(attr),undefined);
  env=setup(["0","—","290"]);const [zero,invalid,n]=env.nodes;
  env.visible(zero);env.visible(invalid);assert.equal(zero.getAttribute(attr),undefined);assert.equal(invalid.getAttribute(attr),undefined);
  env.visible(n);env.step(100);env.visible(n,false);assert.equal(n.getAttribute(attr),undefined);assert.equal(n.textContent,"290");
});
