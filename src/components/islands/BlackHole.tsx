import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const START_TIME = 8;
const MIN_RATIO = 0.6;
// The hole fades in from black once the canvas is mounted.
const FADE_MS = 1600;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Units: Schwarzschild radius = 1. Output is linear HDR, graded in gradeShader.
const fragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uFade;
  uniform vec2 uResolution;

  const float TAU = 6.28318530718;
  const float DISK_IN = 2.5;
  const float DISK_OUT = 10.5;
  const float ESCAPE = 12.0;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  // Value noise that wraps on y, so the disk has no seam at +/- PI.
  float ringNoise(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float y0 = mod(i.y, period), y1 = mod(i.y + 1.0, period);
    return mix(mix(hash(vec2(i.x, y0)), hash(vec2(i.x + 1.0, y0)), f.x),
               mix(hash(vec2(i.x, y1)), hash(vec2(i.x + 1.0, y1)), f.x), f.y);
  }

  // Gas filaments: fine across the radius, long along the orbit.
  float filaments(float r, float ang, float seed) {
    float a = fract(ang / TAU);
    float warp = ringNoise(vec2(r * 0.9 + seed, a * 6.0), 6.0);
    float x = r + warp * 0.7;
    float v = 0.0;
    v += 0.40 * ringNoise(vec2(x * 2.2 + seed, a * 9.0), 9.0);
    v += 0.28 * ringNoise(vec2(x * 6.0 + seed, a * 16.0), 16.0);
    v += 0.20 * ringNoise(vec2(x * 15.0 + seed, a * 26.0), 26.0);
    v += 0.12 * ringNoise(vec2(x * 34.0 + seed, a * 40.0), 40.0);
    return v;
  }

  // Inner gas orbits faster. Two offset phases cross-fade so it never winds up.
  float diskDensity(float r, float ang) {
    float omega = 2.6 / pow(r, 1.5);
    const float CYCLE = 26.0;
    float p0 = fract(uTime / CYCLE), p1 = fract(uTime / CYCLE + 0.5);
    float n0 = filaments(r, ang + omega * (p0 - 0.5) * CYCLE, 0.0);
    float n1 = filaments(r, ang + omega * (p1 - 0.5) * CYCLE, 37.0);
    return mix(n0, n1, abs(p0 * 2.0 - 1.0));
  }

  vec3 heatColor(float t) {
    vec3 c = mix(vec3(0.55, 0.07, 0.012), vec3(1.0, 0.30, 0.07), smoothstep(0.0, 0.4, t));
    c = mix(c, vec3(1.0, 0.62, 0.30), smoothstep(0.35, 0.75, t));
    return mix(c, vec3(1.0, 0.90, 0.76), smoothstep(0.7, 1.15, t));
  }

  vec3 starLayer(vec3 dir, float scale, float cut) {
    vec3 p = dir * scale;
    vec3 cell = floor(p);
    vec3 h = hash3(cell);
    if (h.x < cut) return vec3(0.0);
    float d = length(fract(p) - 0.5 - (h - 0.5) * 0.5);
    float mag = pow((h.x - cut) / (1.0 - cut), 3.0);
    vec3 tint = mix(vec3(1.0, 0.80, 0.62), vec3(0.72, 0.83, 1.0), h.y);
    float twinkle = 0.85 + 0.15 * sin(uTime * (0.5 + h.z) + h.y * 40.0);
    return tint * smoothstep(0.16, 0.0, d) * (0.12 + 1.5 * mag) * twinkle;
  }

  void main() {
    float aspect = uResolution.x / uResolution.y;
    vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;

    // Slow autonomous drift. Nothing here depends on scroll or pointer.
    float yaw = 0.10 * sin(uTime * 0.05);
    float pitch = 0.135 + 0.018 * sin(uTime * 0.07);
    float roll = -0.17 + 0.012 * sin(uTime * 0.045);
    float dist = mix(29.0, 15.5, smoothstep(0.5, 1.5, aspect));

    // Sit above the headline; narrow screens need more room for it.
    uv.y -= mix(0.24, 0.155, smoothstep(0.5, 1.5, aspect));
    uv = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * uv;

    vec3 cam = dist * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
    vec3 fwd = normalize(-cam);
    vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, fwd);
    vec3 vel = normalize(fwd * 1.5 + uv.x * right + uv.y * up);
    vec3 pos = cam;

    // Conserved angular momentum gives exact Schwarzschild photon bending.
    vec3 hv = cross(pos, vel);
    float h2 = dot(hv, hv);

    vec3 col = vec3(0.0);
    float trans = 1.0;
    bool captured = false;
    int crossings = 0;

    for (int i = 0; i < 140; i++) {
      float r2 = dot(pos, pos);
      float r = sqrt(r2);
      if (r < 1.0) { captured = true; break; }
      if (r > ESCAPE && dot(pos, vel) > 0.0) break;
      if (trans < 0.02) break;

      float dt = clamp(0.12 * (r - 0.6), 0.05, 1.8);
      vec3 prev = pos;
      vel += -1.5 * h2 * pos / (r2 * r2 * r) * dt;
      pos += vel * dt;

      if (prev.y * pos.y < 0.0) {
        vec3 hit = mix(prev, pos, prev.y / (prev.y - pos.y));
        float hr = length(hit.xz);
        if (hr > DISK_IN && hr < DISK_OUT) {
          float ang = atan(hit.z, hit.x);
          // Higher-order images are thinner than a pixel: skip their texture to avoid sparkle.
          float n = crossings < 2 ? diskDensity(hr, ang) : 0.5;
          crossings++;
          float inner = smoothstep(DISK_IN, DISK_IN + 0.35, hr);
          float outer = 1.0 - smoothstep(DISK_OUT * 0.45, DISK_OUT, hr + (n - 0.5) * 3.0);
          float gas = smoothstep(0.24, 0.78, n);
          float fall = pow(DISK_IN / hr, 1.7);

          // Relativistic beaming: the approaching side is brighter and hotter.
          vec3 orbit = normalize(vec3(hit.z, 0.0, -hit.x));
          float beta = sqrt(0.5 / (hr - 1.0));
          float doppler = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(orbit, normalize(vel)));
          float beam = pow(mix(1.0, doppler, 0.65), 3.0);

          float temp = pow(DISK_IN / hr, 0.8) * mix(1.0, doppler, 0.5) * (0.72 + 0.5 * gas);
          float glow = inner * outer * fall * (0.10 + 2.1 * gas * gas) * beam;
          col += trans * heatColor(temp) * glow * 2.6;
          trans *= 1.0 - inner * outer * clamp(0.25 + gas * 0.7, 0.0, 0.92);
        }
      }
    }

    if (!captured && trans > 0.02) {
      vec3 d = normalize(vel);
      vec3 sky = starLayer(d, 150.0, 0.990) + starLayer(d, 260.0, 0.988) * 0.5;
      col += trans * sky;
    }

    gl_FragColor = vec4(min(col, vec3(12.0)) * uFade, 1.0);
  }
`;

const gradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime;

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }
    float grain(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 shift = c * dot(c, c) * 0.006;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + shift).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - shift).b
      );
      col = aces(col * 0.62);
      col = pow(col, vec3(1.0 / 2.2));
      col *= 1.0 - 0.55 * smoothstep(0.25, 0.85, length(c));
      // Matches --bg (#010101); the grain also hides banding in the dark gradients.
      col = max(col, vec3(0.0039, 0.0039, 0.0039));
      col += (grain(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Cinematic black hole: Schwarzschild ray bending, a beamed accretion disk,
 * HDR bloom and a film grade. Motion is time-based only; the loop stops
 * offscreen and the resolution drops on GPUs that cannot keep up.
 */
export default function BlackHole({ class: className = '' }: { class?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer: THREE.WebGLRenderer;
    try {
      // A software renderer (SwiftShader, llvmpipe) cannot keep up with the ray march: each
      // frame blocks the main thread, and the islands next to the hero never hydrate.
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: true,
      });
    } catch {
      return; // No WebGL, or only a slow one: the hero keeps its plain dark background.
    }
    renderer.setClearColor(0x010101, 1);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    host.appendChild(renderer.domElement);

    const uniforms = {
      uTime: { value: 0 },
      uFade: { value: motion.matches ? 1 : 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });

    const composer = new EffectComposer(renderer);
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.09, 0.4, 1);
    // Bloom is blurry by nature, so half resolution is enough.
    const setBloomSize = bloom.setSize.bind(bloom);
    bloom.setSize = (w, h) => setBloomSize(w / 2, h / 2);
    const grade = new ShaderPass(gradeShader);
    composer.addPass(new ShaderPass(material));
    composer.addPass(bloom);
    composer.addPass(grade);

    let ratio = Math.min(window.devicePixelRatio, 1.25);
    let time = START_TIME;
    let fade = motion.matches ? 1 : 0;

    const render = () => {
      uniforms.uTime.value = time;
      grade.uniforms.uTime!.value = time;
      composer.render();
    };

    const resize = () => {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      renderer.getDrawingBufferSize(uniforms.uResolution.value);
      render(); // Resizing clears the canvas, so repaint before the next frame.
    };

    let frame = 0;
    let last = 0;
    let visible = true;
    let warm = false;
    let frames = 0;
    let elapsed = 0;
    // Still too slow at the lowest resolution: keep the last frame and stop animating.
    let stopped = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const delta = last ? now - last : 16;
      last = now;
      const step = Math.min(delta, 50);
      time += step / 1000;
      if (fade < 1) {
        fade = Math.min(1, fade + step / FADE_MS);
        uniforms.uFade.value = fade * fade * (3 - 2 * fade);
      }

      // Average a batch of frames and step the resolution down if they are slow.
      // The first batch is skipped: it overlaps with page load.
      if (delta < 400) {
        elapsed += delta;
        frames += 1;
      }
      if (frames === 24) {
        const average = elapsed / frames;
        if (warm && average > 21 && ratio > MIN_RATIO) {
          ratio = Math.max(MIN_RATIO, ratio * Math.max(0.65, Math.sqrt(17 / average)));
          resize();
        } else if (warm && average > 60) {
          stopped = true;
          cancelAnimationFrame(frame);
          fade = 1;
          uniforms.uFade.value = 1;
          render();
          return;
        }
        warm = true;
        frames = 0;
        elapsed = 0;
      }
      render();
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      frames = 0;
      elapsed = 0;
      if (motion.matches && fade < 1) {
        // Reduced motion: show the hole immediately instead of fading.
        fade = 1;
        uniforms.uFade.value = 1;
        render();
      }
      if (visible && !motion.matches && !stopped) frame = requestAnimationFrame(loop);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true;
        sync();
      },
      { rootMargin: '200px' },
    );
    io.observe(host);
    motion.addEventListener('change', sync);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      motion.removeEventListener('change', sync);
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} class={className} aria-hidden="true" />;
}
