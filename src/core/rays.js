import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector3, Color } from 'three';
import { haze, clock, HAZE } from '../fx/haze.js';
import { mood } from '../world/mood.js';
/** Light shafts: march from each pixel toward the sun and count how much open sky lies on the way. */
export class SunRays extends Effect {
  constructor() {
    super('SunRays', `uniform vec3 sun; uniform vec3 tint;
      void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
        float a=0.; if(sun.z>0.){ vec2 d=(sun.xy-uv)/18.; vec2 p=uv+d*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); float w=1.;
          for(int i=0;i<18;i++){ a+=step(.99999,readDepth(clamp(p,vec2(.002),vec2(.998))))*w; w*=.95; p+=d; } a/=12.06; vec2 e=(sun.xy-uv)*vec2(aspect,1.); a*=a*exp(-dot(e,e)*2.4); }
        outputColor=vec4(inputColor.rgb+tint*a*sun.z,inputColor.a); }`, { attributes: EffectAttribute.DEPTH, uniforms: new Map([['sun', new Uniform(new Vector3())], ['tint', new Uniform(new Color())]]) });
  }
  aim(camera, dir, tint, power) { const s = this.uniforms.get('sun').value; s.copy(dir).multiplyScalar(1000).add(camera.position).project(camera); const front = s.z < 1 && s.z > -1, m = Math.max(Math.abs(s.x), Math.abs(s.y)); s.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, front ? power * Math.max(0, Math.min(1, 2.2 - m)) : 0); this.uniforms.get('tint').value.copy(tint); }
}

/** Contrast-aware sharpening: crisp armour edges and brickwork without halos on edges that are already strong. */
export class Sharpen extends Effect {
  constructor() { super('Sharpen', `uniform vec4 haze[${HAZE}]; uniform float clock; uniform vec3 uLo,uHi;
    /** Film: shadows and highlights lean to different colours, and a fine grain moves in the mid tones. */
    vec3 film(vec3 c){ vec3 g=sqrt(c); float l=dot(g,vec3(.3,.59,.11)); g+=uLo*(1.-smoothstep(.05,.55,l))*smoothstep(0.,.1,l)+uHi*smoothstep(.35,.95,l); vec2 p=gl_FragCoord.xy+floor(clock*24.)*vec2(7.13,3.71); float n=fract(sin(dot(mod(p,vec2(613.,547.)),vec2(12.9898,78.233)))*43758.5453)-.5; g+=n*.02*(1.-.75*l)*smoothstep(0.,.12,l); g=max(g,vec3(0.)); return g*g; }
    /** Bends the picture where the air is hot, and in a ring where a blast is passing. */
    vec2 bend(vec2 uv){ vec2 o=vec2(0.); for(int i=0;i<${HAZE};i++){ vec4 h=haze[i]; if(h.w==0.) continue; vec2 d=(uv-h.xy)*vec2(aspect,1.); float r=length(d)/max(h.z,1e-3); if(r>1.) continue; if(h.w<0.){ float e=(r-.82)/.16; o+=d/max(length(d),1e-4)*h.w*exp(-e*e)*vec2(1./aspect,1.); } else if(h.w>.5){ float s=1.-r; o-=d/max(length(d),1e-4)*min(.14/max(r,.02)*s*s,r)*(h.w-1.)*h.z*vec2(1./aspect,1.); } else { float a=(1.-r)*(1.-r)*h.w; vec2 q=uv*vec2(aspect,1.)*62.; o+=a*vec2(sin(q.y*1.9-clock*21.+sin(q.x*1.3+clock*7.)*1.7),cos(q.x*1.7+q.y*.8-clock*17.)); } } return uv+o; }
    vec3 s_(vec2 o,vec2 uv){ return texture2D(inputBuffer,uv+o*texelSize).rgb; }
    void mainImage(const in vec4 inputColor,const in vec2 uv0,out vec4 outputColor){ vec2 uv=bend(uv0); vec3 e=s_(vec2(0.),uv),a=s_(vec2(0.,1.),uv),b=s_(vec2(0.,-1.),uv),c=s_(vec2(1.,0.),uv),d=s_(vec2(-1.,0.),uv); vec3 lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); vec3 w=-.16*sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.)); outputColor=vec4(film(clamp((e+(a+b+c+d)*w)/(1.+4.*w),0.,1.)),inputColor.a); }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['haze', new Uniform(haze)], ['clock', clock], ['uLo', mood.lo], ['uHi', mood.hi]]) }); }
}
