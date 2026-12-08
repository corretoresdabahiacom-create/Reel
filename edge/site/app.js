import { splitSections, pickMotion, wrapLines } from "./lib.js";
const $ = (id) => document.getElementById(id);
const CFG = window.NEXUS || {};
const TEST = window.NEXUS_TEST || null; // só usado nos testes automáticos
const W = 540, H = 960, FPS = 30;

let user = null, getToken = async () => "";

async function initAuth() {
  if (TEST) { user = { email: "teste" }; getToken = async () => "teste"; return showApp(); }
  const base = "https://www.gstatic.com/firebasejs/10.12.2/";
  const { initializeApp } = await import(base + "firebase-app.js");
  const A = await import(base + "firebase-auth.js");
  const auth = A.getAuth(initializeApp(CFG.firebase));
  const msg = (e) => ({ "auth/invalid-credential": "E-mail ou senha incorretos.", "auth/email-already-in-use": "Esse e-mail já tem conta.",
    "auth/weak-password": "Senha curta: use 6 caracteres ou mais.", "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase (Authentication > Configurações > Domínios autorizados).",
    "auth/popup-closed-by-user": "Login cancelado." }[e.code] || "Não deu para entrar: " + (e.code || e.message));
  const run = (fn) => async () => { $("lerr").textContent = ""; try { await fn(); } catch (e) { $("lerr").textContent = msg(e); } };
  $("google").onclick = run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()));
  $("signin").onclick = run(() => A.signInWithEmailAndPassword(auth, $("email").value.trim(), $("pass").value));
  $("signup").onclick = run(() => A.createUserWithEmailAndPassword(auth, $("email").value.trim(), $("pass").value));
  $("logout").onclick = () => A.signOut(auth);
  A.onAuthStateChanged(auth, (u) => { user = u; getToken = () => u.getIdToken(); u ? showApp() : ($("login").hidden = false, $("app").hidden = true); });
}
function showApp() { $("login").hidden = true; $("app").hidden = false; }

let img = null;
$("photo").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f);
  img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  $("prev").src = url; $("prev").hidden = false;
};

async function tts(text) {
  if (TEST) return TEST.tts(text);
  const r = await fetch(CFG.ttsUrl, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + await getToken() },
    body: JSON.stringify({ text, voice: CFG.voice || "pt-BR-FranciscaNeural" }) });
  if (!r.ok) throw new Error("A voz falhou (" + r.status + "): " + (await r.text()).slice(0, 120));
  return r.arrayBuffer();
}

function drawFrame(ctx, motion, t, caption) {
  
  // t de 0 a 1; cobre o quadro 9:16 com a foto e aplica zoom/pan suave
  const s0 = Math.max(W / img.width, H / img.height);
  let z = 1.05, px = 0, py = 0;
  const e = t * t * (3 - 2 * t);
  if (motion === "zoom_in") z = 1.05 + 0.2 * e;
  else if (motion === "zoom_out") z = 1.25 - 0.2 * e;
  else if (motion === "pan_left") { z = 1.2; px = (0.5 - e) * 0.1; }
  else if (motion === "pan_right") { z = 1.2; px = (e - 0.5) * 0.1; }
  const dw = img.width * s0 * z, dh = img.height * s0 * z;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, (W - dw) / 2 + px * W, (H - dh) / 2 + py * H, dw, dh);
  if (caption) {
    ctx.font = "700 34px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const all = wrapLines(caption, (s) => ctx.measureText(s).width, W - 60);
    const pages = Math.ceil(all.length / 3), pg = Math.min(pages - 1, Math.floor(t * pages));
    const lines = all.slice(pg * 3, pg * 3 + 3);
    const lh = 44, y0 = H - 170 - (lines.length - 1) * lh;
    lines.forEach((l, i) => { ctx.lineWidth = 8; ctx.strokeStyle = "#000"; ctx.strokeText(l, W / 2, y0 + i * lh); ctx.fillStyle = "#fff"; ctx.fillText(l, W / 2, y0 + i * lh); });
  }
}

function pickMime() {
  const c = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

async function make() {
  $("err").textContent = ""; $("out").hidden = true;
  const say = $("say").value.trim(), scene = $("scene").value.trim();
  if (!img) return ($("err").textContent = "Escolha uma foto.");
  if (!say) return ($("err").textContent = "Escreva o que a pessoa vai dizer.");
  $("go").disabled = true; $("bar").hidden = false; $("bar").value = 0;
  try {
    const parts = splitSections(say);
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    await ac.resume();
    $("status").textContent = "Gerando a voz…";
    const audios = [];
    for (let i = 0; i < parts.length; i++) {
      const buf = await ac.decodeAudioData(await tts(parts[i]));
      audios.push(buf); $("bar").value = ((i + 1) / parts.length) * 30;
    }
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const dest = ac.createMediaStreamDestination();
    const stream = cv.captureStream(FPS);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 2_500_000 } : undefined);
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((ok) => (rec.onstop = ok));
    const total = audios.reduce((n, b) => n + Math.min(15, b.duration) + 0.35, 0);
    drawFrame(ctx, "still", 0, ""); rec.start(500);
    const showCaps = $("caps").checked; let elapsed = 0;
    for (let i = 0; i < parts.length; i++) {
      const buf = audios[i], dur = Math.min(15, buf.duration) + 0.35, motion = pickMotion(scene, i);
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(dest); src.start();
      const t0 = performance.now();
      await new Promise((ok) => {
        const tick = () => {
          const t = (performance.now() - t0) / 1000;
          drawFrame(ctx, motion, Math.min(1, t / dur), showCaps ? parts[i] : "");
          $("bar").value = 30 + ((elapsed + Math.min(t, dur)) / total) * 70;
          $("status").textContent = `Montando o vídeo… seção ${i + 1} de ${parts.length}`;
          t >= dur ? ok() : setTimeout(tick, 1000 / FPS);
        };
        tick();
      });
      elapsed += dur;
    }
    rec.stop(); await stopped; ac.close();
    const type = (rec.mimeType || mime || "video/webm").split(";")[0];
    const blob = new Blob(chunks, { type });
    const url = URL.createObjectURL(blob);
    $("vid").src = url; $("dl").href = url; $("dl").download = "nexusreel." + (type.includes("mp4") ? "mp4" : "webm");
    $("out").hidden = false; $("status").textContent = "Pronto!"; $("bar").value = 100;
    window.__lastBlobType = type;
  } catch (e) { $("err").textContent = String(e.message || e); $("status").textContent = ""; }
  $("go").disabled = false;
}
$("go").onclick = make;
initAuth().catch((e) => { $("login").hidden = false; $("lerr").textContent = "Falha ao carregar o login: " + e.message; });
