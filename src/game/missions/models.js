import * as THREE from 'three';
import { at, bin, group } from '../../core/depot.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
/** The craft of the missions (made by tools/missions/*.py). kits.plane.make() gives a fresh copy: { root, part: { name: Object3D } }. */
export const kits = {};
const tex = async (L, file, srgb, small) => { const t = await L.loadAsync(at(file, small)); t.flipY = false; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
group('craft', async (small) => {
  if (kits.plane) return; const dir = 'missions/', G = new GLTFLoader(), L = new THREE.TextureLoader(), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
  const sheet = async (n, more = {}) => { const [map, m, nm, e] = await Promise.all([tex(L, `${dir}${n}.webp`, true, small), tex(L, `${dir}${n}_m.webp`, false, small), small ? null : tex(L, `${dir}${n}_n.webp`), more.glow ? tex(L, `${dir}${n}_e.webp`, true, small) : null]); return new THREE.MeshPhysicalMaterial({ vertexColors: true, map, roughnessMap: m, metalnessMap: m, normalMap: nm, roughness: 1, metalness: 1, clearcoat: more.coat ?? 0, clearcoatRoughness: 0.12, ...(e ? { emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 1 } : {}) }); };
  const [glb, hull, wing, tail] = await Promise.all([bin('missions/plane.glb').then((b) => G.parseAsync(b, '')), sheet('plane_hull', { glow: true, coat: 0.6 }), sheet('plane_wing'), sheet('plane_tail', { coat: 0.6 })]);
  const M = { hull, wing, tail, cowl: tail, spin: tail, lip: std({ color: 0xc9ccd0, roughness: 0.2, metalness: 0.95 }), steel: std({ color: 0x8b837b, roughness: 0.42, metalness: 0.9 }), blade: std({ color: 0x3a4046, roughness: 0.3, metalness: 0.75 }), duct: std({ color: 0x6d7276, roughness: 0.55, metalness: 0.4 }), dark: std({ color: 0x15181b, roughness: 0.7, metalness: 0.3 }), lampR: glow(0.15, 3, 0.5), lampL: glow(3.4, 0.16, 0.08), beacon: glow(3.4, 0.2, 0.1), land: glow(4, 3.8, 3.3) };
  kits.plane = { scene: glb.scene, M, make: () => copy(glb.scene, M) };
});
function copy(scene, M) { const root = scene.clone(true), part = {}; for (const o of root.children) part[o.name] = o; root.traverse((o) => { if (o.isMesh) { o.material = M[o.material.name] ?? o.material; o.castShadow = o.receiveShadow = true; o.userData.moves = true; } }); return { root, part }; }
