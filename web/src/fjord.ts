import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import panoramaUrl from './assets/fjord-morning.webp';
import timberColorUrl from './assets/timber-diff.webp';
import timberNormalUrl from './assets/timber-nor_gl.webp';

export function timberDeck(redraw: () => void) {
  const loader = new T.TextureLoader();
  const map = loader.load(timberColorUrl, redraw);
  const normalMap = loader.load(timberNormalUrl, redraw);
  map.colorSpace = T.SRGBColorSpace;
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(1.7, 3.1);
    texture.anisotropy = 4;
  }
  return new T.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(0.55, 0.55),
    roughness: 0.89,
  });
}

function fjordSky(redraw: () => void) {
  const uniforms = {
    panorama: { value: null as T.Texture | null },
    ready: { value: 0 },
  };
  const map = new T.TextureLoader().load(panoramaUrl, () => {
    uniforms.ready.value = 1;
    redraw();
  });
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  uniforms.panorama.value = map;
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms,
      vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }
    `,
      fragmentShader: `
      uniform sampler2D panorama;
      uniform float ready;
      varying vec3 direction;
      void main() {
        vec3 ray = normalize(direction);
        float angle = atan(ray.x, -ray.z);
        float u = 0.5 + angle / 6.2831853 + 0.12 * sin(angle);
        // Only the cloud band is sampled. Every visible landform is world geometry.
        float v = 0.761 + 0.235 * smoothstep(-0.02, 0.94, ray.y);
        vec3 sky = texture2D(panorama, vec2(u, v)).rgb;
        // Feather the two ends of the panorama on the shore opposite the channel.
        float seam = min(u, 1.0 - u);
        if (seam < 0.025) {
          sky = mix(sky, texture2D(panorama, vec2(1.0 - u, v)).rgb,
                    0.5 * (1.0 - smoothstep(0.0, 0.025, seam)));
        }
        vec3 haze = mix(vec3(0.60, 0.72, 0.74), vec3(0.25, 0.48, 0.73), smoothstep(0.0, 0.5, ray.y));
        sky = mix(haze, sky, smoothstep(-0.03, 0.31, ray.y) * 0.85);
        gl_FragColor = vec4(mix(haze, sky, ready), 1.0);
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  return sky;
}

const waterShader = {
  name: 'Fjord water',
  uniforms: {
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    color: { value: null },
    time: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 reflection;
    varying vec3 world;
    void main() {
      vec4 p = vec4(position, 1.0);
      reflection = textureMatrix * p;
      world = (modelMatrix * p).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec4 reflection;
    varying vec3 world;
    void main() {
      vec2 p = world.xz;
      vec3 eye = normalize(cameraPosition - world);
      float distanceToEye = length(cameraPosition - world);
      float bend = sin(dot(p, vec2(0.46, 0.27)) + time * 0.37);
      float shortWaves = 1.0 - smoothstep(0.025, 0.24, max(fwidth(p.x), fwidth(p.y)));
      vec2 slope = vec2(
        sin(dot(p, vec2(2.4, 3.8)) + bend * 1.8 + time * 0.83),
        cos(dot(p, vec2(-1.0, 5.7)) - bend * 1.7 - time * 0.97)
      );
      slope += 0.35 * shortWaves * vec2(
        sin(dot(p, vec2(5.1, 13.3)) + bend + time * 1.3),
        cos(dot(p, vec2(-3.2, 12.0)) + slope.x + time * 1.1)
      );
      vec2 uv = reflection.xy / reflection.w;
      float ripple = 0.006 / (1.0 + distanceToEye * 0.018);
      vec3 reflected = texture2D(tDiffuse, clamp(uv + ripple * slope, vec2(0.002), vec2(0.998))).rgb;
      float fresnel = pow(1.0 - clamp(eye.y + slope.y * 0.009, 0.0, 1.0), 2.4);
      vec3 deepWater = vec3(0.021, 0.122, 0.132);
      vec3 water = mix(deepWater, reflected, 0.16 + 0.78 * fresnel);
      gl_FragColor = vec4(water, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

export function addFjordWaterAndSky(moving: T.Group, redraw: () => void) {
  const water = new Reflector(new T.PlaneGeometry(1250, 1250), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    clipBias: 0.003,
    shader: waterShader,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.83;
  moving.add(fjordSky(redraw), water);
  const material = water.material as T.ShaderMaterial;
  return (time: number) => {
    material.uniforms.time.value = time;
  };
}
