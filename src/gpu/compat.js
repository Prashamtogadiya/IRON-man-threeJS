import * as T from 'three/webgpu';
import { attribute, frontFacing, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, modelNormalMatrix, modelViewMatrix, modelWorldMatrix, positionGeometry, positionLocal, positionWorld, positionView, normalGeometry, normalView, normalViewGeometry, normalLocal, transformNormal, instanceColor, uv, vertexIndex, vertexColor, materialReference, reference, referenceAttribute, diffuseColor, materialEmissive, materialRoughness, materialMetalness, varying, screenSize, vec2, vec3, vec4, mat3, float, int, uniform, Fn, nodeObject, renderGroup, normalWorld, pmremTexture, max, acesFilmicToneMapping, sRGBTransferOETF } from 'three/tsl';
import { preprocess, parseTop, parseBody, Emitter, wgslType } from './glsl.js';

// The game patches these pieces of three's built-in shaders by text. Here they are only markers and carriers.
export const ShaderChunk = { lights_pars_begin: '', lights_fragment_begin: 'getDirectionalLightInfo( directionalLight, directLight );vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', normal_fragment_begin: '~~FLAT~~ gl_FrontFacing ? 1.0 : - 1.0' };
const V = ['common', 'beginnormal_vertex', 'begin_vertex', 'project_vertex'], F = ['common', 'color_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_begin', 'normal_fragment_maps', 'clearcoat_normal_fragment_begin', 'emissivemap_fragment'];
const mark = (l) => l.map((c) => `\n$$${c}$$\n#include <${c}>\n`).join('') + '\n$$end$$\n', cut = (s, l) => Object.fromEntries(l.map((c) => { const m = new RegExp(`\\$\\$${c}\\$\\$([\\s\\S]*?)(?=\\$\\$(?:${l.join('|')}|end)\\$\\$)`).exec(s); return [c, (m?.[1] ?? '').trim()]; }));
const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return ((a >>> 0) * 4096 + (b >>> 0)).toString(36); };

/** Names the shaders may use without declaring them, and where they come from in the node system. */
const mvNormal = mat3(cameraViewMatrix).mul(modelNormalMatrix);
const BUILTIN = {
  vertex: { position: ['vec3', positionGeometry], normal: ['vec3', normalGeometry], uv: ['vec2', uv()], modelMatrix: ['mat4', modelWorldMatrix], viewMatrix: ['mat4', cameraViewMatrix], projectionMatrix: ['mat4', cameraProjectionMatrix], modelViewMatrix: ['mat4', cameraViewMatrix.mul(modelWorldMatrix)], normalMatrix: ['mat3', mvNormal], cameraPosition: ['vec3', cameraPosition], instanceMatrix: ['mat4', referenceAttribute('instanceMatrix', 'mat4')], instanceColor: ['vec3', referenceAttribute('instanceColor', 'vec3')], gl_VertexID: ['int', int(vertexIndex)] },
  fragment: { gl_FrontFacing: ['bool', frontFacing], normalMatrix: ['mat3', mvNormal], vMapUv: ['vec2', uv()], viewMatrix: ['mat4', cameraViewMatrix], cameraPosition: ['vec3', cameraPosition], vFogDir: ['vec3', positionWorld.sub(cameraPosition)], vViewPosition: ['vec3', positionView.negate()], vColor: ['vec4', vec4(vertexColor())], gl_PointCoord: ['vec2', null], normal: ['vec3', normalView] },
};
const SLOTVARS = { diffuseColor: 'vec4', normal: 'vec3', roughnessFactor: 'float', metalnessFactor: 'float', totalEmissiveRadiance: 'vec3', transformed: 'vec3', objectNormal: 'vec3', gl_Position: 'vec4', gl_PointSize: 'float', gl_FragColor: 'vec4' };

/** One shader stage: translated source, plus what it needs from outside. slots: { name: glsl }. */
class Stage {
  constructor(stage, common, slots, vary = {}) {
    const P = parseTop(common); for (const n in BUILTIN[stage]) delete P.uni[n]; const pre = 'g' + hash(stage + common + JSON.stringify(slots)).slice(0, 7) + '_', names = { ...SLOTVARS }, ext = {}; this.pre = pre; this.vary = P.vary; this.attr = P.attr; this.uni = P.uni;
    for (const [n, [t]] of Object.entries(BUILTIN[stage])) { names[n] = t; ext[n] = t; } for (const [n, t] of Object.entries(P.attr)) { names[n] = t; ext[n] = t; } for (const [n, t] of Object.entries({ ...vary, ...P.vary })) { names[n] = t; if (stage === 'fragment') ext[n] = t; } for (const g of P.glob) names[g.n] = g.t; for (const n of Object.keys(P.uni)) delete names[n];
    const E = new Emitter(pre, { names, uni: P.uni }, stage === 'fragment'); for (const f of P.fn) E.fns[f.n] = f; const hoist = {}, code = [], done = new Set(), todo = []; E.inst = todo;
    this.slots = {}; for (const [n, src] of Object.entries(slots)) { const b = E.slot(parseBody(src), hoist); this.slots[n] = b; code.push(`fn ${pre}s_${n}(){\n${b}\n}`); }
    const init = []; for (const g of P.glob) if (g.init) { E.sc = [{}]; E.o = []; init.push(`${pre}${g.n}=${E.to(E.e(g.init), g.t)};`); }
    // only the functions that are really called
    for (let grew = true; grew; ) { grew = false; const all = code.join('\n'); for (const f of P.fn) { for (const m of all.matchAll(new RegExp(`${pre}${f.n}(_t_\\w+)?\\(`, 'g'))) { const key = f.n + (m[1] ?? ''); if (done.has(key) || f.n === 'main') continue; done.add(key); grew = true; const s = f.a.find((a) => a.t.startsWith('sampler')); E.bind = s ? { [s.n]: m[1].slice(3) } : {}; code.push(E.fn({ ...f, sfx: m[1] ?? '' })); } } }
    if (E.readsG.has('transformed')) E.readsG.add('position'); // the patched position starts from the mesh position
    this.ext = Object.keys(ext).filter((n) => E.readsG.has(n)); this.extT = ext; this.used = [...E.used]; const live = new Set([...E.readsG, ...Object.keys(hoist), ...Object.keys(P.vary), ...P.glob.map((g) => g.n), ...Object.keys(SLOTVARS)]);
    this.text = [...[...live].map((n) => `var<private> ${pre}${n}:${wgslType(names[n])};`), ...E.helpers(), ...code].join('\n');
    this.init = init.join('');
  }
  /** `normal` depends on the colour step, so only the step that reads it may ask for it. */
  extFor(slots) { return this.ext.filter((n) => n !== 'normal' || slots.some((s) => s !== 'normal_fragment_maps' && this.slots[s]?.includes(this.pre + 'normal'))); }
  /** WGSL entry point. inV: slot variable set from the last argument; outV: slot variable returned. */
  entry(name, slots, inV, outV, once) {
    const p = this.pre, X = this.extFor(slots), A = X.map((n) => `x_${n}:${wgslType(this.extT[n])}`), en = `${X.map((n) => `${p}${n}=x_${n};`).join('')}${this.init}`, t = wgslType(SLOTVARS[outV] ?? this.vary[outV] ?? 'float'), run = slots.filter((s) => this.slots[s] !== undefined).map((s) => `${p}s_${s}();`).join('');
    return `${once ? `var<private> ${p}ran:bool;\nfn ${p}run(${A}){if(${p}ran){return;}${p}ran=true;${en}${inV ? `${p}${inV[0]}=${inV[1]};` : ''}${run}}\n` : ''}fn ${p}e_${name}(${[...A, ...(inV && !once ? [`x_in:${wgslType(SLOTVARS[inV])}`] : [])]})->${t}{${once ? `${p}run(${X.map((n) => 'x_' + n)});` : `${en}${inV ? `${p}${inV}=x_in;` : ''}${run}`}return ${p}${outV};}`;
  }
}
const cache = new Map(), stageOf = (stage, common, slots, vary) => { const k = stage + common + JSON.stringify(slots); let s = cache.get(k); if (!s) { try { s = new Stage(stage, common, slots, vary); } catch (e) { console.error('shader translation:', e.message, '\n' + JSON.stringify(slots).slice(0, 400)); throw e; } cache.set(k, s); } return s; };
const TT = { float: 'float', int: 'int', vec2: 'vec2', vec3: 'vec3', vec4: 'vec4', mat3: 'mat3', mat4: 'mat4', bool: 'bool' };

/** Calls one translated entry point. Uniforms and textures are read directly from the material that owns them. */
class GlslNode extends T.Node {
  static get type() { return 'RiftGlslNode'; }
  constructor(st, stage, name, code, out, inputs, uniforms, own) { super(out); this.prog = st; this.stageName = stage; this.ename = name; this.wgslText = code; this.inNodes = inputs; this.uniMap = uniforms; this.owner = own; this.outType = out; }
  customCacheKey() { return this.owner ? this.owner.id : 0; }
  generateNodeType() { return this.outType; }
  setup(builder) {
    const p = builder.getNodeProperties(this), sh = (builder.riftU ??= new Map()); this.inNodes.forEach((n, i) => (p['a' + i] = n));
    for (const n of this.prog.used) { if (!this.uniMap[n]) console.error('no value for uniform', n, 'in', this.prog.pre, this.ename); const u = this.prog.uni[n], val = this.uniMap[n]?.value, k = this.prog.pre + n + (this.owner?.id ?? ''); let node = sh.get(k);
      if (!node) { const type = u.t.startsWith('sampler') ? 'texture' : (u.size ? val?.[0] : val)?.isColor ? 'color' : TT[u.t]; node = this.owner ? reference('value', type, this.uniMap[n]) : materialReference(`gpuU.${n}.value`, type); sh.set(k, node); } p['u_' + n] = node; }
    return null;
  }
  generate(builder, output) {
    const p = builder.getNodeProperties(this), st = this.prog, reg = (builder.riftCode ??= {}), key = builder.shaderStage + st.pre, sub = (s, main) => nearest(s, main).replace(/@\{(\w+)(:\w+)?\}/g, (_, n, m) => {
      const prop = p['u_' + n].build(builder, 'property'); const tx = this.uniMap[n].value; if (m === ':s') return prop + '_sampler'; if (m === ':uv') return tx?.isRenderTargetTexture ? 'riftFlip' : ''; if (st.uni[n].size) return prop; return st.uni[n].t.startsWith('sampler') ? prop : p['u_' + n].build(builder); }),
    // textures without filtering have no sampler in WebGPU: read the texel directly
    nearest = (s, main) => { for (const n of st.used) { const t = this.uniMap[n]?.value; if (t?.isTexture && t.minFilter === T.NearestFilter && t.magFilter === T.NearestFilter) s = s.replaceAll(`textureSample(@{${n}},@{${n}:s},`, `${st.pre}near_${n}(`).replaceAll(`textureSampleLevel(@{${n}},@{${n}:s},`, `${st.pre}nearL_${n}(`).replace(/$/, main ? `\nfn ${st.pre}nearL_${n}(u:vec2f,l:f32)->vec4f{return ${st.pre}near_${n}(u);}\nfn ${st.pre}near_${n}(u:vec2f)->vec4f{let d=vec2f(textureDimensions(@{${n}}));return textureLoad(@{${n}},vec2i(clamp(floor(u*d),vec2f(0.),d-1.)),0);}` : ''); } return s; };
    const put = (k, text) => { if (reg[k]) return; reg[k] = true; const c = T.TSL.wgsl(text); builder.getCodeFromNode(c, 'void').code = text; };
    put(builder.shaderStage + 'flip', 'fn riftFlip(u:vec2f)->vec2f{return vec2f(u.x,1.-u.y);}'); put(key, sub(st.text, true)); put(key + this.ename, sub(this.wgslText)); if (this.onceCode) put(key + 'once', sub(this.onceCode));
    const args = this.inNodes.map((n, i) => p['a' + i].build(builder, this.argT[i])); return builder.format(`${st.pre}e_${this.ename}(${args.join(', ')})`, this.outType, output);
  }
}
const call = (st, stage, name, slots, inV, outV, uniforms, o = {}) => {
  let code = st.entry(name, slots, inV, outV, o.once), once = ''; if (o.once) { const i = code.lastIndexOf('fn ' + st.pre + 'e_'); once = code.slice(0, i); code = code.slice(i); }
  const type = SLOTVARS[outV] ?? st.vary[outV] ?? 'float', X = st.extFor(slots), ext = X.map((n) => o.ext?.[n] ?? BUILTIN[stage][n]?.[1] ?? attribute(n, st.extT[n])), n = new GlslNode(st, stage, name, code, type, [...ext, ...(o.input ? [o.input] : [])], uniforms, o.own); n.onceCode = once; n.argT = [...X.map((x) => st.extT[x]), ...(o.input ? [SLOTVARS[inV]] : [])]; return nodeObject(n);
};

const BLANK = new T.DataTexture(new Uint8Array(4), 1, 1); BLANK.minFilter = BLANK.magFilter = T.LinearFilter; BLANK.needsUpdate = true;
/** Raw GLSL material: the whole vertex and fragment program is translated. */
export class ShaderMaterial extends T.NodeMaterial {
  constructor(p) { super(); this.uniforms = {}; this.vertexShader = ''; this.fragmentShader = ''; this.fog = false; this.lights = false; this.isShaderMaterial = true; this.setValues(p); this.allowOverride = true; }
  get gpuU() { return this.uniforms; }
  setupObserver(b) { const o = super.setupObserver(b); o.hasNode = true; return o; } // translated code has live inputs three cannot see: refresh every frame
  customProgramCacheKey() { for (const k in this.uniforms) if (this.uniforms[k].value === null) this.uniforms[k].value = BLANK; return 'sm' + (this._k ??= hash(this.vertexShader + this.fragmentShader)) + tag(); }
  setup(b) {
    const defs = b.object.isInstancedMesh ? { USE_INSTANCING: '', ...(b.object.instanceColor && { USE_INSTANCING_COLOR: '' }) } : {}, split = (s) => { const i = s.search(/void\s+main\s*\(\s*\)\s*\{/), j = s.lastIndexOf('}'); return [s.slice(0, i), s.slice(s.indexOf('{', i) + 1, j)]; }, inc = (s) => s.replace(/#include <[^>]*>/g, '');
    const [vc, vm] = split(inc(this.vertexShader)), [fc, fm] = split(inc(this.fragmentShader)), one = (c, m, d) => { const t = preprocess(`${c}\n$$main$$\n${m}\n$$end$$`, d); return [t.slice(0, t.indexOf('$$main$$')), t.slice(t.indexOf('$$main$$') + 8, t.indexOf('$$end$$'))]; };
    const [vC, vM] = one(vc, vm, defs), [fC, fM] = one(fc, fm, defs), vs = stageOf('vertex', vC, { main: vM }), fs = stageOf('fragment', fC, { main: fM }, vs.vary), U = this.uniforms, once = { once: true }, ext = {};
    for (const n of Object.keys(vs.vary)) ext[n] = varying(call(vs, 'vertex', 'v_' + n, ['main'], null, n, U, once), 'v_' + n);
    let pos = call(vs, 'vertex', 'pos', ['main'], null, 'gl_Position', U, once); if (b.object.isGpuPoints) { const c = attribute('corner', 'vec2'), size = call(vs, 'vertex', 'psize', ['main'], null, 'gl_PointSize', U, once); pos = vec4(pos.xy.add(c.mul(size).div(screenSize).mul(pos.w)), pos.zw); ext.gl_PointCoord = varying(vec2(c.x.mul(0.5).add(0.5), float(0.5).sub(c.y.mul(0.5))), 'v_pc'); }
    this.vertexNode = pos; this.fragmentNode = finish(call(fs, 'fragment', 'main', ['main'], null, 'gl_FragColor', U, { ext }), this.toneMapped && this.fragmentShader.includes('<tonemapping_fragment>'), this.fragmentShader.includes('<colorspace_fragment>')); const r = super.setup(b); this.vertexNode = null; this.fragmentNode = null; return r;
  }
}

/** On Low the scene goes straight to the screen, so tone mapping and sRGB happen inside each material, as in WebGL. */
export const out = { renderer: null, direct: false }; const expo = uniform(1).onRenderUpdate(() => out.renderer.toneMappingExposure), toScreen = () => out.direct && out.renderer.getRenderTarget() === null, tag = () => (toScreen() ? 'd' : '');
const finish = (node, tone, srgb) => { if (!toScreen() || !(tone || srgb)) return node; const n = vec4(node).toVar(); let c = max(n.rgb, vec3(0)); if (tone) c = acesFilmicToneMapping(c, expo); if (srgb) c = sRGBTransferOETF(c); return vec4(c, n.a); };
const base = (Base) => class extends Base { setupOutput(b, o) { return finish(super.setupOutput(b, o), this.toneMapped, true); } customProgramCacheKey() { return super.customProgramCacheKey() + tag(); } };
export class MeshBasicMaterial extends base(T.MeshBasicNodeMaterial) {}
export class LineBasicMaterial extends base(T.LineBasicNodeMaterial) {}

/** Built-in lit material that honours the game's onBeforeCompile text patches. */
const patched = (Base) => class extends Base {
  constructor(p) { super(p); Object.defineProperty(this, '_key', { value: null, writable: true }); }
  setupObserver(b) { const o = super.setupObserver(b); if (this._patch().key) o.hasNode = true; return o; } // translated code has live inputs three cannot see: refresh every frame
  get customProgramCacheKey() { return () => { const q = this._patch(); return this.type + q.key + tag(); }; } set customProgramCacheKey(f) {}
  setupOutput(b, o) { return finish(super.setupOutput(b, o), this.toneMapped, true); }
  get gpuU() { return this._patch().uniforms; }
  _patch() {
    if (this._q) return this._q; const s = { uniforms: {}, vertexShader: mark(V), fragmentShader: mark(F) }; if (this.onBeforeCompile) this.onBeforeCompile(s, null); if (this.map && /\(map,/.test(s.fragmentShader)) { s.uniforms.map = { value: this.map }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D map;\n'); } for (const k in s.uniforms) if (s.uniforms[k].value === null) s.uniforms[k] = { value: BLANK }; const key = hash(s.vertexShader + s.fragmentShader), v = cut(s.vertexShader, V), f = cut(s.fragmentShader, F);
    const plain = V.every((c) => v[c] === `#include <${c}>`) && F.every((c) => f[c] === `#include <${c}>`); this._q = { uniforms: s.uniforms, vs: s.vertexShader, fs: s.fragmentShader, key, plain, far: /#define FAR_SHADOW\n/.test(s.fragmentShader), moves: /transformed/.test(v.begin_vertex.replace('#include <begin_vertex>', '')) }; if (this._q.moves) this._q.key += '_' + this.id; Object.defineProperty(this, '_q', { enumerable: false }); return this._q;
  }
  setup(b) {
    const q = this._patch(); this._s = null; if (q.plain) return super.setup(b); const defs = b.object.isInstancedMesh ? { USE_INSTANCING: '' } : {}; if (this.vertexColors) defs.USE_COLOR = '';
    const go = (src, l, stage, vary) => { const c = cut(preprocess(src.replace(/#include <(\w+)>/g, ''), defs), l); const { common, ...slots } = c; for (const k in slots) slots[k] = slots[k].replace(/\bfloat\s+roughnessFactor\s*=/, 'roughnessFactor=').replace(/\bvec3\s+(transformed|objectNormal)\s*=/, '$1=').replace(/^~~FLAT~~.*$/m, ''); return stageOf(stage, common, slots, vary); };
    const vs = go(q.vs, V, 'vertex'), fs = go(q.fs, F, 'fragment', vs.vary), U = q.uniforms, ext = {}, once = { once: true, own: q.moves ? this : null }, sl = ['beginnormal_vertex', 'begin_vertex', 'project_vertex'], start = ['transformed', vs.pre + (vs.ext.includes('position') ? 'position' : 'transformed')];
    for (const n of Object.keys(vs.vary)) ext[n] = varying(call(vs, 'vertex', 'v_' + n, sl, start, n, U, once), 'v_' + n);
    if (b.object.instanceColor) ext.vColor = vec4(varying(BUILTIN.vertex.instanceColor[1], 'v_ic').mul(this.vertexColors ? vertexColor().rgb : 1), 1);
    this._s = { vs, fs, ext, U, up: /objectNormal\s*=/.test(vs.slots.beginnormal_vertex ?? '') || vs.slots.beginnormal_vertex?.includes('objectNormal'), flat: q.fs.includes('~~FLAT~~') };
    if (q.moves) { let p = call(vs, 'vertex', 'pos', sl, start, 'transformed', U, once); if (b.object.isInstancedMesh) p = BUILTIN.vertex.instanceMatrix[1].mul(vec4(p, 1)).xyz; this.positionNode = p; } const has = (n) => (fs.slots[n] ?? '').trim() !== '';
    if (has('emissivemap_fragment')) this.emissiveNode = this.slot('emissivemap_fragment', 'totalEmissiveRadiance', materialEmissive); if (has('roughnessmap_fragment') && 'roughness' in this) this.roughnessNode = this.slot('roughnessmap_fragment', 'roughnessFactor', materialRoughness); if (has('metalnessmap_fragment') && 'metalness' in this) this.metalnessNode = this.slot('metalnessmap_fragment', 'metalnessFactor', materialMetalness);
    const r = super.setup(b); this.emissiveNode = this.roughnessNode = this.metalnessNode = null; return r;
  }
  /** Light from the sky and walls around, as in WebGL. */
  setupMaterialLightings(b) { const l = super.setupMaterialLightings(b); if (roomNode && this._patch().far && !this.isMeshLambertNodeMaterial) l.push(new RoomNode()); return l; }
  slot(name, v, input) { const { fs, U, ext } = this._s; return call(fs, 'fragment', name, [name], v, v, U, { ext, input }); }
  /** Same as three's own instancing, but sharing one matrix input with the translated code (WebGPU allows 16 vertex inputs). */
  setupPosition(b) {
    const o = b.object; if (!o.isInstancedMesh) return super.setupPosition(b); const M = BUILTIN.vertex.instanceMatrix[1]; positionLocal.assign(M.mul(vec4(positionLocal, 1)).xyz); if (b.geometry.hasAttribute('normal')) normalLocal.assign(transformNormal(normalLocal, M)); if (o.instanceColor) instanceColor.assign(BUILTIN.vertex.instanceColor[1]);
    if (this.positionNode) positionLocal.assign(this.positionNode); return positionLocal;
  }
  setupDiffuseColor(b) { super.setupDiffuseColor(b); if (this._s?.fs.slots.color_fragment?.trim()) diffuseColor.assign(this.slot('color_fragment', 'diffuseColor', diffuseColor)); }
  setupNormal(b) { const s = this._s; if (!s) return super.setupNormal(b); let n = s.up ? cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz : s.flat ? normalViewGeometry : normalView; if (s.fs.slots.normal_fragment_maps?.trim()) n = this.slot('normal_fragment_maps', 'normal', n); return n; }
};
export class MeshStandardMaterial extends patched(T.MeshStandardNodeMaterial) {}
export class MeshPhysicalMaterial extends patched(T.MeshPhysicalNodeMaterial) {}
export class MeshLambertMaterial extends patched(T.MeshLambertNodeMaterial) {
  /** As in WebGL: soft light from the world's reflections, plus the game's own ambient. */
  setupLighting(b) {
    let o = super.setupLighting(b); const env = b.scene?.environment, c = this._patch().far && this._patch().uniforms.uAmb; if (env) o = o.add(diffuseColor.rgb.mul(pmremTexture(env, normalWorld, float(1))).mul(uniform(1).onRenderUpdate(() => b.scene.environmentIntensity)));
    return c ? o.add(diffuseColor.rgb.mul(uniform(c.value)).div(Math.PI)) : o;
  }
}
export const WebGLRenderTarget = T.RenderTarget;

/** WebGPU has no sized points, so each one becomes a small camera-facing card. */
export class Points extends T.Mesh {
  constructor(g, m) { const q = new T.InstancedBufferGeometry(); q.setAttribute('corner', new T.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); let n = 0; for (const [k, a] of Object.entries(g.attributes)) { a.isInstancedBufferAttribute = true; a.meshPerAttribute = 1; q.setAttribute(k, a); n = a.count; } q.instanceCount = n; super(q, m); this.isGpuPoints = true; m.side = T.DoubleSide; }
}

/** The sun carries the whole-world shadow lookup, so every lit surface gets it. */
let farNode = null; let roomNode = null; export const setFar = (far) => { const [s] = [ShaderChunk.lights_pars_begin], src = preprocess(s, { FAR_SHADOW: '' }); const u = Object.fromEntries(Object.entries(far)); farNode = () => { const st = stageOf('fragment', src + '\nfloat farOut;', { main: 'roughnessFactor=farSun()*cloudSun();' }); return call(st, 'fragment', 'main', ['main'], null, 'roughnessFactor', u, { own: { id: 'far' } }); }; roomNode = () => { const st = stageOf('fragment', src + '\nfloat roomOut;', { main: 'diffuseColor=roomLight(normal)+vec4(lampLight(normal),0.);' }); return call(st, 'fragment', 'main', ['main'], null, 'diffuseColor', u, { own: { id: 'room' }, ext: { normal: normalView } }); }; };
class RoomNode extends T.LightingNode {
  static get type() { return 'RiftRoomNode'; }
  setup(b) { const r = roomNode().toVar(), c = b.context; c.ambientOcclusion.mulAssign(r.a); c.irradiance.addAssign(r.rgb.div(max(r.a, float(0.05)))); }
}
export class DirectionalLight extends T.DirectionalLight {
  constructor(...a) { super(...a); const c = uniform(new T.Color()).setGroup(renderGroup).onRenderUpdate(({}, self) => self.value.copy(this.color).multiplyScalar(this.intensity)); this.colorNode = Fn((_, b) => (farNode && b.material._q?.far && b.shaderStage !== 'vertex' ? c.mul(farNode()) : c), 'color')(); }
}
