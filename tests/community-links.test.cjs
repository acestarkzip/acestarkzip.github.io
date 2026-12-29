// Runs the post text functions of community/community.js against a tiny DOM.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../community/community.js"), "utf8");
const part = (from, to) => source.slice(source.indexOf(from), source.indexOf(to));
class El {
  constructor(tag) { this.tag = tag; this.children = []; }
  set textContent(value) { this.children = [String(value)]; }
  get textContent() { return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); }
  append(...items) { this.children.push(...items.filter((i) => i !== "")); }
  get lastElementChild() { return this.children.filter((c) => c instanceof El).at(-1); }
  all(tag) { return this.children.flatMap((c) => (c instanceof El ? [...(c.tag === tag ? [c] : []), ...c.all(tag)] : [])); }
}
const { fillBody, plainText } = new Function("document",
  part("  function node(", "  function button(") + part("  function safeSourceUrl(", "  function syncSourceFields(") +
  part("  // Post text marks:", "  // Adds a picture to the article card") + "return { fillBody, plainText };"
)({ createElement: (tag) => new El(tag) });
const render = (text) => { const body = new El("p"); fillBody(body, text); return body; };
const links = (text) => render(text).all("a").map((a) => [a.textContent, a.href, a.target]);

test("plain addresses become links; outside ones open in a new tab", () => {
  const [a] = render("논문: https://arxiv.org/abs/2609.31699").all("a");
  assert.equal(a.href, "https://arxiv.org/abs/2609.31699");
  assert.equal(a.target, "_blank");
  assert.equal(a.rel, "noopener noreferrer nofollow ugc");
  const [own] = render("https://www.sssrobotics.com/archive/x/").all("a");
  assert.equal(own.target, undefined);
  assert.equal(own.rel, undefined);
  assert.equal(render("https://notsssrobotics.com/").all("a")[0].target, "_blank");
});
test("sentence punctuation and Korean particles stay outside", () => {
  assert.equal(links("(https://a.com/b).")[0][1], "https://a.com/b");
  assert.equal(links("https://a.com/b에서 확인")[0][1], "https://a.com/b");
  assert.equal(links("https://en.wikipedia.org/wiki/Spot_(robot)")[0][0], "https://en.wikipedia.org/wiki/Spot_(robot)");
  assert.equal(render("(https://a.com/b).").textContent, "(https://a.com/b).");
});
test("title links", () => {
  assert.deepEqual(links("기사: [서울신문](https://a.com/x?id=1&b=2) / [위키](https://a.com/S_(r))"),
    [["서울신문", "https://a.com/x?id=1&b=2", "_blank"], ["위키", "https://a.com/S_(r)", "_blank"]]);
  assert.equal(links("[https://bank.com](https://evil.example/)")[0][0], "https://evil.example/");
});
test("unsafe addresses stay text", () => {
  for (const text of ["[x](javascript:alert(1))", "javascript:alert(1)", "https://user:pw@evil.example/", "[x](https://user:pw@evil.example/)", "[x](data:text/html,1)"]) {
    assert.equal(links(text).length, 0, text);
    assert.equal(render(text).textContent, text);
  }
});
test("links work inside bold, callouts and headings", () => {
  for (const text of ["앞 **[a](https://a.com/)** 뒤", "> [a](https://a.com/)", "**[a](https://a.com/)**", "앞 **https://a.com/** 뒤"])
    assert.equal(links(text)[0]?.[1], "https://a.com/", text);
  assert.equal(render("**배울 점**\n• 하나").all("strong")[0].textContent, "배울 점");
});
test("list previews show titles, not marks", () => {
  assert.equal(plainText("> **[서울신문](https://a.com/x)** 보기"), "서울신문 보기");
  assert.equal(plainText("기사 [서울신문](https://a.co", true), "기사 서울신문");
});
