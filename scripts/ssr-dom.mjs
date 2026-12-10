// 미리 그리기(render.mjs)용 아주 작은 가짜 DOM.
// assets/app.js가 쓰는 기능만 흉내 낸다: createElement, getElementById,
// append/replaceChildren, setAttribute, className, textContent, hidden, querySelector(.클래스/#아이디/태그).
// 바깥 패키지 없이 Node만으로 돌린다.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

export function escText(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function escAttr(s) {
  return escText(s).replace(/"/g, '&quot;');
}

export class FNode {
  constructor() { this.parentNode = null; }
  remove() {
    if (!this.parentNode) return;
    const kids = this.parentNode.childNodes;
    const i = kids.indexOf(this);
    if (i >= 0) kids.splice(i, 1);
    this.parentNode = null;
  }
}

export class FText extends FNode {
  constructor(data) { super(); this.data = String(data); }
  get textContent() { return this.data; }
  toHTML() { return escText(this.data); }
}

function matches(node, sel) {
  if (!(node instanceof FElement)) return false;
  if (sel.startsWith('#')) return node.getAttribute('id') === sel.slice(1);
  if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
  return node.tagName === sel.toLowerCase();
}

export class FElement extends FNode {
  constructor(doc, tag) {
    super();
    this.ownerDocument = doc;
    this.tagName = String(tag).toLowerCase();
    this.attrs = new Map();
    this.childNodes = [];
    this.value = '';
    const self = this;
    this.classList = {
      list: () => (self.attrs.get('class') || '').split(/\s+/).filter(Boolean),
      contains: (c) => self.classList.list().includes(c),
      add: (...cs) => self.setAttribute('class', [...new Set([...self.classList.list(), ...cs])].join(' ')),
      remove: (...cs) => self.setAttribute('class', self.classList.list().filter((x) => !cs.includes(x)).join(' ')),
      toggle: (c, on) => {
        const want = on === undefined ? !self.classList.contains(c) : !!on;
        if (want) self.classList.add(c); else self.classList.remove(c);
        return want;
      },
    };
  }

  get children() { return this.childNodes.filter((n) => n instanceof FElement); }
  get className() { return this.attrs.get('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get id() { return this.attrs.get('id') || ''; }
  set id(v) { this.setAttribute('id', v); }
  get hidden() { return this.attrs.has('hidden'); }
  set hidden(v) { if (v) this.attrs.set('hidden', ''); else this.attrs.delete('hidden'); }

  setAttribute(k, v) {
    k = String(k).toLowerCase();
    this.attrs.set(k, String(v));
    if (k === 'id') this.ownerDocument._ids.set(String(v), this);
  }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  addEventListener() {}
  removeEventListener() {}

  _adopt(n) {
    const node = n instanceof FNode ? n : new FText(n);
    node.remove();
    node.parentNode = this;
    return node;
  }
  append(...nodes) { for (const n of nodes) this.childNodes.push(this._adopt(n)); }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...nodes) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }

  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { this.replaceChildren(String(v ?? '')); }

  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (matches(c, sel)) out.push(c);
        if (c instanceof FElement) walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }

  get innerHTML() { return this.childNodes.map((n) => n.toHTML()).join(''); }
  toHTML() {
    const attrs = [...this.attrs].map(([k, v]) => (v === '' && k === 'hidden' ? ` ${k}` : ` ${k}="${escAttr(v)}"`)).join('');
    if (VOID.has(this.tagName)) return `<${this.tagName}${attrs}>`;
    return `<${this.tagName}${attrs}>${this.innerHTML}</${this.tagName}>`;
  }
}

export class FDocument {
  constructor() { this._ids = new Map(); }
  createElement(tag) { return new FElement(this, tag); }
  createTextNode(t) { return new FText(t); }
  getElementById(id) {
    // 미리 만들어 두지 않은 칸은 빈 div로 만들어 준다(화면 틀의 칸들).
    if (!this._ids.has(id)) this.createElement('div').setAttribute('id', id);
    return this._ids.get(id);
  }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  addEventListener() {}
}
