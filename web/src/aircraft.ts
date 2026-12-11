import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeElectronics } from './electronics';
import frameUrl from './assets/f450-frame.glb?url';

// The CAD assembly includes the frame and legs. Motors, propellers and electronics are visual additions.
let template: Promise<T.Group> | undefined;
function loadFrame() {
  template ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(frameUrl)
    .then(({ scene }) => {
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return scene;
    })
    .catch((error) => {
      template = undefined;
      throw error;
    });
  return template;
}
const alloy = new T.MeshStandardMaterial({
  color: 0x819196,
  metalness: 0.66,
  roughness: 0.32,
});
const graphite = new T.MeshStandardMaterial({
  color: 0x252b30,
  metalness: 0.21,
  roughness: 0.4,
});
const shaft = new T.CylinderGeometry(0.012, 0.012, 0.017, 20);
const cap = new T.CylinderGeometry(0.008, 0.01, 0.005, 16);
function propeller() {
  const s = new T.Shape();
  s.moveTo(0.002, -0.003);
  s.bezierCurveTo(0.038, -0.014, 0.09, -0.019, 0.123, -0.01);
  s.quadraticCurveTo(0.13, -0.004, 0.121, 0.001);
  s.bezierCurveTo(0.086, 0.015, 0.037, 0.012, 0.002, 0.003);
  s.closePath();
  const blade = new T.ExtrudeGeometry(s, {
    depth: 0.0025,
    bevelEnabled: false,
    curveSegments: 8,
  });
  blade.rotateX(-Math.PI / 2);
  return mergeGeometries([blade, blade.clone().rotateY(Math.PI)])!;
}
const blades = propeller();
export function makeAircraft(redraw?: () => void) {
  const body = new T.Group();
  const rotors: T.Group[] = [];
  // Motor centres measured in the assembled file. Positive model Z faces forwards.
  const motorOffset = 0.4935 / Math.sqrt(8);
  const mounted = new T.Group();
  mounted.rotation.y = Math.PI;
  body.add(mounted, makeElectronics());
  const ready = loadFrame().then((frame) => {
    mounted.add(frame.clone(true));
    redraw?.();
  });
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    const mount = new T.Mesh(shaft, graphite);
    mount.position.set(x * motorOffset, 0.008, z * motorOffset);
    body.add(mount);
    const rotor = new T.Group();
    rotor.position.set(mount.position.x, 0.019, mount.position.z);
    const blade = new T.Mesh(blades, graphite),
      nut = new T.Mesh(cap, alloy);
    nut.position.y = 0.003;
    blade.castShadow = nut.castShadow = mount.castShadow = true;
    rotor.add(blade, nut);
    body.add(rotor);
    rotors.push(rotor);
  }
  return { body, rotors, ready };
}
