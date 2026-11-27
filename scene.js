import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const METALS = {
  yellow: new THREE.Color("#d4a44a"),
  rose: new THREE.Color("#c4877a"),
  white: new THREE.Color("#d8d5cf"),
};

const GEMS = {
  diamond: new THREE.Color("#f4f7ff"),
  sapphire: new THREE.Color("#1e4ea3"),
  purple: new THREE.Color("#6a3aa0"),
};

const HDRI_URLS = [
  "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr",
  "https://cdn.jsdelivr.net/gh/pmndrs/drei-assets@master/hdri/studio_small_03_1k.hdr",
];

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = window.innerWidth < 860 || /Mobi|Android/i.test(navigator.userAgent);

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch (e) {
    return false;
  }
}

function setStage(id, on) {
  const el = document.querySelector(`[data-stage="${id}"]`);
  if (!el) return;
  if (on) el.removeAttribute("hidden");
  el.classList.toggle("is-on", on);
  el.style.opacity = on ? "1" : "0";
  el.style.transform = on ? "translateY(0)" : "translateY(16px)";
}

function fallback() {
  const canvas = document.getElementById("ring-canvas");
  const fb = document.querySelector(".webgl-fallback");
  if (canvas) canvas.style.display = "none";
  if (fb) fb.hidden = false;
  setStage(1, true);
  setStage(2, reducedMotion);
  setStage(3, reducedMotion);
  setStage(4, true);
}

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Comfort-fit shank: D-shaped profile swept around Z, gap at the top for the head. */
function createShankGeometry({
  radius = 1,
  thickness = 0.132,
  width = 0.108,
  tubularSegs = 160,
  profileSegs = 24,
  gap = 0,
} = {}) {
  const halfGap = gap / 2;
  const closed = gap <= 0.0001;
  const theta0 = closed ? 0 : Math.PI / 2 + halfGap;
  const theta1 = closed ? Math.PI * 2 : Math.PI / 2 - halfGap + Math.PI * 2;
  const arc = theta1 - theta0;

  const profile = [];
  for (let i = 0; i < profileSegs; i++) {
    const a = (i / profileSegs) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rx = c >= 0 ? thickness * 0.52 : thickness * 0.4;
    const ry = width * 0.5;
    profile.push(new THREE.Vector2(rx * c, ry * s));
  }

  const positions = [];
  const rings = closed ? tubularSegs : tubularSegs + 1;
  for (let i = 0; i < rings; i++) {
    const t = i / tubularSegs;
    const theta = theta0 + t * arc;
    let taper = 1;
    let lift = 0;
    if (closed) {
      const d = Math.abs(Math.atan2(Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2)));
      const nearTop = 1 - smoothstep(0.2, 0.7, d);
      taper = 1 - 0.16 * nearTop;
      lift = 0.012 * nearTop;
    } else {
      const end = Math.min(t, 1 - t);
      taper = 1 - 0.26 * (1 - smoothstep(0, 0.2, end));
      lift = 0.05 * (1 - smoothstep(0.06, 0.22, end));
    }
    const ox = Math.cos(theta);
    const oy = Math.sin(theta);
    const cx = ox * (radius + lift);
    const cy = oy * (radius + lift);
    for (let j = 0; j < profileSegs; j++) {
      const p = profile[j];
      const u = p.x * taper;
      const v = p.y * (0.92 + 0.08 * taper);
      positions.push(cx + ox * u, cy + oy * u, v);
    }
  }

  const indices = [];
  const ringCount = closed ? tubularSegs : tubularSegs + 1;
  const stitch = closed ? tubularSegs : tubularSegs;
  for (let i = 0; i < stitch; i++) {
    const i0 = i;
    const i1 = closed ? (i + 1) % tubularSegs : i + 1;
    for (let j = 0; j < profileSegs; j++) {
      const a = i0 * profileSegs + j;
      const b = i0 * profileSegs + ((j + 1) % profileSegs);
      const c = i1 * profileSegs + j;
      const d = i1 * profileSegs + ((j + 1) % profileSegs);
      indices.push(a, c, b, b, c, d);
    }
  }

  if (!closed) {
    function ringCenter(ringIndex) {
      let x = 0;
      let y = 0;
      let z = 0;
      const base = ringIndex * profileSegs * 3;
      for (let j = 0; j < profileSegs; j++) {
        x += positions[base + j * 3];
        y += positions[base + j * 3 + 1];
        z += positions[base + j * 3 + 2];
      }
      return [x / profileSegs, y / profileSegs, z / profileSegs];
    }
    const si = positions.length / 3;
    positions.push(...ringCenter(0));
    const ei = positions.length / 3;
    positions.push(...ringCenter(tubularSegs));
    for (let j = 0; j < profileSegs; j++) {
      const a = j;
      const b = (j + 1) % profileSegs;
      indices.push(si, b, a);
      const a2 = tubularSegs * profileSegs + j;
      const b2 = tubularSegs * profileSegs + ((j + 1) % profileSegs);
      indices.push(ei, a2, b2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Round brilliant, 57 facets + tiny culet. Table +Y, culet −Y, girdle near y=0. */
function createBrilliantCut(radius) {
  const pos = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const push = (p, q, r) => {
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
  };
  const ring = (n, r, y, off = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = off + (i / n) * Math.PI * 2;
      return V(Math.cos(a) * r, y, Math.sin(a) * r);
    });

  const tableR = radius * 0.5;
  const starR = radius * 0.76;
  const crownH = radius * 0.32;
  const girdleH = radius * 0.055;
  const pavH = radius * 0.86;
  const yTable = girdleH * 0.5 + crownH;
  const yGup = girdleH * 0.5;
  const yGdn = -girdleH * 0.5;
  const yCulet = yGdn - pavH;
  const yStar = yGup + crownH * 0.42;

  const T = ring(8, tableR, yTable, Math.PI / 8);
  const S = ring(8, starR, yStar, 0);
  const GU = ring(16, radius, yGup, 0);
  const GL = ring(16, radius, yGdn, 0);
  const P = ring(8, radius * 0.52, yGdn - pavH * 0.45, Math.PI / 8);
  const C = V(0, yCulet, 0);
  const TC = V(0, yTable, 0);

  for (let i = 0; i < 8; i++) push(TC, T[i], T[(i + 1) % 8]);

  for (let i = 0; i < 8; i++) {
    push(T[i], T[(i + 1) % 8], S[(i + 1) % 8]);
  }

  for (let i = 0; i < 8; i++) {
    const s0 = S[i];
    const s1 = S[(i + 1) % 8];
    const gEven = GU[(2 * i) % 16];
    const gMid = GU[(2 * i + 1) % 16];
    const gNext = GU[(2 * i + 2) % 16];
    push(T[i], s1, gMid);
    push(s0, gEven, gMid);
    push(s1, gMid, gNext);
    push(s0, gMid, s1);
  }

  for (let i = 0; i < 16; i++) {
    push(GU[i], GL[i], GU[(i + 1) % 16]);
    push(GL[i], GL[(i + 1) % 16], GU[(i + 1) % 16]);
  }

  for (let i = 0; i < 8; i++) {
    const g0 = GL[(2 * i) % 16];
    const g1 = GL[(2 * i + 1) % 16];
    const g2 = GL[(2 * i + 2) % 16];
    const p0 = P[i];
    const p1 = P[(i + 1) % 8];
    push(g0, p0, g1);
    push(g2, g1, p1);
    push(g1, p0, p1);
    push(p0, C, p1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createContactShadow(y = -1.12) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, "rgba(20, 16, 10, 0.32)");
  g.addColorStop(0.45, "rgba(20, 16, 10, 0.1)");
  g.addColorStop(1, "rgba(20, 16, 10, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = -1;
  return mesh;
}

function loadHdri(pmrem, scene) {
  return new Promise((resolve) => {
    const tryUrl = (i) => {
      if (i >= HDRI_URLS.length) {
        resolve(false);
        return;
      }
      const loader = new RGBELoader();
      loader.load(
        HDRI_URLS[i],
        (hdr) => {
          const env = pmrem.fromEquirectangular(hdr).texture;
          scene.environment = env;
          hdr.dispose();
          resolve(true);
        },
        undefined,
        () => tryUrl(i + 1)
      );
    };
    tryUrl(0);
  });
}

async function main() {
  const canvas = document.getElementById("ring-canvas");
  if (!canvas || !webglOk()) {
    fallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
  } catch (err) {
    fallback();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.08, 50);
  camera.position.set(-2.6, 1.85, 3.1);
  camera.lookAt(0.2, 0.95, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.background = null;
  loadHdri(pmrem, scene).catch(() => {});

  const key = new THREE.DirectionalLight(0xfff4e8, 0.28);
  key.position.set(-3.2, 5.2, 3.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xe8f0ff, 0.18);
  rim.position.set(3.8, 1.6, -2.8);
  scene.add(rim);

  const ring = new THREE.Group();
  scene.add(ring);

  const bandMat = new THREE.MeshPhysicalMaterial({
    color: METALS.white.clone(),
    metalness: 1,
    roughness: 0.075,
    envMapIntensity: 1.35,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  });

  const band = new THREE.Mesh(
    createShankGeometry({
      tubularSegs: isMobile ? 112 : 176,
      profileSegs: isMobile ? 18 : 28,
    }),
    bandMat
  );
  ring.add(band);

  const setting = new THREE.Group();
  setting.position.set(0, 1.16, 0);
  ring.add(setting);

  const gallery = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.016, 14, 40), bandMat);
  gallery.rotation.x = Math.PI / 2;
  gallery.position.y = 0.05;
  setting.add(gallery);

  for (const sign of [-1, 1]) {
    const from = new THREE.Vector3(sign * 0.2, -0.14, 0);
    const to = new THREE.Vector3(sign * 0.11, 0.05, 0);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.048, len, 16), bandMat);
    shoulder.position.copy(mid);
    shoulder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    setting.add(shoulder);
  }

  const STONE_R = 0.225;
  const GIRDLE_Y = 0.11;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const origin = new THREE.Vector3(Math.cos(a) * STONE_R * 1.08, GIRDLE_Y - 0.05, Math.sin(a) * STONE_R * 1.08);
    const tipPos = new THREE.Vector3(Math.cos(a) * STONE_R * 0.82, GIRDLE_Y + 0.042, Math.sin(a) * STONE_R * 0.82);
    const dir = tipPos.clone().sub(origin);
    const len = dir.length();
    dir.normalize();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.013, len, 14), bandMat);
    shaft.position.copy(origin).add(tipPos).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    setting.add(shaft);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), bandMat);
    bead.position.copy(tipPos);
    setting.add(bead);
  }

  const gemMats = [];
  function makeGemMat(color) {
    const params = {
      color: color.clone(),
      metalness: 0.05,
      roughness: 0.03,
      transmission: 0.72,
      ior: 2.417,
      thickness: 0.85,
      specularIntensity: 1,
      specularColor: new THREE.Color(0xffffff),
      envMapIntensity: 2.15,
      iridescence: 0.22,
      iridescenceIOR: 2.5,
      iridescenceThicknessRange: [120, 420],
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      transparent: true,
      flatShading: true,
      side: THREE.FrontSide,
    };
    if ("dispersion" in THREE.MeshPhysicalMaterial.prototype || true) {
      params.dispersion = 0.05;
    }
    const mat = new THREE.MeshPhysicalMaterial(params);
    if (!("dispersion" in mat)) {
      /* older builds ignore the unknown key */
    }
    gemMats.push(mat);
    return mat;
  }

  const diamondMat = makeGemMat(GEMS.diamond);
  const centerGem = new THREE.Mesh(createBrilliantCut(STONE_R), diamondMat);
  centerGem.position.y = GIRDLE_Y;
  centerGem.rotation.y = Math.PI / 16;
  setting.add(centerGem);

  ring.add(createContactShadow(-1.12));

  const look = new THREE.Vector3();
  const camFrom = new THREE.Vector3();
  const camTo = new THREE.Vector3();
  const lookFrom = new THREE.Vector3();
  const lookTo = new THREE.Vector3();
  const metalColor = METALS.white.clone();
  const gemColor = GEMS.diamond.clone();
  let userLockedMetal = false;
  let currentMetal = "white";

  const shots = {
    close: isMobile
      ? { cam: [-1.6, 2.25, 4.5], look: [0.15, 1.72, 0], ring: [0.1, 0.35, 0.04] }
      : { cam: [-2.6, 1.85, 3.1], look: [0.2, 0.95, 0], ring: [0.12, 0.4, 0.04] },
    mid: { cam: [0.15, 1.1, 4.4], look: [0.1, 0.15, 0], ring: [0.12, 0.55, 0.06] },
    rose: { cam: [1.7, 0.75, 3.9], look: [0.05, 0.08, 0], ring: [0.35, 1.05, 0.18] },
    purple: { cam: [0.25, 1.5, 4.4], look: [0, 0.08, 0], ring: [0.1, 1.65, -0.1] },
    side: { cam: [2.15, 0.9, 2.55], look: [0, 0.05, 0], ring: [1.35, 0.22, 0.08] },
  };

  function lerpShot(a, b, t, outCam, outLook, outRing) {
    camFrom.fromArray(a.cam);
    camTo.fromArray(b.cam);
    lookFrom.fromArray(a.look);
    lookTo.fromArray(b.look);
    outCam.lerpVectors(camFrom, camTo, t);
    outLook.lerpVectors(lookFrom, lookTo, t);
    outRing[0] = a.ring[0] + (b.ring[0] - a.ring[0]) * t;
    outRing[1] = a.ring[1] + (b.ring[1] - a.ring[1]) * t;
    outRing[2] = a.ring[2] + (b.ring[2] - a.ring[2]) * t;
  }

  function applyGemColor(color) {
    gemColor.copy(color);
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    const isDiamond = hsl.s < 0.18;
    for (const m of gemMats) {
      m.color.copy(color);
      if ("attenuationColor" in m) m.attenuationColor.copy(color);
      if ("transmission" in m) m.transmission = isDiamond ? 0.72 : 0.58;
      if ("dispersion" in m) m.dispersion = isDiamond ? 0.06 : 0.02;
    }
  }

  function applyMetal(name) {
    currentMetal = name;
    metalColor.copy(METALS[name]);
    bandMat.color.copy(metalColor);
  }

  const ringRot = [0, 0, 0];
  const state = { p: 0 };

  function applyProgress(p) {
    state.p = p;
    const cam = new THREE.Vector3();
    const target = new THREE.Vector3();

    if (p < 0.22) {
      const t = p / 0.22;
      lerpShot(shots.close, shots.mid, t * t, cam, target, ringRot);
      if (!userLockedMetal) applyMetal("white");
      applyGemColor(GEMS.diamond);
      setting.visible = true;
      setting.scale.setScalar(1);
    } else if (p < 0.48) {
      const t = (p - 0.22) / 0.26;
      lerpShot(shots.mid, shots.rose, t, cam, target, ringRot);
      if (!userLockedMetal) {
        metalColor.copy(METALS.white).lerp(METALS.rose, t);
        bandMat.color.copy(metalColor);
        currentMetal = t > 0.5 ? "rose" : "white";
      }
      applyGemColor(new THREE.Color().copy(GEMS.diamond).lerp(GEMS.sapphire, t));
      setting.visible = true;
      setting.scale.setScalar(1);
    } else if (p < 0.72) {
      const t = (p - 0.48) / 0.24;
      lerpShot(shots.rose, shots.purple, t, cam, target, ringRot);
      if (!userLockedMetal) {
        metalColor.copy(METALS.rose).lerp(METALS.yellow, t);
        bandMat.color.copy(metalColor);
        currentMetal = t > 0.5 ? "yellow" : "rose";
      }
      applyGemColor(new THREE.Color().copy(GEMS.sapphire).lerp(GEMS.purple, t));
      setting.visible = true;
      setting.scale.setScalar(1);
    } else {
      const t = Math.min(1, (p - 0.72) / 0.22);
      lerpShot(shots.purple, shots.side, t, cam, target, ringRot);
      if (!userLockedMetal) applyMetal("yellow");
      const hide = Math.min(1, t / 0.45);
      setting.scale.setScalar(Math.max(0.001, 1 - hide));
      setting.visible = hide < 0.98;
    }

    camera.position.copy(cam);
    look.copy(target);
    camera.lookAt(look);
    ring.rotation.set(ringRot[0], ringRot[1], ringRot[2]);

    fadeStage(1, stageWeight(p, -0.05, 0.0, 0.16, 0.24));
    fadeStage(2, stageWeight(p, 0.24, 0.3, 0.4, 0.48));
    fadeStage(3, stageWeight(p, 0.5, 0.56, 0.66, 0.74));
    fadeStage(4, stageWeight(p, 0.8, 0.86, 1, 1));
  }

  function stageWeight(p, inA, inB, outA, outB) {
    if (p < inA || p > outB) return 0;
    if (p < inB) return (p - inA) / Math.max(0.0001, inB - inA);
    if (p <= outA) return 1;
    return 1 - (p - outA) / Math.max(0.0001, outB - outA);
  }

  function fadeStage(id, w) {
    const el = document.querySelector(`[data-stage="${id}"]`);
    if (!el) return;
    const on = w > 0.02;
    if (id === 4) {
      if (on) el.removeAttribute("hidden");
      else el.setAttribute("hidden", "");
    }
    el.classList.toggle("is-on", on);
    el.style.opacity = String(w);
    el.style.transform = `translateY(${(1 - w) * 16}px)`;
  }

  function resize() {
    const sticky = canvas.parentElement;
    const rw = sticky ? sticky.clientWidth : canvas.clientWidth || window.innerWidth;
    const rh = sticky ? sticky.clientHeight : canvas.clientHeight || window.innerHeight;
    renderer.setSize(rw, rh, false);
    camera.aspect = rw / Math.max(1, rh);
    camera.updateProjectionMatrix();
  }

  resize();
  window.addEventListener("resize", () => {
    resize();
    if (typeof ScrollTrigger !== "undefined") ScrollTrigger.refresh();
  });

  let raf = 0;
  function render() {
    renderer.render(scene, camera);
  }
  function loop() {
    render();
    raf = requestAnimationFrame(loop);
  }

  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.getAttribute("data-metal");
      if (!METALS[name]) return;
      userLockedMetal = true;
      applyMetal(name);
      document.querySelectorAll(".swatch").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  });

  if (reducedMotion || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
    applyProgress(reducedMotion ? 0.12 : 0);
    if (reducedMotion) {
      setStage(1, true);
      document.querySelectorAll(".hero-stage, .customize").forEach((el) => {
        el.style.opacity = "1";
        el.style.transform = "none";
        el.classList.add("is-on");
        el.removeAttribute("hidden");
      });
    }
    loop();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  applyProgress(0);
  render();

  ScrollTrigger.create({
    trigger: ".hero-scroll",
    start: "top top",
    end: "bottom bottom",
    pin: ".hero-sticky",
    pinSpacing: false,
    scrub: 0.65,
    onUpdate(self) {
      applyProgress(self.progress);
    },
  });

  loop();

  window.addEventListener("beforeunload", () => {
    cancelAnimationFrame(raf);
    renderer.dispose();
  });
}

main().catch(() => fallback());
