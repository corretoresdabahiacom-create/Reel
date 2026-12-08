// Produção do drama no navegador: imagens (IA) + vozes (IA) → canvas + MediaRecorder.
import { wrapLines } from "./lib.js";
import { VOICES } from "./data.js";

export const FORMATS = { "9:16": [540, 960], "16:9": [960, 540] };
const FPS = 30;

export function voiceFor(speaker, characters, cache) {
  const key = speaker.toLowerCase();
  if (cache[key]) return cache[key];
  if (/^narrador/.test(key)) return (cache[key] = { voice: VOICES.n, rate: "+0%" });
  const c = characters.find((x) => x.name.toLowerCase() === key || key.startsWith(x.name.toLowerCase().split(" ")[0]));
  const g = c ? c.gender : "f";
  const n = Object.values(cache).filter((v) => v.g === g).length;
  return (cache[key] = { voice: VOICES[g], rate: ["+0%", "-8%", "+8%", "-4%"][n % 4], g });
}

export function drawScene(ctx, W, H, img, motion, t, caption, label, place) {
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  if (img) {
    const s0 = Math.max(W / img.width, H / img.height);
    let z = 1.05, px = 0; const e = t * t * (3 - 2 * t);
    if (motion === "zoom_in") z = 1.05 + 0.2 * e; else if (motion === "zoom_out") z = 1.25 - 0.2 * e;
    else if (motion === "pan_left") { z = 1.2; px = (0.5 - e) * 0.1; } else if (motion === "pan_right") { z = 1.2; px = (e - 0.5) * 0.1; }
    const dw = img.width * s0 * z, dh = img.height * s0 * z;
    ctx.drawImage(img, (W - dw) / 2 + px * W, (H - dh) / 2, dw, dh);
  } else { // sem imagem de IA: cartão com o nome do local
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1b1f3a"); g.addColorStop(1, "#4a2c6b"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffffffcc"; ctx.font = "600 30px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(place || "", W / 2, H * 0.4);
  }
  const grd = ctx.createLinearGradient(0, H * 0.6, 0, H); grd.addColorStop(0, "#0000"); grd.addColorStop(1, "#000a"); ctx.fillStyle = grd; ctx.fillRect(0, H * 0.6, W, H * 0.4);
  if (caption) {
    const fs = Math.round(W * 0.062); ctx.font = `700 ${fs}px system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const all = wrapLines(caption, (s) => ctx.measureText(s).width, W - 60), pages = Math.ceil(all.length / 3), pg = Math.min(pages - 1, Math.floor(t * pages));
    const lines = all.slice(pg * 3, pg * 3 + 3), lh = fs * 1.3, y0 = H - H * 0.12 - (lines.length - 1) * lh;
    lines.forEach((l, i) => { ctx.lineWidth = 8; ctx.strokeStyle = "#000"; ctx.strokeText(l, W / 2, y0 + i * lh); ctx.fillStyle = "#fff"; ctx.fillText(l, W / 2, y0 + i * lh); });
  }
  if (label) { ctx.font = "600 16px system-ui,sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#ffffffcc"; ctx.fillText("AI-generated", 14, 14); }
}

const pickMime = () => ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";

// api: { image(prompt, refs) -> {blob, provider}, tts(text, voice, rate) -> {buf, provider} }
export async function produce(work, api, onProgress, signal) {
  const { script, settings } = work, [W, H] = FORMATS[settings.format] || FORMATS["9:16"];
  const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
  const used = { image: new Set(), voice: new Set() }, voiceCache = {}, scenes = [];
  const total = script.scenes.length, check = () => { if (signal?.aborted) throw new Error("Cancelado."); };
  for (let i = 0; i < total; i++) {
    check(); onProgress(`Cena ${i + 1} de ${total}: imagem e voz…`, (i / total) * 55);
    const s = script.scenes[i];
    const style = "cinematic still, dramatic lighting, shallow depth of field, vertical composition, no text, no watermark";
    const look = script.characters.map((c) => `${c.name}: ${c.look}`).join("; ");
    const imgP = api.image(`${s.visual}. Characters: ${look}. ${style}`, settings.refs || []).then(async (r) => { used.image.add(r.provider); return await createImageBitmap(r.blob); }).catch(() => null);
    const lineP = Promise.all(s.lines.map(async (l) => {
      const v = voiceFor(l.speaker, script.characters, voiceCache);
      const r = await api.tts(l.text, v.voice, v.rate); used.voice.add(r.provider);
      return { text: l.text, speaker: l.speaker, buf: await ac.decodeAudioData(r.buf) };
    }));
    let img = await imgP; const lines = await lineP;
    if (!img && settings.refImgs?.length) img = settings.refImgs[i % settings.refImgs.length]; // reserva: foto de referência
    scenes.push({ img, lines, motion: s.motion, place: s.place });
  }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
  const dest = ac.createMediaStreamDestination(), stream = cv.captureStream(FPS); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const mime = pickMime(), rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 2_500_000 } : undefined), chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); const stopped = new Promise((ok) => (rec.onstop = ok));
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  drawScene(ctx, W, H, scenes[0].img, "still", 0, "", false, ""); rec.start(500);
  const sceneDur = (sc) => sc.lines.reduce((n, l) => n + l.buf.duration + 0.25, 0) + 0.3, totalDur = scenes.reduce((n, sc) => n + sceneDur(sc), 0);
  let elapsed = 0;
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i], dur = sceneDur(sc); check();
    let at = ac.currentTime + 0.05; const marks = [];
    for (const l of sc.lines) { const src = ac.createBufferSource(); src.buffer = l.buf; src.connect(dest); src.start(at); marks.push([at, at + l.buf.duration + 0.25, l]); at += l.buf.duration + 0.25; }
    const t0 = performance.now();
    await new Promise((ok) => { const tick = () => {
      const t = (performance.now() - t0) / 1000, now = ac.currentTime, m = marks.find((x) => now >= x[0] && now < x[1]) || (now < marks[0][0] ? marks[0] : marks[marks.length - 1]);
      drawScene(ctx, W, H, sc.img, sc.motion, Math.min(1, t / dur), settings.captions ? m[2].text : "", settings.aiLabel, sc.place);
      onProgress(`Montando o vídeo… cena ${i + 1} de ${total}`, 55 + ((elapsed + Math.min(t, dur)) / totalDur) * 45);
      t >= dur || signal?.aborted ? ok() : setTimeout(tick, 1000 / FPS); }; tick(); });
    elapsed += dur;
  }
  rec.stop(); await stopped; try { wake?.release(); } catch {} ac.close();
  const type = (rec.mimeType || mime || "video/webm").split(";")[0];
  return { blob: new Blob(chunks, { type }), type, providers: { image: [...used.image], voice: [...used.voice] }, seconds: totalDur };
}
