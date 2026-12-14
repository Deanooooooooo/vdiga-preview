// Vdiga demo call player: the only code that touches the audio.
// States: idle -> loading -> playing <-> paused -> ended. Every button calls player.open(button).

// Turn starts measured in the mp3 (ffmpeg silencedetect, -35 dB / 0.45 s); 57.4 s total.
const TRANSCRIPT = [
  { t: 0.0, v: true, text: "Здравейте, обаждате се на MD Solution. Аз съм Глория, дигитален асистент, и разговорът се записва. С какво мога да помогна?" },
  { t: 7.9, v: false, text: "Здравейте, бих искал да си запиша час за почистване на зъбен камък." },
  { t: 12.9, v: true, text: "Разбирам, почистване на зъбен камък. На какво име и фамилия да запиша посещението?" },
  { t: 18.2, v: false, text: "На Иван Иванов." },
  { t: 20.3, v: true, text: "Добре, Иван Иванов. Кой ден и приблизително в колко часа ви е удобно?" },
  { t: 26.8, v: false, text: "На 16 юли, ако имате свободен час, в 9 сутринта ще ми е супер." },
  { t: 33.9, v: true, text: "Има възможност за 9 сутринта, така че е окей." },
  { t: 36.3, v: true, text: "Само да потвърдя: Иван Иванов, почистване на зъбен камък, в четвъртък, 16 юли, в 9 сутринта. Да го запиша ли?" },
  { t: 44.4, v: false, text: "Точно така, запишете." },
  { t: 47.4, v: true, text: "Записвам посещението." },
  { t: 50.4, v: true, text: "Записах ви за четвъртък, 16 юли, в 9 сутринта. Има ли още нещо, с което мога да помогна?" },
];
const DURATION = 57.4;

const dlg = document.querySelector("[data-vp]");
const audio = document.querySelector("[data-audio]");
const toggleBtn = dlg.querySelector("[data-vp-toggle]");
const wave = dlg.querySelector("[data-vp-wave]");
const timeEl = dlg.querySelector("[data-vp-time]");
const list = dlg.querySelector("[data-vp-lines]");
const resumeRow = dlg.querySelector("[data-vp-resume]");
const resumeBtn = dlg.querySelector("[data-vp-resume-go]");
const restartBtn = dlg.querySelector("[data-vp-restart]");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// waveform bars (static shape, progress colours them)
const BARS = 56;
const bars = Array.from({ length: BARS }, (_, i) => {
  const b = document.createElement("i");
  b.style.setProperty("--h", (0.28 + 0.72 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.43))).toFixed(2));
  wave.appendChild(b); return b;
});
// transcript
const items = TRANSCRIPT.map((l) => {
  const li = document.createElement("li");
  li.className = l.v ? "v" : "c";
  li.innerHTML = `<button type="button"><small>${l.v ? "Глория · Vdiga" : "Пациент"}</small><span>${l.text}</span></button>`;
  li.querySelector("button").addEventListener("click", () => { seek(l.t); if (state !== "playing") play(); });
  list.appendChild(li); return li;
});

let state = "idle", opener = null, raf = 0, lastIdx = -1;
const setState = (s) => {
  state = s; dlg.dataset.state = s;
  const playingNow = s === "playing";
  toggleBtn.setAttribute("aria-label", playingNow ? "Пауза" : s === "ended" ? "Чуйте отново" : "Пусни");
  document.querySelectorAll("[data-play],[data-play2]").forEach((b) => b.setAttribute("aria-expanded", String(dlg.open)));
  window.vdigaPlayer.state = s;
};

function render() {
  const t = audio.currentTime || 0, total = audio.duration || DURATION;
  const on = Math.round((t / total) * BARS);
  bars.forEach((b, i) => b.classList.toggle("on", i < on));
  timeEl.textContent = `${fmt(t)} / ${fmt(total)}`;
  let idx = -1; TRANSCRIPT.forEach((l, i) => { if (t >= l.t) idx = i; });
  if (idx !== lastIdx) {
    items.forEach((li, i) => { li.classList.toggle("now", i === idx); li.classList.toggle("past", i < idx); });
    const el = items[idx];
    if (el && dlg.open) list.scrollTo({ top: el.offsetTop - list.clientHeight / 3, behavior: reduce ? "auto" : "smooth" });
    lastIdx = idx;
  }
}
function loop() { render(); if (state === "playing") raf = requestAnimationFrame(loop); }

async function play() {
  if (state === "ended") audio.currentTime = 0;
  resumeRow.hidden = true;
  if (audio.readyState < 3) setState("loading");
  try { await audio.play(); } catch { setState(audio.currentTime > 0 ? "paused" : "idle"); }
}
function pause() { audio.pause(); }
function seek(t) { audio.currentTime = Math.max(0, Math.min(t, (audio.duration || DURATION) - 0.05)); render(); }

audio.addEventListener("playing", () => { setState("playing"); cancelAnimationFrame(raf); loop(); });
audio.addEventListener("waiting", () => { if (state === "playing") setState("loading"); });
audio.addEventListener("pause", () => { if (!audio.ended) setState("paused"); render(); });
audio.addEventListener("ended", () => { setState("ended"); render(); });

toggleBtn.addEventListener("click", () => (state === "playing" || state === "loading" ? pause() : play()));
wave.addEventListener("click", (e) => { const r = wave.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * (audio.duration || DURATION)); if (state !== "playing") play(); });
resumeBtn.addEventListener("click", () => play());
restartBtn.addEventListener("click", () => { seek(0); play(); });

function open(from) {
  opener = from || document.activeElement;
  if (!dlg.open) dlg.showModal();
  const resumable = audio.currentTime > 0.5 && !audio.ended;
  if (resumable && state === "paused") {
    resumeRow.hidden = false;
    resumeBtn.textContent = `Продължете от ${fmt(audio.currentTime)}`;
    resumeBtn.focus();
  } else {
    if (!resumable) audio.currentTime = 0;
    play(); // still inside the user's click, so mobile browsers allow sound
    toggleBtn.focus();
  }
  render();
}
function close() {
  pause();
  if (dlg.open) dlg.close();
}
dlg.addEventListener("close", () => { pause(); if (opener && opener.focus) opener.focus(); setState(state); });
dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); }); // click on the backdrop
dlg.querySelector("[data-vp-close]").addEventListener("click", close);
dlg.addEventListener("keydown", (e) => {
  if (e.key === " " && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggleBtn.click(); }
});

// lock-screen / headphone controls
if ("mediaSession" in navigator) {
  navigator.mediaSession.metadata = new MediaMetadata({ title: "Демо разговор · Vdiga", artist: "Глория · Vdiga" });
  navigator.mediaSession.setActionHandler("play", () => play());
  navigator.mediaSession.setActionHandler("pause", () => pause());
}

window.vdigaPlayer = { state: "idle", open, close, toggle: () => toggleBtn.click() };
document.querySelectorAll("[data-play],[data-play2]").forEach((b) => {
  b.setAttribute("aria-haspopup", "dialog");
  b.addEventListener("click", () => open(b));
});
render();
