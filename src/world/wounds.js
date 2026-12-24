import * as THREE from 'three';
/** Where buildings have been hit. The wall shader reads this list and draws broken glass, soot and glowing edges there; the hit furthest away is repaired when a new one needs its place. */
export const N = 12, hits = { uHit: { value: Array.from({ length: N }, () => new THREE.Vector4(0, -999, 0, 0)) }, uHot: { value: Array.from({ length: N }, () => new THREE.Vector4()) } };
const v = new THREE.Vector3(), n = new THREE.Vector3();
export function heal() { for (const h of hits.uHit.value) h.set(0, -999, 0, 0); for (const h of hits.uHot.value) h.set(0, 0, 0, 0); }
/** Finds the wall nearest to a blast and leaves a mark on it. Returns the place and which way it faces. */
export function wound(world, p, r, power) {
  let best = r * 0.95, hit = null; for (const b of world.buildings) {
    if (b.sy < 6) continue; const dx = p.x - b.x, dz = p.z - b.z, hx = b.sx / 2, hz = b.sz / 2; if (Math.abs(dx) > hx + r || Math.abs(dz) > hz + r || p.y < b.y - r || p.y > b.y + b.sy + 1) continue;
    let d, X = p.x, Z = p.z; if (b.round) { const l = Math.hypot(dx, dz) || 1; d = Math.abs(l - hx); n.set(dx / l, 0, dz / l); X = b.x + n.x * hx; Z = b.z + n.z * hx; } else { const ex = Math.abs(Math.abs(dx) - hx), ez = Math.abs(Math.abs(dz) - hz), side = Math.abs(dz) > hz ? false : Math.abs(dx) > hx ? true : ex < ez; if (side) { d = Math.abs(Math.abs(dx) - hx); n.set(Math.sign(dx) || 1, 0, 0); X = b.x + n.x * hx; } else { d = Math.abs(Math.abs(dz) - hz); n.set(0, 0, Math.sign(dz) || 1); Z = b.z + n.z * hz; } }
    if (d < best) { best = d; hit = { b, p: new THREE.Vector3(X, Math.max(b.y + 1, Math.min(b.y + b.sy - 0.5, p.y)), Z), n: n.clone() }; }
  }
  if (!hit) return null; const R = Math.min(6.5, 1.6 + power * 0.42); const near = hits.uHit.value.findIndex((h) => v.set(h.x, h.y, h.z).distanceToSquared(hit.p) < 9); let i = near; if (i < 0) i = hits.uHit.value.findIndex((h) => h.w <= 0); if (i < 0) { const P = world.game?.player.pos ?? p; let far = -1; hits.uHit.value.forEach((h, k) => { const d = v.set(h.x, h.y, h.z).distanceToSquared(P); if (d > far) { far = d; i = k; } }); } // the hole furthest from the player is the one that gets repaired
  const h = hits.uHit.value[i]; h.set(hit.p.x, hit.p.y, hit.p.z, near >= 0 ? Math.min(7.5, h.w + 1.2) : R); hits.uHot.value[i].set(1, (hit.p.x * 7.3 + hit.p.z * 3.1) % 50, 0, 0); hit.r = h.w; hit.i = i; return hit;
}
/** Hot edges cool down; the worst holes keep smoking for a while. */
export function smoulder(dt, fx, cam) { for (let i = 0; i < N; i++) { const h = hits.uHit.value[i], q = hits.uHot.value[i]; if (q.x <= 0) continue; q.x = Math.max(0, q.x - dt / 22); if (q.x > 0.15 && h.w > 3 && Math.random() < 0.16 * fx.scale && Math.abs(h.x - cam.x) + Math.abs(h.z - cam.z) < 260) { v.set(h.x + (Math.random() - 0.5) * h.w * 0.5, h.y + (Math.random() - 0.3) * h.w * 0.5, h.z + (Math.random() - 0.5) * h.w * 0.5); fx.fireAt(v, 0.8 + h.w * 0.12); } } }
/** Added to the wall shader: jagged holes into dark rooms, floor slabs and bent bars, sharp glass left in the frames, soot above. */
export const SHARD = `
      vec2 shard(vec2 p){ vec2 c=floor(p), q=p-c; float a=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h21(c+g+3.3),h21(c+g+7.9)); float d=dot(g+o-q,g+o-q); if(d<a){ a=d; id=h21(c+g+11.1); } } return vec2(id,a); }`;
export const WOUND = (detail) => `
        if(uHit[0].w>0.){ float brk=0., soot=0., hot=0., edge=9.; vec2 wp=vec2(mU,mV); vec3 wn=vec3(vn(wp*.9+vD.x*17.),vn(wp*2.9+5.),vn(wp*8.)); vec2 sh=vec2(0.); bool any_=false;
          for(int i=0;i<${N};i++){ vec4 h=uHit[i]; float R=h.w; if(R<=0.) continue; float d=distance(vWp,h.xyz); if(d>R*2.2) continue; if(!any_){ any_=true; sh=shard(wp*2.3); }
            float e=d/R+(wn.x-.5)*.42+(wn.y-.5)*.2+(sh.x-.5)*.16; brk=max(brk,1.-smoothstep(.405,.42,e)); float up=clamp((vWp.y-h.y)/R,-1.,2.); soot=max(soot,(1.-smoothstep(.38,1.25+.75*max(up,0.),e-.12*max(up,0.)))*(.72+.28*wn.y)); edge=min(edge,abs(e-.41)); hot=max(hot,uHot[i].x*uHot[i].x*(1.-smoothstep(0.,.035,abs(e-.395)))); }
          if(soot>0.){ float pane=step(1.-soot*1.5,h21(id*3.1+vD.x*7.)); vec2 gs=shard(wp*vec2(3.4,2.5)+h21(id)*9.); float gone=gWin*pane*step(gs.x,.35+.6*soot);
            float fl=abs(fract(g.y+.03)-.03)*cell.y; float slab=1.-smoothstep(.15,.17,fl); vec3 deep=vec3(.02,.019,.018); ${detail ? 'vec3 vv=normalize(vWp-cameraPosition), nn=normalize(vNb), tt=' + 'vec3(nn.z,0.,-nn.x)' + '; vec3 rd=vec3(dot(vv,tt)*(fx&&vNb.x>0.?-1.:(!fx&&vNb.z<0.?-1.:1.)),vv.y,max(dot(vv,-nn),.02)); deep=room(vec2(fract(g.x*.5),f.y),vec2(cell.x*2.,cell.y),rd,vD.x*7.+floor(g.y),vec3(0.),0.)*.3*(.35+.65*wn.z)*vec3(1.,.94,.88);' : ''}
            vec3 con=vec3(.34,.32,.295)*(.55+.7*wn.z); float bar=(1.-smoothstep(.012,.022,abs(fract(mU*1.7+wn.x*.22)-.5)))*step(fl,.75)*step(.35,wn.x); vec3 raw=mix(deep,vec3(.17,.09,.055),bar*.8); raw=mix(raw,con,slab); float lip=1.-smoothstep(.0,.055,edge); raw=mix(raw,con*.62,lip*step(.12,wn.z));
            vec3 sc=vec3(.03,.027,.025); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.16+sc*.4,clamp(soot*1.15,0.,.93)*(1.-gWin*.35)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01),gone*(1.-brk)); float rimG=gWin*pane*(1.-gone/max(gWin,.01))*(1.-smoothstep(0.,.05,abs(gs.y-.42))); diffuseColor.rgb+=vec3(.18,.22,.23)*rimG*(1.-brk);
            diffuseColor.rgb=mix(diffuseColor.rgb,raw,brk); float dead=max(brk,gone); gWin*=1.-dead; gRg=mix(gRg,.96,max(brk,soot)); gNk*=1.-brk; gGlow*=1.-max(dead,soot*.75); gGlow+=vec3(.5,.05,.004)*hot*smoothstep(.55,.85,wn.z)*smoothstep(.3,.75,wn.x)*(.3+wn.y); } }`;
