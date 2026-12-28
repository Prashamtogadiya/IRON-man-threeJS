// Translates the game's GLSL into WGSL, so the WebGPU version shows exactly the same materials from the same source.
// Covers the subset the shaders in this project use: functions, globals, loops, ternaries, swizzles, matrices, textures.
const W = { float: 'f32', int: 'i32', uint: 'u32', bool: 'bool', vec2: 'vec2f', vec3: 'vec3f', vec4: 'vec4f', ivec2: 'vec2i', ivec3: 'vec3i', bvec3: 'vec3<bool>', mat2: 'mat2x2f', mat3: 'mat3x3f', mat4: 'mat4x4f', void: '' };
const TYPES = new Set([...Object.keys(W), 'sampler2D', 'sampler2DArray']), dim = (t) => (/^[ib]?vec(\d)$/.exec(t)?.[1] ?? 0) | 0, vec = (n) => (n === 1 ? 'float' : 'vec' + n), isI = (t) => t === 'int' || t === 'uint' || t?.startsWith('ivec');
export const wgslType = (t) => W[t];

export function preprocess(src, defs = {}) {
  const D = { ...defs }, out = [], st = []; const on = () => st.every((s) => s.on);
  const cond = (e) => !!Function(`return (${e.replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => (n in D ? '1' : '0')).replace(/\b[A-Za-z_]\w*\b/g, (n) => (n in D ? D[n] || '1' : '0'))})`)();
  for (let l of src.replace(/\/\*[\s\S]*?\*\//g, ' ').split('\n')) {
    const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(l); if (!m) { if (!on()) continue; l = l.replace(/\/\/.*/, ''); for (const k in D) if (D[k] && l.includes(k)) l = l.replace(new RegExp(`\\b${k}\\b`, 'g'), D[k]); out.push(l); continue; }
    const [, d, a] = m; if (d === 'ifdef') st.push({ on: a.trim() in D }); else if (d === 'ifndef') st.push({ on: !(a.trim() in D) }); else if (d === 'if') st.push({ on: cond(a) }); else if (d === 'else') { const s = st.at(-1); s.on = !s.on; } else if (d === 'endif') st.pop();
    else if (on() && d === 'define') { const q = /^(\w+)\s*(.*)$/.exec(a); D[q[1]] = q[2].replace(/\/\/.*/, '').trim(); }
  }
  return out.join('\n');
}
const lex = (s) => { const r = /\s+|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(<=|>=|==|!=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|[-+*/%<>=!?:;,.(){}[\]&|^])/gy, o = []; let m; while (r.lastIndex < s.length) { const at = r.lastIndex; if (!(m = r.exec(s))) throw Error('GLSL: cannot read "' + s.slice(at, at + 30) + '"'); if (m[1]) o.push({ t: 'n', v: m[1] }); else if (m[2]) o.push({ t: 'i', v: m[2] }); else if (m[3]) o.push({ t: 'p', v: m[3] }); } return o; };

/** Parses source into { functions, globals, uniforms, varyings, attributes }. Statements for a slot can be parsed separately. */
class Parser {
  constructor(src) { this.k = lex(src); this.i = 0; }
  get c() { return this.k[this.i]; } is(v) { return this.c?.v === v && this.c.t !== 'n'; } take(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.take(v)) throw Error(`GLSL: expected ${v} near "${this.k.slice(Math.max(0, this.i - 6), this.i + 6).map((x) => x.v).join(' ')}"`); }
  id() { const c = this.c; if (c?.t !== 'i') throw Error('GLSL: name expected near ' + this.k.slice(this.i - 4, this.i + 4).map((x) => x.v).join(' ')); this.i++; return c.v; }
  qual() { const q = new Set(); while (['const', 'uniform', 'varying', 'attribute', 'mediump', 'highp', 'lowp', 'in', 'out', 'inout'].includes(this.c?.v)) q.add(this.id()); return q; }
  top() {
    const P = { fn: [], glob: [], uni: {}, vary: {}, attr: {} };
    while (this.c) { if (this.take(';')) continue; const q = this.qual(), t = this.id(); let n = this.id();
      if (this.is('(')) { this.need('('); const a = []; while (!this.is(')')) { const aq = this.qual(), at = this.id(); if (at === 'void') break; a.push({ t: at, n: this.id(), out: aq.has('out') || aq.has('inout') }); this.take(','); } this.need(')'); if (this.take(';')) continue; P.fn.push({ t, n, a, body: this.block() }); continue; }
      for (;;) { let size = 0, init = null; if (this.take('[')) { size = +this.k[this.i++].v; this.need(']'); } if (this.take('=')) init = this.assign(); if (q.has('uniform')) P.uni[n] = { t, size }; else if (q.has('varying')) P.vary[n] = t; else if (q.has('attribute')) P.attr[n] = t; else P.glob.push({ t, n, init, k: q.has('const') }); if (!this.take(',')) break; n = this.id(); } this.need(';'); }
    return P;
  }
  all() { const o = []; while (this.c) o.push(this.stmt()); return o; }
  block() { this.need('{'); const o = []; while (!this.is('}')) o.push(this.stmt()); this.need('}'); return o; }
  body() { return this.is('{') ? this.block() : [this.stmt()]; }
  isDecl() { const c = this.c, n = this.k[this.i + 1]; return c?.v === 'const' || (c?.t === 'i' && TYPES.has(c.v) && n?.t === 'i'); }
  decl() { const q = this.qual(), t = this.id(), d = []; do { const n = this.id(); d.push({ n, init: this.take('=') ? this.assign() : null }); } while (this.take(',')); return { s: 'decl', t, d, k: q.has('const') }; }
  stmt() {
    if (this.take(';')) return { s: 'none' }; if (this.is('{')) return { s: 'block', b: this.block() };
    if (this.take('if')) { this.need('('); const c = this.expr(); this.need(')'); const a = this.body(), b = this.take('else') ? this.body() : null; return { s: 'if', c, a, b }; }
    if (this.take('for')) { this.need('('); const i = this.isDecl() ? this.decl() : { s: 'expr', e: this.expr() }; this.need(';'); const c = this.expr(); this.need(';'); const u = this.expr(); this.need(')'); return { s: 'for', i, c, u, b: this.body() }; }
    if (this.take('return')) { const e = this.is(';') ? null : this.expr(); this.need(';'); return { s: 'return', e }; }
    for (const w of ['discard', 'break', 'continue']) if (this.take(w)) { this.need(';'); return { s: w }; }
    if (this.isDecl()) { const d = this.decl(); this.need(';'); return d; } const e = this.expr(); this.need(';'); return { s: 'expr', e };
  }
  expr() { const a = [this.assign()]; while (this.take(',')) a.push(this.assign()); return a.length > 1 ? { x: 'seq', a } : a[0]; }
  assign() { const l = this.tern(); for (const o of ['=', '+=', '-=', '*=', '/=']) if (this.take(o)) return { x: 'set', o, l, r: this.assign() }; return l; }
  tern() { const c = this.bin(0); if (!this.take('?')) return c; const a = this.assign(); this.need(':'); return { x: 'if', c, a, b: this.assign() }; }
  bin(p) { const L = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']]; if (p === L.length) return this.un(); let l = this.bin(p + 1); for (;;) { const o = L[p].find((v) => this.is(v)); if (!o) return l; this.i++; l = { x: 'bin', o, l, r: this.bin(p + 1) }; } }
  un() { for (const o of ['-', '!', '+', '++', '--']) if (this.take(o)) { const e = this.un(); return o.length > 1 ? { x: 'set', o: o[0] + '=', l: e, r: { x: 'num', v: '1' } } : o === '+' ? e : { x: 'un', o, e }; } return this.post(); }
  post() { let e; const c = this.c; if (this.take('(')) { e = { x: 'par', e: this.expr() }; this.need(')'); } else if (c.t === 'n') { this.i++; e = { x: 'num', v: c.v }; } else { const n = this.id(); if (this.take('(')) { const a = []; while (!this.is(')')) { a.push(this.assign()); this.take(','); } this.need(')'); e = { x: 'call', n, a }; } else e = { x: 'id', n }; }
    for (;;) { if (this.take('.')) e = { x: 'dot', e, f: this.id() }; else if (this.take('[')) { e = { x: 'idx', e, i: this.expr() }; this.need(']'); } else if (this.take('++')) e = { x: 'set', o: '+=', l: e, r: { x: 'num', v: '1' } }; else if (this.take('--')) e = { x: 'set', o: '-=', l: e, r: { x: 'num', v: '1' } }; else return e; } }
}
export const parseTop = (s) => new Parser(s).top(), parseBody = (s) => new Parser(s).all();

const SAME = new Set(['abs', 'floor', 'fract', 'sqrt', 'exp', 'log', 'sin', 'cos', 'tan', 'asin', 'acos', 'sign', 'normalize', 'ceil', 'reflect', 'refract', 'fwidth', 'exp2', 'log2', 'transpose', 'round']), SPLAT = new Set(['min', 'max', 'clamp', 'step', 'smoothstep', 'pow', 'mix', 'mod']);
const HELP = { mod_1: 'fn mod_1(a:f32,b:f32)->f32{return a-b*floor(a/b);}', mod_2: 'fn mod_2(a:vec2f,b:vec2f)->vec2f{return a-b*floor(a/b);}', mod_3: 'fn mod_3(a:vec3f,b:vec3f)->vec3f{return a-b*floor(a/b);}', mod_4: 'fn mod_4(a:vec4f,b:vec4f)->vec4f{return a-b*floor(a/b);}' };

/**
 * Emits WGSL. pre: prefix for module-level names. env.names: module-level names with types. env.uni: uniform name -> { t, size }.
 * Uniform and texture references are written as @{name} and filled in when the material is built.
 */
export class Emitter {
  constructor(pre, env, fragment) { this.p = pre; this.env = env; this.frag = fragment; this.help = new Set(); this.used = new Set(); this.fns = {}; this.tmp = 0; this.readsG = new Set(); }
  scope() { this.sc.push({}); } end() { this.sc.pop(); }
  find(n) { for (let i = this.sc.length - 1; i >= 0; i--) if (n in this.sc[i]) return this.sc[i][n]; return null; }
  local(n, t) { const o = { t, w: `${n}_${this.tmp++}` }; this.sc.at(-1)[n] = o; return o.w; }
  line(s) { this.o.push(s); }
  fn(f) {
    this.fns[f.n] = f; this.sc = [{}]; this.o = []; this.ret = f.t; const args = [], pro = [];
    for (const a of f.a) { if (a.t.startsWith('sampler')) { this.sc[0][a.n] = { t: a.t, tex: true }; continue; } const w = this.local(a.n, a.t); args.push(`${w}p:${W[a.t]}`); pro.push(`var ${w}=${w}p;`); }
    const save = this.o; this.stmts(f.body); return `fn ${this.p}${f.n}${f.sfx ?? ''}(${args})${f.t === 'void' ? '' : '->' + W[f.t]}{${pro.join('')}\n${save.join('\n')}\n}`;
  }
  /** Statements that share module-level variables with the other slots of the same shader. hoist: names declared at depth 0. */
  slot(body, hoist) { this.sc = [{}]; this.o = []; this.ret = 'void'; this.hoist = hoist; this.depth0 = true; for (const s of body) this.stmt(s, true); this.hoist = null; return this.o.join('\n'); }
  stmts(b) { this.scope(); for (const s of b) this.stmt(s); this.end(); }
  stmt(s, top = false) {
    if (s.s === 'none') return;
    if (s.s === 'decl') { for (const d of s.d) { const e = d.init && this.to(this.e(d.init), s.t); if (top && this.hoist) { this.hoist[d.n] = s.t; this.env.names[d.n] = s.t; if (e) this.line(`${this.p}${d.n}=${e};`); } else { const w = this.local(d.n, s.t); this.line(`var ${w}:${W[s.t]}${e ? '=' + e : ''};`); } } return; }
    if (s.s === 'expr') return this.eff(s.e); if (s.s === 'block') { this.line('{'); this.stmts(s.b); this.line('}'); return; }
    if (s.s === 'if') { this.line(`if(${this.e(s.c).c}){`); this.stmts(s.a); if (s.b) { this.line('}else{'); this.stmts(s.b); } this.line('}'); return; }
    if (s.s === 'for') { this.scope(); this.line('{'); this.stmt(s.i); this.line('loop{'); this.line(`if(!(${this.e(s.c).c})){break;}`); this.stmts(s.b); this.line('continuing{'); this.eff(s.u); this.line('}}}'); this.end(); return; }
    if (s.s === 'return') return this.line(s.e ? `return ${this.to(this.e(s.e), this.ret)};` : 'return;'); this.line(s.s + ';');
  }
  eff(e) {
    if (e.x === 'seq') return e.a.forEach((a) => this.eff(a)); if (e.x === 'par') return this.eff(e.e); if (e.x !== 'set') return this.line((e.x === 'call' && this.fns[e.n]?.t === 'void' ? '' : '_=') + this.e(e).c + ';');
    const l = this.e(e.l, true); let r = this.e(e.r); const op = e.o === '=' ? '' : e.o[0];
    if (e.l.x === 'dot' && e.l.f.length > 1) { const t = `t_${this.tmp++}`, b = this.e(e.l.e, true); const val = op ? `${l.c}${op}(${r.c})` : this.to(r, l.t); this.line(`let ${t}=${val};`); [...e.l.f].forEach((f, i) => this.line(`${b.c}.${'xyzw'['xyzwrgba'.indexOf(f) % 4]}=${t}.${'xyzw'[i]};`)); return; }
    this.line(op ? `${l.c}=${this.to({ c: `${l.c}${op}(${r.c === '1' && !isI(l.t) ? '1.' : isI(l.t) ? r.c : this.fl(r)})`, t: l.t }, l.t)};` : `${l.c}=${this.to(r, l.t)};`);
  }
  fl(r) { return r.t === 'int' && /^\d+$/.test(r.c) ? r.c + '.' : r.c; }
  to(e, t) { if (e.t === t || !W[t]) return e.c; if (t === 'float' && isI(e.t)) return /^\d+$/.test(e.c) ? e.c + '.' : `f32(${e.c})`; if (t === 'int' && e.t === 'float') return `i32(${e.c})`; if (dim(t) && e.t === 'float') return `${W[t]}(${e.c})`; return e.c; }
  dot(e, f) { const n = f.length, m = [...f].map((c) => 'xyzw'['xyzwrgba'.indexOf(c) % 4] ?? 'xy'['st'.indexOf(c)]).join(''); return { c: `${e.c}.${m}`, t: isI(e.t) ? (n === 1 ? 'int' : 'ivec' + n) : vec(n) }; }
  e(e) {
    switch (e.x) {
      case 'num': return { c: e.v, t: /[.eE]/.test(e.v) ? 'float' : 'int' };
      case 'par': { const r = this.e(e.e); return { c: `(${r.c})`, t: r.t }; }
      case 'id': { const l = this.find(e.n); if (l) return { c: l.tex ? e.n : l.w, t: l.t, tex: l.tex }; if (e.n === 'true' || e.n === 'false') return { c: e.n, t: 'bool' }; const u = this.env.uni[e.n]; if (u) { this.used.add(e.n); return { c: `@{${e.n}}`, t: u.t, uni: e.n, arr: u.size }; } const g = this.env.names[e.n]; if (!g) throw Error('GLSL: unknown name ' + e.n); this.readsG.add(e.n); return { c: this.p + e.n, t: g }; }
      case 'un': { const r = this.e(e.e); return { c: `(${e.o}${r.c})`, t: r.t }; }
      case 'bin': return this.bin(e);
      case 'dot': return this.dot(this.e(e.e), e.f);
      case 'idx': { const b = this.e(e.e), i = this.e(e.i); if (b.arr) return { c: `${b.c}[${this.to(i, 'int')}]${b.t === 'vec4' ? '' : '.' + 'xyz'.slice(0, dim(b.t) || 1)}`, t: b.t }; return { c: `${b.c}[${this.to(i, 'int')}]`, t: b.t.startsWith('mat') ? 'vec' + b.t[3] : 'float' }; }
      case 'if': return this.pick(e);
      case 'call': return this.call(e);
      case 'set': this.eff(e); return this.e(e.l); // an assignment used as a value: do it first, then read it back
    } throw Error('GLSL: cannot translate ' + e.x);
  }
  bin(e) {
    let a = this.e(e.l), b = this.e(e.r); const o = e.o; if (o === '&&' || o === '||') return { c: `(${a.c}${o}${b.c})`, t: 'bool' };
    if (isI(a.t) !== isI(b.t)) { if (a.t === 'int') a = { c: this.to(a, 'float'), t: 'float' }; if (b.t === 'int') b = { c: this.to(b, 'float'), t: 'float' }; }
    if (['==', '!=', '<', '>', '<=', '>='].includes(o)) return { c: `(${a.c}${o}${b.c})`, t: 'bool' };
    let t = a.t; if (a.t.startsWith('mat') || b.t.startsWith('mat')) t = dim(a.t) ? a.t : dim(b.t) ? b.t : a.t.startsWith('mat') ? a.t : b.t; else if (dim(b.t) > dim(a.t)) t = b.t; return { c: `(${a.c}${o}${b.c})`, t };
  }
  /** Branches that call functions become a real if, so the side that is not needed costs nothing. */
  pick(e) {
    const heavy = (x) => x && typeof x === 'object' && ((x.x === 'call' && (this.fns[x.n] || /^texture|^texel/.test(x.n))) || x.x === 'set' || Object.values(x).some((v) => (Array.isArray(v) ? v.some(heavy) : heavy(v)))), c = this.e(e.c);
    if (!heavy(e.a) && !heavy(e.b)) { const a = this.e(e.a), b = this.e(e.b), t = dim(a.t) >= dim(b.t) ? (a.t === 'int' ? b.t : a.t) : b.t; return { c: `select(${this.to(b, t)},${this.to(a, t)},${c.c})`, t }; }
    const v = `t_${this.tmp++}`, keep = this.o; this.o = []; const a = this.e(e.a), oa = this.o; this.o = []; const b = this.e(e.b), ob = this.o; this.o = keep; const t = dim(a.t) >= dim(b.t) ? (a.t === 'int' ? b.t : a.t) : b.t;
    this.line(`var ${v}:${W[t]}; if(${c.c}){`); this.o.push(...oa, `${v}=${this.to(a, t)};`, '}else{', ...ob, `${v}=${this.to(b, t)};`, '}'); return { c: v, t };
  }
  call(e) {
    const n = e.n; if (n in W) return this.make(n, e.a.map((a) => this.e(a))); if (/^texture|^texel/.test(n)) return this.tex(n, e.a);
    const f = this.fns[n]; if (f) { const s = f.a.findIndex((a) => a.t.startsWith('sampler')); let sfx = ''; if (s >= 0) sfx = '_t_' + this.texName(e.a[s]); const args = e.a.flatMap((a, i) => (f.a[i].t.startsWith('sampler') ? [] : [this.to(this.e(a), f.a[i].t)])); return { c: `${this.p}${n}${sfx}(${args})`, t: f.t }; }
    let a = e.a.map((x) => this.e(x)).map((x) => (x.t === 'int' && n !== 'int' ? { c: this.to(x, 'float'), t: 'float' } : x)); const N = Math.max(...a.map((x) => dim(x.t))), T = N ? 'vec' + N : 'float';
    if (n === 'dFdx') return { c: `dpdx(${a[0].c})`, t: a[0].t }; if (n === 'dFdy') return { c: `dpdy(${a[0].c})`, t: a[0].t }; if (n === 'length' || n === 'distance' || n === 'dot') return { c: `${n}(${a.map((x) => x.c)})`, t: 'float' }; if (n === 'cross') return { c: `cross(${a[0].c},${a[1].c})`, t: 'vec3' };
    if (n === 'atan') return a.length > 1 ? { c: `atan2(${a[0].c},${a[1].c})`, t: a[0].t } : { c: `atan(${a[0].c})`, t: a[0].t }; if (n === 'inversesqrt') return { c: `inverseSqrt(${a[0].c})`, t: a[0].t };
    if (SPLAT.has(n)) { const v = a.map((x) => this.to(x, T)); if (n === 'mod') { this.help.add('mod_' + (N || 1)); return { c: `${this.p}mod_${N || 1}(${v})`, t: T }; } if (n === 'pow') v[0] = `max(${v[0]},${this.to({ c: '0.', t: 'float' }, T)})`; return { c: `${n}(${v})`, t: T }; } if (SAME.has(n)) return { c: `${n}(${a.map((x) => x.c)})`, t: a[0].t };
    throw Error('GLSL: unknown function ' + n);
  }
  make(t, a) {
    if (!dim(t) && !t.startsWith('mat')) return { c: `${W[t]}(${a.map((x) => x.c)})`, t }; if (a.length === 1 && dim(a[0].t) > dim(t) && dim(t)) return this.dot(a[0], 'xyzw'.slice(0, dim(t)));
    if (t === 'mat3' && a.length === 1 && a[0].t === 'mat4') return { c: `mat3x3f(${[0, 1, 2].map((i) => `${a[0].c}[${i}].xyz`)})`, t }; if (t === 'mat4' && a.length === 1 && a[0].t === 'mat3') return { c: `mat4x4f(${[0, 1, 2].map((i) => `vec4f(${a[0].c}[${i}],0.)`)},vec4f(0.,0.,0.,1.))`, t };
    return { c: `${W[t]}(${a.map((x) => (isI(t) ? x.c : x.t === 'int' ? this.to(x, 'float') : x.c))})`, t };
  }
  texName(a) { const r = this.e(a); return r.uni ?? this.bind?.[a.n] ?? a.n; }
  tex(n, a) {
    const s = this.texName(a[0]), T = `@{${s}}`, S = `@{${s}:s}`; this.used.add(s); const arr = this.env.uni[s]?.t === 'sampler2DArray', x = a.slice(1).map((q) => this.e(q));
    if (n === 'texelFetch') return { c: `textureLoad(${T},${x[0].c},${this.to(x[1], 'int')})`, t: 'vec4' }; let uv = x[0].c, layer = ''; if (arr) { const v = `t_${this.tmp++}`; this.line(`let ${v}=${uv};`); uv = `${v}.xy`; layer = `,i32(${v}.z+.5)`; } uv = `@{${s}:uv}(${uv})`;
    if (n === 'textureGrad') return { c: `textureSampleGrad(${T},${S},${uv}${layer},${x[1].c},${x[2].c})`, t: 'vec4' }; if (n === 'textureLod') return { c: `textureSampleLevel(${T},${S},${uv}${layer},${x[1].c})`, t: 'vec4' };
    return { c: this.frag ? `textureSample(${T},${S},${uv}${layer})` : `textureSampleLevel(${T},${S},${uv}${layer},0.)`, t: 'vec4' };
  }
  helpers() { return [...this.help].map((h) => HELP[h].replaceAll(h, this.p + h)); }
}
