/* ============================================================================
 * fx.js —— 和平精英式画面增强层（第六轮 #96–#101）
 * 集中承载：
 *   1) 后处理链：RenderPass + UnrealBloom（低强度）+ 色彩分级/暗角 ShaderPass + OutputPass
 *   2) 程序化环境反射（PMREM 天空环境），让 PBR 材质有柔和天光反射
 *   3) 天气系统：晴 / 多云 / 阴 / 雨 / 雾 五档，平滑联动天空·雾·光·阴影·湿滑
 *   4) 体积云（漂移云片）+ 丁达尔光柱（太阳方向柔光）
 *   5) GPU 草风动（onBeforeCompile 注入，根部固定、叶尖摆动）
 *   6) 真实水面 Shader：菲涅尔反射天空 + 法线波纹 + 深度色 + 太阳高光 + 雨涟漪 + 雾
 *   7) 生态小动物：蝴蝶 / 蜻蜓 / 游鸭（低成本分组动画；鱼由 garden.js #93 精修锦鲤承担）
 * 设计原则：零外部资源（全部 Canvas/Shader 程序化）、可开关、可降级、不改动已验收核心逻辑。
 * ========================================================================== */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ============================================================================
 * 1) 后处理：Bloom + 色彩分级/暗角。默认低强度，避免过曝与眩晕；可整体关闭。
 * ========================================================================== */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.30 },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.045 },
    uWarm: { value: 0.012 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette,uSaturation,uContrast,uWarm;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = (c.rgb - 0.5) * uContrast + 0.5;
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(vec3(l), c.rgb, uSaturation);
      c.rgb += vec3(uWarm, uWarm*0.55, -uWarm*0.4);
      float d = distance(vUv, vec2(0.5));
      float v = smoothstep(0.92, 0.32, d);
      c.rgb *= mix(1.0, v, uVignette);
      gl_FragColor = c;
    }`
};

// 软件渲染后端检测：SwiftShader / llvmpipe / Microsoft 基本渲染器下，UnrealBloomPass
// 的多 RT 链会出现右侧黑带且帧率极低；这类环境默认关闭 Bloom（真机独显/核显走硬件 GL，保留辉光）。
function detectSoftwareGL(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const software = /swiftshader|llvmpipe|softpipe|microsoft basic render|software rasterizer/i.test(name);
    return { software, name: name || 'unknown' };
  } catch (e) { return { software: false, name: 'detect-failed' }; }
}

export function createPostFX(renderer, scene, camera, opts = {}) {
  const glInfo = detectSoftwareGL(renderer);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    opts.bloomStrength ?? 0.16,
    opts.bloomRadius ?? 0.55,
    opts.bloomThreshold ?? 0.82
  );
  // 软件渲染默认关 Bloom，规避右侧黑带与卡顿；硬件 GL 保留辉光
  bloom.enabled = !glInfo.software;
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const api = {
    composer, bloom, grade, glInfo,
    enabled: true,
    quality: glInfo.software ? 'low' : 'high',
    setEnabled(on) { this.enabled = !!on; },
    // q: 'high' 开辉光+强暗角；'low' 关辉光+弱暗角；'auto' 按渲染后端决定
    setQuality(q) {
      // #108 三档：high 辉光+强暗角；medium 保留辉光+中等暗角；low 关辉光+弱暗角（软件后端 auto 落 low）
      const low = q === 'low' || (q === 'auto' && glInfo.software);
      const med = q === 'medium';
      bloom.enabled = !low;
      grade.uniforms.uVignette.value = low ? 0.16 : (med ? 0.24 : 0.30);
      this.quality = low ? 'low' : (med ? 'medium' : 'high');
    },
    setSize(w, h) { composer.setSize(w, h); },
    render() { if (this.enabled) composer.render(); else renderer.render(scene, camera); }
  };
  return api;
}

/* ============================================================================
 * 2) 程序化环境反射：渐变天空场景经 PMREM 生成 environment，赋给 scene.environment。
 * ========================================================================== */
export function createEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(0x8fc0e8) },
      mid: { value: new THREE.Color(0xdfe9ee) },
      bot: { value: new THREE.Color(0x8a8172) }
    },
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; uniform vec3 top,mid,bot;
      void main(){ float h=normalize(vP).y; vec3 c = h>0.0 ? mix(mid,top,pow(h,0.6)) : mix(mid,bot,clamp(-h*2.5,0.0,1.0)); gl_FragColor=vec4(c,1.0); }`
  });
  envScene.add(new THREE.Mesh(geo, mat));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d8 }));
  sun.position.set(18, 26, 12);
  envScene.add(sun);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  geo.dispose(); mat.dispose();
  if (scene) scene.environment = rt.texture;
  // r160 无 scene.environmentIntensity：收集全部 PBR 材质，按昼夜/天气统一调 envMapIntensity，
  // 避免夜间被白天 PMREM 环境光持续补亮（异步 glb 材质由 refresh() 周期补收集）。
  const mats = new Set();
  function collect() {
    if (!scene) return;
    scene.traverse((o) => {
      if (!o.material) return;
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of arr) if (m && 'envMapIntensity' in m) mats.add(m);
    });
  }
  collect();
  return {
    texture: rt.texture,
    refresh: collect,
    setIntensity(k) { for (const m of mats) m.envMapIntensity = k; }
  };
}

/* ============================================================================
 * 3) 天气系统：晴 / 多云 / 阴 / 雨 / 雾。与昼夜系统共存（在昼夜颜色上做覆盖混合）。
 * ========================================================================== */
export const WEATHERS = {
  clear:   { label: '晴',   cloud: 0.18, rain: 0, fogMul: 1.0, sunMul: 1.0,  hemiMul: 1.0,  wet: 0.0, dim: 0.0,  bloom: 0.16 },
  cloudy:  { label: '多云', cloud: 0.62, rain: 0, fogMul: 1.15, sunMul: 0.72, hemiMul: 0.92, wet: 0.0, dim: 0.10, bloom: 0.14 },
  overcast:{ label: '阴',   cloud: 0.92, rain: 0, fogMul: 1.55, sunMul: 0.34, hemiMul: 0.78, wet: 0.15,dim: 0.26, bloom: 0.10 },
  rain:    { label: '雨',   cloud: 1.0,  rain: 1, fogMul: 2.1,  sunMul: 0.20, hemiMul: 0.66, wet: 1.0, dim: 0.34, bloom: 0.08 },
  fog:     { label: '雾',   cloud: 0.55, rain: 0, fogMul: 3.4,  sunMul: 0.42, hemiMul: 0.82, wet: 0.25,dim: 0.20, bloom: 0.10 }
};

export function createWeather({ scene, camera, sun, hemi, fog, waterMats = [] } = {}) {
  // —— 雨粒子（GPU Points，斜落，循环复用，跟随相机）——
  const RAIN_N = 2600;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(RAIN_N * 3);
  const rs = new Float32Array(RAIN_N);
  for (let i = 0; i < RAIN_N; i++) {
    rp[i * 3] = (Math.random() - 0.5) * 120;
    rp[i * 3 + 1] = Math.random() * 60;
    rp[i * 3 + 2] = (Math.random() - 0.5) * 120;
    rs[i] = 0.6 + Math.random() * 0.8;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xbcd4e6, size: 0.16, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.frustumCulled = false; rain.visible = false;
  scene.add(rain);

  // —— 雨丝线段（每滴一条短斜线）——
  const LINE_N = 1400;
  const lineGeo = new THREE.BufferGeometry();
  const lp = new Float32Array(LINE_N * 6);
  const ld = [];
  for (let i = 0; i < LINE_N; i++) {
    const x = (Math.random() - 0.5) * 120, y = Math.random() * 55, z = (Math.random() - 0.5) * 120;
    const len = 0.7 + Math.random() * 0.9;
    ld.push({ x, y, z, len, sp: 26 + Math.random() * 14 });
    lp[i * 6] = x; lp[i * 6 + 1] = y; lp[i * 6 + 2] = z;
    lp[i * 6 + 3] = x + 0.18; lp[i * 6 + 4] = y - len; lp[i * 6 + 5] = z + 0.06;
  }
  lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xaecbe0, transparent: true, opacity: 0, depthWrite: false });
  const rainLines = new THREE.LineSegments(lineGeo, lineMat);
  rainLines.frustumCulled = false; rainLines.visible = false;
  scene.add(rainLines);

  const cur = { cloud: 0.18, rain: 0, fogMul: 1, sunMul: 1, hemiMul: 1, wet: 0, dim: 0, bloom: 0.16 };
  let target = WEATHERS.clear;
  let currentKey = 'clear';
  const baseFogNear = fog ? fog.near : 210, baseFogFar = fog ? fog.far : 470;
  const baseSun = sun ? sun.intensity : 1, baseHemi = hemi ? hemi.intensity : 1;
  const tmpFog = new THREE.Color();

  const api = {
    key: currentKey,
    rain, rainLines,
    setWeather(key) {
      if (!WEATHERS[key]) return;
      currentKey = key; target = WEATHERS[key]; this.key = key;
      if (this.ui) this.ui.setActive(key);
    },
    // 立即把当前插值状态对齐到目标（调试/截图用；真机平滑过渡仍走 update）
    snap() { for (const k of Object.keys(cur)) cur[k] = target[k]; },
    // base 为昼夜系统刚写入的光强/雾色；在其上叠加天气系数
    update(dt, base = {}) {
      const k = 1 - Math.exp(-1.6 * dt);
      for (const key of Object.keys(cur)) cur[key] += (target[key] - cur[key]) * k;
      if (camera) {
        rain.position.set(camera.position.x, 0, camera.position.z);
        rainLines.position.set(camera.position.x, 0, camera.position.z);
      }
      const raining = cur.rain > 0.02;
      rain.visible = raining; rainLines.visible = raining;
      rainMat.opacity = cur.rain * 0.5;
      lineMat.opacity = cur.rain * 0.55;
      if (raining) {
        const arr = rainGeo.attributes.position.array;
        for (let i = 0; i < RAIN_N; i++) {
          let y = arr[i * 3 + 1] - rs[i] * 26 * dt;
          if (y < 0) { y = 55 + Math.random() * 6; arr[i * 3] = (Math.random() - 0.5) * 120; arr[i * 3 + 2] = (Math.random() - 0.5) * 120; }
          arr[i * 3 + 1] = y;
        }
        rainGeo.attributes.position.needsUpdate = true;
        const la = lineGeo.attributes.position.array;
        for (let i = 0; i < LINE_N; i++) {
          const d = ld[i];
          d.y -= d.sp * dt;
          if (d.y < 0) { d.y = 55 + Math.random() * 6; d.x = (Math.random() - 0.5) * 120; d.z = (Math.random() - 0.5) * 120; }
          la[i * 6] = d.x; la[i * 6 + 1] = d.y; la[i * 6 + 2] = d.z;
          la[i * 6 + 3] = d.x + 0.18; la[i * 6 + 4] = d.y - d.len; la[i * 6 + 5] = d.z + 0.06;
        }
        lineGeo.attributes.position.needsUpdate = true;
      }
      if (sun) sun.intensity = (base.sun ?? baseSun) * cur.sunMul;
      if (hemi) hemi.intensity = (base.hemi ?? baseHemi) * cur.hemiMul;
      if (fog) {
        fog.near = baseFogNear / cur.fogMul;
        fog.far = baseFogFar / cur.fogMul;
        if (base.fogColor) {
          tmpFog.copy(base.fogColor).lerp(new THREE.Color(0x8a97a3), Math.min(0.55, cur.dim * 1.4));
          fog.color.copy(tmpFog);
        }
      }
      for (const wm of waterMats) {
        const u = wm.uniforms;
        if (!u) continue;
        if (u.uWet) u.uWet.value = cur.wet;
        if (u.uRain) u.uRain.value = cur.rain;
        if (u.uFogColor && fog) {
          u.uFogColor.value.copy(fog.color);
          u.uFogNear.value = fog.near;
          u.uFogFar.value = fog.far;
        }
      }
      return cur;
    },
    get cloud() { return cur.cloud; },
    get dim() { return cur.dim; },
    get bloom() { return cur.bloom; },
    get wet() { return cur.wet; },
    // #109 雨势强度（插值后的 0..1），供 NPC 躲雨状态机读取；注意 api.rain 是雨粒子 Points
    get rainLevel() { return cur.rain; },
    ui: null
  };

  // —— 天气 HUD（可折叠）——
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;top:52px;right:10px;z-index:99998;font-family:"Microsoft YaHei",sans-serif;user-select:none;';
  const pill = document.createElement('div');
  pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:rgba(20,24,32,.72);color:#f0e6cf;border:1px solid rgba(201,163,92,.6);cursor:pointer;font-size:13px;backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,0,0,.35);';
  pill.innerHTML = '<span id="wx-ico">☀️</span><span id="wx-label">晴</span><span style="opacity:.72">天气</span>';
  const panel = document.createElement('div');
  panel.style.cssText = 'display:none;margin-top:8px;padding:10px;border-radius:12px;background:rgba(20,24,32,.85);border:1px solid rgba(201,163,92,.5);backdrop-filter:blur(6px);min-width:150px;';
  const icons = { clear: '☀️', cloudy: '⛅', overcast: '☁️', rain: '🌧️', fog: '🌫️' };
  const btns = {};
  Object.keys(WEATHERS).forEach((k) => {
    const b = document.createElement('button');
    b.textContent = icons[k] + ' ' + WEATHERS[k].label;
    b.style.cssText = 'padding:6px 0;border-radius:8px;border:1px solid rgba(201,163,92,.5);background:rgba(201,163,92,.16);color:#f0e6cf;cursor:pointer;font-size:13px;width:100%;margin-bottom:6px;';
    b.onclick = (e) => { e.stopPropagation(); api.setWeather(k); };
    panel.appendChild(b); btns[k] = b;
  });
  pill.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
  wrap.appendChild(pill); wrap.appendChild(panel);
  document.body.appendChild(wrap);
  api.ui = {
    setActive(k) {
      pill.querySelector('#wx-ico').textContent = icons[k];
      pill.querySelector('#wx-label').textContent = WEATHERS[k].label;
      Object.entries(btns).forEach(([kk, b]) => { b.style.background = kk === k ? 'rgba(201,163,92,.42)' : 'rgba(201,163,92,.16)'; });
    }
  };
  api.ui.setActive('clear');
  return api;
}

/* ============================================================================
 * 4) 体积云 + 丁达尔光柱
 * ========================================================================== */
export function createSkyExtras(scene, sun, dayNight) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256);
  const blobs = [[128, 150, 70], [86, 150, 48], [172, 150, 50], [110, 120, 46], [150, 118, 44], [128, 104, 40]];
  blobs.forEach(([bx, by, r]) => {
    const g = x.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, 6.283); x.fill();
  });
  const cloudTex = new THREE.CanvasTexture(c);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  const clouds = [];
  const cloudGroup = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    const sc = 46 + Math.random() * 70;
    s.scale.set(sc * (1.5 + Math.random() * 0.8), sc * 0.62, 1);
    s.position.set((Math.random() - 0.5) * 420, 95 + Math.random() * 55, (Math.random() - 0.5) * 420);
    s.userData.speed = 0.6 + Math.random() * 1.1;
    cloudGroup.add(s); clouds.push(s);
  }
  scene.add(cloudGroup);

  // 丁达尔/镜头光晕：柔和径向光斑贴在太阳方向（大气散射感），避免硬边竖直光柱穿模
  const glowTex = (() => {
    const gc = document.createElement('canvas'); gc.width = gc.height = 256;
    const gx = gc.getContext('2d');
    const g = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,246,224,0.85)');
    g.addColorStop(0.22, 'rgba(255,238,200,0.32)');
    g.addColorStop(0.55, 'rgba(255,232,190,0.09)');
    g.addColorStop(1, 'rgba(255,232,190,0)');
    gx.fillStyle = g; gx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(gc); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const rays = [];
  const rayGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(m);
    const sc = 78 + i * 52;
    sp.scale.set(sc, sc, 1);
    rayGroup.add(sp); rays.push(sp);
  }
  scene.add(rayGroup);

  return {
    update(dt, t, weather) {
      const cloudAmt = weather ? weather.cloud : 0.3;
      for (const cl of clouds) {
        cl.position.x += cl.userData.speed * dt;
        if (cl.position.x > 230) cl.position.x = -230;
        cl.material.opacity = (0.16 + cloudAmt * 0.5) * (0.75 + 0.25 * Math.sin(t * 0.2 + cl.position.z));
        cl.material.color.setHex(weather && weather.dim > 0.2 ? 0xb9c2cc : 0xffffff);
      }
      const sunK = weather ? Math.max(0, 1 - weather.dim * 1.5) : 1;
      const nightK = dayNight ? dayNight.night : 0;
      const sunPos = sun ? sun.position : new THREE.Vector3(70, 95, 40);
      rayGroup.position.copy(sunPos);
      rays.forEach((r, i) => {
        const pulse = 0.85 + 0.15 * Math.sin(t * 0.6 + i * 1.7);
        r.material.opacity = 0.15 * sunK * (1 - nightK * 0.95) * pulse;
        const sc = (78 + i * 52) * (1 + 0.04 * Math.sin(t * 0.4 + i));
        r.scale.set(sc, sc, 1);
      });
    }
  };
}

/* ============================================================================
 * 5) GPU 草风动：根部固定、叶尖摆动；与玩家倒伏（实例矩阵）叠加。
 * ========================================================================== */
export function applyGrassWind(material, opts = {}) {
  const amp = opts.amp ?? 0.05;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWindAmp = { value: amp };
    shader.vertexShader = 'uniform float uTime; uniform float uWindAmp;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 iPos = (modelMatrix * instanceMatrix[3]).xyz;
       #else
         vec3 iPos = vec3(0.0);
       #endif
       float h = clamp(position.y / 0.064, 0.0, 1.0);
       float ph = iPos.x * 0.35 + iPos.z * 0.27;
       float sway = sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.4;
       transformed.x += sway * uWindAmp * h * h;
       transformed.z += cos(uTime * 1.3 + ph * 0.8) * uWindAmp * 0.7 * h * h;`
    );
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => 'grassWind_v1';
  return material;
}
export function updateGrassWind(material, t) {
  if (material && material.userData.shader) material.userData.shader.uniforms.uTime.value = t;
}

/* ============================================================================
 * 6) 真实水面 Shader：菲涅尔反射 + 波纹法线 + 深度色 + 太阳高光 + 雨涟漪 + 雾。
 * ========================================================================== */
export function createWaterMaterial(opts = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(opts.shallow ?? 0x4f9aa6) },
    uDeep: { value: new THREE.Color(opts.deep ?? 0x1f5d72) },
    uSky: { value: new THREE.Color(opts.sky ?? 0xbfe0ee) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(0xfff2d0) },
    uWet: { value: 0 },
    uRain: { value: 0 },
    uDayK: { value: 1 },
    uOpacity: { value: opts.opacity ?? 0.9 },
    uFogColor: { value: new THREE.Color(0xc4d0ca) },
    uFogNear: { value: 210 },
    uFogFar: { value: 470 }
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorld; varying vec2 vUv;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position,1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime,uWet,uRain,uDayK,uOpacity,uFogNear,uFogFar;
      uniform vec3 uShallow,uDeep,uSky,uSunDir,uSunColor,uFogColor;
      varying vec3 vWorld; varying vec2 vUv;
      vec3 waveNormal(vec2 p, float t){
        // 三频叠加 + 非整数频率，打破规则网格/点阵感，形成自然细碎波纹
        float hx = sin(p.x*1.31 + t*1.05)*0.50
                 + sin(p.x*2.73 - t*0.71 + p.y*1.17)*0.30
                 + sin(p.x*5.17 + t*1.63 + p.y*2.31)*0.18;
        float hz = cos(p.y*1.47 - t*0.93)*0.50
                 + cos(p.y*2.39 + t*1.21 + p.x*1.33)*0.30
                 + cos(p.y*4.63 - t*1.47 + p.x*2.07)*0.18;
        return normalize(vec3(-hx*0.075, 1.0, -hz*0.075));
      }
      void main(){
        vec3 N = waveNormal(vWorld.xz*0.55, uTime);
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(N,V),0.0), 3.0);
        float r = length(vUv - 0.5) * 2.0;
        vec3 base = mix(uDeep, uShallow, smoothstep(0.25, 1.0, r));
        vec3 col = mix(base, uSky, clamp(fres*0.85 + 0.12, 0.0, 1.0));
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N,H),0.0), 120.0);
        col += uSunColor * spec * (0.9 + uWet*0.6);
        float rip = 0.0;
        if (uRain > 0.01) {
          // #112 雨涟漪写实化：放大网格、每格按哈希随机激活(约四成)、双环扩散、降低亮度，消除满屏均匀白圈
          vec2 g = floor(vWorld.xz*0.85);
          float h1 = fract(sin(dot(g, vec2(12.9898,78.233)))*43758.5453);
          float h2 = fract(sin(dot(g, vec2(39.346,11.135)))*24634.6345);
          float rippleOn = step(0.60, h1);
          float phase = fract(uTime*(0.72 + h2*0.55) + h2);
          vec2 c = (fract(vWorld.xz*0.85)-0.5);
          float d = length(c);
          float ring1 = smoothstep(0.050,0.0,abs(d - phase*0.30));
          float ring2 = smoothstep(0.032,0.0,abs(d - phase*0.17)) * 0.55;
          rip = (ring1 + ring2) * (1.0-phase) * rippleOn * uRain;
        }
        col += vec3(0.72,0.86,0.94) * rip * 0.30;
        col = mix(col, col*1.08 + vec3(0.02), uWet*0.4);
        // 昼夜联动：夜间水面压成深蓝暗调，避免湖面在夜景中发白
        col *= mix(vec3(0.10, 0.16, 0.26), vec3(1.0), uDayK);
        float fogF = smoothstep(uFogNear, uFogFar, length(vWorld - cameraPosition));
        col = mix(col, uFogColor, fogF);
        float alpha = uOpacity * (0.82 + fres*0.18);
        gl_FragColor = vec4(col, alpha);
      }`
  });
  return { material: mat, uniforms };
}

/* ============================================================================
 * 7) 生态小动物：蝴蝶 / 蜻蜓 / 游鸭 / 鱼群
 * ========================================================================== */
export function createWildlife({ waterBodies = [], flowerCenters = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'wildlife';
  const updaters = [];

  // —— 蝴蝶 ——
  const butterflies = [];
  // #112 蝶翼改用前翅+后翅一体的蝶形轮廓(根在原点、向 +X 展开)，替代两个圆片近看像爱心
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.0, 0.03);
  wingShape.bezierCurveTo(0.05, 0.17, 0.19, 0.23, 0.29, 0.15);
  wingShape.bezierCurveTo(0.34, 0.09, 0.29, 0.0, 0.20, -0.02);
  wingShape.bezierCurveTo(0.23, -0.10, 0.17, -0.19, 0.08, -0.16);
  wingShape.bezierCurveTo(0.03, -0.13, 0.0, -0.06, 0.0, 0.03);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 10);
  wingGeo.scale(0.92, 0.92, 0.92);
  const wingMats = [
    new THREE.MeshStandardMaterial({ color: 0xf2a63b, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x3a1c00, emissiveIntensity: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0xe86a9c, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x3a0018, emissiveIntensity: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0x8fc7e8, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x001a2a, emissiveIntensity: 0.25 })
  ];
  const centers = flowerCenters.length ? flowerCenters : [{ x: -58, z: -22 }, { x: 6, z: -28 }, { x: 70, z: -35 }];
  const BF_N = 16;
  for (let i = 0; i < BF_N; i++) {
    const c = centers[i % centers.length];
    const g = new THREE.Group();
    const mat = wingMats[i % wingMats.length];
    const wl = new THREE.Group(), wr = new THREE.Group();
    const r = new THREE.Mesh(wingGeo, mat);              // 右翅向 +X 展开
    const l = new THREE.Mesh(wingGeo, mat); l.scale.x = -1; // 左翅镜像
    wr.add(r); wl.add(l);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.12, 4, 6), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 }));
    body.rotation.x = Math.PI / 2;
    g.add(wl, wr, body);
    // 触角：头部(+Z)向前上方伸出两根细须
    const antMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 });
    for (const sx of [-1, 1]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.13, 5), antMat);
      ant.position.set(sx * 0.02, 0.05, 0.10);
      ant.rotation.x = Math.PI / 2.4;
      ant.rotation.z = sx * 0.35;
      g.add(ant);
    }
    g.scale.setScalar(0.9 + Math.random() * 0.5);
    group.add(g);
    butterflies.push({ g, wl, wr, cx: c.x + (Math.random() - 0.5) * 8, cz: c.z + (Math.random() - 0.5) * 8, r: 1.2 + Math.random() * 2.2, y: 0.7 + Math.random() * 1.1, a: Math.random() * 6.28, sp: 0.5 + Math.random() * 0.6, ph: Math.random() * 6.28 });
  }

  // —— 蜻蜓 ——
  const dragonflies = [];
  const dfBodyMat = new THREE.MeshStandardMaterial({ color: 0x3a7d5c, roughness: 0.4, metalness: 0.2 });
  const dfWingMat = new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.45, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const dfWingGeo = new THREE.PlaneGeometry(0.22, 0.07);
  const DF_N = 12;
  for (let i = 0; i < DF_N; i++) {
    const wb = waterBodies[i % Math.max(1, waterBodies.length)] || { x: 6, z: -28, r: 20, sx: 1.1, sz: 1 };
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.34, 4, 6), dfBodyMat);
    body.rotation.x = Math.PI / 2; g.add(body);
    const wings = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(dfWingGeo, dfWingMat);
      w.position.set(sx * 0.1, 0.02, sz * 0.08);
      w.rotation.z = sx * 0.2; w.rotation.y = sz * 0.3;
      g.add(w); wings.push(w);
    }
    group.add(g);
    dragonflies.push({ g, wings, cx: wb.x, cz: wb.z, rx: wb.r * wb.sx * (0.3 + Math.random() * 0.4), rz: wb.r * wb.sz * (0.3 + Math.random() * 0.4), y: 0.5 + Math.random() * 0.8, a: Math.random() * 6.28, sp: 0.7 + Math.random() * 0.7, ph: Math.random() * 6.28 });
  }

  // —— 游鸭 ——
  const ducks = [];
  const duckBodyMat = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.7 });
  const duckHeadMat = new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.5 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xe8a13a, roughness: 0.6 });
  const DUCK_N = 9;
  for (let i = 0; i < DUCK_N; i++) {
    const wb = waterBodies[i % Math.max(1, waterBodies.length)] || { x: 6, z: -28, r: 20, sx: 1.1, sz: 1 };
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), duckBodyMat);
    body.scale.set(1.25, 0.8, 0.9); body.position.y = 0.18; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), duckHeadMat);
    head.position.set(0, 0.42, 0.26); g.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8), beakMat);
    beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.4, 0.4); g.add(beak);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 8), duckBodyMat);
    tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.24, -0.3); g.add(tail);
    g.scale.setScalar(0.9 + Math.random() * 0.4);
    group.add(g);
    ducks.push({ g, cx: wb.x + (Math.random() - 0.5) * 6, cz: wb.z + (Math.random() - 0.5) * 6, rx: wb.r * wb.sx * (0.25 + Math.random() * 0.3), rz: wb.r * wb.sz * (0.25 + Math.random() * 0.3), a: Math.random() * 6.28, sp: 0.12 + Math.random() * 0.1, ph: Math.random() * 6.28 });
  }

  // 注：鱼群由 garden.js #93 的 21 条精修锦鲤承担（7 湖 ×3，纺锤流线身 + 绯斑鳞纹 + 鳍/尾/眼 + 摆尾游动），
  // 此处不再用粗糙锥形 InstancedMesh 重复造鱼，避免近景穿帮、悬浮与重复。
  updaters.push((dt, t) => {
    for (const b of butterflies) {
      b.a += b.sp * dt;
      const x = b.cx + Math.cos(b.a) * b.r;
      const z = b.cz + Math.sin(b.a * 1.3) * b.r;
      b.g.position.set(x, b.y + Math.sin(t * 2.2 + b.ph) * 0.18, z);
      b.g.rotation.y = -b.a + Math.PI / 2;
      const flap = Math.sin(t * 16 + b.ph) * 0.9;
      b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
    }
    for (const d of dragonflies) {
      d.a += d.sp * dt;
      const x = d.cx + Math.cos(d.a) * d.rx;
      const z = d.cz + Math.sin(d.a * 1.2) * d.rz;
      d.g.position.set(x, d.y + Math.sin(t * 3 + d.ph) * 0.12, z);
      d.g.rotation.y = -d.a;
      d.wings.forEach((w, i) => { w.rotation.z = (i % 2 ? 1 : -1) * (0.2 + Math.sin(t * 30 + d.ph) * 0.25); });
    }
    for (const d of ducks) {
      d.a += d.sp * dt;
      const x = d.cx + Math.cos(d.a) * d.rx;
      const z = d.cz + Math.sin(d.a) * d.rz;
      const dx = -Math.sin(d.a) * d.rx * d.sp, dz = Math.cos(d.a) * d.rz * d.sp;
      d.g.position.set(x, 0.02 + Math.sin(t * 1.6 + d.ph) * 0.02, z);
      d.g.rotation.y = Math.atan2(dx, dz);
      d.g.rotation.z = Math.sin(t * 1.4 + d.ph) * 0.03;
    }
  });

  return {
    group,
    update(dt, t) { for (const u of updaters) u(dt, t); },
    counts: { butterflies: BF_N, dragonflies: DF_N, ducks: DUCK_N, koi: 21 }
  };
}
/* ============================================================================
 * 8) #108 画质档位管理器（自动 / 高 / 中 / 低）
 * 统一调度真实性能杠杆：渲染像素比、阴影贴图开关与尺寸、Bloom/暗角、
 * 草簇实例密度（分块 InstancedMesh.count）、雨粒子绘制数量（drawRange）。
 * 选择持久化到 localStorage；“自动”按渲染后端（软件 GL 必低）+ 核数/内存/移动端判定。
 * 零外部资源、可在控制台 __DEBUG.quality.setLevel('low') 直接切换验收。
 * ========================================================================== */
export function createQualityManager({ renderer, scene, postFX, grassField, weather, sun } = {}) {
  const STORAGE_KEY = 'ymy_quality_v1';
  const LEVELS = [
    { id: 'auto',   label: '自动', icon: '⚙️' },
    { id: 'high',   label: '高',   icon: '🖥️' },
    { id: 'medium', label: '中',   icon: '💻' },
    { id: 'low',    label: '低',   icon: '🔋' }
  ];
  // 各档参数：DPR 上限 / 草簇保留比例 / 雨粒子保留比例 / 阴影
  const CAP = { high: 1.75, medium: 1.25, low: 1.0 };
  const GRASS_F = { high: 1.0, medium: 0.72, low: 0.45 };
  const RAIN_F = { high: 1.0, medium: 0.7, low: 0.35 };
  const SHADOW = {
    high:   { on: true, size: 2048 },
    medium: { on: true, size: 1024 },
    low:    { on: false, size: 1024 }
  };

  // —— 自动档位判定：软件渲染后端（SwiftShader/llvmpipe/基本渲染器）直接低画质 ——
  function detectAuto() {
    let software = false, gpu = '';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '' : '');
      software = /swiftshader|llvmpipe|softpipe|microsoft basic render|software rasterizer/i.test(gpu);
    } catch (e) { software = false; }
    if (software) return 'low';
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
      Math.min(window.innerWidth, window.innerHeight) <= 768;
    // 核显（Iris/UHD/HD/Mali/Adreno/核显 Radeon/Apple GPU）与移动端默认中画质，
    // 独显（NVIDIA/AMD RX/专业卡）或核数内存充足的桌面默认高画质；用户可手动覆盖并记忆。
    const integrated = /iris|uhd graphics|hd graphics|mali|adreno|powervr|radeon graphics|radeon vega|apple gpu/i.test(gpu);
    if (mobile || cores <= 4 || mem <= 4 || integrated) return 'medium';
    return 'high';
  }

  let choice = 'auto';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LEVELS.some((l) => l.id === saved)) choice = saved;
  } catch (e) { /* 隐私模式等场景忽略 */ }
  let effective = choice === 'auto' ? detectAuto() : choice;

  // 草簇分块：记录每块原始实例数，降密度时按比例收缩 mesh.count（updateGrass 遍历 tufts，不受影响）
  const chunks = (grassField && grassField.userData && grassField.userData.chunks) || [];
  chunks.forEach((ch) => {
    const m = ch.mesh;
    if (m && m.userData._ymBaseCount == null) m.userData._ymBaseCount = m.count;
  });

  // —— 应用档位到全部渲染杠杆 ——
  // #119b 自适应分辨率状态（仅“自动”档；apply/手动切档时重置基线，由 fpsLoop 重新评估）
  let adaptDpr = null, adaptTick = 0, lowWin = 0, highWin = 0;
  function applyDpr(dpr) {
    try {
      renderer.setPixelRatio(dpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (postFX && postFX.composer) postFX.composer.setPixelRatio(dpr);
    } catch (e) { /* 忽略单次切换失败 */ }
  }
  function apply() {
    effective = choice === 'auto' ? detectAuto() : choice;
    const cap = CAP[effective] || 1.25;
    adaptDpr = null; adaptTick = 0; lowWin = 0; highWin = 0; // 切档/初始化后回到档位 DPR 上限
    // 1) 像素比 + 合成器像素比（composer 内部按 _pixelRatio 建 RT，必须同步）
    try {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (postFX && postFX.composer) postFX.composer.setPixelRatio(renderer.getPixelRatio());
    } catch (e) { console.warn('[quality] 像素比切换失败', e); }

    // 2) 阴影：开关 + 贴图尺寸（改尺寸需释放旧 RT，three 下一帧重建）
    try {
      const sh = SHADOW[effective] || SHADOW.medium;
      if (!sh.on) {
        renderer.shadowMap.enabled = false;
        if (sun && sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      } else {
        renderer.shadowMap.enabled = true;
        if (sun && sun.shadow && sun.shadow.mapSize.x !== sh.size) {
          sun.shadow.mapSize.set(sh.size, sh.size);
          if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
        }
      }
    } catch (e) { console.warn('[quality] 阴影切换失败', e); }

    // 3) 后处理：低画质关 Bloom + 弱暗角（高/中保留辉光，强度仍由天气系统逐帧驱动）
    if (postFX && postFX.setQuality) postFX.setQuality(effective);

    // 4) 草簇密度：逐分块按比例收缩绘制实例数（空间随机顺序，收缩后仍均匀）
    const gf = GRASS_F[effective] != null ? GRASS_F[effective] : 0.7;
    for (const ch of chunks) {
      const m = ch.mesh;
      if (!m) continue;
      const base = m.userData._ymBaseCount || m.count;
      m.count = Math.max(1, Math.round(base * gf));
    }

    // 5) 雨粒子：drawRange 限制实际绘制数量（位置仍每帧更新，开销极小）
    const rf = RAIN_F[effective] != null ? RAIN_F[effective] : 0.7;
    try {
      if (weather && weather.rain && weather.rain.geometry) {
        const g = weather.rain.geometry;
        g.setDrawRange(0, Math.floor(g.attributes.position.count * rf));
      }
      if (weather && weather.rainLines && weather.rainLines.geometry) {
        const g = weather.rainLines.geometry;
        g.setDrawRange(0, Math.floor(g.attributes.position.count * rf));
      }
    } catch (e) { /* 雨未初始化时忽略 */ }

    updateUI();
  }

  function setLevel(id) {
    if (!LEVELS.some((l) => l.id === id)) return;
    choice = id;
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) { /* 忽略持久化失败 */ }
    apply();
  }

  // —— 实时 FPS（独立 rAF，仅用于档位反馈；标签页隐藏时浏览器自动暂停）——
  let fps = 0, frames = 0, lastFpsT = performance.now();
  function fpsLoop() {
    frames++;
    const now = performance.now();
    if (now - lastFpsT >= 500) {
      fps = Math.round((frames * 1000) / (now - lastFpsT));
      frames = 0; lastFpsT = now;
      const el = document.getElementById('ymy-q-fps');
      if (el) el.textContent = fps + ' FPS';
      // #119b 自适应分辨率（对齐和平精英动态分辨率）：仅“自动”档，每 4 个 500ms 窗口（≈2s）评估一次，
      // 持续低帧( <42 )连续 2 次则 DPR 降 0.25（下限 0.75），持续高帧( ≥57 )连续 3 次则回升至档位上限；
      // 连续窗口迟滞避免 shader 编译/切场景等瞬时卡顿误触发，手动选档不被覆盖。
      if (choice === 'auto') {
        const cap = CAP[effective] || 1.25;
        const base = Math.min(window.devicePixelRatio || 1, cap);
        if (adaptDpr == null) adaptDpr = base;
        adaptTick++;
        if (adaptTick >= 4) {
          adaptTick = 0;
          if (fps > 0 && fps < 42) {
            lowWin++; highWin = 0;
            if (lowWin >= 2 && adaptDpr > 0.76) { adaptDpr = Math.max(0.75, +(adaptDpr - 0.25).toFixed(2)); applyDpr(adaptDpr); lowWin = 0; }
          } else if (fps >= 57) {
            highWin++; lowWin = 0;
            if (highWin >= 3 && adaptDpr < base - 0.01) { adaptDpr = Math.min(base, +(adaptDpr + 0.25).toFixed(2)); applyDpr(adaptDpr); highWin = 0; }
          } else { lowWin = 0; highWin = 0; }
        }
      }
    }
    requestAnimationFrame(fpsLoop);
  }

  // —— UI（右上栈第三颗，位于天气控件下方；z 略低于天气，天气面板展开时自然覆盖）——
  let wrap = document.getElementById('ymy-quality-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'ymy-quality-wrap';
    wrap.style.cssText = 'position:fixed;top:94px;right:10px;z-index:99997;font-family:"Microsoft YaHei",sans-serif;user-select:none;pointer-events:none;';
    const pill = document.createElement('div');
    pill.id = 'ymy-q-pill';
    pill.style.cssText = 'display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:rgba(20,24,32,.72);color:#f0e6cf;border:1px solid rgba(201,163,92,.6);cursor:pointer;font-size:13px;backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:auto;';
    pill.innerHTML = '<span id="ymy-q-ico">⚙️</span><span id="ymy-q-label">画质 自动</span><span id="ymy-q-eff" style="opacity:.62;font-size:11px;"></span><span id="ymy-q-fps" style="opacity:.72;font-size:12px;margin-left:2px;"></span>';
    const panel = document.createElement('div');
    panel.id = 'ymy-q-panel';
    panel.style.cssText = 'display:none;margin-top:8px;padding:10px;border-radius:12px;background:rgba(20,24,32,.88);border:1px solid rgba(201,163,92,.5);backdrop-filter:blur(6px);min-width:172px;pointer-events:auto;';
    const btns = {};
    LEVELS.forEach((lv) => {
      const b = document.createElement('button');
      b.dataset.level = lv.id;
      b.textContent = lv.icon + ' ' + lv.label;
      b.style.cssText = 'padding:6px 0;border-radius:8px;border:1px solid rgba(201,163,92,.5);background:rgba(201,163,92,.16);color:#f0e6cf;cursor:pointer;font-size:13px;width:100%;margin-bottom:6px;';
      b.onclick = (e) => { e.stopPropagation(); setLevel(lv.id); };
      panel.appendChild(b); btns[lv.id] = b;
    });
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:11px;line-height:1.5;opacity:.66;margin-top:2px;';
    hint.textContent = '自动按设备性能选择，设置会被记住';
    panel.appendChild(hint);
    pill.onclick = (e) => {
      e.stopPropagation();
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    };
    wrap.appendChild(pill); wrap.appendChild(panel);
    document.body.appendChild(wrap);
    wrap._btns = btns;
  }

  function updateUI() {
    const ico = document.getElementById('ymy-q-ico');
    const label = document.getElementById('ymy-q-label');
    const eff = document.getElementById('ymy-q-eff');
    const panel = document.getElementById('ymy-q-panel');
    if (ico) ico.textContent = (LEVELS.find((l) => l.id === choice) || LEVELS[0]).icon;
    if (label) label.textContent = '画质 ' + (LEVELS.find((l) => l.id === choice) || LEVELS[0]).label;
    if (eff) eff.textContent = choice === 'auto' ? '· ' + ({ high: '高', medium: '中', low: '低' }[effective] || effective) : '';
    if (panel && wrap._btns) {
      Object.entries(wrap._btns).forEach(([id, b]) => {
        b.style.background = id === choice ? 'rgba(201,163,92,.42)' : 'rgba(201,163,92,.16)';
      });
    }
  }

  // —— 场景复杂度统计（供报告/调试；composer 末 pass 后 renderer.info 只反映全屏四边形，故遍历场景）——
  function stats() {
    let meshes = 0, instanced = 0, instances = 0, tris = 0;
    try {
      scene.traverse((o) => {
        const g = o.geometry;
        const tri = g ? (g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0)) : 0;
        if (o.isInstancedMesh) { instanced++; instances += o.count; tris += tri * o.count; }
        else if (o.isMesh) { meshes++; tris += tri; }
      });
    } catch (e) { /* ignore */ }
    return {
      choice, effective, fps,
      pixelRatio: renderer.getPixelRatio(),
      adaptiveDpr: adaptDpr,
      shadowEnabled: renderer.shadowMap.enabled,
      shadowSize: sun && sun.shadow ? sun.shadow.mapSize.x : null,
      postFXQuality: postFX ? postFX.quality : null,
      bloomEnabled: postFX && postFX.bloom ? postFX.bloom.enabled : null,
      grassChunks: chunks.length,
      grassInstances: chunks.reduce((s, c) => s + (c.mesh ? c.mesh.count : 0), 0),
      rainDraw: weather && weather.rain ? weather.rain.geometry.drawRange.count : null,
      rainLineDraw: weather && weather.rainLines ? weather.rainLines.geometry.drawRange.count : null,
      meshes, instancedMeshes: instanced, instances, triangles: Math.round(tris)
    };
  }

  apply();
  requestAnimationFrame(fpsLoop);
  return {
    setLevel, apply, stats,
    get level() { return choice; },
    get effectiveLevel() { return effective; },
    ui: wrap
  };
}
