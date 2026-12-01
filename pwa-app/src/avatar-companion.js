(async () => {
// Load Three.js with a fallback CDN. A failed CDN import must not silently erase TEX.
let THREE = null;
for (const url of [
  "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "https://unpkg.com/three@0.170.0/build/three.module.js"
]) {
  try { THREE = await import(url); break; }
  catch (error) { console.warn("TEX: Three.js source unavailable:", url, error); }
}

(() => {
  if (window.TEX) return;

  const css = `
    #lr-tex-companion{--status:#239b62;position:fixed;right:18px;bottom:12px;width:210px;z-index:99999;text-align:center;font-family:Arial,sans-serif;transition:opacity .25s}
    #lr-tex-companion canvas{display:block;width:210px;height:245px;cursor:pointer}
    #lr-tex-companion .lr-bubble{position:relative;margin-bottom:-5px;padding:12px;background:#fff;border:1px solid var(--status);border-radius:15px;box-shadow:0 5px 25px #0002;text-align:left;font-size:13px}
    #lr-tex-companion .lr-bubble strong{display:block;margin-bottom:5px;color:var(--status)}
    #lr-tex-companion .lr-bubble small{color:#65736a;line-height:1.5}
    #lr-tex-companion .lr-bubble:after{content:"";position:absolute;bottom:-7px;left:50%;width:12px;height:12px;background:#fff;border-right:1px solid var(--status);border-bottom:1px solid var(--status);transform:rotate(45deg)}
    #lr-tex-companion .lr-brand{margin-top:0;color:#64736a;font-size:10px;letter-spacing:2px;font-weight:bold}
    #lr-tex-companion .lr-dot{display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:50%;background:var(--status)}
    @media(max-width:600px){#lr-tex-companion{right:4px;transform:scale(.82);transform-origin:bottom right}}
    @media(prefers-reduced-motion:reduce){#lr-tex-companion{transition:none}}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const root = document.getElementById("lr-tex-companion") || document.createElement("aside");
  root.id = "lr-tex-companion";
  root.setAttribute("aria-label", "TEX western website companion");
  root.innerHTML = '<div class="lr-bubble" role="status" aria-live="polite"><strong id="lr-tex-title">TEX</strong><small id="lr-tex-text">Howdy! Welcome to Le Rustique.</small></div><canvas id="lr-tex-canvas" width="420" height="490" aria-label="Animated 3D TEX cowboy companion"></canvas><div class="lr-brand"><span class="lr-dot"></span>TEX · YOUR WESTERN COMPANION</div>';
  if (!root.isConnected) document.body.appendChild(root);

  const canvas = root.querySelector("canvas");
  const title = root.querySelector("#lr-tex-title");
  const text = root.querySelector("#lr-tex-text");
  if (!THREE) {
    canvas.outerHTML = '<div class="lr-tex-fallback" role="img" aria-label="TEX cowboy companion">🤠</div>';
    const fallback = root.querySelector(".lr-tex-fallback");
    fallback.style.cssText = "height:245px;display:flex;align-items:center;justify-content:center;font-size:150px;filter:drop-shadow(0 8px 8px #0003);";
    text.textContent = "Howdy! Your browser could not load the 3D engine. Please check your connection.";
    console.error("TEX: both Three.js CDN sources failed to load.");
    window.TEX = { show: () => { root.style.display = "block"; }, hide: () => { root.style.display = "none"; }, success: m => { title.textContent = "Operation successful"; text.textContent = m || "Everything went well!"; }, error: m => { title.textContent = "Attention required"; text.textContent = m || "Something needs attention."; }, login: m => { title.textContent = "Welcome"; text.textContent = m || "Welcome back!"; }, award: m => { title.textContent = "Achievement unlocked"; text.textContent = m || "Congratulations!"; }, setStatus: (s,m) => { title.textContent = s; text.textContent = m || ""; } };
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 210 / 245, .1, 100);
  camera.position.set(0, .1, 7);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (error) {
    console.error("TEX: WebGL renderer could not initialize:", error);
    canvas.outerHTML = '<div class="lr-tex-fallback" role="img" aria-label="TEX cowboy companion">🤠</div>';
    const fallback = root.querySelector(".lr-tex-fallback");
    fallback.style.cssText = "height:245px;display:flex;align-items:center;justify-content:center;font-size:150px;filter:drop-shadow(0 8px 8px #0003);";
    text.textContent = "Howdy! Your device could not start 3D graphics.";
    window.TEX = { show: () => { root.style.display = "block"; }, hide: () => { root.style.display = "none"; } };
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(210, 245, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x625044, 2));
  function addLight(color, intensity, x, y, z) {
    const l = new THREE.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  }
  addLight(0xffffff, 3, 3, 5, 5);
  addLight(0xd7b58a, 2, -4, 2, 3);
  addLight(0xffffff, 1, 0, -3, -3);

  const material = (color, roughness = .7, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const skin = material(0x874e31), skinLight = material(0xa66b49);
  const hair = material(0x17120f), jacket = material(0x704326), cowboyHat = material(0x5b3824), hatBand = material(0xc49a52, .45, .25);
  const shirt = material(0xf2eee3), black = material(0x171513);
  const eyeWhite = material(0xfffdf7), iris = material(0x3d2418);
  const gold = material(0xc9a13b, .35, .6);

  function ball(parent, x, y, z, sx, sy, sz, mat) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }
  function capsule(parent, x, y, z, r, length, mat) {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, length, 8, 20), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  const character = new THREE.Group();
  scene.add(character);
  const body = new THREE.Group();
  character.add(body);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.68, .8, 8, 32), jacket);
  torso.position.y = -1.05;
  torso.scale.set(1.15, 1, .85);
  body.add(torso);

  const inner = new THREE.Mesh(new THREE.CylinderGeometry(.27, .34, .95, 32), shirt);
  inner.position.set(0, -.9, .48);
  body.add(inner);

  const lapel1 = ball(body, -.25, -.66, .68, .17, .48, .055, shirt);
  lapel1.rotation.z = -.28;
  const lapel2 = ball(body, .25, -.66, .68, .17, .48, .055, shirt);
  lapel2.rotation.z = .28;
  [-.85, -1.05, -1.25].forEach(y => ball(body, 0, y, .76, .035, .035, .025, gold));

  capsule(character, 0, -.15, 0, .21, .28, skin);
  const head = new THREE.Group();
  head.position.set(0, .68, .05);
  character.add(head);

  ball(head, 0, 0, 0, .62, .76, .49, skin);
  ball(head, 0, -.35, .12, .46, .32, .40, skin);
  ball(head, -.60, -.02, 0, .13, .20, .12, skin);
  ball(head, .60, -.02, 0, .13, .20, .12, skin);
  // TEX's broad-brimmed western hat: brim, crown and gold-brown hatband.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.82, .78, .085, 48), cowboyHat);
  brim.position.set(0, .67, -.015);
  brim.scale.z = .82;
  head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(.39, .47, .62, 40), cowboyHat);
  crown.position.set(0, .98, -.015);
  crown.scale.z = .88;
  crown.rotation.z = -.035;
  head.add(crown);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.405, .035, 10, 48), hatBand);
  band.position.set(0, .82, -.015);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, .88, 1);
  head.add(band);
  // Short dark hair remains visible at the temples under the hat.
  ball(head, -.49, .34, .02, .13, .22, .13, hair);
  ball(head, .49, .34, .02, .13, .22, .13, hair);

  const eyes = [];
  for (const x of [-.22, .22]) {
    const eye = ball(head, x, .12, .432, .115, .075, .055, eyeWhite);
    ball(head, x, .12, .482, .045, .052, .025, iris);
    ball(head, x, .12, .505, .021, .028, .014, black);
    ball(head, x - .012, .14, .52, .012, .012, .008, eyeWhite);
    eyes.push(eye);
  }
  for (const x of [-.22, .22]) {
    const brow = ball(head, x, .27, .445, .145, .035, .05, hair);
    brow.rotation.z = x < 0 ? -.10 : .10;
  }
  ball(head, 0, -.035, .49, .095, .17, .13, skinLight);
  ball(head, 0, -.12, .49, .09, .06, .08, skin);

  const smile = new THREE.Mesh(new THREE.TorusGeometry(.13, .016, 10, 32, Math.PI), material(0x3a1e19));
  smile.position.set(0, -.29, .433);
  smile.rotation.z = Math.PI;
  head.add(smile);

  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * .67, -.65, 0);
    character.add(arm);
    const upper = capsule(arm, 0, -.30, 0, .17, .46, jacket);
    upper.rotation.z = side * .13;
    ball(arm, 0, -.69, .04, .14, .17, .13, skin);
    arms.push(arm);
  }
  ball(character, .40, -.53, .71, .055, .055, .025, gold);

  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x239b62, transparent: true, opacity: .65 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02, .018, 12, 80), ringMaterial);
  ring.position.set(0, -.03, -.48);
  character.add(ring);

  const particles = new THREE.Group();
  scene.add(particles);
  for (let i = 0; i < 12; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(.025, 12, 12), ringMaterial);
    const a = i / 12 * Math.PI * 2;
    p.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
    particles.add(p);
  }

  const configs = {
    idle: { color: 0x239b62, title: "TEX" },
    success: { color: 0x239b62, title: "Operation successful" },
    error: { color: 0xdc3535, title: "Attention required" },
    login: { color: 0xc9a13b, title: "Welcome" },
    award: { color: 0xc9a13b, title: "Achievement unlocked" }
  };
  let currentStatus = "idle";
  function setStatus(status, message) {
    const config = configs[status];
    if (!config) return;
    currentStatus = status;
    root.style.setProperty("--status", "#" + config.color.toString(16).padStart(6, "0"));
    title.textContent = config.title;
    text.textContent = message || "Hello! Welcome to Le Rustique.";
    ringMaterial.color.setHex(config.color);
    head.rotation.z = status === "error" ? -.08 : (status === "success" || status === "award" ? .08 : 0);
  }

  window.TEX = {
    setStatus,
    success: message => setStatus("success", message || "Everything went well!"),
    error: message => setStatus("error", message || "Something needs attention."),
    login: message => setStatus("login", message || "Welcome back!"),
    award: message => setStatus("award", message || "Congratulations!"),
    show: () => { root.style.display = "block"; },
    hide: () => { root.style.display = "none"; }
  };

  let targetX = 0, targetY = 0, scrollMove = 0;
  canvas.addEventListener("pointermove", event => {
    const rect = canvas.getBoundingClientRect();
    targetX = ((event.clientX - rect.left) / rect.width - .5) * .5;
    targetY = ((event.clientY - rect.top) / rect.height - .5) * .25;
  });
  canvas.addEventListener("click", () => window.TEX.setStatus("idle", "Howdy! I am here if you need a hand."));

  let previousScroll = window.scrollY;
  window.addEventListener("scroll", () => {
    const now = window.scrollY;
    scrollMove = now > previousScroll ? 1 : -1;
    previousScroll = now;
  }, { passive: true });

  const clock = new THREE.Clock();
  let elapsed = 0, blinkAt = 3.5, blinkUntil = 0;
  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), .05);
    elapsed += delta;
    character.position.y = Math.sin(elapsed * 1.7) * .045;
    head.rotation.y += (targetX - head.rotation.y) * .035;
    head.rotation.x += (targetY - head.rotation.x) * .035;
    head.rotation.x += Math.sin(elapsed * .7) * .0002;
    arms[0].rotation.z = Math.sin(elapsed * 1.3) * .035;
    arms[1].rotation.z = -Math.sin(elapsed * 1.3) * .035;

    if (elapsed >= blinkAt && elapsed >= blinkUntil) {
      blinkUntil = elapsed + .14;
      blinkAt = elapsed + 3.2 + Math.random() * 2;
    }
    const closed = elapsed < blinkUntil && blinkUntil > 0;
    eyes.forEach(eye => { eye.scale.y = closed ? .008 : .075; });

    ring.rotation.z = Math.sin(elapsed * .45) * .12;
    ring.scale.setScalar(1 + Math.sin(elapsed * 2) * .018);
    particles.rotation.z = elapsed * .15;
    character.rotation.y += (scrollMove * .035 - character.rotation.y) * .025;
    scrollMove *= .94;
    renderer.render(scene, camera);
  }
  setStatus("idle", "Hello! Welcome to Le Rustique.");
  animate();

})();

})();
