import { Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector3, Color } from 'three';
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
  constructor() { super('Sharpen', `vec3 s_(vec2 o,vec2 uv){ return texture2D(inputBuffer,uv+o*texelSize).rgb; }
    void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){ vec3 e=inputColor.rgb,a=s_(vec2(0.,1.),uv),b=s_(vec2(0.,-1.),uv),c=s_(vec2(1.,0.),uv),d=s_(vec2(-1.,0.),uv); vec3 lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); vec3 w=-.16*sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.)); outputColor=vec4(clamp((e+(a+b+c+d)*w)/(1.+4.*w),0.,1.),inputColor.a); }`, { attributes: EffectAttribute.CONVOLUTION }); }
}
