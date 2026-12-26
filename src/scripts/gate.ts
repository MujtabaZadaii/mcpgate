// Three.js checkpoint visualizer for MCPGate.
// Re-themed to the Newsprint and Brass palette with proper GPU disposal.
import * as THREE from "three";

export type GateVerdict = { state: "pass" | "fail"; tool: string; note: string };

const TOOLS = [
  "get_weather",
  "search_docs",
  "create_ticket",
  "list_files",
  "send_email",
  "query_db",
  "read_page",
  "book_room",
];

const PASS = "#0e7a55";
const FAIL = "#b42318";
const BRASS = "#bfb21a";
const INK = "#181715";
const PAPER = "#e8e8e3";
const CARD_BG = "#f5f5f0";
const GATE_X = 1.65;

function cardTexture(tool: string, stamp: "" | "PASS" | "BLOCKED"): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 640;
  cv.height = 400;
  const g = cv.getContext("2d")!;

  g.fillStyle = CARD_BG;
  g.fillRect(0, 0, 640, 400);

  g.strokeStyle = stamp === "BLOCKED" ? FAIL : stamp === "PASS" ? PASS : "#c9c8c0";
  g.lineWidth = stamp ? 12 : 4;
  g.strokeRect(6, 6, 628, 388);

  // Header status square (matches square motif) + tool name
  g.fillStyle = stamp === "BLOCKED" ? FAIL : stamp === "PASS" ? PASS : BRASS;
  g.fillRect(46, 48, 22, 22);

  g.fillStyle = INK;
  g.font = "600 42px 'Azeret Mono', ui-monospace, monospace";
  g.fillText(tool, 84, 73);

  g.fillStyle = "#5a5953";
  g.font = "26px 'Bricolage Grotesque', system-ui, sans-serif";
  g.fillText(stamp === "BLOCKED" ? "description mutated after lock" : "tools/list definition", 46, 126);

  // Schematic description bars
  const widths = [520, 456, 540, 390];
  widths.forEach((w, i) => {
    const y = 168 + i * 42;
    g.fillStyle = stamp === "BLOCKED" && i === 2 ? "#f3c7c3" : "#d8d7cf";
    g.fillRect(46, y, w, 18);
  });

  // Deterministic preview hash footer
  g.fillStyle = "#5a5953";
  g.font = "24px 'Azeret Mono', ui-monospace, monospace";
  const shortHash = [...tool]
    .reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7)
    .toString(16)
    .padStart(8, "0");
  g.fillText(`sha256:${shortHash}`, 46, 360);

  if (stamp) {
    g.save();
    g.translate(476, 304);
    g.rotate(-0.12);
    g.fillStyle = CARD_BG;
    g.fillRect(-118, -40, 236, 80);
    g.strokeStyle = stamp === "PASS" ? PASS : FAIL;
    g.lineWidth = 6;
    g.strokeRect(-118, -40, 236, 80);
    g.fillStyle = stamp === "PASS" ? PASS : FAIL;
    g.font = "700 42px 'Azeret Mono', ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(stamp, 0, 14);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function mountGate(stage: HTMLElement, onVerdict: (v: GateVerdict) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "default" });
  renderer.setClearColor(0x181715, 1);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x181715, 17, 30);

  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 60);
  camera.position.set(-6.4, 2.8, 9.2);
  camera.lookAt(0.7, -0.25, 0);

  scene.add(new THREE.HemisphereLight(0xf3f2ec, 0x262520, 1.1));
  const sun = new THREE.DirectionalLight(0xfffdf5, 2.2);
  sun.position.set(4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -7;
  sun.shadow.radius = 4;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0xbfb21a, 0.45);
  rim.position.set(6, 4, -5);
  scene.add(rim);

  const alarm = new THREE.PointLight(0xb42318, 0, 8);
  alarm.position.set(GATE_X - 0.2, 0.5, 1.6);
  scene.add(alarm);

  // Dark slate floor + subtle lane tracks
  const floorGeo = new THREE.PlaneGeometry(40, 24);
  const floorMat = new THREE.MeshStandardMaterial({ color: "#1e1d1a", roughness: 0.96 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.85;
  floor.receiveShadow = true;
  scene.add(floor);

  const lanes = [-1.15, 0, 1.15];
  const railGeo = new THREE.BoxGeometry(20, 0.04, 0.08);
  const railMat = new THREE.MeshStandardMaterial({ color: "#34332d", roughness: 0.7, metalness: 0.2 });
  for (const z of lanes) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(0, -1.82, z);
    rail.receiveShadow = true;
    scene.add(rail);
  }

  const dashes: THREE.Mesh[] = [];
  const dashGeo = new THREE.BoxGeometry(0.38, 0.02, 0.04);
  const dashMat = new THREE.MeshBasicMaterial({ color: "#52514a" });
  for (const z of lanes) {
    for (let i = 0; i < 9; i++) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.position.set(-8.5 + i * 2.1, -1.79, z);
      scene.add(d);
      dashes.push(d);
    }
  }

  // Checkpoint portal: matte paper-grey frame with brass scanning strips
  const frameMat = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.55, metalness: 0.1 });
  const stripMat = new THREE.MeshStandardMaterial({
    color: "#6c640d",
    emissive: new THREE.Color(BRASS),
    emissiveIntensity: 1.35,
  });
  const portal = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.28, 4.1, 0.28);
  const stripGeo = new THREE.BoxGeometry(0.06, 3.7, 0.06);
  const baseGeo = new THREE.BoxGeometry(0.9, 0.12, 0.9);
  for (const z of [-1.85, 1.85]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(0, 0.18, z);
    post.castShadow = true;
    portal.add(post);
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(-0.2, 0.18, z > 0 ? z - 0.18 : z + 0.18);
    portal.add(strip);
    const base = new THREE.Mesh(baseGeo, frameMat);
    base.position.set(0, -1.79, z);
    base.castShadow = true;
    base.receiveShadow = true;
    portal.add(base);
  }
  const beamGeo = new THREE.BoxGeometry(0.38, 0.4, 4.05);
  const beam = new THREE.Mesh(beamGeo, frameMat);
  beam.position.set(0, 2.34, 0);
  beam.castShadow = true;
  portal.add(beam);

  const beamStripGeo = new THREE.BoxGeometry(0.06, 0.08, 3.65);
  const beamStrip = new THREE.Mesh(beamStripGeo, stripMat);
  beamStrip.position.set(-0.21, 2.16, 0);
  portal.add(beamStrip);
  portal.position.x = GATE_X;
  scene.add(portal);

  // Subtle vertical scan plane
  const scanGeo = new THREE.PlaneGeometry(3.65, 3.9);
  const scanMat = new THREE.MeshBasicMaterial({
    color: BRASS,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scan = new THREE.Mesh(scanGeo, scanMat);
  scan.rotation.y = Math.PI / 2;
  scan.position.set(GATE_X, 0.18, 0);
  scene.add(scan);

  // Blocking hazard bars
  const stripeCv = document.createElement("canvas");
  stripeCv.width = 128;
  stripeCv.height = 32;
  const sg = stripeCv.getContext("2d")!;
  sg.fillStyle = FAIL;
  sg.fillRect(0, 0, 128, 32);
  sg.fillStyle = PAPER;
  for (let i = -1; i < 5; i++) {
    sg.save();
    sg.translate(i * 36, 0);
    sg.rotate(0.6);
    sg.fillRect(0, -14, 14, 64);
    sg.restore();
  }
  const stripeTex = new THREE.CanvasTexture(stripeCv);
  stripeTex.wrapS = THREE.RepeatWrapping;
  stripeTex.repeat.x = 5;
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  const barGeo = new THREE.BoxGeometry(0.1, 0.16, 3.65);
  const barMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.55 });
  const bars = [0.6, -0.6].map((y) => {
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(GATE_X - 0.36, y + 3.1, 0);
    bar.castShadow = true;
    bar.visible = false;
    scene.add(bar);
    return { bar, homeY: y };
  });

  interface Card {
    mesh: THREE.Mesh;
    face: THREE.MeshStandardMaterial;
    lane: number;
    speed: number;
    tool: string;
    mutated: boolean;
    state: "approach" | "passed" | "blocked" | "rejected";
    wait: number;
    pop: number;
    phase: number;
  }

  const cards: Card[] = [];
  const cardGeo = new THREE.BoxGeometry(1.92, 1.2, 0.06);
  const sideMat = new THREE.MeshStandardMaterial({ color: "#d8d7cf", roughness: 0.85 });
  let toolIdx = 0;
  let cycle = 0;
  let forceNextMutated = false;

  function disposeCard(c: Card) {
    scene.remove(c.mesh);
    c.face.map?.dispose();
    c.face.dispose();
  }

  function spawn(lane: number, x: number): Card {
    cycle++;
    const mutated = forceNextMutated || cycle % 6 === 0;
    if (forceNextMutated) forceNextMutated = false;
    const tool = TOOLS[toolIdx++ % TOOLS.length];
    const face = new THREE.MeshStandardMaterial({ map: cardTexture(tool, ""), roughness: 0.58 });
    const mesh = new THREE.Mesh(cardGeo, [sideMat, sideMat, sideMat, sideMat, face, sideMat]);
    mesh.castShadow = true;
    mesh.position.set(x, -0.15, lanes[lane]);
    mesh.rotation.y = -0.28;
    scene.add(mesh);
    return {
      mesh,
      face,
      lane,
      speed: 2.0 + lane * 0.14,
      tool,
      mutated,
      state: "approach",
      wait: 0,
      pop: 0,
      phase: Math.random() * 6.28,
    };
  }

  for (let lane = 0; lane < 3; lane++) {
    cards.push(spawn(lane, -3.0 - lane * 1.55));
    cards.push(spawn(lane, -7.8 - lane * 1.55));
  }

  let pointerX = 0;
  let pointerY = 0;
  let running = true;
  let visible = true;
  let disposed = false;
  let rafId = 0;

  const onPointerMove = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    pointerX = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointerY = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  stage.addEventListener("pointermove", onPointerMove);

  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0.05 });
  io.observe(stage);

  const resize = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1.5 ? 44 : 32;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    running = false;
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);

  const clock = new THREE.Clock();
  let frames = 0;
  let stripPulse = 0;

  function tick() {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!running || !visible || document.hidden) return;
    const t = clock.elapsedTime;

    camera.position.x += (-6.4 + pointerX * 0.85 - camera.position.x) * 0.045;
    camera.position.y += (2.8 - pointerY * 0.45 - camera.position.y) * 0.045;
    camera.lookAt(0.7, -0.25, 0);

    for (const d of dashes) {
      d.position.x += dt * 2.1;
      if (d.position.x > 9) d.position.x = -9;
    }

    scan.position.x = GATE_X + Math.sin(t * 1.6) * 0.2;
    scanMat.opacity = 0.06 + Math.sin(t * 3.1) * 0.025;
    stripPulse = Math.max(0, stripPulse - dt * 2.2);
    stripMat.emissiveIntensity = 1.2 + Math.sin(t * 2.2) * 0.25 + stripPulse * 2.0;
    alarm.intensity = Math.max(0, alarm.intensity - dt * 12);

    let anyBlocked = false;
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i];
      const p = c.mesh.position;
      if (c.pop > 0) {
        c.pop = Math.max(0, c.pop - dt * 3.2);
        const s = 1 + Math.sin(c.pop * Math.PI) * 0.065;
        c.mesh.scale.set(s, s, 1);
      }

      if (c.state === "approach") {
        p.x += c.speed * dt;
        p.y = -0.15 + Math.sin(t * 1.7 + c.phase) * 0.05;
        c.mesh.rotation.y = -0.28 + Math.sin(t * 0.9 + c.phase) * 0.04;
        c.mesh.rotation.z = Math.sin(t * 1.2 + c.phase) * 0.015;
        if (p.x >= GATE_X) {
          c.pop = 1;
          stripPulse = 1;
          c.face.map?.dispose();
          if (c.mutated) {
            c.state = "blocked";
            c.wait = 1.5;
            c.face.map = cardTexture(c.tool, "BLOCKED");
            c.face.needsUpdate = true;
            alarm.intensity = 10;
            onVerdict({ state: "fail", tool: c.tool, note: "description changed after approval" });
          } else {
            c.state = "passed";
            c.face.map = cardTexture(c.tool, "PASS");
            c.face.needsUpdate = true;
            onVerdict({ state: "pass", tool: c.tool, note: "sha256 matches lock" });
          }
        }
      } else if (c.state === "passed") {
        p.x += c.speed * dt;
        p.y = -0.15 + Math.sin(t * 1.7 + c.phase) * 0.05;
        if (p.x > 8.4) {
          disposeCard(c);
          cards.splice(i, 1);
          cards.push(spawn(c.lane, -8.8 - Math.random() * 1.8));
        }
      } else if (c.state === "blocked") {
        anyBlocked = true;
        c.wait -= dt;
        p.x = GATE_X - 0.45 + Math.sin(t * 34) * 0.012;
        c.mesh.rotation.z = Math.sin(t * 24) * 0.01;
        if (c.wait <= 0) c.state = "rejected";
      } else {
        p.y -= dt * 2.6;
        p.x -= dt * 1.3;
        c.mesh.rotation.x += dt * 1.7;
        c.mesh.rotation.z += dt * 0.9;
        if (p.y < -3.6) {
          disposeCard(c);
          cards.splice(i, 1);
          cards.push(spawn(c.lane, -8.8 - Math.random() * 1.8));
        }
      }
    }

    for (const b of bars) {
      const targetY = anyBlocked ? b.homeY : b.homeY + 3.1;
      b.bar.visible = anyBlocked || b.bar.position.y < b.homeY + 2.9;
      b.bar.position.y += (targetY - b.bar.position.y) * Math.min(1, dt * 10);
    }

    renderer.render(scene, camera);
    if (++frames === 3) renderer.domElement.classList.add("on");
  }
  tick();

  return {
    setRunning(v: boolean) {
      running = v;
    },
    get running() {
      return running;
    },
    queueRugPull() {
      const next = cards.find((c) => c.state === "approach" && c.mesh.position.x < GATE_X - 0.4);
      if (next) next.mutated = true;
      else forceNextMutated = true;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      stage.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      for (const c of cards) disposeCard(c);
      cardGeo.dispose();
      sideMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      railGeo.dispose();
      railMat.dispose();
      dashGeo.dispose();
      dashMat.dispose();
      postGeo.dispose();
      stripGeo.dispose();
      baseGeo.dispose();
      beamGeo.dispose();
      beamStripGeo.dispose();
      frameMat.dispose();
      stripMat.dispose();
      scanGeo.dispose();
      scanMat.dispose();
      barGeo.dispose();
      barMat.dispose();
      stripeTex.dispose();
      renderer.dispose();
    },
  };
}
