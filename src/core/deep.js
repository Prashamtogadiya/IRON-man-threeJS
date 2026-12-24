import * as THREE from 'three';
import { Pass, Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Uniform, Matrix4 } from 'three';
import { DEEP, ENLARGE, screenPass, blurMaterial, half } from './half.js';

/** Light that bounces between nearby surfaces: every pixel gathers colour from what it can see around it on screen. */
export class Bounce extends Pass {
  constructor(camera) {
    super('Bounce'); this.needsDepthTexture = true; this.eye = camera; this.power = 1; this.a = half(); this.b = half(); const nf = (this.nf = { value: new THREE.Vector2() }), tD = (this.tD = { value: null }), P = (this.P = { value: new Matrix4() }), iP = (this.iP = { value: new Matrix4() });
    this.gather = screenPass(`${DEEP} uniform sampler2D tC; uniform mat4 P,iP; uniform vec2 px;
      vec3 at(vec2 v){ vec4 p=iP*vec4(vec3(v,texture(tD,v).r)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float d=texture(tD,u).r; vec3 o=at(u); if(d>=.99999||-o.z>220.){ gl_FragColor=vec4(0.); return; }
        vec3 l=o-at(u-vec2(px.x,0.)), r=at(u+vec2(px.x,0.))-o, b=o-at(u-vec2(0.,px.y)), t=at(u+vec2(0.,px.y))-o; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
        float R=clamp(4.5*P[1][1]/-o.z,.02,.42), j=b4(gl_FragCoord.xy); vec3 s=vec3(0.); vec2 asp=vec2(P[0][0]/P[1][1],1.);
        for(int i=0;i<14;i++){ float k=(float(i)+j)/14., a=(float(i)+j)*2.39996; vec2 v=u+vec2(cos(a),sin(a))*asp*R*(k*k*.85+.15*k+.01); if(v.x<0.||v.y<0.||v.x>1.||v.y>1.) continue; vec3 q=at(v)-o; float L=length(q); if(L>16.||L<.02) continue; q/=L; s+=min(textureLod(tC,v,0.).rgb,vec3(5.))*max(dot(n,q)-.06,0.)*(1.-smoothstep(4.,16.,L)); }
        gl_FragColor=vec4(s/14.*(1.-smoothstep(150.,220.,-o.z)),1.); }`, { tC: { value: null }, tD, nf, P, iP, px: { value: new THREE.Vector2() } });
    this.soft = blurMaterial(); this.soft.uniforms.tD = tD; this.soft.uniforms.nf = nf;
    this.mixer = screenPass(`${DEEP} ${ENLARGE} uniform sampler2D tC,tG; uniform float k; void main(){ vec4 c=texture(tC,u); float d=texture(tD,u).r; if(d<.99999){ vec3 g=enlarge(tG,u,lin(d)).rgb; float m=max(c.r,max(c.g,c.b)); vec3 alb=mix(vec3(.42),c.rgb/(m+.04)*.62,smoothstep(0.,.12,m)); c.rgb+=g*alb*k*(1.-smoothstep(1.,3.,m)); } gl_FragColor=c; }`, { tC: { value: null }, tG: { value: this.b.texture }, tD, nf, k: { value: 1 } });
  }
  setDepthTexture(t) { this.tD.value = t; }
  getDepthTexture() { return this.tD.value; }
  setSize(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.a.setSize(a, b); this.b.setSize(a, b); this.gather.uniforms.px.value.set(1 / w, 1 / h); }
  pass(r, m, to) { this.fullscreenMaterial = m; r.setRenderTarget(to); r.render(this.scene, this.camera); }
  render(r, input, output) {
    const c = this.eye; this.nf.value.set(c.near, c.far); this.P.value.copy(c.projectionMatrix); this.iP.value.copy(c.projectionMatrixInverse); this.gather.uniforms.tC.value = this.mixer.uniforms.tC.value = input.texture; this.mixer.uniforms.k.value = this.power;
    this.pass(r, this.gather, this.a); this.soft.uniforms.tC.value = this.a.texture; this.pass(r, this.soft, this.b); this.pass(r, this.mixer, this.renderToScreen ? null : output);
  }
  dispose() { this.a.dispose(); this.b.dispose(); for (const m of [this.gather, this.soft, this.mixer]) m.dispose(); super.dispose(); }
}

/** Blur from the camera's own movement at high speed. Everything nearer than the suit stays sharp. */
export class Rush extends Effect {
  constructor() {
    super('Rush', `uniform mat4 M; uniform float k; uniform float hold;
      void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){ outputColor=inputColor; float z=-getViewZ(depth), m=smoothstep(hold,hold+5.,z); if(m<=0.) return;
        vec4 q=M*vec4(vec3(uv,depth)*2.-1.,1.); vec2 v=(uv-(q.xy/q.w*.5+.5))*k*m; float l=length(v*vec2(aspect,1.)); if(l*resolution.y<1.) return; v*=min(1.,.055/l);
        float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))), w=1.; vec3 c=min(inputColor.rgb,vec3(30.)); for(int i=0;i<10;i++){ vec2 s=uv+v*((float(i)+j)/10.-.5); if(s.x<0.||s.y<0.||s.x>1.||s.y>1.) continue; float ok=smoothstep(hold,hold+5.,-getViewZ(readDepth(s))); c+=min(texture2D(inputBuffer,s).rgb,vec3(30.))*ok; w+=ok; } outputColor.rgb=c/w; }`,
    { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH, uniforms: new Map([['M', new Uniform(new Matrix4())], ['k', new Uniform(0)], ['hold', new Uniform(8)]]) });
  }
}
