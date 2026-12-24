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

/** Calm edges: each frame looks through another point of every pixel, and the frames before it are added on top, moved to where things are now.
 *  Old colours that no longer fit what is around the pixel are pulled back in, so nothing leaves a ghost. The suit is followed separately from the world. */
export class Steady extends Pass {
  constructor(shutter) {
    super('Steady'); this.needsDepthTexture = true; this.S = shutter; this.a = half(); this.b = half(); const nf = (this.nf = { value: new THREE.Vector2(0.1, 1000) }), tD = (this.tD = { value: null });
    this.mix = screenPass(`${DEEP} uniform sampler2D tC,tH; uniform mat4 M,N; uniform float hold,keep; uniform vec2 px;
      vec3 to(vec3 c){ c=sqrt(clamp(c,0.,1.)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
      vec3 back(vec3 c){ float t=c.x-c.z; vec3 r=max(vec3(t+c.y,c.x+c.z,t-c.y),0.); return r*r; }
      vec3 past(vec2 v){ vec2 p=v/px, c=floor(p-.5)+.5, f=p-c, a=f*(-.5+f*(1.-.5*f)), b=1.+f*f*(-2.5+1.5*f), d=f*(.5+f*(2.-1.5*f)), e=f*f*(-.5+.5*f), g=b+d, m=(c+d/g)*px, l=(c-1.)*px, h=(c+2.)*px;
        vec4 s=vec4(texture(tH,vec2(m.x,l.y)).rgb,1.)*g.x*a.y+vec4(texture(tH,vec2(l.x,m.y)).rgb,1.)*a.x*g.y+vec4(texture(tH,m).rgb,1.)*g.x*g.y+vec4(texture(tH,vec2(h.x,m.y)).rgb,1.)*e.x*g.y+vec4(texture(tH,vec2(m.x,h.y)).rgb,1.)*g.x*e.y; return max(s.rgb/s.a,0.); }
      void main(){ vec3 m1=vec3(0.), m2=vec3(0.), c0=vec3(0.), lo=vec3(9.), hi=vec3(-9.); float z=1.; vec2 zo=vec2(0.);
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y))*px; vec3 c=to(texture(tC,u+o).rgb); m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c); if(x==0&&y==0) c0=c; float d=texture(tD,u+o).r; if(d<z){ z=d; zo=o; } }
        float own=0.; vec3 mu=m1/9., sg=sqrt(max(m2/9.-mu*mu,0.))*1.1+.0015; lo=max(lo,mu-sg); hi=min(hi,mu+sg); mu=(lo+hi)*.5; sg=(hi-lo)*.5+.0008; vec4 q=vec4(vec3(u+zo,z)*2.-1.,1.), a=M*q; vec2 v=u+zo-(a.xy/a.w*.5+.5), h=u-v; vec3 o=to(past(h)), k=abs(o-mu)/sg; float far=max(k.x,max(k.y,k.z));
        if(lin(z)<hold){ vec4 b=N*q; vec2 v2=u+zo-(b.xy/b.w*.5+.5); vec3 o2=to(past(u-v2)), k2=abs(o2-mu)/sg; float f2=max(k2.x,max(k2.y,k2.z)); if(f2<far){ o=o2; far=f2; v=v2; h=u-v2; } own=.13; }
        if(far>1.) o=mu+(o-mu)/far; float w=max(own,mix(.075,.2,clamp(length(v/px)/30.,0.,1.))); w=own>0.?mix(w,.8,smoothstep(1.1,2.6,far)):mix(w,.3,smoothstep(1.5,5.,far)); /* swinging arms: trust the new picture */ if(keep<.5||h.x<0.||h.y<0.||h.x>1.||h.y>1.) w=1.;
        gl_FragColor=vec4(back(mix(o,c0,w)),1.); }`, { tC: { value: null }, tH: { value: null }, tD, nf, M: { value: shutter.M }, N: { value: shutter.N }, hold: { value: 8 }, keep: { value: 0 }, px: { value: new THREE.Vector2() } });
    this.copy = screenPass('uniform sampler2D tC; varying vec2 u; void main(){ gl_FragColor=texture2D(tC,u); }', { tC: { value: null } }); this.first = true;
  }
  setDepthTexture(t) { this.tD.value = t; }
  getDepthTexture() { return this.tD.value; }
  setSize(w, h) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.a.setSize(w, h); this.b.setSize(w, h); this.mix.uniforms.px.value.set(1 / w, 1 / h); this.first = true; }
  pass(r, m, to) { this.fullscreenMaterial = m; r.setRenderTarget(to); r.render(this.scene, this.camera); }
  render(r, input, output) {
    const U = this.mix.uniforms; this.nf.value.set(this.eye.near, this.eye.far); U.tC.value = input.texture; U.tH.value = this.b.texture; U.hold.value = this.S.hold ?? 8; U.keep.value = this.first || this.S.fresh ? 0 : 1; this.first = false;
    this.pass(r, this.mix, this.a); this.copy.uniforms.tC.value = this.a.texture; this.pass(r, this.copy, this.renderToScreen ? null : output); const t = this.a; this.a = this.b; this.b = t;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.mix.dispose(); this.copy.dispose(); super.dispose(); }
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
