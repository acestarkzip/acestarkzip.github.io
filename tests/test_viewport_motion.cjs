// Run with node --test tests/test_viewport_motion.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const root = join(__dirname, '..');
const script = readFileSync(join(root, 'js/home-performance.js'), 'utf8');
const css = readFileSync(join(root, 'css/button-glow.css'), 'utf8');
class Element {
  constructor(...selectors) { this.selectors = selectors; this.nodeType = 1; this.isConnected = true; this.attrs = new Set(); }
  matches(selector) { return selector.split(",").some(part => this.selectors.includes(part.trim())); }
  querySelectorAll() { return []; }
  toggleAttribute(name, value) { if (value) this.attrs.add(name); else this.attrs.delete(name); }
  removeAttribute(name) { this.attrs.delete(name); }
}
const attr = 'data-sss-perf-paused';
const paused = el => el.attrs.has(attr);
function setup(touch = false, extra = []) {
  const elements = ['.archive-cta','.sss-contact-submit','.sss-academy-launch-cta','.sss-method-step'].map(s => new Element(s)).concat(extra);
  let visibility, mutation;
  const docEvents = {}, winEvents = {};
  const document = {
    hidden: false, body: {}, querySelectorAll: selector => elements.filter(e => e.matches(selector)),
    addEventListener: (name, cb) => docEvents[name] = cb
  };
  let timer;
  const window = { addEventListener: (name, cb) => winEvents[name] = cb, matchMedia: () => ({ matches: touch }) };
  class IntersectionObserver {
    constructor(cb, options) { this.cb=cb; this.options=options; this.targets=new Set(); visibility=this; }
    observe(el) { this.targets.add(el); }
    unobserve(el) { this.targets.delete(el); }
    signal(el, shown) { this.cb([{target:el,isIntersecting:shown,intersectionRatio:shown?1:0}]); }
  }
  class MutationObserver {
    constructor(cb) { mutation=cb; }
    observe() {}
  }
  window.IntersectionObserver=IntersectionObserver; window.MutationObserver=MutationObserver;
  vm.runInNewContext(script,{window,document,IntersectionObserver,MutationObserver, setTimeout: cb => {timer=cb;return 1;}, clearTimeout: () => {timer=null;} });
  return {elements, visibility, mutate: records=>mutation(records),document,docEvents,winEvents, settleScroll: () => timer?.()};
}
test('all animated targets are initially suspended; only visible elements resume', () => {
  const {elements,visibility} = setup();
  assert.equal(visibility.targets.size,4);
  assert.ok(elements.every(paused));
  visibility.signal(elements[0],true);
  assert.equal(paused(elements[0]),false);
  assert.ok(elements.slice(1).every(paused));
  visibility.signal(elements[0],false);
  assert.ok(paused(elements[0]));
});
test('hidden tabs and bfcache pause all, with visible-only restoration', () => {
  const {elements,visibility,document,docEvents,winEvents}=setup();
  visibility.signal(elements[2],true);
  document.hidden=true; docEvents.visibilitychange();
  assert.ok(elements.every(paused));
  document.hidden=false; docEvents.visibilitychange();
  assert.equal(paused(elements[2]),false);
  winEvents.pagehide(); assert.ok(elements.every(paused));
  winEvents.pageshow(); assert.equal(paused(elements[2]),false);
  assert.equal(paused(elements[1]),true);
});
test('runtime inserted CTA is observed and removed CTA is released', () => {
  const {elements,visibility,mutate}=setup();
  const cta = new Element('.archive-cta');
  mutate([{addedNodes:[cta],removedNodes:[]}]);
  assert.ok(visibility.targets.has(cta));
  assert.ok(paused(cta));
  visibility.signal(cta,true);
  assert.equal(paused(cta),false);
  elements[0].isConnected=false;
  mutate([{addedNodes:[],removedNodes:[elements[0]]}]);
  assert.equal(visibility.targets.has(elements[0]),false);
});
test('paint-heavy pseudo effects are covered, including important footer shorthand', () => {
  assert.match(css, /\[data-sss-perf-paused\]::before/);
  assert.match(css, /\[data-sss-perf-paused\]::after/);
  assert.match(css, /\[data-sss-perf-paused\] \.sss-neon-tube::before/);
  assert.match(css, /\[data-sss-perf-paused\] \.sss-neon-tube::after/);
  assert.match(css, /\.archive-cta\.archive-cta\[data-sss-perf-paused\]::after\s*\{\s*animation-play-state:paused!important/);
});

test('touch scroll temporarily pauses decoration without changing desktop behavior', () => {
  const {elements,visibility,winEvents,settleScroll}=setup(true);
  visibility.signal(elements[0],true);
  winEvents.scroll();
  assert.ok(elements.every(paused));
  visibility.signal(elements[1],true);
  assert.equal(paused(elements[1]),true);
  winEvents.scroll(); settleScroll();
  assert.equal(paused(elements[0]),false);
  assert.equal(paused(elements[1]),false);
  assert.equal(paused(elements[2]),true);
  const desktop=setup(false);
  desktop.visibility.signal(desktop.elements[0],true);
  desktop.winEvents.scroll();
  assert.equal(paused(desktop.elements[0]),false);
});

test('visible neon CTAs continue through touch scrolling; offscreen and hidden still pause', () => {
  const {elements,visibility,mutate,document,docEvents,winEvents,settleScroll}=setup(true);
  const about=new Element('.archive-cta', '#about .sss-community-cta.archive-cta');
  const community=new Element('.archive-cta', '#community .sss-community-cta.archive-cta');
  mutate([{addedNodes:[about,community],removedNodes:[]}]);
  visibility.signal(about,true);
  visibility.signal(elements[0],true);
  winEvents.scroll();
  assert.equal(paused(about),false);
  assert.equal(paused(community),true);
  assert.equal(paused(elements[0]),true);
  // A featured button entering the viewport mid-scroll immediately animates.
  visibility.signal(community,true);
  assert.equal(paused(community),false);
  visibility.signal(about,false);
  assert.equal(paused(about),true);
  winEvents.scroll();
  assert.equal(paused(community),false);
  settleScroll();
  assert.equal(paused(community),false);
  assert.equal(paused(elements[0]),false);
  winEvents.scroll();
  document.hidden=true; docEvents.visibilitychange();
  assert.ok(paused(community));
  document.hidden=false; docEvents.visibilitychange();
  assert.equal(paused(community),false);
  winEvents.pagehide(); assert.ok(paused(community));
  winEvents.pageshow(); assert.equal(paused(community),false);
});

test('neon CTA lights once mostly visible and resets only after leaving the screen', () => {
  const cta=new Element('.archive-cta','#about .sss-community-cta.archive-cta'); cta.dataset={};
  const {visibility}=setup(false,[cta]);
  const at=(ratio,shown=ratio>0)=>visibility.cb([{target:cta,isIntersecting:shown,intersectionRatio:ratio}]);
  assert.ok(visibility.targets.has(cta));
  assert.equal(cta.dataset.neon,'off');
  at(.3); assert.equal(cta.dataset.neon,'off');
  at(.7); assert.equal(cta.dataset.neon,'on');
  at(.3); assert.equal(cta.dataset.neon,'on');
  at(0); assert.equal(cta.dataset.neon,'off');
  at(1); assert.equal(cta.dataset.neon,'on');
});

test('neon tube is used by both home CTAs and respects reduced motion', () => {
  const source=readFileSync(join(root,'css/home-community-cinematic-v2.css'),'utf8');
  assert.match(source,/sss-neon-power \.9s linear both,sss-neon-breathe 4\.8s/);
  assert.match(source,/archive-cta-label\{animation:none!important;opacity:1!important\}/);
  for(const file of ['index.html','en/index.html']) {
    const html=readFileSync(join(root,file),'utf8');
    assert.equal((html.match(/class="sss-neon-tube"/g)||[]).length,2);
    assert.doesNotMatch(html,/sss-community-(?:aurora|orbit)/);
    assert.match(html,/home-ui\.bundle\.css\?v=20261228-neon-tube-v1/);
    assert.match(html,/button-glow\.css\?v=20261228-neon-tube-v1/);
    assert.match(html,/home-performance\.js\?v=20261228-neon-tube-v1/);
  }
});
