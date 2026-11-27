import * as THREE from "three";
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
      antialias: !isMobile,
      alpha: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
  } catch (err) {
    fallback();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.08, 50);
  camera.position.set(0.15, 1.35, 0.55);
  camera.lookAt(0, 1.12, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.background = null;

  const ring = new THREE.Group();
  scene.add(ring);

  const segs = isMobile ? 80 : 128;
  const radial = isMobile ? 20 : 32;
  const bandGeom = new THREE.TorusGeometry(1, 0.145, radial, segs);
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: METALS.yellow.clone(),
    metalness: 1,
    roughness: 0.16,
    envMapIntensity: 1.15,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });
  const band = new THREE.Mesh(bandGeom, bandMat);
  ring.add(band);

  const setting = new THREE.Group();
  setting.position.set(0, 1, 0);
  ring.add(setting);

  const prongGeom = new THREE.CylinderGeometry(0.009, 0.006, 0.07, 8);
  for (let i = 0; i < 6; i++) {
    const prong = new THREE.Mesh(prongGeom, bandMat);
    const a = (i / 6) * Math.PI * 2 + 0.2;
    prong.position.set(Math.cos(a) * 0.11, 0.175, Math.sin(a) * 0.11);
    prong.lookAt(new THREE.Vector3(0, 0.32, 0).add(setting.position).sub(setting.position));
    prong.position.y = 0.175;
    const tip = new THREE.Vector3(0, 0.28, 0);
    prong.lookAt(tip);
    prong.rotateX(Math.PI / 2);
    setting.add(prong);
  }

  const gemMats = [];
  function makeGemMat(color) {
    const common = {
      color: color.clone(),
      metalness: 0.05,
      roughness: 0.045,
      envMapIntensity: 2.2,
    };
    const mat = isMobile
      ? new THREE.MeshStandardMaterial(common)
      : new THREE.MeshPhysicalMaterial({
          ...common,
          transmission: 0.78,
          thickness: 0.4,
          ior: 2.4,
          specularIntensity: 1,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
        });
    gemMats.push(mat);
    return mat;
  }

  function diamondGeometry(scale) {
    const pts = [
      new THREE.Vector2(0, 0.22),
      new THREE.Vector2(0.06, 0.22),
      new THREE.Vector2(0.15, 0.12),
      new THREE.Vector2(0.17, 0.1),
      new THREE.Vector2(0, -0.26),
    ].map((v) => v.clone().multiplyScalar(scale));
    return new THREE.LatheGeometry(pts, 8);
  }

  const diamondMat = makeGemMat(GEMS.diamond);
  const centerGem = new THREE.Mesh(diamondGeometry(0.7), diamondMat);
  centerGem.position.y = 0.24;
  centerGem.rotation.y = Math.PI / 8;
  setting.add(centerGem);

  const halo = isMobile ? 8 : 10;
  const haloGeom = diamondGeometry(0.2);
  for (let i = 0; i < halo; i++) {
    const g = new THREE.Mesh(haloGeom, diamondMat);
    const a = (i / halo) * Math.PI * 2;
    g.position.set(Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2);
    g.rotation.y = a;
    g.rotation.x = 0.35;
    setting.add(g);
  }

  /* solitaire + halo only, no pavé spikes */

  const look = new THREE.Vector3();
  const camFrom = new THREE.Vector3();
  const camTo = new THREE.Vector3();
  const lookFrom = new THREE.Vector3();
  const lookTo = new THREE.Vector3();
  const metalColor = METALS.yellow.clone();
  const gemColor = GEMS.diamond.clone();
  let userLockedMetal = false;
  let currentMetal = "yellow";

  const shots = {
    close: { cam: [-2.6, 1.85, 3.1], look: [0.2, 0.95, 0], ring: [0.12, 0.4, 0.04] },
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
    for (const m of gemMats) {
      m.color.copy(color);
      if ("attenuationColor" in m) m.attenuationColor.copy(color);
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
    let cam = new THREE.Vector3();
    let target = new THREE.Vector3();

    if (p < 0.22) {
      const t = p / 0.22;
      lerpShot(shots.close, shots.mid, t * t, cam, target, ringRot);
      if (!userLockedMetal) applyMetal("yellow");
      applyGemColor(GEMS.diamond);
      setting.visible = true;
      setting.scale.setScalar(1);
    } else if (p < 0.48) {
      const t = (p - 0.22) / 0.26;
      lerpShot(shots.mid, shots.rose, t, cam, target, ringRot);
      if (!userLockedMetal) {
        metalColor.copy(METALS.yellow).lerp(METALS.rose, t);
        bandMat.color.copy(metalColor);
        currentMetal = t > 0.5 ? "rose" : "yellow";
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

    const s1 = p < 0.2;
    const s2 = p >= 0.24 && p < 0.46;
    const s3 = p >= 0.5 && p < 0.7;
    const s4 = p >= 0.82;
    fadeStage(1, stageWeight(p, -0.05, 0.0, 0.16, 0.24));
    fadeStage(2, stageWeight(p, 0.24, 0.3, 0.4, 0.48));
    fadeStage(3, stageWeight(p, 0.5, 0.56, 0.66, 0.74));
    fadeStage(4, stageWeight(p, 0.8, 0.86, 1, 1));
    void s1; void s2; void s3; void s4;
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
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const sticky = canvas.parentElement;
    const rw = sticky ? sticky.clientWidth : w;
    const rh = sticky ? sticky.clientHeight : h;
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
  const holder = { p: 0 };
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
      holder.p = self.progress;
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
