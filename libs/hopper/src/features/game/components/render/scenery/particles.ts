import * as THREE from 'three';
import type { Layer } from '../../../../../shared/ui/layer';
import * as ecs from '../../../data/world';
import { PARTICLE_CAP } from '../../scenery/scenery';

// one soft disc, so the points read as round sparks instead of squares
const discTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const fade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 32, 32);
  }
  return new THREE.CanvasTexture(canvas);
};

// in front of the rock faces, which end at z = 0
const Z = 6;

export function createParticlesLayer(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Layer {
  const positions = new Float32Array(PARTICLE_CAP * 3);
  const colors = new Float32Array(PARTICLE_CAP * 3);
  const sizes = new Float32Array(PARTICLE_CAP);
  const alphas = new Float32Array(PARTICLE_CAP);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setDrawRange(0, 0);

  const map = discTexture();
  // the shader sizes points in world units and fades by per-vertex alpha, with no per-frame allocation
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, height: { value: 1 } },
    vertexShader: `
      uniform float height;
      attribute float size;
      attribute float alpha;
      attribute vec3 color;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        vAlpha = alpha;
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * projectionMatrix[1][1] * 0.5 * height / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const tint = new THREE.Color();
  const size = new THREE.Vector2();
  return {
    update: state => {
      material.uniforms['height'].value = renderer.getDrawingBufferSize(size).y;
      let count = 0;
      for (const entity of ecs.all(state, ['scenery', 'body', 'render'])) {
        if (count >= PARTICLE_CAP) break;
        const particle = ecs.scenery(state, entity);
        if (particle.kind !== 'particle') continue;
        const body = ecs.body(state, entity);
        const lifeLeft = Math.max(0, (particle.life ?? 0) / (particle.max ?? 1));
        const glow = particle.glow ?? false;
        const base = particle.size ?? 2;
        const i = count++;
        positions[i * 3] = body.x;
        positions[i * 3 + 1] = -body.y;
        positions[i * 3 + 2] = Z;
        tint.set(particle.color ?? '#fff');
        colors[i * 3] = tint.r;
        colors[i * 3 + 1] = tint.g;
        colors[i * 3 + 2] = tint.b;
        sizes[i] = glow ? base * lifeLeft * 2 : base * (1.6 - lifeLeft) * 2;
        alphas[i] = glow ? lifeLeft : lifeLeft * 0.6;
      }
      geometry.setDrawRange(0, count);
      geometry.attributes['position'].needsUpdate = true;
      geometry.attributes['color'].needsUpdate = true;
      geometry.attributes['size'].needsUpdate = true;
      geometry.attributes['alpha'].needsUpdate = true;
      material.blending = THREE.NormalBlending;
    },
    dispose: () => {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
