import * as THREE from "/hero/vendor/three.module.min.js";
import { RoundedBoxGeometry } from "/hero/vendor/addons/RoundedBoxGeometry.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const VH = document.querySelector(".vh") || document.documentElement;
const PHOTO = VH.dataset.theme === "photo";
const LIGHT = VH.dataset.theme === "light" || PHOTO;
const PLATE_ASPECT = 1672 / 941;
// graphic backdrops: plinth top centre and width in image coordinates (0..1, y down), phone height as a share of the image height
const PLATES = {
  A: { src: "/hero/assets/plate-A.webp", env: "/hero/assets/plate-A-env.jpg", plinth: [0.694, 0.656], plinthW: 0.339, phone: 0.5, fx: 1 },
  C: { src: "/hero/assets/plate-C.webp", env: "/hero/assets/plate-C-env.jpg", plinth: [0.707, 0.673], plinthW: 0.361, phone: 0.5, fx: 2 },
  D: { src: "/hero/assets/plate-D.webp", env: "/hero/assets/plate-D-env.jpg", plinth: [0.725, 0.662], plinthW: 0.313, phone: 0.5, fx: 3 },
};
const PL = PLATES[VH.dataset.plate || "C"];
const L = (light, dark) => (LIGHT ? light : dark);
const canvas = document.getElementById("scene");
let phoneTopSet = false, storyTopSet = false;
const track = document.querySelector("[data-track]");
const copy = document.querySelector("[data-copy]");
const heroEl = document.querySelector(".vh-hero");
const nav = document.querySelector("[data-nav]");
const chapters = [...document.querySelectorAll("[data-chapter]")];
const progs = [...document.querySelectorAll("[data-prog]")];
const splitWords = (t) => t.trim().split(/\s+/).map((w, i) => `<span class="cw"><span style="transition-delay:${i * 45}ms">${w}</span></span>`).join(" ");
chapters.forEach((c) => { const h = c.querySelector("h3, h2"), parts = h.querySelectorAll("[data-v-slot]"); if (parts.length) parts.forEach((el) => { el.innerHTML = splitWords(el.textContent); }); else h.innerHTML = splitWords(h.textContent); });
// audio lives in player.js; the scene only reads whether it is playing (to animate the waveform)
const listening = () => !!(window.vdigaPlayer && window.vdigaPlayer.state === "playing");
const captionBox = document.querySelector("[data-caption]");

// ---------------------------------------------------------------- call script
const LINES = [
  { t: 0, v: true, text: "Здравейте, обаждате се на MD Solution. Аз съм Глория, дигитален асистент. С какво мога да помогна?" },
  { t: 8, v: false, text: "Здравейте, бих искал да си запиша час за почистване на зъбен камък." },
  { t: 12, v: true, text: "Разбирам. На какво име и фамилия да запиша посещението?" },
  { t: 18, v: false, text: "На Иван Иванов." },
  { t: 20, v: true, text: "Добре, Иван Иванов. Кой ден и приблизително в колко часа ви е удобно?" },
  { t: 26, v: false, text: "На 16 юли, ако имате свободен час, в 9 сутринта." },
  { t: 33, v: true, text: "Има възможност за 9 сутринта. Да потвърдя: четвъртък, 16 юли, 9:00. Да го запиша ли?" },
  { t: 44, v: false, text: "Точно така, запишете." },
  { t: 46, v: true, text: "Записах ви за четвъртък, 16 юли, в 9 сутринта." },
];
const STEPS = [
  { t: 12, label: "Услуга", value: "Почистване" },
  { t: 20, label: "Име", value: "Иван Иванов" },
  { t: 33, label: "Ден и час", value: "Чт, 16.07 · 09:00" },
  { t: 46, label: "Статус", value: "Записан" },
];
const BOOKED_AT = 46;

// ---------------------------------------------------------------- example trades (switcher in chapter 01)
const VARIANTS = {
  dental: {
    title: "ЗАПИСВАНЕ НА ЧАС", done: "Часът е записан",
    who: "Пациент", ring: "Нов пациент", initials: "НП",
    labels: ["Услуга", "Име", "Ден и час", "Статус"],
    steps: ["Почистване", "Иван Иванов", "Чт, 16.07 · 09:00", "Записан"],
    notif: "Чт, 16 юли, 09:00 · Иван Иванов",
    lines: ["Здравейте, MD Solution, Глория на телефона. С какво да помогна?", "Искам час за почистване на зъбен камък.", "16 юли, в 9 сутринта?", "Свободно е. Записвам ви: четвъртък, 16.07, 9:00."],
  },
  salon: {
    title: "ЗАПИСВАНЕ НА ЧАС", done: "Часът е записан",
    who: "Клиентка", ring: "Нова клиентка", initials: "НК",
    labels: ["Услуга", "Име", "Ден и час", "Статус"],
    steps: ["Боядисване", "Мария Петрова", "Сб, 18.07 · 11:00", "Записана"],
    notif: "Сб, 18 юли, 11:00 · Мария Петрова",
    lines: ["Здравейте, салон Бела, Глория на телефона. С какво да помогна?", "Искам час за боядисване и подстригване.", "В събота, към 11?", "Свободно е. Записвам ви: събота, 18.07, 11:00."],
  },
  hotel: {
    title: "РЕЗЕРВАЦИЯ", done: "Стаята е резервирана",
    who: "Гост", ring: "Нов гост", initials: "НГ",
    labels: ["Стая", "Име", "Дати", "Статус"],
    steps: ["Двойна", "Георги Николов", "14 до 16.08", "Резервирана"],
    notif: "14 до 16 авг · двойна стая · Георги Николов",
    lines: ["Здравейте, хотел Панорама, Глория на телефона. С какво да помогна?", "Имате ли двойна стая за 14 август?", "За две нощувки?", "Има свободна. Записвам ви: 14 до 16 август, двойна стая."],
  },
  master: {
    title: "ЗАПИСВАНЕ НА ОГЛЕД", done: "Огледът е записан",
    who: "Клиент", ring: "Нов клиент", initials: "НК",
    labels: ["Услуга", "Име", "Ден и час", "Статус"],
    steps: ["Оглед", "Петър Стоянов", "Пт, 17.07 · 10:00", "Записан"],
    notif: "Пт, 17 юли, 10:00 · оглед · Лозенец",
    lines: ["Здравейте, Клима Сервиз, Глория на телефона. С какво да помогна?", "Климатикът не охлажда. Може ли някой да дойде?", "В петък сутринта?", "Свободно е. Записвам оглед: петък, 17.07, 10:00."],
  },
};
let VAR = VARIANTS[VH.dataset.variant] || VARIANTS.dental;

// ---------------------------------------------------------------- utils
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const map = (x, a, b) => clamp((x - a) / (b - a));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIO = (t) => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const window01 = (p, a, b, f = 0.025) => smooth(map(p, a - f, a + f)) * (1 - smooth(map(p, b - f, b + f)));

// ---------------------------------------------------------------- renderer
let mobile = innerWidth < 900;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
if (PHOTO) { renderer.setClearColor(0xf7f8f8, 1); renderer.autoClear = false; }
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = L(0.95, 1.08);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
if (!PHOTO) {
  scene.background = new THREE.Color(L("#efe9df", "#07100d"));
  scene.fog = new THREE.Fog(L("#efe9df", "#07100d"), L(6.5, 5.5), L(15, 12.5));
}

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  draw && draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return { c, ctx, tex };
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

// ---------------------------------------------------------------- studio environment (reflections)
{
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: LIGHT ? "#8a8378" : "#0b0f0e", side: THREE.BackSide }));
  env.add(room);
  const panel = (w, h, color, intensity, pos, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.rotation.set(...rot); env.add(m);
  };
  panel(8, 3, "#fff0dc", 5, [-3, 5, 2], [Math.PI / 2, 0, 0]);    // warm top softbox
  panel(1.2, 7, "#ffffff", 7, [6, 1.5, 1], [0, -Math.PI / 2, 0]); // hard white strip right
  panel(1.2, 7, "#ffffff", 3.5, [-6, 1.5, 3], [0, Math.PI / 2, 0]); // soft strip left
  panel(5, 2, "#34d2b0", 1.2, [0, 1.5, -8], [0, 0, 0]);            // teal back glow
  panel(4, 1, "#ffb56b", 2, [3, 0.2, 7], [0, Math.PI, 0]);         // warm front bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  if (PHOTO) new THREE.TextureLoader().load(PL.env, (tx) => {
    tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace;
    scene.environment = pmrem.fromEquirectangular(tx).texture; scene.environmentIntensity = 1.0;
  });
  scene.environmentIntensity = L(0.9, 0.55);
}

// ---------------------------------------------------------------- desk (walnut)
const wood = canvasTex(mobile ? 1024 : 2048, mobile ? 512 : 1024, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (LIGHT) { g.addColorStop(0, "#dcc6a6"); g.addColorStop(.5, "#d2ba97"); g.addColorStop(1, "#dac3a2"); }
  else { g.addColorStop(0, "#3d2719"); g.addColorStop(.5, "#2f1e13"); g.addColorStop(1, "#3b2517"); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (mobile ? 500 : 1500); i++) {
    const y = Math.random() * h;
    ctx.strokeStyle = LIGHT ? `rgba(${Math.random() < .5 ? "160,120,78" : "250,242,228"},${Math.random() * 0.24})` : `rgba(${Math.random() < .45 ? "118,78,48" : "14,8,4"},${Math.random() * 0.42})`;
    ctx.lineWidth = Math.random() * 2.4 + .3;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 48) ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * 7 + Math.sin(x * .013 + i * 3) * 2);
    ctx.stroke();
  }
});
wood.tex.wrapS = wood.tex.wrapT = THREE.RepeatWrapping;
wood.tex.repeat.set(1.6, 1.6);
const desk = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
  new THREE.MeshPhysicalMaterial({ map: wood.tex, color: L("#f4ece2", "#8c7464"), roughness: L(0.55, 0.46), clearcoat: L(0.35, 0.55), clearcoatRoughness: L(0.3, 0.22) }));
desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; scene.add(desk);
if (PHOTO) { desk.geometry = new THREE.CircleGeometry(1, 64); desk.material = new THREE.ShadowMaterial({ opacity: 0.2 }); }

// ---------------------------------------------------------------- slat wall
const slatMat = new THREE.MeshPhysicalMaterial({ map: wood.tex, color: L("#fbf4ea", "#c29a78"), roughness: 0.6, clearcoat: .2 });
const wall = new THREE.Group();
const slatGeo = new RoundedBoxGeometry(0.11, 5.2, 0.12, 2, 0.02);
const slats = new THREE.InstancedMesh(slatGeo, slatMat, 46);
const tmp = new THREE.Object3D();
for (let i = 0; i < 46; i++) { tmp.position.set(-4.6 + i * 0.2, 2.6, 0); tmp.updateMatrix(); slats.setMatrixAt(i, tmp.matrix); }
slats.receiveShadow = true;
wall.add(slats);
const backing = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ color: L("#c4b7a3", "#050807"), roughness: 1 }));
backing.position.set(0, 2.6, -0.07); wall.add(backing);
wall.position.set(0.6, 0, -2.4); if (!PHOTO) scene.add(wall);

// ---------------------------------------------------------------- phone (modern: flat sides, chamfer, thin bezel)
const PW = 0.78, PH = 1.62, PD = 0.07, PR = 0.118;
function roundedShape(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
const phone = new THREE.Group();
const bodyGeo = new THREE.ExtrudeGeometry(roundedShape(PW - 0.016, PH - 0.016, PR - 0.008), { depth: PD - 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 5, curveSegments: 28 });
bodyGeo.translate(0, 0, -(PD - 0.016) / 2);
const titanium = new THREE.MeshPhysicalMaterial({ color: L("#7c7a75", "#3a3d40"), metalness: 1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
const body = new THREE.Mesh(bodyGeo, titanium); body.castShadow = true; phone.add(body);
// front glass (black, glossy) = bezel
const glassMat = new THREE.MeshPhysicalMaterial({ color: "#020303", metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2 });
const front = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(PW - 0.004, PH - 0.004, PR - 0.004), 28), glassMat);
front.position.z = PD / 2 + 0.0006; phone.add(front);
// screen (canvas with rounded corners)
const INSET = 0.021;
const SW = 1080, SH = Math.round(1080 * (PH - INSET * 2) / (PW - INSET * 2));
const SCALE = mobile ? 0.6 : 1;
const screen = canvasTex(Math.round(SW * SCALE), Math.round(SH * SCALE));
const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(PW - INSET * 2, PH - INSET * 2),
  new THREE.MeshBasicMaterial({ map: screen.tex, transparent: true, toneMapped: false, fog: false }));
screenMesh.position.z = PD / 2 + 0.0012; phone.add(screenMesh);
// glass sheen streak
const sheenTex = canvasTex(256, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h * .6);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.42, "rgba(255,255,255,0)"); g.addColorStop(.5, "rgba(255,255,255,.55)");
  g.addColorStop(.62, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
});
const sheen = new THREE.Mesh(new THREE.PlaneGeometry(PW - INSET * 2, PH - INSET * 2),
  new THREE.MeshBasicMaterial({ map: sheenTex.tex, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
sheen.position.z = PD / 2 + 0.002; phone.add(sheen);
// side buttons
for (const [x, y, h] of [[PW / 2, 0.36, 0.2], [-PW / 2, 0.44, 0.09], [-PW / 2, 0.28, 0.14], [-PW / 2, 0.12, 0.14]]) {
  const b = new THREE.Mesh(new RoundedBoxGeometry(0.014, h, 0.026, 2, 0.006), titanium);
  b.position.set(x + Math.sign(x) * 0.004, y, 0); phone.add(b);
}

// stand: brushed graphite
const standMat = new THREE.MeshPhysicalMaterial({ color: L("#c9c8c4", "#1b2120"), metalness: 0.9, roughness: L(0.4, 0.34), clearcoat: .5 });
const stand = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.07, 0.56, 6, 0.03), standMat);
stand.position.set(0, 0.035, -0.05); stand.castShadow = stand.receiveShadow = true;
const lip = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.06, 0.07, 4, 0.025), standMat);
lip.position.set(0, 0.1, 0.18); lip.castShadow = true;
const back = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.9, 0.05, 4, 0.02), standMat);
back.position.set(0, 0.5, -0.2); back.rotation.x = -0.24; back.castShadow = true;

const rig = new THREE.Group();
phone.position.set(0, 0.9, 0.02); phone.rotation.x = -0.24;
rig.add(stand, lip, back, phone); scene.add(rig);

// ---------------------------------------------------------------- calendar card
const CW = 1.35, CH = 0.8;
const cardFace = canvasTex(1080, 640);
const card = new THREE.Group();
const cardBody = new THREE.Mesh(new RoundedBoxGeometry(CW, CH, 0.028, 6, 0.08),
  new THREE.MeshPhysicalMaterial({ color: "#f6f3ec", roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: .1 }));
cardBody.castShadow = true;
const cardPlane = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.05, CH - 0.05),
  new THREE.MeshBasicMaterial({ map: cardFace.tex, transparent: true, toneMapped: false, fog: false }));
cardPlane.position.z = 0.0155;
card.add(cardBody, cardPlane); card.visible = false; scene.add(card);

function drawCard(done) {
  const { ctx, c, tex } = cardFace; const w = c.width, h = c.height;
  ctx.clearRect(0, 0, w, h);
  rr(ctx, 0, 0, w, h, 56); ctx.fillStyle = "#f6f3ec"; ctx.fill();
  ctx.fillStyle = "#7a807c"; ctx.font = "600 28px Inter"; ctx.textAlign = "left";
  ctx.fillText("КАЛЕНДАР  ·  ДЕНТАЛНА КЛИНИКА", 64, 84);
  rr(ctx, 64, 124, 170, 190, 30); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#e3e0d7"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#0aa488"; ctx.font = "700 28px Inter"; ctx.textAlign = "center"; ctx.fillText("ЮЛИ", 149, 174);
  ctx.fillStyle = "#0b1210"; ctx.font = "800 96px 'Inter Tight'"; ctx.fillText("16", 149, 276);
  ctx.textAlign = "left";
  ctx.fillStyle = "#0b1210"; ctx.font = "700 46px 'Inter Tight'"; ctx.fillText("Почистване на зъбен камък", 272, 190);
  ctx.fillStyle = "#6b716d"; ctx.font = "500 34px Inter"; ctx.fillText("Четвъртък, 09:00 · Иван Иванов", 272, 244);
  ctx.font = "500 29px Inter"; ctx.fillText("Записано от Vdiga по телефона", 272, 294);
  rr(ctx, 64, 384, w - 128, 118, 59); ctx.fillStyle = done ? "#087c68" : "#e9e6de"; ctx.fill();
  ctx.fillStyle = done ? "#fff" : "#6b716d"; ctx.font = "700 40px Inter"; ctx.textAlign = "center";
  ctx.fillText(done ? "✓  Часът е записан" : "Записване…", w / 2, 457);
  ctx.textAlign = "left"; ctx.fillStyle = "#8a908c"; ctx.font = "500 26px Inter";
  ctx.fillText("Обобщението е изпратено до клиниката", 64, 574);
  tex.needsUpdate = true;
}

// ---------------------------------------------------------------- ring waves
const rings = Array.from({ length: 3 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.615, 128),
    new THREE.MeshBasicMaterial({ color: L("#0aa488", "#34d2b0"), transparent: true, opacity: 0, depthWrite: false, blending: L(THREE.NormalBlending, THREE.AdditiveBlending) }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.003; scene.add(m); return m;
});

// ---------------------------------------------------------------- beams + dust
const beamTex = canvasTex(256, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const s = ctx.createLinearGradient(0, 0, w, 0); s.addColorStop(0, "#000"); s.addColorStop(.5, "rgba(0,0,0,0)"); s.addColorStop(1, "#000");
  ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
});
const beams = new THREE.Group();
[[-.5, .9, .1], [.4, 1.3, .06], [1.3, .7, .045]].forEach(([x, wm, op]) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * wm, 9), new THREE.MeshBasicMaterial({ map: beamTex.tex, color: L("#fff8ee", "#ffe2c2"), transparent: true, opacity: op * L(1.6, 1), depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  m.position.set(x + 1.6, 4.2, -1.6); m.rotation.set(0, -0.3, 0.42); m.userData.op = op; beams.add(m);
});
if (!PHOTO) scene.add(beams);
const DN = mobile ? 140 : 320;
const dustGeo = new THREE.BufferGeometry();
const dpos = new Float32Array(DN * 3), dseed = new Float32Array(DN);
for (let i = 0; i < DN; i++) { dpos[i * 3] = (Math.random() - .3) * 6; dpos[i * 3 + 1] = Math.random() * 4; dpos[i * 3 + 2] = (Math.random() - .6) * 4; dseed[i] = Math.random() * 10; }
dustGeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
const dustTex = canvasTex(64, 64, (ctx) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); });
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: L(0.016, 0.02), map: dustTex.tex, color: L("#b59b7a", "#ffe9d2"), transparent: true, opacity: L(.35, .5), depthWrite: false, blending: L(THREE.NormalBlending, THREE.AdditiveBlending) }));
if (!PHOTO) scene.add(dust);

// ---------------------------------------------------------------- lights
const key = new THREE.SpotLight(L("#fff6ea", "#ffe9d2"), L(44, 46), 20, L(0.55, 0.36), 0.85, 1.6);
key.position.set(3.2, 6.5, 2.4); key.target.position.set(0.8, 0.4, 0);
key.castShadow = true; key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004;
scene.add(key, key.target);
const wash = new THREE.SpotLight(L("#ffd7a8", "#ffb56b"), L(22, 60), 10, 0.55, 1, 1.3); wash.position.set(1.6, 4.8, -1.75); wash.target.position.set(1.5, 0.9, -2.4);
const wash2 = new THREE.SpotLight(L("#ffe2bf", "#ffc98f"), L(10, 22), 9, 0.5, 1, 1.4); wash2.position.set(-1.6, 5.4, -1.5); wash2.target.position.set(-1.8, 1.6, -2.4);
if (!PHOTO) scene.add(wash, wash.target, wash2, wash2.target);
const halo = new THREE.PointLight("#ffb77a", PHOTO ? 0 : L(2.5, 6), 3.2, 1.8); scene.add(halo);
const rim = new THREE.PointLight("#34d2b0", PHOTO ? 0 : L(0.8, mobile ? 2.5 : 5), 7, 1.6); rim.position.set(-1.8, 2.2, -1.4); scene.add(rim);
const screenGlow = new THREE.PointLight("#5fe3c6", 0, 3, 2); scene.add(screenGlow);
scene.add(new THREE.HemisphereLight(L("#ffffff", "#cfe9e1"), L(PHOTO ? "#e6e8ea" : "#cdbba3", "#140d09"), PHOTO ? 1.0 : L(0.72, 0.3)));

// ---------------------------------------------------------------- screen UI (iOS-like)
const avatar = new Image(); avatar.src = "/hero/assets/gloriya-avatar-160.webp";
const ICON = {
  phone: new Path2D("M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.85 21 3 13.15 3 3.5a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.24.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z"),
  msg: new Path2D("M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2Z"),
  clock: new Path2D("M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 10.6 3.5 2-1 1.7L11 13V6h2Z"),
  check: new Path2D("M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z"),
  micOff: new Path2D("M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"),
  speaker: new Path2D("M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"),
};
function icon(ctx, p, x, y, s, color, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 24, s / 24); ctx.translate(-12, -12); ctx.fillStyle = color; ctx.fill(p); ctx.restore(); }

let state = "ringing", callT = 0, level = 0;
const levels = new Array(30).fill(0.05);

function wallpaper(ctx, w, h, now) {
  ctx.fillStyle = "#06110e"; ctx.fillRect(0, 0, w, h);
  const blobs = [[.2, .18, .75, "rgba(10,164,136,.55)"], [.85, .42, .6, "rgba(52,210,176,.28)"], [.35, .85, .8, "rgba(255,160,90,.16)"]];
  blobs.forEach(([x, y, r, c], i) => {
    const bx = w * (x + Math.sin(now / 4000 + i) * .03), by = h * (y + Math.cos(now / 5000 + i) * .02);
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, w * r); g.addColorStop(0, c); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
function statusBar(ctx, w) {
  ctx.fillStyle = "#fff"; ctx.font = "600 46px Inter"; ctx.textAlign = "center"; ctx.fillText("9:14", 190, 118);
  // island
  rr(ctx, w / 2 - 170, 48, 340, 100, 50); ctx.fillStyle = "#000"; ctx.fill();
  // signal
  for (let i = 0; i < 4; i++) { rr(ctx, w - 300 + i * 17, 112 - (i + 1) * 9, 11, (i + 1) * 9, 3); ctx.fillStyle = "#fff"; ctx.fill(); }
  // wifi
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 7; ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w - 196, 116, 10 + i * 12, -Math.PI * .78, -Math.PI * .22); ctx.stroke(); }
  // battery
  rr(ctx, w - 160, 86, 72, 34, 10); ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.stroke();
  rr(ctx, w - 155, 91, 54, 24, 6); ctx.fillStyle = "#fff"; ctx.fill();
  rr(ctx, w - 84, 96, 6, 14, 3); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fill();
}
function drawScreen(now) {
  const { ctx } = screen; const w = SW, h = SH, cx = w / 2;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save(); rr(ctx, 0, 0, w, h, 120); ctx.clip();
  wallpaper(ctx, w, h, now);
  statusBar(ctx, w);
  ctx.textAlign = "center";

  if (state === "ringing") {
    ctx.fillStyle = "rgba(255,255,255,.62)"; ctx.font = "500 46px Inter"; ctx.fillText("мобилен", cx, 330);
    ctx.fillStyle = "#fff"; ctx.font = "600 118px 'Inter Tight'"; ctx.fillText(VAR.ring, cx, 460);
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = "500 46px Inter"; ctx.fillText("+359 88 214 ·· 41", cx, 540);
    const p = (now % 1800) / 1800;
    for (let i = 0; i < 3; i++) { const q = (p + i / 3) % 1; ctx.beginPath(); ctx.arc(cx, 900, 150 + q * 170, 0, Math.PI * 2); ctx.strokeStyle = `rgba(52,210,176,${(1 - q) * .4})`; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(cx, 900, 150, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fill();
    ctx.fillStyle = "#e9fff9"; ctx.font = "600 104px 'Inter Tight'"; ctx.fillText(VAR.initials, cx, 936);
    // small actions
    [["Напомни", ICON.clock, 300], ["Съобщение", ICON.msg, w - 300]].forEach(([t, ic, x]) => {
      icon(ctx, ic, x, h - 640, 58, "rgba(255,255,255,.85)");
      ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = "500 36px Inter"; ctx.fillText(t, x, h - 560);
    });
    // buttons
    const bob = reduce ? 0 : Math.sin(now / 160) * 5;
    ctx.beginPath(); ctx.arc(250, h - 330, 112, 0, Math.PI * 2); ctx.fillStyle = "#c2456e"; ctx.fill();
    icon(ctx, ICON.phone, 250, h - 330, 96, "#fff", Math.PI * .75);
    ctx.fillStyle = "#fff"; ctx.font = "500 38px Inter"; ctx.fillText("Отказ", 250, h - 165);
    ctx.beginPath(); ctx.arc(w - 250, h - 330 + bob, 112, 0, Math.PI * 2); ctx.fillStyle = "#0aa488"; ctx.fill();
    icon(ctx, ICON.phone, w - 250, h - 330 + bob, 96, "#fff");
    ctx.fillStyle = "#fff"; ctx.font = "600 38px Inter"; ctx.fillText("Глория вдига", w - 250, h - 165);
  } else {
    const r = 150, ay = 430;
    ctx.beginPath(); ctx.arc(cx, ay, r + 18 + level * 64, 0, Math.PI * 2); ctx.fillStyle = `rgba(52,210,176,${.1 + level * .26})`; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, ay, r, 0, Math.PI * 2); ctx.clip();
    if (avatar.complete && avatar.naturalWidth) ctx.drawImage(avatar, cx - r, ay - r, r * 2, r * 2);
    ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = "600 84px 'Inter Tight'"; ctx.fillText("Глория · Vdiga", cx, 690);
    const mm = Math.floor(callT / 60), ss = String(Math.floor(callT % 60)).padStart(2, "0");
    ctx.fillStyle = state === "booked" ? "#9ff0dc" : "rgba(255,255,255,.65)"; ctx.font = "500 46px Inter";
    ctx.fillText(state === "booked" ? VAR.done : `${mm}:${ss}`, cx, 770);
    const bw = 16, gap = 12, n = levels.length, total = n * (bw + gap) - gap;
    for (let i = 0; i < n; i++) { const v = levels[i], bh = 14 + v * 140; rr(ctx, cx - total / 2 + i * (bw + gap), 880 - bh / 2, bw, bh, 8); ctx.fillStyle = `rgba(159,240,220,${.35 + v * .65})`; ctx.fill(); }
    // glass card with booking steps (fills the screen, big enough to read)
    const top = 990, cw = w - 120, ch = 900;
    rr(ctx, 60, top, cw, ch, 64); ctx.fillStyle = "rgba(255,255,255,.09)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = "600 38px Inter"; ctx.fillText(VAR.title, 130, top + 100);
    STEPS.forEach((s, i) => {
      const y = top + 250 + i * 180, done = callT >= s.t, k = ease((callT - s.t) / .6);
      if (i) { ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(130, y - 108, cw - 140, 2); }
      ctx.beginPath(); ctx.arc(160, y - 18, 38, 0, Math.PI * 2); ctx.fillStyle = done ? "#0aa488" : "rgba(255,255,255,.1)"; ctx.fill();
      if (done) icon(ctx, ICON.check, 160, y - 18, 54, "#fff");
      ctx.fillStyle = done ? "#fff" : "rgba(255,255,255,.4)"; ctx.font = "600 56px Inter"; ctx.fillText(s.label, 230, y);
      ctx.textAlign = "right"; ctx.globalAlpha = done ? k : 0; ctx.fillStyle = "#9ff0dc"; ctx.font = "600 52px Inter"; ctx.fillText(s.value, w - 110, y);
      ctx.globalAlpha = 1; ctx.textAlign = "left";
    });
    ctx.textAlign = "center";
    // bottom controls: real icons + red hang-up
    const by = h - 270;
    [[ICON.micOff, w * .2], [null, w * .4], [ICON.speaker, w * .6]].forEach(([ic, x]) => {
      ctx.beginPath(); ctx.arc(x, by, 80, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fill();
      if (ic) icon(ctx, ic, x, by, 64, "rgba(255,255,255,.92)");
      else { ctx.fillStyle = "rgba(255,255,255,.92)"; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { ctx.beginPath(); ctx.arc(x - 24 + c * 24, by - 24 + r * 24, 7.5, 0, Math.PI * 2); ctx.fill(); } }
    });
    ctx.beginPath(); ctx.arc(w * .8, by, 80, 0, Math.PI * 2); ctx.fillStyle = "#c2456e"; ctx.fill();
    icon(ctx, ICON.phone, w * .8, by, 70, "#fff", Math.PI * .75);
    // booked banner
    if (state === "booked") {
      const k = ease((callT - BOOKED_AT) / .8);
      ctx.globalAlpha = k;
      rr(ctx, 50, 170 - (1 - k) * 60, w - 100, 150, 44); ctx.fillStyle = "rgba(245,245,240,.94)"; ctx.fill();
      ctx.beginPath(); ctx.arc(135, 245 - (1 - k) * 60, 38, 0, Math.PI * 2); ctx.fillStyle = "#0aa488"; ctx.fill();
      icon(ctx, ICON.check, 135, 245 - (1 - k) * 60, 44, "#fff");
      ctx.textAlign = "left"; ctx.fillStyle = "#0b1210"; ctx.font = "700 40px Inter"; ctx.fillText("Глория · Нов час", 200, 232 - (1 - k) * 60);
      ctx.fillStyle = "#555"; ctx.font = "500 34px Inter"; ctx.fillText(VAR.notif, 200, 282 - (1 - k) * 60);
      ctx.globalAlpha = 1; ctx.textAlign = "center";
    }
  }
  ctx.restore();
  screen.tex.needsUpdate = true;
}

// ---------------------------------------------------------------- captions
// the scroll story shows only 4 short bubbles; the full call plays behind the play button
const SCROLL_LINES = [
  { v: true, text: "Здравейте, MD Solution, Глория на телефона. С какво да помогна?" },
  { v: false, text: "Искам час за почистване на зъбен камък." },
  { v: false, text: "16 юли, в 9 сутринта?" },
  { v: true, text: "Свободно е. Записвам ви: четвъртък, 16.07, 9:00." },
];
const makeCap = (l, set) => {
  const el = document.createElement("div"); el.className = "cap" + (l.v ? " v" : " c"); el.dataset.set = set;
  el.innerHTML = l.v
    ? `<img src="/hero/assets/gloriya-avatar-160.webp" alt="" width="28" height="28"><div><small>Глория · Vdiga</small><p>${l.text}</p></div>`
    : `<div><small>${VAR.who}</small><p>${l.text}</p></div>`;
  captionBox.appendChild(el); return el;
};
const scrollCaps = SCROLL_LINES.map((l) => makeCap(l, "scroll"));
const typingEl = document.createElement("div");
typingEl.className = "cap v typing";
typingEl.innerHTML = '<img src="/hero/assets/gloriya-avatar-160.webp" alt="" width="28" height="28"><div><small>Глория · Vdiga</small><p><i></i><i></i><i></i></p></div>';
captionBox.appendChild(typingEl);
function applyVariant(key) {
  VAR = VARIANTS[key] || VARIANTS.dental;
  STEPS.forEach((st, i) => { st.value = VAR.steps[i]; st.label = VAR.labels[i]; });
  scrollCaps.forEach((el, i) => { el.querySelector("p").textContent = VAR.lines[i]; if (!SCROLL_LINES[i].v) el.querySelector("small").textContent = VAR.who; });
}
applyVariant(VH.dataset.variant);
addEventListener("vdiga:variant", (e) => applyVariant(e.detail));
let capIdx = -2, capAt = 0, capSet = scrollCaps;
function updateCaptions(target, set = scrollCaps) {
  // step one message at a time, at most every 450 ms, so a fast flick never makes lines flash by
  let idx = target;
  if (target >= 0 && capIdx >= 0 && target !== capIdx) {
    if (Math.abs(target - capIdx) > 2) { capIdx = target - Math.sign(target - capIdx); capAt = 0; } // big jump: skip ahead, animate only the last step
    if (performance.now() - capAt < 450) return;
    idx = capIdx + Math.sign(target - capIdx);
  }
  if (idx === capIdx) return;
  capAt = performance.now();
  capSet.forEach((c, i) => { c.classList.toggle("on", i === idx); c.classList.toggle("prev", i === idx - 1 && idx > 0); });
  capIdx = idx;
}
const timeIdx = (t) => { let i = -1; LINES.forEach((l, k) => { if (t >= l.t) i = k; }); return i; };

// ---------------------------------------------------------------- scroll progress
let p = 0, pS = 0, forcedP = null;
const mprogEl = document.querySelector(".mprog");
function readScroll() {
  const r = track.getBoundingClientRect();
  const total = r.height - innerHeight;
  p = total > 1 ? clamp(-r.top / total) : 0;
  if (mprogEl) mprogEl.style.visibility = r.bottom > innerHeight + 2 ? "" : "hidden";
}
addEventListener("scroll", readScroll, { passive: true });

// camera keyframes: [p, camPos, lookAt]
const KEYS = {
  desktop: [
    [0.00, [1.25, 1.85, 6.0], [1.05, 0.8, 0]],
    [0.20, [2.3, 1.5, 5.0], [1.05, 0.84, 0]],
    [0.55, [0.95, 1.3, 4.6], [1.05, 0.9, 0]],
    [1.00, [1.2, 2.1, 5.8], [1.38, 0.62, 0.45]],
  ],
  // phones: [p, azimuth, elevation, target xyz, subject height, subject width] -> distance is fitted to the stage
  mobile: [
    [0.00, 0.00, 0.17, [0, 0.74, 0], 1.72, 1.05],
    [0.20, 0.16, 0.15, [0, 0.74, 0], 1.66, 1.0],
    [0.55, -0.06, 0.12, [0, 0.78, 0], 1.64, 0.95],
    [1.00, 0.12, 0.24, [0.32, 0.62, 0.4], 1.75, 1.95],
  ],
};
const camPos = new THREE.Vector3(), look = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3();
let copyRight = 700, storyRight = 560, scrollLine = 0, scrollWithin = 0;
// [scroll position, call time]: bubble 1, bubble 2 + Услуга, gap (Име ticks), bubble 3, bubble 4 + Ден и час
const CALL_KEYS = [[0.27, 0], [0.30, 0], [0.40, 8], [0.41, 12], [0.50, 14], [0.56, 20.5], [0.57, 26], [0.67, 30], [0.68, 33], [0.79, 45.5]];
const piece = (x, K) => { if (x <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (x <= K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * map(x, K[i - 1][0], K[i][0]); return K[K.length - 1][1]; };
const BOUNDS = [[0.08, 0.27], [0.27, 0.545], [0.545, 0.80], [0.80, 0.95]];
const mprogs = [...document.querySelectorAll("[data-mprog]")];
const progressEl = document.querySelector(".progress");
const tgt = new THREE.Vector3(), tgtB = new THREE.Vector3();
let dS = 0;
function fitDistance(h, w) {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  return Math.max(h / 2 / Math.tan(v), w / 2 / (Math.tan(v) * camera.aspect)) * 1.1;
}
function cameraAt(pp) {
  const ks = KEYS[mobile ? "mobile" : "desktop"];
  let i = 0; while (i < ks.length - 2 && pp > ks[i + 1][0]) i++;
  const k = easeIO(map(pp, ks[i][0], ks[i + 1][0]));
  if (!mobile) {
    const [, c0, l0] = ks[i], [, c1, l1] = ks[i + 1];
    camPos.copy(va.fromArray(c0)).lerp(vb.fromArray(c1), k);
    look.copy(va.fromArray(l0)).lerp(vb.fromArray(l1), k);
    return;
  }
  const A = ks[i], B = ks[i + 1];
  const lerp = (x, y) => x + (y - x) * k;
  const az = lerp(A[1], B[1]), el = lerp(A[2], B[2]);
  const dT = lerp(fitDistance(A[4], A[5]), fitDistance(B[4], B[5]));
  dS = dS ? dS + (dT - dS) * 0.12 : dT;
  const d = dS;
  look.copy(tgt.fromArray(A[3])).lerp(tgtB.fromArray(B[3]), k);
  camPos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(look);
}

// ---------------------------------------------------------------- layout
const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 50);
function resize() {
  phoneTopSet = false; storyTopSet = false;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  mobile = w < 900;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = mobile ? 30 : 27;
  camera.updateProjectionMatrix();
  rig.scale.setScalar(PHOTO ? (mobile ? 0.84 : 0.8) : (mobile ? 0.9 : 0.86));
  rig.position.set(mobile ? 0 : 1.05, 0, 0);
  rig.rotation.y = mobile ? -0.18 : -0.36;
  halo.position.set(rig.position.x + 0.1, 1.1, -2.1);
  if (mobile) camera.clearViewOffset();
  const cr = copy.getBoundingClientRect(), sr = document.querySelector(".story").getBoundingClientRect();
  copyRight = cr.left + Math.min(cr.width, 600); storyRight = sr.left + sr.width;
  if (PHOTO) queueMicrotask(photoLayout);
  readScroll();
}
addEventListener("resize", resize); new ResizeObserver(resize).observe(canvas); resize();

const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
addEventListener("pointermove", (e) => pointer.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));

// ---------------------------------------------------------------- run only when visible
let visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(track);
document.addEventListener("visibilitychange", () => { if (!document.hidden) clock.getDelta(); });


// ---------------------------------------------------------------- living backdrop (one textured quad + a tiny shader)
const bgScene = new THREE.Scene(), bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
let bgReady = false;
const bgTex = new THREE.TextureLoader().load(PL.src, () => { bgReady = true; });
bgTex.colorSpace = THREE.SRGBColorSpace; bgTex.minFilter = THREE.LinearFilter; bgTex.generateMipmaps = false;
const bgMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: bgTex }, t: { value: 0 }, fx: { value: PL.fx }, booked: { value: 0 }, ringing: { value: 0 }, aspect: { value: PLATE_ASPECT }, rect: { value: new THREE.Vector4(0, 0, 1, 1) } },
  vertexShader: "uniform vec4 rect; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.x * rect.z + rect.x, position.y * rect.w + rect.y, 0.0, 1.0); }",
  fragmentShader: `uniform sampler2D map; uniform float t, fx, booked, ringing, aspect; varying vec2 vUv;
    float teal(vec3 c){ return clamp(((c.g + c.b) * 0.5 - c.r) * 6.0, 0.0, 1.0); }
    void main(){
      vec2 uv = vUv; vec2 iv = vec2(uv.x, 1.0 - uv.y);
      if (fx > 0.5 && fx < 1.5) { // A: the glass waves ripple slowly
        float m = smoothstep(0.38, 0.6, iv.x) * (1.0 - smoothstep(0.55, 0.63, iv.y));
        uv.y += sin(iv.x * 11.0 + t * 0.8) * 0.0035 * m;
        uv.x += sin(iv.y * 9.0 + t * 0.6) * 0.002 * m;
      }
      if (fx > 2.5) { // D: the glow drifts and breathes
        vec2 c = vec2(0.72, 0.42); vec2 d = iv - c; d.x *= aspect;
        float m = (1.0 - smoothstep(0.0, 0.5, length(d))) * (1.0 - smoothstep(0.6, 0.64, iv.y));
        float a = sin(t * 0.25) * 0.08 * m; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
        vec2 nd = R * d; nd.x /= aspect; vec2 niv = c + nd * (1.0 + sin(t * 0.5) * 0.02 * m);
        uv = vec2(niv.x, 1.0 - niv.y);
      }
      vec3 col = texture2D(map, uv).rgb;
      float tl = teal(col);
      if (fx > 0.5 && fx < 1.5) { // A: a glint runs along the teal edges
        float band = exp(-pow((iv.x - fract(t * 0.07) * 1.4 + 0.2) * 9.0, 2.0));
        col += tl * band * 0.35;
      }
      if (fx > 1.5 && fx < 2.5) { // C: soft light sweep over the glass, the booked slot pulses
        float g = smoothstep(0.44, 0.5, iv.x) * (1.0 - smoothstep(0.62, 0.67, iv.y));
        float s = iv.x + iv.y * 0.55 - fract(t * 0.06) * 2.2 + 0.4;
        col += g * exp(-s * s * 60.0) * 0.1;
        vec2 cd = iv - vec2(0.85, 0.351); cd.x *= aspect;
        float cell = 1.0 - smoothstep(0.012, 0.024, length(cd));
        col = mix(col, vec3(0.02, 0.37, 0.25), cell * (0.18 + 0.45 * booked + 0.1 * sin(t * 2.2)));
      }
      if (fx > 2.5) { // D: sound rings radiate from the glow
        col += tl * 0.05 * sin(t * 0.7);
        vec2 d = iv - vec2(0.73, 0.5); d.x *= aspect; float r = length(d); float rings = 0.0;
        for (int k = 0; k < 3; k++) { float q = fract(t * 0.18 + float(k) / 3.0); float rr = 0.08 + q * 0.42; rings += (1.0 - smoothstep(0.0, 0.003, abs(r - rr))) * (1.0 - q) * 0.45; }
        rings *= (1.0 - smoothstep(0.6, 0.65, iv.y)) * smoothstep(0.35, 0.55, iv.x);
        col += rings * vec3(0.5, 0.9, 0.8) * (0.6 + 0.4 * ringing);
      }
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat));

// ---------------------------------------------------------------- photo mode camera
const plate = null;
let plinthR = 1;
let plateW = 0, plateH = 0, baseZoom = 1;
const PHOTO_KEYS = {
  desktop: [[0, 1.0, -0.3], [0.2, 1.18, -0.12], [0.36, 1.58, 0.0], [0.74, 1.64, 0.0], [1, 1.08, -0.26]],
  mobile: [[0, 1.0, -0.18], [0.2, 1.2, -0.06], [0.36, 1.58, 0.0], [0.74, 1.64, 0.0], [1, 1.12, -0.2]],
};
const ancPhone = new THREE.Vector3(), ancCard = new THREE.Vector3(), anc = new THREE.Vector3(), prj = new THREE.Vector3();
let zS = 1;
function photoLayout() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  plateW = Math.max(w, h * PLATE_ASPECT); plateH = plateW / PLATE_ASPECT;
  baseZoom = plateH / h;
  if (plate) { plate.style.width = plateW + "px"; plate.style.height = plateH + "px"; plate.style.left = (w - plateW) / 2 + "px"; plate.style.top = (h - plateH) / 2 + "px"; }
  // fixed lens, eye a little above the plinth top (matches the render's viewing angle)
  camera.fov = 30; camera.position.set(0, 0.55, 6.2); camera.lookAt(0, 0.5, 0);
  camera.zoom = baseZoom; camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // put the stand exactly on the plinth: ray through the plinth centre, onto the plane y = 0
  const px = (w - plateW) / 2 + PL.plinth[0] * plateW, py = (h - plateH) / 2 + PL.plinth[1] * plateH;
  const ray = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  const k = -camera.position.y / ray.y;
  rig.position.copy(camera.position).addScaledVector(ray, k);
  // scale the phone to a share of the image height
  rig.scale.setScalar(1);
  const [, y0] = toScreen(rig.position, w, h), [, y1] = toScreen(tmpV.copy(rig.position).setY(1), w, h);
  const pxPerUnit = Math.abs(y0 - y1);
  rig.scale.setScalar((PL.phone * plateH) / (1.72 * pxPerUnit));
  // shadow catcher and rings stay on the plinth top
  plinthR = (PL.plinthW * plateW / 2) / pxPerUnit * 0.94;
  desk.position.set(rig.position.x, 0.001, rig.position.z); desk.scale.setScalar(plinthR);
}
const tmpV = new THREE.Vector3();
let insetS = 62;
const insetT = () => (mobile ? (document.documentElement.classList.contains("story-on") ? 18 : 62) : 0);
// desktop: the text column starts level with the top of the phone
const phoneBox = new THREE.Box3(), topV = new THREE.Vector3();
function phoneTopPx() {
  phoneBox.setFromObject(phone); topV.set((phoneBox.min.x + phoneBox.max.x) / 2, phoneBox.max.y, (phoneBox.min.z + phoneBox.max.z) / 2).project(camera);
  return (1 - topV.y) / 2 * canvas.clientHeight;
}
function measurePhoneTop(varName) {
  if (mobile) { document.documentElement.style.removeProperty(varName); return; }
  document.documentElement.style.setProperty(varName, Math.max(84, Math.round(phoneTopPx())) + "px");
}
// same formula as the inline script in HeroMotion.astro: poster is 1600x1000, object-fit cover, phone top at y=162
function posterPhoneTop(w, h) { const k = Math.max(w / 1600, h / 1000); return Math.max(96, (h - 1000 * k) / 2 + 162 * k); }
function toScreen(v, w, h) { prj.copy(v).project(camera); return [(prj.x + 1) / 2 * w, (1 - prj.y) / 2 * h]; }
function photoCamera(pp, t) {
  const w = canvas.clientWidth, h = canvas.clientHeight, cx = w / 2, cy = h / 2;
  const ks = PHOTO_KEYS[mobile ? "mobile" : "desktop"];
  let i = 0; while (i < ks.length - 2 && pp > ks[i + 1][0]) i++;
  const k = easeIO(map(pp, ks[i][0], ks[i + 1][0]));
  let Z = ks[i][1] + (ks[i + 1][1] - ks[i][1]) * k;
  rig.rotation.y = ks[i][2] + (ks[i + 1][2] - ks[i][2]) * k;
  // anchor: the phone, blending to phone + card once it has landed
  ancPhone.set(rig.position.x, 0.8 * rig.scale.x, rig.position.z);
  anc.copy(ancPhone);
  if (card.visible) { ancCard.copy(card.position); anc.lerp(ancCard.add(ancPhone).multiplyScalar(0.5), Math.min(1, cardProgress) * 0.9); }
  camera.zoom = baseZoom; camera.clearViewOffset(); camera.updateProjectionMatrix();
  const [px, py] = toScreen(anc, w, h);
  const tx = mobile ? cx : (storyRight + (copyRight - storyRight) * (1 - smooth(map(pp, 0.05, 0.095))) + w) / 2;
  // start: keep the render's own framing vertically (no zoom needed); later chapters centre the phone
  const vW = mobile ? 1 : smooth(map(pp, 0.1, 0.3));
  insetS = firstFrame ? insetT() : insetS + (insetT() - insetS) * (1 - Math.exp(-realDt * 8));
  // desktop start: the phone top lands exactly where it sits in the poster image (the text is placed from the same number before any 3D loads)
  let topY = 0;
  if (!mobile) { rig.updateMatrixWorld(true); phoneBox.setFromObject(phone); topY = toScreen(topV.set((phoneBox.min.x + phoneBox.max.x) / 2, phoneBox.max.y, (phoneBox.min.z + phoneBox.max.z) / 2), w, h)[1]; }
  const introTop = posterPhoneTop(w, h);
  const tyAt = (Zv) => mobile ? insetS + (h - insetS) * 0.5 : (introTop + (py - topY) * Zv) * (1 - vW) + h * 0.5 * vW;
  let dx = 0, dy = 0;
  for (let n = 0; n < 3; n++) {
    dx = tx - (cx + (px - cx) * Z); dy = tyAt(Z) - (cy + (py - cy) * Z);
    const needX = (w + 2 * Math.abs(dx)) / plateW, needY = (h + 2 * Math.abs(dy)) / plateH;
    const need = Math.max(Z, needX, needY);
    if (need <= Z + 1e-4) break; Z = need;
  }
  zS = firstFrame ? Z : zS + (Z - zS) * (1 - Math.exp(-realDt * 12));
  dx = tx - (cx + (px - cx) * zS); dy = tyAt(zS) - (cy + (py - cy) * zS);
  // clamp so the photo never shows an edge
  const mx = Math.max(0, (plateW * zS - w) / 2), my = Math.max(0, (plateH * zS - h) / 2);
  dx = Math.max(-mx, Math.min(mx, dx)); dy = Math.max(-my, Math.min(my, dy));
  // pointer parallax (a few pixels, applied to photo and 3D alike)
  pointerS.lerp(pointer, 0.05);
  dx += pointerS.x * -10 * (mobile ? 0 : 1);
  camera.zoom = baseZoom * zS; camera.setViewOffset(w, h, -dx, -dy, w, h); camera.updateProjectionMatrix();
  bgMat.uniforms.rect.value.set(((w / 2 + dx) / w) * 2 - 1, 1 - ((h / 2 + dy) / h) * 2, plateW * zS / w, plateH * zS / h);
  bgMat.uniforms.t.value = reduce ? 0 : t;
  bgMat.uniforms.ringing.value += ((state === "ringing" ? 1 : 0) - bgMat.uniforms.ringing.value) * 0.05;
  bgMat.uniforms.booked.value += ((state === "booked" ? 1 : 0) - bgMat.uniforms.booked.value) * 0.05;
}

// ---------------------------------------------------------------- loop
drawCard(false);
let frameN = 0, cardProgress = 0, cardDone = false, lastLv = 0, firstFrame = true, lastScreen = 0, lastNow = 0, realDt = 0.016;
const clock = new THREE.Clock();
// ---------------------------------------------------------------- booked card (HTML, lands like a stamp)
const booked = document.querySelector("[data-booked]");
const bkV = new THREE.Vector3();
function placeBooked() {
  if (!booked) return;
  const on = state === "booked";
  if (on !== booked.classList.contains("is-on")) booked.classList.toggle("is-on", on);
  if (!on) return;
  const S = PHOTO ? rig.scale.x : 1, W = canvas.clientWidth, H = canvas.clientHeight;
  bkV.set(rig.position.x + (mobile ? 0 : 0.34) * S, (mobile ? 0.62 : 0.66) * S, rig.position.z + 0.3 * S).project(camera);
  const bw = booked.offsetWidth, bh = booked.offsetHeight, m = 16;
  let x = (bkV.x + 1) / 2 * W - bw / 2, y = (1 - bkV.y) / 2 * H - bh / 2;
  x = Math.max(m, Math.min(W - bw - (mobile ? m : 40), x)); y = Math.max(m + 60, Math.min(H - bh - m, y));
  booked.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

const dockEl = document.querySelector(".exdock"); if (dockEl && !reduce) dockEl.inert = true;
function frame(now) {
  requestAnimationFrame(frame);
  if (!visible || document.hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05), t = now / 1000;
  const P = forcedP ?? p;
  // time-based smoothing: same feel at 30, 60 or 120 fps, and never falls behind on slow devices
  realDt = lastNow ? Math.min((now - lastNow) / 1000, 0.25) : 0.016; lastNow = now;
  pS = firstFrame ? P : pS + (P - pS) * (reduce ? 1 : 1 - Math.exp(-realDt * (mobile ? 18 : 9)));

  // HTML overlays driven by scroll
  const copyO = 1 - smooth(map(pS, 0.045, 0.08));
  document.documentElement.style.setProperty("--copy", copyO.toFixed(3));
  copy.classList.toggle("is-hidden", copyO < 0.1);
  copy.inert = copyO < 0.1;
  if (mobile) heroEl.classList.toggle("copy-gone", copyO < 0.02);
  // the story (and the hidden header) ends once the pinned hero has scrolled away
  const inStory = copyO < 0.1 && track.getBoundingClientRect().bottom > innerHeight * 0.6;
  if (inStory !== heroEl.classList.contains("in-story")) { heroEl.classList.toggle("in-story", inStory); if (dockEl && !reduce) dockEl.inert = !inStory; document.documentElement.classList.toggle("story-on", inStory); }
  if (nav) nav.classList.toggle("is-solid", pS > 0.02);
  const ch = [window01(pS, 0.10, 0.26), window01(pS, 0.285, 0.535), window01(pS, 0.56, 0.795), smooth(map(pS, 0.815, 0.85))];
  chapters.forEach((c, i) => { c.style.setProperty("--o", ch[i].toFixed(3)); c.classList.toggle("is-on", ch[i] > 0.5); if (!reduce) c.inert = ch[i] < 0.5; });
  const bounds = BOUNDS;
  progs.forEach((el, i) => { el.style.setProperty("--f", map(pS, ...bounds[i]).toFixed(3)); el.parentElement.classList.toggle("is-on", pS >= bounds[i][0] && (i === bounds.length - 1 || pS < bounds[i][1])); });
  mprogs.forEach((el, i) => el.style.setProperty("--f", map(pS, ...bounds[i]).toFixed(3)));
  progressEl.classList.toggle("is-end", pS > 0.8);

  // call time comes only from scroll (the audio player is separate)
  if (window.__forceT != null) callT = window.__forceT;
  else {
    // scroll: 4 bubbles; callT keeps the phone checklist ticking Услуга → Име → Ден и час → Статус
    callT = pS >= 0.80 ? BOOKED_AT + 1 : piece(pS, CALL_KEYS);
    scrollLine = pS < 0.40 ? 0 : pS < 0.57 ? 1 : pS < 0.67 ? 2 : 3;
    scrollWithin = scrollLine === 3 ? map(pS, 0.67, 0.79) : 1;
  }
  const talkingByScroll = pS >= 0.27;
  state = callT >= BOOKED_AT ? "booked" : (talkingByScroll ? "talking" : "ringing");
  const showCaps = state !== "ringing" && (!mobile || copyO < 0.1) && pS > 0.295 && pS < 0.80;
  // one short "typing…" beat, before Глория confirms the slot
  const typingNow = showCaps && scrollLine === 3 && scrollWithin < 0.25;
  updateCaptions(!showCaps ? -1 : typingNow ? 2 : scrollLine);
  typingEl.classList.toggle("show", typingNow && capIdx === 2);

  // levels
  let lv = 0;
  if (state === "talking" || listening()) lv = 0.25 + 0.25 * Math.max(0, Math.sin(t * 7) * Math.sin(t * 2.3)); // decorative voice level
  level += (lv - level) * 0.25;
  if (now - lastLv > 70) { levels.shift(); levels.push(state === "ringing" ? 0.05 : Math.min(1, level * (0.55 + Math.random() * 0.9))); lastLv = now; }

  // ringing: vibration + desk waves
  const ringing = state === "ringing" && (t % 3.2) < 1.4 && !reduce;
  phone.rotation.z = ringing ? Math.sin(t * 90) * 0.011 : phone.rotation.z * 0.8;
  rings.forEach((r, i) => {
    const q = (t * 0.55 + i / 3) % 1;
    if (PHOTO) r.scale.setScalar(plinthR * (0.35 + 0.6 * q) / 0.6); else r.scale.setScalar(1 + q * 1.7);
    r.material.opacity = state === "ringing" ? (1 - q) * (mobile ? 0.14 : 0.22) * (PHOTO ? 0.9 : L(1.6, 1)) : Math.max(0, r.material.opacity - dt);
    r.position.set(rig.position.x, 0.003, rig.position.z + (PHOTO ? 0 : 0.1));
  });
  screenGlow.intensity = (state === "ringing" ? 1.1 + Math.sin(t * 6) * .35 : 0.9 + level * 2) * (mobile ? 0.35 : 1) * L(0.35, 1);
  screenGlow.position.set(rig.position.x, 0.9, rig.position.z + 0.7);

  // calendar card
  if (state === "booked") {
    card.visible = false; // the booked card is now crisp HTML (see bookedCard below)
    cardProgress = Math.min(1, cardProgress + dt / 1.5);
    const k = easeIO(cardProgress);
    const S = PHOTO ? rig.scale.x : 1;
    const from = new THREE.Vector3(rig.position.x, 0.9 * S, rig.position.z + 0.2 * S);
    const to = PHOTO ? new THREE.Vector3(rig.position.x + (mobile ? 0.5 : 0.55) * S, 0.44 * S, rig.position.z + 0.95 * S) : mobile ? new THREE.Vector3(rig.position.x + 0.55, 0.28, 0.75) : new THREE.Vector3(rig.position.x + 0.62, 0.32, 1.3);
    card.position.lerpVectors(from, to, k);
    card.position.y += (Math.sin(k * Math.PI) * (mobile ? 0.1 : 0.2) + Math.sin(t * 1.3) * 0.02 * k) * S;
    if (PHOTO) card.rotation.set(-0.12 * k, -0.38 * k, 0.03 * k + (1 - k) * 0.4); else card.rotation.set(-0.22 * k, -0.42 * k, 0.03 * k + (1 - k) * 0.4);
    card.scale.setScalar((0.3 + 0.7 * k) * (PHOTO ? 0.62 * S : (mobile ? 0.7 : 0.78)));
    if (cardProgress > 0.6 && !cardDone) { drawCard(true); cardDone = true; }
  } else if (card.visible) {
    cardProgress = Math.max(0, cardProgress - dt / 0.6);
    card.scale.setScalar(Math.max(0.001, cardProgress) * (mobile ? 0.7 : 0.78));
    if (cardProgress <= 0) { card.visible = false; if (cardDone) { drawCard(false); cardDone = false; } }
  }

  // dust + beams
  const pa = dustGeo.attributes.position.array;
  for (let i = 0; i < DN; i++) { pa[i * 3 + 1] += dt * (0.03 + (dseed[i] % 1) * 0.03); pa[i * 3] += Math.sin(t * 0.3 + dseed[i]) * dt * 0.02; if (pa[i * 3 + 1] > 4) pa[i * 3 + 1] = 0; }
  dustGeo.attributes.position.needsUpdate = true;
  beams.children.forEach((b, i) => { b.material.opacity = b.userData.op * (0.8 + Math.sin(t * 0.4 + i) * 0.2); });

  if (PHOTO) { photoCamera(pS, t); } else {
  // desktop: shift the render so the phone sits in the middle of the space right of the text
  if (!mobile) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const textRight = storyRight + (copyRight - storyRight) * copyO;
    const d = (textRight + w) / 2 - w / 2;
    camera.setViewOffset(w, h, -d, 0, w, h);
  }
  // camera: scroll path + pointer parallax
  cameraAt(pS);
  pointerS.lerp(pointer, 0.05);
  camera.position.set(camPos.x + pointerS.x * (mobile ? 0.15 : 0.55) + Math.sin(t * 0.15) * 0.05, camPos.y - pointerS.y * 0.3, camPos.z);
  camera.lookAt(look);
  }

  if (now - lastScreen > 42) { drawScreen(now); lastScreen = now; }
  if (PHOTO) { renderer.clear(); if (bgReady) renderer.render(bgScene, bgCam); }
  renderer.render(scene, camera);
  placeBooked();
  frameN++;
  // the story (switcher + chapter) starts level with the phone as it stands in chapter 01
  if (pS > 0.17 && pS < 0.21 && (!storyTopSet || frameN % 10 === 0)) { measurePhoneTop("--story-top"); storyTopSet = true; }
  if (firstFrame && (!PHOTO || bgReady)) { firstFrame = false; canvas.classList.add("is-ready"); }
}
document.fonts.ready.then(async () => {
  drawCard(false);
  if (!PHOTO) { cameraAt(0); camera.position.copy(camPos); camera.lookAt(look); }
  try { await renderer.compileAsync(scene, camera); } catch {}
  requestAnimationFrame(frame);
});

// ---------------------------------------------------------------- shader button
(function shaderButton() {
  const c = document.querySelector("[data-shader]"); const gl = c.getContext("webgl"); if (!gl) return;
  const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const fs = `precision mediump float;uniform vec2 r;uniform float t;uniform vec2 m;
  float n(vec2 p){return sin(p.x)*sin(p.y);}
  void main(){vec2 uv=gl_FragCoord.xy/r;vec2 q=uv*vec2(r.x/r.y,1.)*2.2;float f=0.;
  for(int i=0;i<4;i++){q+=vec2(sin(q.y*1.3+t*.8),cos(q.x*1.1-t*.6))*.35;f+=n(q*1.5)*.25;}
  float d=distance(uv,m);vec3 a=vec3(.20,.82,.69),b=vec3(.65,.95,.87),c2=vec3(.04,.64,.53);
  vec3 col=mix(c2,a,.5+.5*f);col=mix(col,b,smoothstep(.55,0.,d)*.55);gl_FragColor=vec4(col,1.);}`;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const ur = gl.getUniformLocation(pr, "r"), ut = gl.getUniformLocation(pr, "t"), um = gl.getUniformLocation(pr, "m");
  const m = [.8, .5], tg = [.8, .5];
  c.parentElement.addEventListener("pointermove", (e) => { const b = c.getBoundingClientRect(); tg[0] = (e.clientX - b.left) / b.width; tg[1] = 1 - (e.clientY - b.top) / b.height; });
  c.parentElement.addEventListener("pointerleave", () => { tg[0] = .8; tg[1] = .5; });
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!visible || document.hidden || copy.classList.contains("is-hidden")) return;
    const dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth * dpr, h = c.clientHeight * dpr;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
    m[0] += (tg[0] - m[0]) * .08; m[1] += (tg[1] - m[1]) * .08;
    gl.uniform2f(ur, w, h); gl.uniform1f(ut, reduce ? 0 : now / 1000); gl.uniform2f(um, m[0], m[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  })(0);
})();

// ?za= personalisation
const za = new URLSearchParams(location.search).get("za");
const labels = { zabolekar: "AI рецепционист за дентални клиники", klinika: "AI рецепционист за медицински центрове", salon: "AI рецепционист за салони", hotel: "AI рецепционист за хотели", avtoserviz: "AI рецепционист за автосервизи" };
if (labels[za]) document.querySelector("[data-za]").textContent = labels[za];

// test hooks (screenshots)
window.__vdiga = { setP(v) { forcedP = v; pS = v; }, seek(s) { window.__forceT = s; }, dbg: () => ({ p, pS, callT, state }) };

// P1-c: with reduced motion the story becomes a normal, static list under the hero
if (reduce) {
  const story = document.querySelector(".story");
  const list = document.createElement("section");
  list.className = "story-static"; list.setAttribute("aria-label", "Как работи Vdiga");
  story.querySelectorAll(".chapter").forEach((c) => { c.inert = false; c.style.setProperty("--o", "1"); c.classList.add("is-on"); list.appendChild(c); });
  track.after(list);
}
// the progress rail jumps to a chapter
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => {
  const i = Number(b.dataset.goto), r = track.getBoundingClientRect(), total = track.offsetHeight - innerHeight;
  scrollTo({ top: scrollY + r.top + total * (BOUNDS[i][0] + 0.02), behavior: reduce ? "auto" : "smooth" });
}));
