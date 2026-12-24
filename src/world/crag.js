/** GLSL for cliffs and mountains. One scanned rock is laid on at three sizes, each only where the eye can still resolve it, so no tile ever repeats in the distance.
 *  p: place, N: smooth normal, L: layer, w: metres per pixel. Gives a colour around 1 and, in n2, the tangent bump (x along the wall, y down). */
export const CRAG = (detail) => /* glsl */`
vec3 crag(vec3 p,vec3 N,vec3 px,vec3 py,float L,float w,out vec3 n2){
  bool X=abs(N.x)>abs(N.z); vec2 s=X?vec2(p.z,-p.y):vec2(p.x,-p.y), sx=X?vec2(px.z,-px.y):vec2(px.x,-px.y), sy=X?vec2(py.z,-py.y):vec2(py.x,-py.y); n2=vec3(0.,0.,.8); vec3 c=vec3(1.);
  float a=1.-smoothstep(.25,1.3,w), b=1.-smoothstep(1.6,7.,w); mat2 R=mat2(.94,.34,-.34,.94);
  if(a>.01){ c*=mix(vec3(1.),matC(s*.09,sx*.09,sy*.09,L),a*.85); ${detail ? 'vec3 t=matN(s*.09,sx*.09,sy*.09,L); n2.xy+=t.xy*a*.8; n2.z=mix(.8,t.z,a);' : ''} }
  if(b>.01){ vec2 r=R*s*.017+.37; c*=mix(vec3(1.),matC(r,R*sx*.017,R*sy*.017,L),b*.75); ${detail ? 'n2.xy+=matN(r,R*sx*.017,R*sy*.017,L).xy*b*.9;' : ''} }
  { vec2 r=R*s*.0036+.71; c*=mix(vec3(1.),matC(r,R*sx*.0036,R*sy*.0036,L),.7); ${detail ? 'n2.xy+=matN(r,R*sx*.0036,R*sy*.0036,L).xy*.8;' : ''} }
  return c; }
float strata(float h,vec2 q,float w){ float o=vn(q*.006)*7.; return .5+(vn(vec2(h*.055+o,3.))-.5)*.9+(vn(vec2(h*.21+o*1.7,8.))-.5)*.55*(1.-smoothstep(1.2,4.,w))+(vn(vec2(h*.8+o*2.3,5.))-.5)*.4*(1.-smoothstep(.25,1.,w)); }`;
/** Vertex data of the land: how hollow a place is, and how much water ran over it. */
export const LAND_VERT = { head: '\n attribute vec2 aL; varying vec2 vL;', body: '\n vL=aL;' };
