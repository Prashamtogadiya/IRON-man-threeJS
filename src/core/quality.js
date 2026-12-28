import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, SMAAEffect, HueSaturationEffect, BrightnessContrastEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { clamp } from './util.js';
import { TIERS } from '../gpu/tiers.js';
import { guess, below } from '../gpu/cards.js';
import { SunRays, Sharpen } from './rays.js';
import { Bounce, Rush, Steady } from './deep.js';
import { Shutter } from './half.js';
import { Lite } from './lite.js';
import { Pace } from './pace.js';
import { Warm } from './warm.js';
const sunC = new THREE.Color();

export { TIERS };

/** Low: what is near is painted first, so that it hides the rest. Things at about the same distance stay together by material. */
const nearFirst = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (Math.min(a.z, 1) * 60 | 0) - (Math.min(b.z, 1) * 60 | 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

/** Picks a tier from the GPU, then trims render resolution live to hold 60 fps. */
export class Quality {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMappingExposure = 1.0;
    r.info.autoReset = false;
    const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.fit_ = guess(this.gpu); this.integrated = this.fit_ === 'low';
    this.warmer = new Warm(r); this.scale = 1; this.avg = 16.7; this.hold = 0; this.fps = 60;
  }
  get gpuName() { return this.gpu.replace(/^ANGLE \([^,]*, ?/, '').replace(/ ?\(?0x.*$/, '').replace(/ Direct3D.*/, '').trim(); }
  /** What auto stands for on this PC: by the name of the card, or lower if play has shown that it is too much. */
  get best() { const o = this.opt?.auto; return o in TIERS ? o : this.fit_; }
  apply(choice, scene, camera) {
    this.auto = choice === 'auto'; this.name = this.auto ? this.best : choice; this.heavy = 0;
    const t = this.tier = TIERS[this.name];
    this.scene = scene; this.camera = camera;
    this.composer?.dispose(); this.lite?.dispose(); this.composer = this.lite = this.rays = this.rush = this.bounce = this.steady = null;
    const r = this.renderer;
    r.shadowMap.enabled = t.shadow > 0;
    if (t.bloom) {
      r.toneMapping = THREE.NoToneMapping;
      const c = this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: t.msaa });
      c.addPass(new RenderPass(scene, camera));
      if (t.ao) { const ao = new N8AOPostPass(scene, camera, 64, 64), k = ao.configuration; k.aoRadius = 2.6; k.distanceFalloff = 1; k.intensity = 1.9; k.halfRes = true; k.depthAwareUpsampling = true; k.gammaCorrection = false; ao.setQualityMode(t.ao); c.addPass(ao); }
      if (t.bounce) c.addPass(this.bounce = new Bounce(camera));
      this.shutter ??= new Shutter(); if (t.blur) { this.rush = new Rush(); this.rushPass = new EffectPass(camera, this.rush); this.rushPass.enabled = false; c.addPass(this.rushPass); }
      const bloom = this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, intensity: 0.95, levels: 6 }), lm = bloom.luminanceMaterial, read = 'texture2D(inputBuffer,vUv);';
      // one invalid (NaN) pixel would be blurred into a black block; max() drops it before the blur
      if (lm.fragmentShader.includes(read)) lm.fragmentShader = lm.fragmentShader.replace(read, read + 'texel=min(max(texel,vec4(0.)),vec4(2000.));'); else console.warn('bloom guard not applied');
      c.addPass(new EffectPass(camera, this.rays = new SunRays(),
        bloom,
        new VignetteEffect({ darkness: 0.42, offset: 0.28 }),
        new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new HueSaturationEffect({ saturation: -0.06 }), new BrightnessContrastEffect({ contrast: 0.06 })));
      c.addPass(new EffectPass(camera, new SMAAEffect())); if (t.steady) { this.steady = new Steady(this.shutter); this.steady.eye = camera; c.addPass(this.steady); } c.addPass(new EffectPass(camera, new Sharpen()));
    } else { r.toneMapping = THREE.NoToneMapping; r.autoClear = true; this.lite = new Lite(r); } // the effects of the other settings turn clearing off
    r.setOpaqueSort(this.lite ? nearFirst : null);
    scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    this.pace = this.lite ? new Pace(this) : null; this.scale = this.pace ? this.pace.start() : this.integrated ? Math.min(0.7, t.maxScale) : t.maxScale;
    this.hold = 1.5; this.resize();
  }
  /** Gets the shaders of something that will soon appear, on other threads, so that the picture does not stop for them. Asked for in the same target as the real picture: the target is part of the program. */
  prepare(root) { const r = this.renderer, was = r.getRenderTarget(); r.setRenderTarget(this.composer?.inputBuffer ?? this.lite.target); try { r.compileAsync(root, this.camera, this.scene).catch(() => {}); } finally { r.setRenderTarget(was); } }
  /** Starts all shaders of the scene at once, so that the driver can work on them side by side instead of one by one, when each is first drawn.
   *  They are made for what they will be drawn into, a buffer of bright light. Photos of the surroundings go into one of the same kind. */
  begin() {
    const r = this.renderer, was = r.getRenderTarget(); r.setRenderTarget(this.composer?.inputBuffer ?? this.lite.target); r.compile(this.scene, this.camera); r.setRenderTarget(was);
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    const full = Math.min(devicePixelRatio, 1.25), fit = this.lite ? Math.min(1, Math.sqrt(1.35e6 / (w * h * full * full))) : this.scale; // on Low the canvas stays as it is, and only the drawing behind it changes its size
    if (!this.lite || this.fit !== `${w} ${h} ${full * fit}`) { this.renderer.setPixelRatio(full * fit); this.renderer.setSize(w, h, false); this.fit = this.lite ? `${w} ${h} ${full * fit}` : ''; } this.lite?.size(w * full * Math.min(this.scale, fit), h * full * Math.min(this.scale, fit));
    this.composer?.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  /** Pixels of the window at full sharpness. */
  area() { return innerWidth * innerHeight * Math.min(devicePixelRatio, 1.25) ** 2; }
  /** Height of the drawing in pixels, for things whose size is given in pixels. */
  get high() { return this.lite ? this.lite.h : this.renderer.domElement.height; }
  aimRays(world) { this.rays?.aim(this.camera, world.sunDir, sunC.copy(world.hours.flare), world.hours.rays); }
  /** Speed blur: how far the camera moved since the last picture. */
  motion(P, dt) { if (!this.rush && !this.steady) return; const S = this.shutter, k = S.aim(this.camera, P, this.opt?.blur ?? 1, dt); if (!this.rush) return; const U = this.rush.uniforms; this.rushPass.enabled = k > 0.03; U.get('k').value = k; U.get('M').value.copy(S.M); U.get('hold').value = S.hold; }
  tick(ms) {
    if (ms > 250) return; // tab switch
    this.avg += (ms - this.avg) * 0.05; this.fps = 1000 / this.avg;
    this.hold -= ms / 1000; this.pace?.tick(ms / 1000);
    // auto was too much for this card: below 36 pictures a second for a while, although the drawing is as small as it may get
    if (this.auto && this.name !== 'low') { this.heavy = this.avg > 28 && this.scale <= this.tier.minScale + 0.001 ? this.heavy + ms / 1000 : Math.max(0, this.heavy - ms / 4000); if (this.heavy > 15) { this.heavy = -1e9; this.tooMuch?.(below[this.name]); } }
    if (this.hold > 0) return;
    if (this.pace) { const s = this.pace.next(this.avg, this.scale); if (Math.abs(s - this.scale) > 0.001) { this.scale = s; this.resize(); } return; }
    let s = this.scale;
    if (this.avg > 18.6) s -= this.avg > 26 ? 0.1 : 0.05;
    else if (this.avg < 17.0) s += 0.03;
    s = clamp(s, this.tier.minScale, this.tier.maxScale);
    if (Math.abs(s - this.scale) > 0.001) {
      // A drop is applied quickly; a rise waits longer so it doesn't oscillate.
      this.hold = s < this.scale ? 1 : 5;
      this.scale = s; this.resize();
    } else this.hold = 0.5;
  }
  render(dt) {
    // The sharp shadow map is redrawn every other frame; its matrix and image stay a matched pair.
    this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = this.tier.shadow > 0 && (this.odd = !this.odd);
    this.renderer.info.reset(); const W = this.warmer, undo = this.idle && --W.rest < 0 ? W.next(this.scene) : null, t0 = undo ? performance.now() : 0;
    if (this.steady && !this.plain) { const c = this.camera; this.shutter.shake(c, this.steady.w, this.steady.h); this.composer.render(dt); this.shutter.still(c); } else if (this.composer) this.composer.render(dt); else this.lite.render(this.scene, this.camera);
    if (undo) { undo(); W.rest = performance.now() - t0 > 40 ? 3 : 0; }
  }
  /** Behind the curtain between two worlds: draw as many hidden things as fit into this time. */
  async first(ms) { const t = performance.now(), W = this.warmer; W.find(this.scene); this.idle = true; while (W.list.length && performance.now() - t < ms) { W.rest = 0; this.render(1 / 60); await new Promise((r) => setTimeout(r)); } }
}
