import * as THREE from 'three';
// Replaces three's flat fog everywhere: haze thins with height and warms toward the sun.
// The sun's compass angle travels in the fraction of fogNear (whole metres carry the distance).
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDir = mvPosition.xyz * mat3( viewMatrix );\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogDir; uniform float fogNear; uniform float fogFar;\n#endif';
C.fog_fragment = `#ifdef USE_FOG
  float fogD = length( vFogDir ), fogY = cameraPosition.y + vFogDir.y;
  float fogFactor = smoothstep( 0., 1., clamp( ( fogD - floor( fogNear ) * .6 ) / ( fogFar - floor( fogNear ) * .6 ), 0., 1. ) );
  fogFactor *= mix( 1., .62, smoothstep( 30., 240., fogY ) * ( 1. - smoothstep( fogFar * .75, fogFar, fogD ) ) );
  float fogU = vFogDir.y / fogD, fogT = 1. - .38 * smoothstep( .03, .16, fogU ) * smoothstep( 900., 2600., fogD ); fogFactor = min( fogFactor, 1. - .66 * smoothstep( 20., 190., fogY ) * smoothstep( 700., 1500., fogD ) * smoothstep( 260., 900., fogFar ) * exp( -fogD / 5000. ) ); // high ranges stand out of the haze, fainter with every kilometre
  float fogA = fract( fogNear ) * 6.283185; vec2 fogH = normalize( vFogDir.xz + 1e-4 );
  float fogS = pow( max( dot( fogH, vec2( cos( fogA ), sin( fogA ) ) ), 0. ), 5. );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * fogT * mix( vec3( 1. ), vec3( 1.22, 1.09, .92 ), fogS ), fogFactor );
#endif`;
export function makeFog([color, near, far], k, sunDir) {
  const a = (Math.atan2(sunDir[2], sunDir[0]) / (2 * Math.PI) + 1) % 1;
  return new THREE.Fog(color, Math.floor(near * k) + Math.min(0.99, Math.max(0.01, a)), far * k);
}
