/**
 * SBEUL PARTY — Catégorie 2 : Épreuves Solo Asymétriques (#3 à #9)
 */

import { db, ref, onValue, off, set, ROOMS_ROOT } from "../firebase-init.js";

// --- Constantes Flappy Climb (réglages rapides sprites & hitboxes) ---
const FLAPPY_W = 360;
const FLAPPY_H = 480;
const FLAPPY_BIRD_X = 0.22;         // Position horizontale normalisée
const FLAPPY_BIRD_MAX_H = 0.10;     // Hauteur visible max du pion (% hauteur canvas)
const FLAPPY_BIRD_MAX_W = 0.12;     // Largeur visible max du pion (% largeur canvas)
const FLAPPY_HITBOX_SCALE = 0.90;   // < 1 = plus permissif, > 1 = plus strict
const FLAPPY_PIPE_W = 0.15;         // Largeur obstacle visible (% largeur canvas)
const FLAPPY_PIPE_GAP = 0.31;       // Ouverture = 31 % de la hauteur
const FLAPPY_PIPE_SPEED = 0.38;     // Largeurs d'écran / s
const FLAPPY_GRAVITY = 1.6;         // Hauteurs d'écran / s²
const FLAPPY_FLAP_VY = -0.55;       // Impulsion verticale = 0.55 hauteur d'écran / s
const FLAPPY_INTERVAL = 1.6;        // 1 obstacle toutes les 1.6 s
const FLAPPY_TARGET = 10;           // 10 obstacles à franchir
const FLAPPY_DEBUG_HITBOX = false;  // Passer à true pour afficher les hitboxes

// --- Constantes Réflexe Éclair ---
const REFLEX_FLASH_MS = 450;        // Durée d'affichage du faux flash orange
const REFLEX_AUTO_GO_MS = 15000;    // Déclenchement auto du vert après 15 s

// --- Constantes Mémoire 9 Cartes ---
const MEM_MEMORIZE_MS = 12000;      // Temps de mémorisation
const MEM_REVEAL_MS = 6000;         // Durée par défaut de la révélation

// --- Constantes Piège des Couleurs (Stroop) ---
const STROOP_WAVE_DURATION_MS = 2000; // Durée du brouillage (2 s)
const STROOP_WAVE_COOLDOWN_MS = 4000; // Cooldown après la fin du brouillage (4 s)

// --- Constantes Calcul Express ---
const CALC_SHUFFLE_COOLDOWN_MS = 4000; // Cooldown entre deux mélanges (4 s)
const CALC_BANNER_MS = 1200;           // Durée du bandeau "Pavé mélangé !"

// --- Constantes Le Funambule (réglages rapides sprites & équilibre) ---
const FUN_W = 480;
const FUN_H = 300;
const FUN_DURATION = 20.0;          // Durée à tenir en secondes
const FUN_MAX_ANGLE = 30;           // Angle limite avant la chute (±30°)
const FUN_TAP_DEG = 1.5;              // Correction par appui flèche gauche/droite
const FUN_GUST_DEG = 7;             // Poussée d'une rafale de vent
const FUN_BAR_W = 0.62;             // Largeur de la barre (% largeur canvas)
const FUN_BAR_MAX_H = 0.16;         // Hauteur max de la barre (% hauteur canvas)
const FUN_PAWN_MAX_H = 0.28;        // Hauteur max du pion (% hauteur canvas)
const FUN_PAWN_MAX_W = 0.16;        // Largeur max du pion (% largeur canvas)
const FUN_PAWN_Y_OFFSET = 0;        // Calage vertical pion (+ descend, - monte)
const FUN_WIND_MS = 1100;           // Durée animation rafale de vent
const FUN_WIND_MAX_W = 0.26;        // Largeur max du sprite de vent
const FUN_GUST_COOLDOWN_MS = 600;   // Anti double-clic saboteur

let loopId = null;
let memTimer = null;
let memRevealTimer = null;
let memCountdownInterval = null;
let memRevealFinishSent = false;
let memRevealSoundPlayed = false;
let memSubmitPending = false;
let memSelected = [];
let calcInput = "";
let activeRoundId = null;
let tvRoundId = null;

// Horloge serveur Firebase (partagée)
let serverTimeOffset = 0;
let offsetListenerStarted = false;

// État dédié Flappy Climb
let flappyLiveRef = null;
let flappyCountdownTimer = null;
let flappySabTimeout = null;
let flappyLastSabAt = 0;
let flappySabCooldownUntil = 0;
let flappyImages = {};
let flappyTvSnap = null;
let flappyTvSnapAt = 0;
let flappyCurrent = null; // État local joueur actif (mob)

// État dédié Réflexe Éclair
let reflexLastFakeAt = 0;
let reflexFakeUntil = 0;
let reflexFlashTimer = null;
let reflexGoPlayed = false;
let reflexBuzzed = false;
let reflexTrapCooldownUntil = 0;
let reflexTrapCooldownTimer = null;
let reflexCountdownInterval = null;
let reflexAutoGoTimer = null;
let reflexAutoGoSent = false;
let reflexTriggerSent = false;
let reflexLocalStartMs = 0;
let lastReflexTvGame = null;
let lastReflexMobGame = null;

// État dédié Piège des Couleurs (Stroop)
let stroopWaveTimer = null;
let stroopCooldownInterval = null;
let stroopActiveTimer = null;
let stroopSpecTimer = null;
let stroopLastWaveAt = 0;
let stroopClearedWaveAt = 0;
let stroopActiveClearedWaveAt = 0;
let stroopSpecClearedWaveAt = 0;
let stroopLocalWaveUntil = 0;
let stroopLocalCooldownUntil = 0;
let stroopWavePending = false;
let lastStroopTvGame = null;
let lastStroopMobGame = null;

// État dédié Calcul Express
let calcCooldownInterval = null;
let calcBannerTimer = null;
let calcActiveBadgeTimer = null;
let calcSpecBadgeTimer = null;
let calcLastShuffleAt = 0;
let calcClearedShuffleAt = 0;
let calcActiveClearedAt = 0;
let calcSpecClearedAt = 0;
let calcLocalCooldownUntil = 0;
let calcShufflePending = false;
let calcLastRenderedSeed = null;
let calcLastRenderedIndex = null;
let lastCalcTvGame = null;
let lastCalcMobGame = null;

// État dédié Le Funambule
let funLiveRef = null;
let funCountdownTimer = null;
let funSabTimeout = null;
let funLastGustAt = 0;
let funGustCooldownUntil = 0;
let funLastGustsLeft = null;
let funLastLiveStatus = "WAITING";
let funImages = {};
let funTvSnap = null;
let funTvSnapAt = 0;
let funCurrent = null;
let funWindFx = null;

function ensureServerTimeOffset() {
  if (offsetListenerStarted) return;
  offsetListenerStarted = true;
  try {
    onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
      if (snap.exists()) serverTimeOffset = Number(snap.val()) || 0;
    });
  } catch (_) {}
}

function clearMemoryTimers() {
  if (memTimer) { clearTimeout(memTimer); memTimer = null; }
  if (memRevealTimer) { clearTimeout(memRevealTimer); memRevealTimer = null; }
  if (memCountdownInterval) { clearInterval(memCountdownInterval); memCountdownInterval = null; }
}

function clearStroopTvTimers() {
  if (stroopWaveTimer) { clearTimeout(stroopWaveTimer); stroopWaveTimer = null; }
}

function clearStroopMobTimers() {
  if (stroopCooldownInterval) { clearInterval(stroopCooldownInterval); stroopCooldownInterval = null; }
  if (stroopActiveTimer) { clearTimeout(stroopActiveTimer); stroopActiveTimer = null; }
  if (stroopSpecTimer) { clearTimeout(stroopSpecTimer); stroopSpecTimer = null; }
}

function clearCalcTvTimers() {
  if (calcBannerTimer) { clearTimeout(calcBannerTimer); calcBannerTimer = null; }
}

function clearCalcMobTimers() {
  if (calcCooldownInterval) { clearInterval(calcCooldownInterval); calcCooldownInterval = null; }
  if (calcActiveBadgeTimer) { clearTimeout(calcActiveBadgeTimer); calcActiveBadgeTimer = null; }
  if (calcSpecBadgeTimer) { clearTimeout(calcSpecBadgeTimer); calcSpecBadgeTimer = null; }
}

function clearFunTimers() {
  if (funCountdownTimer) { clearInterval(funCountdownTimer); funCountdownTimer = null; }
  if (funSabTimeout) { clearTimeout(funSabTimeout); funSabTimeout = null; }
  if (funLiveRef) { off(funLiveRef); funLiveRef = null; }
}

function stopLoops() {
  if (loopId) { cancelAnimationFrame(loopId); loopId = null; }
  clearMemoryTimers();
  clearStroopTvTimers();
  clearStroopMobTimers();
  clearCalcTvTimers();
  clearCalcMobTimers();
  clearFunTimers();
  if (flappyCountdownTimer) { clearInterval(flappyCountdownTimer); flappyCountdownTimer = null; }
  if (flappySabTimeout) { clearTimeout(flappySabTimeout); flappySabTimeout = null; }
  if (flappyLiveRef) { off(flappyLiveRef); flappyLiveRef = null; }
  if (reflexFlashTimer) { clearTimeout(reflexFlashTimer); reflexFlashTimer = null; }
  if (reflexTrapCooldownTimer) { clearTimeout(reflexTrapCooldownTimer); reflexTrapCooldownTimer = null; }
  if (reflexCountdownInterval) { clearInterval(reflexCountdownInterval); reflexCountdownInterval = null; }
  if (reflexAutoGoTimer) { clearTimeout(reflexAutoGoTimer); reflexAutoGoTimer = null; }
  flappyTvSnap = null;
  flappyCurrent = null;
  funTvSnap = null;
  funCurrent = null;
  funWindFx = null;
  reflexFakeUntil = 0;
}

/**
 * Calcule une seule fois la boîte englobante des pixels visibles (ignore les marges transparentes).
 */
function ensureTrimmedCrop(entry) {
  const img = entry.img;
  if (!img.complete || img.naturalWidth === 0) return null;
  if (entry.checked) return entry.crop;
  entry.checked = true;

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  const fallback = { sx: 0, sy: 0, sw: natW, sh: natH };

  try {
    const maxScan = 256;
    const scale = Math.min(1, maxScan / Math.max(natW, natH));
    const sw = Math.max(1, Math.round(natW * scale));
    const sh = Math.max(1, Math.round(natH * scale));
    const tmp = document.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(img, 0, 0, sw, sh);
    const data = tctx.getImageData(0, 0, sw, sh).data;

    let minX = sw, minY = sh, maxX = -1, maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const a = data[(y * sw + x) * 4 + 3];
        if (a > 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      const rx = natW / sw;
      const ry = natH / sh;
      const sx = Math.max(0, Math.floor(minX * rx));
      const sy = Math.max(0, Math.floor(minY * ry));
      const cw = Math.min(natW - sx, Math.ceil((maxX - minX + 1) * rx));
      const ch = Math.min(natH - sy, Math.ceil((maxY - minY + 1) * ry));
      if (cw >= 8 && ch >= 8) {
        entry.crop = { sx, sy, sw: cw, sh: ch };
        return entry.crop;
      }
    }
  } catch (err) {
    // Fallback transparent si lecture pixel bloquée (ex. file:// local)
  }

  entry.crop = fallback;
  return entry.crop;
}

function getFlappyAssets(pawnColor) {
  if (!flappyImages.obstacle) {
    const img = new Image();
    img.src = "assets/minigames/flappy-obstacle.png";
    flappyImages.obstacle = { img, crop: null, checked: false };
  }
  const key = "pawn_" + pawnColor;
  if (!flappyImages[key]) {
    const img = new Image();
    img.src = "./Party%20game%20assets/Pion-" + pawnColor + ".png";
    flappyImages[key] = { img, crop: null, checked: false };
  }

  const obs = flappyImages.obstacle;
  const pawn = flappyImages[key];
  ensureTrimmedCrop(obs);
  ensureTrimmedCrop(pawn);
  return { obs, pawn };
}

function getBirdMetrics(pawnColor) {
  const { pawn } = getFlappyAssets(pawnColor);
  const maxW = FLAPPY_BIRD_MAX_W * FLAPPY_W;
  const maxH = FLAPPY_BIRD_MAX_H * FLAPPY_H;
  let drawW = 32;
  let drawH = maxH;

  if (pawn.crop && pawn.crop.sw > 0 && pawn.crop.sh > 0) {
    const ratio = pawn.crop.sw / pawn.crop.sh;
    drawH = maxH;
    drawW = drawH * ratio;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = drawW / ratio;
    }
  }

  const r = (drawW + drawH) * 0.20 * FLAPPY_HITBOX_SCALE;
  return { img: pawn.img, crop: pawn.crop, drawW, drawH, r };
}

function circleRectHit(cx, cy, r, rx, ry, rw, rh) {
  const nearX = Math.max(rx, Math.min(cx, rx + rw));
  const nearY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearX;
  const dy = cy - nearY;
  return (dx * dx + dy * dy) < (r * r);
}

function drawFlappyFrame(ctx, view, pawnColor, timeNow) {
  const W = FLAPPY_W;
  const H = FLAPPY_H;
  const { obs } = getFlappyAssets(pawnColor);
  const bird = getBirdMetrics(pawnColor);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#121c3a");
  grad.addColorStop(1, "#203a60");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  for (let i = 0; i < 6; i++) {
    const sx = (i * 90) - ((timeNow * 0.06) % 90);
    ctx.fillRect(sx, H - 14, 48, 5);
  }

  const pipes = view.pipes || [];
  const pw = FLAPPY_PIPE_W * W;
  const hasObs = obs.crop && obs.img.complete && obs.img.naturalWidth > 0;

  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    const px = p.x * W;
    const topH = Math.max(0, p.topH * H);
    const botY = (p.topH + p.gap) * H;
    const botH = Math.max(0, H - botY);

    if (hasObs) {
      let tileH = pw * (obs.crop.sh / obs.crop.sw);
      if (!isFinite(tileH) || tileH < 12) tileH = pw;

      if (topH > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, 0, pw, topH);
        ctx.clip();
        for (let y = topH - tileH; y > -tileH; y -= tileH) {
          ctx.save();
          ctx.translate(px + pw / 2, y + tileH / 2);
          ctx.scale(1, -1);
          ctx.drawImage(
            obs.img,
            obs.crop.sx, obs.crop.sy, obs.crop.sw, obs.crop.sh,
            -pw / 2, -tileH / 2, pw, tileH
          );
          ctx.restore();
        }
        ctx.restore();
      }

      if (botH > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, botY, pw, botH);
        ctx.clip();
        for (let y = botY; y < H; y += tileH) {
          ctx.drawImage(
            obs.img,
            obs.crop.sx, obs.crop.sy, obs.crop.sw, obs.crop.sh,
            px, y, pw, tileH
          );
        }
        ctx.restore();
      }

      ctx.fillStyle = "rgba(255, 214, 102, 0.85)";
      if (topH >= 3) ctx.fillRect(px, topH - 3, pw, 3);
      if (botH >= 3) ctx.fillRect(px, botY, pw, 3);
    } else {
      ctx.fillStyle = "#f7fafc";
      ctx.strokeStyle = "#2d3748";
      ctx.lineWidth = 3;
      ctx.fillRect(px, 0, pw, topH);
      ctx.strokeRect(px, 0, pw, topH);
      ctx.fillRect(px, botY, pw, botH);
      ctx.strokeRect(px, botY, pw, botH);
    }

    if (FLAPPY_DEBUG_HITBOX) {
      ctx.fillStyle = "rgba(255, 60, 60, 0.25)";
      ctx.strokeStyle = "#ff3c3c";
      ctx.lineWidth = 2;
      ctx.fillRect(px, 0, pw, topH);
      ctx.strokeRect(px, 0, pw, topH);
      ctx.fillRect(px, botY, pw, botH);
      ctx.strokeRect(px, botY, pw, botH);
    }
  }

  const bx = FLAPPY_BIRD_X * W;
  const by = (view.y != null ? view.y : 0.45) * H;
  const tilt = Math.max(-0.40, Math.min(0.95, (view.vy || 0) * 1.0));

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(tilt);
  if (bird.crop && bird.img.complete && bird.img.naturalWidth > 0) {
    ctx.drawImage(
      bird.img,
      bird.crop.sx, bird.crop.sy, bird.crop.sw, bird.crop.sh,
      -bird.drawW / 2, -bird.drawH / 2, bird.drawW, bird.drawH
    );
  } else {
    ctx.fillStyle = "#ff9f1c";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, bird.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (FLAPPY_DEBUG_HITBOX) {
    ctx.fillStyle = "rgba(0, 255, 136, 0.28)";
    ctx.strokeStyle = "#00ff88";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, bird.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255, 159, 28, 0.7)";
  ctx.fillRect(0, 0, W, 4);
  ctx.fillRect(0, H - 4, W, 4);
}

function triggerFlappySabotage(boxId, bannerId, sab) {
  if (!sab || !sab.at) return;
  if (sab.at <= flappyLastSabAt) return;
  if (Date.now() - sab.at > 2500) return;
  flappyLastSabAt = sab.at;

  const box = document.getElementById(boxId);
  const banner = document.getElementById(bannerId);
  if (!box || !banner) return;

  banner.textContent = "😈 SABOTAGE DE " + (sab.by || "un pote") + " !";
  banner.classList.remove("hidden");
  box.classList.add("flappy-sabotage-active");

  if (flappySabTimeout) clearTimeout(flappySabTimeout);
  flappySabTimeout = setTimeout(() => {
    box.classList.remove("flappy-sabotage-active");
    banner.classList.add("hidden");
  }, 1000);
}

// --- Helpers #4 Réflexe Éclair (déclenchement saboteur + auto 15 s) ---
function getReflexStartMs(g) {
  if (g && Number(g.startedAt) > 0) return Number(g.startedAt);
  if (!reflexLocalStartMs) reflexLocalStartMs = Date.now() + serverTimeOffset;
  return reflexLocalStartMs;
}

function scheduleReflexAutoGo(g, roomId, callFn, getLatest, delayExtraMs) {
  if (g && g.signal === "GO") {
    if (reflexAutoGoTimer) { clearTimeout(reflexAutoGoTimer); reflexAutoGoTimer = null; }
    return;
  }
  if (reflexAutoGoSent || reflexAutoGoTimer) return;
  ensureServerTimeOffset();
  const startMs = getReflexStartMs(g);
  const elapsed = (Date.now() + serverTimeOffset) - startMs;
  const waitMs = Math.max(0, (REFLEX_AUTO_GO_MS - elapsed) + (delayExtraMs || 0));

  reflexAutoGoTimer = setTimeout(() => {
    reflexAutoGoTimer = null;
    if (reflexAutoGoSent) return;
    const latest = getLatest ? (getLatest() || {}) : {};
    if (latest.signal === "GO") return;
    reflexAutoGoSent = true;
    callFn("submitAction", { roomId, type: "TRIGGER_GO", payload: { auto: true } }).catch(() => {
      reflexAutoGoSent = false;
    });
  }, waitMs);
}

function registerReflexSignal(g, audio, onExpire) {
  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const isGo = g.signal === "GO";
  let triggeredNewFake = false;
  let triggeredGo = false;

  if (isGo) {
    if (reflexFlashTimer) { clearTimeout(reflexFlashTimer); reflexFlashTimer = null; }
    if (reflexAutoGoTimer) { clearTimeout(reflexAutoGoTimer); reflexAutoGoTimer = null; }
    reflexFakeUntil = 0;
    if (!reflexGoPlayed) {
      reflexGoPlayed = true;
      triggeredGo = true;
    }
  } else if (g.lastFakeAt && g.lastFakeAt > reflexLastFakeAt) {
    reflexLastFakeAt = g.lastFakeAt;
    if (Math.abs(nowServer - g.lastFakeAt) < 10000) {
      reflexFakeUntil = performance.now() + REFLEX_FLASH_MS;
      triggeredNewFake = true;
      if (reflexFlashTimer) clearTimeout(reflexFlashTimer);
      reflexFlashTimer = setTimeout(() => {
        reflexFlashTimer = null;
        reflexFakeUntil = 0;
        if (onExpire) onExpire();
      }, REFLEX_FLASH_MS + 10);
    }
  }

  if (triggeredNewFake && audio && audio.playSfx) audio.playSfx("flash");
  if (triggeredGo && audio && audio.playSfx) audio.playSfx("buzz");

  const isOrange = !isGo && performance.now() < reflexFakeUntil;
  return { isGo, isOrange, triggeredNewFake, triggeredGo };
}

function applyReflexTvState(g, audio) {
  const panel = document.getElementById("tv-reflex-panel");
  const img = document.getElementById("tv-reflex-img");
  const status = document.getElementById("tv-reflex-status");
  if (!panel || !img || !status) return;

  const st = registerReflexSignal(g, audio, () => applyReflexTvState(lastReflexTvGame || {}, null));
  panel.classList.remove("reflex-panel-idle", "reflex-panel-fake", "reflex-panel-go");

  if (st.isGo) {
    panel.classList.add("reflex-panel-go");
    img.src = "assets/minigames/reflex-go.png";
    status.style.color = "#22c55e";
    status.textContent = "🟢 VERT ! BUZZ !";
  } else if (st.isOrange) {
    panel.classList.add("reflex-panel-fake");
    img.src = "assets/minigames/reflex-fake.png";
    status.style.color = "#ff9f1c";
    status.textContent = "🟠 FAUX FLASH ! NE TOUCHE PAS !";
  } else {
    panel.classList.add("reflex-panel-idle");
    img.src = "assets/minigames/reflex-idle.png";
    status.style.color = "var(--text-muted)";
    status.textContent = "Le Piégeur peut déclencher le VERT à tout moment…";
  }
}

function applyReflexMobState(g, audio) {
  const card = document.getElementById("mob-reflex-card");
  const title = document.getElementById("mob-reflex-title");
  const sub = document.getElementById("mob-reflex-sub");
  const btn = document.getElementById("btn-reflex-buzz");
  if (!card || !btn) return;

  const st = registerReflexSignal(g, audio, () => applyReflexMobState(lastReflexMobGame || {}, null));
  card.classList.remove("reflex-card-idle", "reflex-card-fake", "reflex-card-go");
  btn.classList.remove("reflex-btn-idle", "reflex-btn-fake", "reflex-btn-go");

  if (st.triggeredNewFake && navigator.vibrate) {
    try { navigator.vibrate(80); } catch (_) {}
  } else if (st.triggeredGo && navigator.vibrate) {
    try { navigator.vibrate([40, 20, 40]); } catch (_) {}
  }

  if (st.isGo) {
    card.classList.add("reflex-card-go");
    btn.classList.add("reflex-btn-go");
    if (title) title.textContent = "🟢 C'EST VERT !";
    if (sub) sub.textContent = "Appuie tout de suite !";
    btn.textContent = reflexBuzzed ? "⚡ BUZZ ENVOYÉ !" : "🟢 BUZZ !";
  } else if (st.isOrange) {
    card.classList.add("reflex-card-fake");
    btn.classList.add("reflex-btn-fake");
    if (title) title.textContent = "🟠 FAUX FLASH !";
    if (sub) sub.textContent = "Sabotage ! Ne te laisse pas piéger !";
    btn.textContent = reflexBuzzed ? "⚡ BUZZ ENVOYÉ !" : "🟠 PIÈGE ! ATTENDS !";
  } else {
    card.classList.add("reflex-card-idle");
    btn.classList.add("reflex-btn-idle");
    if (title) title.textContent = "Tiens-toi prêt…";
    if (sub) sub.textContent = "Appuie UNIQUEMENT quand ça passe au VERT !";
    btn.textContent = reflexBuzzed ? "⚡ BUZZ ENVOYÉ !" : "🔴 ATTENDS…";
  }
}

function applyReflexSpecState(g, audio) {
  const card = document.getElementById("mob-reflex-spec-card");
  const title = document.getElementById("mob-reflex-spec-title");
  const sub = document.getElementById("mob-reflex-spec-sub");
  if (!card || !title || !sub) return;

  const st = registerReflexSignal(g, audio, () => applyReflexSpecState(lastReflexMobGame || {}, null));
  card.classList.remove("reflex-card-idle", "reflex-card-fake", "reflex-card-go");

  if (st.isGo) {
    card.classList.add("reflex-card-go");
    title.textContent = "🟢 SIGNAL VERT !";
    sub.textContent = "C'est maintenant !";
  } else if (st.isOrange) {
    card.classList.add("reflex-card-fake");
    title.textContent = "🟠 FAUX FLASH !";
    sub.textContent = "Le Piégeur tente un bluff !";
  } else {
    card.classList.add("reflex-card-idle");
    title.textContent = "👀 Duel de nerfs";
    sub.textContent = "Surveille le signal vert avec la TV !";
  }
}

function updateReflexTrapUi(g) {
  const fakeBtn = document.getElementById("btn-reflex-trap");
  const goBtn = document.getElementById("btn-reflex-go");
  const st = document.getElementById("mob-reflex-trap-status");
  const timerEl = document.getElementById("mob-reflex-trap-timer");
  if (!fakeBtn || !goBtn) return;

  if (g.signal === "GO") {
    if (reflexAutoGoTimer) { clearTimeout(reflexAutoGoTimer); reflexAutoGoTimer = null; }
    if (reflexCountdownInterval) { clearInterval(reflexCountdownInterval); reflexCountdownInterval = null; }
    fakeBtn.disabled = true;
    goBtn.disabled = true;
    goBtn.textContent = "🟢 VERT DÉCLENCHÉ !";
    if (timerEl) timerEl.textContent = "🟢 Signal envoyé !";
    if (st) st.textContent = "Le vrai signal est lancé — suspense !";
  }
}

// --- Helper #5 Mémoire 9 Cartes — Grille de révélation partagée TV + Mobile ---
function buildMemoryRevealHtml(g, activeName, isMobile) {
  const cards = Array.isArray(g.cards) ? g.cards : [];
  const picks = Array.isArray(g.picks) ? g.picks.map(Number) : [];
  const targets = Array.isArray(g.targets) ? g.targets.map(Number) : [];
  const correctCount = Number(g.correctCount || 0);
  const verdictClass = g.revealSuccess ? "is-win" : (correctCount === 1 ? "is-partial" : "is-fail");
  const verdictIcon = g.revealSuccess ? "🎉 " : (correctCount === 1 ? "😅 " : "💥 ");
  const verdictText = g.revealSummary || (g.revealSuccess ? "Mémoire d'éléphant !" : "Raté !");

  const gridClass = isMobile ? "mem-reveal-grid mem-reveal-grid-mob" : "mem-reveal-grid";

  const gridHtml = Array.from({ length: 9 }, (_, i) => {
    const val = cards[i];
    const isTarget = targets.includes(val);
    const isPicked = picks.includes(i);
    let cls = "mem-reveal-neutral";
    let badge = "";
    let title = "Carte neutre";

    if (isTarget && isPicked) {
      cls = "mem-reveal-hit";
      badge = '<span class="mem-reveal-badge">✓</span>';
      title = "Trouvée !";
    } else if (isTarget && !isPicked) {
      cls = "mem-reveal-miss";
      badge = '<span class="mem-reveal-badge">🎯</span>';
      title = "Cible manquée";
    } else if (!isTarget && isPicked) {
      cls = "mem-reveal-wrong";
      badge = '<span class="mem-reveal-badge">✕</span>';
      title = "Erreur";
    }

    return '<div class="mem-card mem-reveal-card ' + cls + '" title="' + title + '">' +
      '<img src="assets/minigames/card-0' + val + '.png" alt="Carte ' + val + '" />' +
      badge +
    '</div>';
  }).join("");

  return (
    '<div class="mem-reveal-verdict ' + verdictClass + '">' + verdictIcon + verdictText + '</div>' +
    '<div style="color:var(--text-muted);font-size:0.9rem;margin-bottom:4px;">Voici la solution de <strong>' + activeName + '</strong> :</div>' +
    '<div class="' + gridClass + '">' + gridHtml + '</div>' +
    '<div class="mem-reveal-legend">' +
      '<span>✅ Trouvée</span>' +
      '<span>🎯 Cible manquée</span>' +
      '<span>❌ Erreur</span>' +
    '</div>'
  );
}

// --- Helpers #7 Piège des Couleurs (brouillage 2 s + cooldown 4 s + retrait auto) ---
function applyStroopTvState(g, audio) {
  const headerEl = document.getElementById("tv-stroop-header");
  const wordEl = document.getElementById("tv-stroop-word");
  const sabEl = document.getElementById("tv-stroop-sab");
  if (!wordEl) return;

  ensureServerTimeOffset();
  const item = g.items ? g.items[g.index || 0] : null;
  if (headerEl) {
    headerEl.textContent = "#7 · PIÈGE DES COULEURS (" + ((g.index || 0) + 1) + "/5)";
  }
  wordEl.textContent = item ? item.word : "";
  wordEl.style.color = item ? item.inkHex : "#fff";

  const nowServer = Date.now() + serverTimeOffset;
  const waveUntil = Number(g.waveUntil || 0);
  const waveKey = Number(g.waveAt || waveUntil);
  const blurred = waveUntil > 0 && nowServer < waveUntil && waveKey > stroopClearedWaveAt;

  if (g.waveAt && Number(g.waveAt) > stroopLastWaveAt) {
    stroopLastWaveAt = Number(g.waveAt);
    if (blurred && audio && audio.playSfx && Math.abs(nowServer - stroopLastWaveAt) < 10000) {
      audio.playSfx("flash");
    }
  }

  if (stroopWaveTimer) { clearTimeout(stroopWaveTimer); stroopWaveTimer = null; }
  if (blurred) {
    wordEl.classList.add("wave-blur");
    if (sabEl) {
      sabEl.textContent = "🌊 BROUILLAGE DE " + (g.waveBy || "un pote") + " !";
      sabEl.classList.remove("hidden");
    }
    const waitMs = Math.min(STROOP_WAVE_DURATION_MS + 100, Math.max(0, waveUntil - nowServer) + 30);
    stroopWaveTimer = setTimeout(() => {
      stroopWaveTimer = null;
      stroopClearedWaveAt = Math.max(stroopClearedWaveAt, waveKey);
      applyStroopTvState(lastStroopTvGame || {}, null);
    }, waitMs);
  } else {
    wordEl.classList.remove("wave-blur");
    if (sabEl) sabEl.classList.add("hidden");
  }
}

function applyStroopActiveUi(g) {
  const titleEl = document.getElementById("mob-stroop-title");
  const sabEl = document.getElementById("mob-stroop-sab");
  if (titleEl) {
    titleEl.textContent = "Couleur de l'ENCRE (" + ((g.index || 0) + 1) + "/5)";
  }
  if (!sabEl) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const waveUntil = Number(g.waveUntil || 0);
  const waveKey = Number(g.waveAt || waveUntil);
  const blurred = waveUntil > 0 && nowServer < waveUntil && waveKey > stroopActiveClearedWaveAt;

  if (stroopActiveTimer) { clearTimeout(stroopActiveTimer); stroopActiveTimer = null; }
  if (blurred) {
    sabEl.classList.remove("hidden");
    const waitMs = Math.min(STROOP_WAVE_DURATION_MS + 100, Math.max(0, waveUntil - nowServer) + 30);
    stroopActiveTimer = setTimeout(() => {
      stroopActiveTimer = null;
      stroopActiveClearedWaveAt = Math.max(stroopActiveClearedWaveAt, waveKey);
      applyStroopActiveUi(lastStroopMobGame || {});
    }, waitMs);
  } else {
    sabEl.classList.add("hidden");
  }
}

function applyStroopSpecUi(g, sabName) {
  const sabEl = document.getElementById("mob-stroop-spec-sab");
  if (!sabEl) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const waveUntil = Number(g.waveUntil || 0);
  const waveKey = Number(g.waveAt || waveUntil);
  const blurred = waveUntil > 0 && nowServer < waveUntil && waveKey > stroopSpecClearedWaveAt;

  if (stroopSpecTimer) { clearTimeout(stroopSpecTimer); stroopSpecTimer = null; }
  if (blurred) {
    sabEl.textContent = "🌊 " + (g.waveBy || sabName) + " brouille l'écran !";
    sabEl.classList.remove("hidden");
    const waitMs = Math.min(STROOP_WAVE_DURATION_MS + 100, Math.max(0, waveUntil - nowServer) + 30);
    stroopSpecTimer = setTimeout(() => {
      stroopSpecTimer = null;
      stroopSpecClearedWaveAt = Math.max(stroopSpecClearedWaveAt, waveKey);
      applyStroopSpecUi(lastStroopMobGame || {}, sabName);
    }, waitMs);
  } else {
    sabEl.classList.add("hidden");
  }
}

function updateStroopSabUi(g) {
  const btn = document.getElementById("btn-stroop-wave");
  const statusEl = document.getElementById("mob-stroop-sab-status");
  if (!btn) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const waveUntil = Math.max(Number(g.waveUntil || 0), stroopLocalWaveUntil);
  const cdUntil = Math.max(Number(g.waveCooldownUntil || 0), stroopLocalCooldownUntil);

  if (stroopWavePending) {
    btn.disabled = true;
    btn.textContent = "⏳ Envoi…";
    if (statusEl) statusEl.textContent = "Activation du brouillage…";
    return;
  }

  if (nowServer < waveUntil) {
    const rem = Math.max(1, Math.ceil((waveUntil - nowServer) / 1000));
    btn.disabled = true;
    btn.textContent = "🌊 Brouillage actif (" + rem + " s)";
    if (statusEl) statusEl.textContent = "Brouillage en cours sur la TV !";
    ensureStroopCooldownLoop();
  } else if (nowServer < cdUntil) {
    const rem = Math.max(1, Math.ceil((cdUntil - nowServer) / 1000));
    btn.disabled = true;
    btn.textContent = "⏳ Recharge (" + rem + " s)";
    if (statusEl) statusEl.textContent = "Un brouillage à la fois — attends la recharge…";
    ensureStroopCooldownLoop();
  } else {
    btn.disabled = false;
    btn.textContent = "🌊 BROUILLER (2 s)";
    if (statusEl) statusEl.textContent = "Prêt ! Brouille la TV pendant 2 s (recharge 4 s).";
    if (stroopCooldownInterval) {
      clearInterval(stroopCooldownInterval);
      stroopCooldownInterval = null;
    }
  }
}

function ensureStroopCooldownLoop() {
  if (stroopCooldownInterval) return;
  stroopCooldownInterval = setInterval(() => {
    if (!document.getElementById("btn-stroop-wave")) {
      clearInterval(stroopCooldownInterval);
      stroopCooldownInterval = null;
      return;
    }
    updateStroopSabUi(lastStroopMobGame || {});
  }, 150);
}

// --- Helpers #8 Calcul Express (pavé Fisher-Yates déterministe + cooldown 4 s) ---
function getCalcDigits(seed) {
  const s = Number(seed || 1);
  if (s <= 1) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
  const arr = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  let state = (Math.floor(s) % 2147483647) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 48271) % 2147483647;
    const j = state % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function applyCalcTvState(g, audio) {
  const headerEl = document.getElementById("tv-calc-header");
  const exprEl = document.getElementById("tv-calc-expr");
  const sabEl = document.getElementById("tv-calc-sab");
  if (!exprEl) return;

  ensureServerTimeOffset();
  const idx = g.index || 0;
  const op = g.ops ? g.ops[idx] : null;
  if (headerEl) {
    headerEl.textContent = "#8 · CALCUL EXPRESS (" + (idx + 1) + "/5)";
  }
  exprEl.textContent = (op ? op.expr : "") + " = ?";

  const nowServer = Date.now() + serverTimeOffset;
  const lastShuffleAt = Number(g.lastShuffleAt || 0);
  const bannerUntil = lastShuffleAt > 0 ? lastShuffleAt + CALC_BANNER_MS : 0;
  const showBanner = lastShuffleAt > 0 && nowServer < bannerUntil && lastShuffleAt > calcClearedShuffleAt;

  if (lastShuffleAt > calcLastShuffleAt) {
    calcLastShuffleAt = lastShuffleAt;
    if (showBanner && audio && audio.playSfx && Math.abs(nowServer - lastShuffleAt) < 10000) {
      audio.playSfx("flash");
    }
  }

  if (calcBannerTimer) { clearTimeout(calcBannerTimer); calcBannerTimer = null; }
  if (showBanner && sabEl) {
    sabEl.textContent = "🔀 PAVÉ MÉLANGÉ PAR " + (g.shuffleBy || "le Saboteur") + " !";
    sabEl.classList.remove("hidden");
    const waitMs = Math.min(CALC_BANNER_MS + 100, Math.max(0, bannerUntil - nowServer) + 30);
    calcBannerTimer = setTimeout(() => {
      calcBannerTimer = null;
      calcClearedShuffleAt = Math.max(calcClearedShuffleAt, lastShuffleAt);
      applyCalcTvState(lastCalcTvGame || {}, null);
    }, waitMs);
  } else if (sabEl) {
    sabEl.classList.add("hidden");
  }
}

function applyCalcActiveUi(g, audio) {
  const exprEl = document.getElementById("mob-calc-expr");
  const headerEl = document.getElementById("mob-calc-header");
  const sabEl = document.getElementById("mob-calc-sab");
  const idx = g.index || 0;
  const op = g.ops ? g.ops[idx] : null;
  if (headerEl) {
    headerEl.textContent = "Calcul " + (idx + 1) + "/5";
  }
  if (exprEl) {
    exprEl.textContent = op ? op.expr : "";
  }
  if (!sabEl) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const lastShuffleAt = Number(g.lastShuffleAt || 0);
  const bannerUntil = lastShuffleAt > 0 ? lastShuffleAt + CALC_BANNER_MS : 0;
  const showBanner = lastShuffleAt > 0 && nowServer < bannerUntil && lastShuffleAt > calcActiveClearedAt;

  if (lastShuffleAt > calcLastShuffleAt) {
    calcLastShuffleAt = lastShuffleAt;
    if (showBanner && audio && audio.playSfx && Math.abs(nowServer - lastShuffleAt) < 10000) {
      audio.playSfx("flash");
    }
  }

  if (calcActiveBadgeTimer) { clearTimeout(calcActiveBadgeTimer); calcActiveBadgeTimer = null; }
  if (showBanner) {
    sabEl.textContent = "🔀 Pavé mélangé par " + (g.shuffleBy || "le Saboteur") + " !";
    sabEl.classList.remove("hidden");
    const waitMs = Math.min(CALC_BANNER_MS + 100, Math.max(0, bannerUntil - nowServer) + 30);
    calcActiveBadgeTimer = setTimeout(() => {
      calcActiveBadgeTimer = null;
      calcActiveClearedAt = Math.max(calcActiveClearedAt, lastShuffleAt);
      applyCalcActiveUi(lastCalcMobGame || {}, null);
    }, waitMs);
  } else {
    sabEl.classList.add("hidden");
  }
}

function applyCalcSpecUi(g, sabName) {
  const sabEl = document.getElementById("mob-calc-spec-sab");
  if (!sabEl) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const lastShuffleAt = Number(g.lastShuffleAt || 0);
  const bannerUntil = lastShuffleAt > 0 ? lastShuffleAt + CALC_BANNER_MS : 0;
  const showBanner = lastShuffleAt > 0 && nowServer < bannerUntil && lastShuffleAt > calcSpecClearedAt;

  if (calcSpecBadgeTimer) { clearTimeout(calcSpecBadgeTimer); calcSpecBadgeTimer = null; }
  if (showBanner) {
    sabEl.textContent = "🔀 " + (g.shuffleBy || sabName) + " a mélangé le pavé !";
    sabEl.classList.remove("hidden");
    const waitMs = Math.min(CALC_BANNER_MS + 100, Math.max(0, bannerUntil - nowServer) + 30);
    calcSpecBadgeTimer = setTimeout(() => {
      calcSpecBadgeTimer = null;
      calcSpecClearedAt = Math.max(calcSpecClearedAt, lastShuffleAt);
      applyCalcSpecUi(lastCalcMobGame || {}, sabName);
    }, waitMs);
  } else {
    sabEl.classList.add("hidden");
  }
}

function renderCalcKeypad(gridEl, g, state, callFn, audio) {
  if (!gridEl) return;
  const digits = getCalcDigits(g.shuffleSeed || 1);
  gridEl.innerHTML =
    digits.map(d => '<button class="btn btn-ghost calc-key" data-d="' + d + '" style="font-size:1.4rem;" type="button">' + d + '</button>').join("") +
    '<button id="calc-clr" class="btn btn-danger" type="button">⌫</button>' +
    '<button id="calc-ok" class="btn btn-success" type="button" ' + (calcInput.length === 0 ? "disabled" : "") + '>OK</button>';

  const dispEl = document.getElementById("calc-disp");
  const okBtn = document.getElementById("calc-ok");

  gridEl.querySelectorAll(".calc-key").forEach(b => b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (calcInput.length < 3) calcInput += b.dataset.d;
    if (dispEl) dispEl.textContent = calcInput || "_";
    if (okBtn) okBtn.disabled = calcInput.length === 0;
  }));

  const clrBtn = document.getElementById("calc-clr");
  if (clrBtn) {
    clrBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      calcInput = "";
      if (dispEl) dispEl.textContent = "_";
      if (okBtn) okBtn.disabled = true;
    });
  }

  if (okBtn) {
    okBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (!calcInput) return;
      const val = calcInput;
      calcInput = "";
      if (dispEl) dispEl.textContent = "_";
      okBtn.disabled = true;
      if (audio && audio.playSfx) audio.playSfx("click");
      callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { value: Number(val) } }).catch(() => {});
    });
  }
}

function updateCalcSabUi(g) {
  const btn = document.getElementById("btn-calc-shuffle");
  const statusEl = document.getElementById("mob-calc-sab-status");
  if (!btn) return;

  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  const cdUntil = Math.max(Number(g.shuffleCooldownUntil || 0), calcLocalCooldownUntil);

  if (calcShufflePending) {
    btn.disabled = true;
    btn.textContent = "⏳ Envoi…";
    if (statusEl) statusEl.textContent = "Mélange du pavé en cours…";
    return;
  }

  if (nowServer < cdUntil) {
    const rem = Math.max(1, Math.ceil((cdUntil - nowServer) / 1000));
    btn.disabled = true;
    btn.textContent = "⏳ Recharge (" + rem + " s)";
    if (statusEl) statusEl.textContent = "Attends la fin du cooldown avant de remélanger…";
    ensureCalcCooldownLoop();
  } else {
    btn.disabled = false;
    btn.textContent = "🔀 MÉLANGER";
    if (statusEl) statusEl.textContent = "Prêt ! Mélange son pavé (recharge " + Math.round(CALC_SHUFFLE_COOLDOWN_MS / 1000) + " s).";
    if (calcCooldownInterval) {
      clearInterval(calcCooldownInterval);
      calcCooldownInterval = null;
    }
  }
}

function ensureCalcCooldownLoop() {
  if (calcCooldownInterval) return;
  calcCooldownInterval = setInterval(() => {
    if (!document.getElementById("btn-calc-shuffle")) {
      clearInterval(calcCooldownInterval);
      calcCooldownInterval = null;
      return;
    }
    updateCalcSabUi(lastCalcMobGame || {});
  }, 150);
}

// --- Helpers #9 Le Funambule (assets recadrés + miroir TV + vent animé) ---
function getFunAssets(pawnColor) {
  if (!funImages.bar) {
    const img = new Image();
    img.src = "assets/minigames/funambule-bar.png";
    funImages.bar = { img, crop: null, checked: false };
  }
  if (!funImages.wind) {
    const img = new Image();
    img.src = "assets/minigames/funambule-wind.png";
    funImages.wind = { img, crop: null, checked: false };
  }
  const key = "pawn_" + pawnColor;
  if (!funImages[key]) {
    const img = new Image();
    img.src = "./Party%20game%20assets/Pion-" + pawnColor + ".png";
    funImages[key] = { img, crop: null, checked: false };
  }

  const bar = funImages.bar;
  const wind = funImages.wind;
  const pawn = funImages[key];
  ensureTrimmedCrop(bar);
  ensureTrimmedCrop(wind);
  ensureTrimmedCrop(pawn);
  return { bar, wind, pawn };
}

function triggerFunGustFx(boxId, bannerId, gust, audio, applyToPhysics) {
  if (!gust || !gust.at) return;
  if (gust.at <= funLastGustAt) return;
  ensureServerTimeOffset();
  const nowServer = Date.now() + serverTimeOffset;
  if (Math.abs(nowServer - gust.at) > 4000) return;
  funLastGustAt = gust.at;

  const dir = Number(gust.dir) >= 0 ? 1 : -1;
  const byName = gust.by || "un pote";
  funWindFx = { dir, startAt: performance.now(), by: byName };

  if (applyToPhysics && funCurrent && funCurrent.status === "PLAYING" && !funCurrent.ended) {
    funCurrent.gustPending += dir * FUN_GUST_DEG;
    funCurrent.needsSync = true;
  }

  if (audio && audio.playSfx) audio.playSfx("flash");

  const box = document.getElementById(boxId);
  const banner = document.getElementById(bannerId);
  if (!box || !banner) return;

  banner.textContent = "💨 RAFALE " + (dir > 0 ? "DROITE" : "GAUCHE") + " DE " + byName + " !";
  banner.classList.remove("hidden");
  box.classList.add("fun-sabotage-active");

  if (funSabTimeout) clearTimeout(funSabTimeout);
  funSabTimeout = setTimeout(() => {
    box.classList.remove("fun-sabotage-active");
    banner.classList.add("hidden");
  }, FUN_WIND_MS);
}

function updateFunSabButtons() {
  const statusEl = document.getElementById("mob-fun-sab-status");
  const gustsEl = document.getElementById("mob-fun-gusts");
  const btns = document.querySelectorAll(".gust-btn");
  const left = funLastGustsLeft != null ? funLastGustsLeft : 4;

  if (gustsEl) gustsEl.textContent = String(left);

  let msg = "En attente du départ…";
  if (funLastLiveStatus === "COUNTDOWN") {
    msg = "Départ imminent…";
  } else if (funLastLiveStatus === "WIN") {
    msg = "🎉 Équilibre réussi !";
  } else if (funLastLiveStatus === "FALL") {
    msg = "💥 Chute dans le vide !";
  } else if (funLastLiveStatus === "PLAYING") {
    msg = left > 0 ? "Envoie des rafales pour le faire tomber !" : "Plus de rafales disponibles !";
  }
  if (statusEl) statusEl.textContent = msg;

  const canGust = funLastLiveStatus === "PLAYING" && left > 0 && Date.now() >= funGustCooldownUntil;
  btns.forEach((b) => { b.disabled = !canGust; });
}

function drawFunambuleFrame(ctx, view, pawnColor, timeNow) {
  const W = FUN_W;
  const H = FUN_H;
  const { bar, wind, pawn } = getFunAssets(pawnColor);
  const angle = Math.max(-36, Math.min(36, Number(view.angle || 0)));
  const absAngle = Math.abs(angle);
  const rad = angle * Math.PI / 180;
  const cx = W * 0.5;
  const cy = H * 0.62;

  ctx.clearRect(0, 0, W, H);

  // Léger voile sombre pour faire ressortir la barre, le pion et la jauge sur bg-funambule-tv.webp
  const veil = ctx.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0, "rgba(10, 16, 36, 0.42)");
  veil.addColorStop(1, "rgba(12, 20, 42, 0.68)");
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, W, H);

  // Fil tendu horizontal
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, cy + 2);
  ctx.lineTo(W, cy + 2);
  ctx.stroke();

  // Repères rouges pointillés aux angles limites (±30°)
  const guideLen = FUN_BAR_W * W * 0.54;
  ctx.strokeStyle = absAngle >= 22 ? "rgba(255, 77, 109, 0.85)" : "rgba(255, 77, 109, 0.35)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  for (const sign of [-1, 1]) {
    const gr = sign * FUN_MAX_ANGLE * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(gr) * guideLen, cy - Math.sin(gr) * guideLen);
    ctx.lineTo(cx + Math.cos(gr) * guideLen, cy + Math.sin(gr) * guideLen);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Dimensions barre (recadrée, proportions conservées)
  const hasBar = bar.crop && bar.img.complete && bar.img.naturalWidth > 0;
  let barW = FUN_BAR_W * W;
  let barH = 18;
  if (hasBar) {
    barH = barW * (bar.crop.sh / bar.crop.sw);
    const maxBarH = FUN_BAR_MAX_H * H;
    if (barH > maxBarH) {
      barH = maxBarH;
      barW = barH * (bar.crop.sw / bar.crop.sh);
    }
  }

  // Dimensions pion (recadré, proportions conservées)
  const hasPawn = pawn.crop && pawn.img.complete && pawn.img.naturalWidth > 0;
  const maxPawnH = FUN_PAWN_MAX_H * H;
  const maxPawnW = FUN_PAWN_MAX_W * W;
  let pawnH = maxPawnH;
  let pawnW = 44;
  if (hasPawn) {
    const ratio = pawn.crop.sw / pawn.crop.sh;
    pawnW = pawnH * ratio;
    if (pawnW > maxPawnW) {
      pawnW = maxPawnW;
      pawnH = pawnW / ratio;
    }
  }

  // Balancier + pion en rotation autour du point d'équilibre
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);

  if (hasBar) {
    ctx.drawImage(
      bar.img,
      bar.crop.sx, bar.crop.sy, bar.crop.sw, bar.crop.sh,
      -barW / 2, -barH / 2, barW, barH
    );
  } else {
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -barH / 2, barW, barH, 8);
    ctx.fill();
    ctx.stroke();
  }

  // Pion perché sur la barre
  const pawnTop = -barH * 0.28 - pawnH + FUN_PAWN_Y_OFFSET;
  if (hasPawn) {
    ctx.drawImage(
      pawn.img,
      pawn.crop.sx, pawn.crop.sy, pawn.crop.sw, pawn.crop.sh,
      -pawnW / 2, pawnTop, pawnW, pawnH
    );
  } else {
    ctx.fillStyle = "#ff9f1c";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, pawnTop + pawnH * 0.5, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Point pivot central
  ctx.fillStyle = "#38bdf8";
  ctx.strokeStyle = "#082f49";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Animation de rafale de vent (funambule-wind.png)
  if (funWindFx) {
    const elapsed = timeNow - funWindFx.startAt;
    if (elapsed >= FUN_WIND_MS) {
      funWindFx = null;
    } else {
      const p = Math.max(0, Math.min(1, elapsed / FUN_WIND_MS));
      const alpha = Math.sin(p * Math.PI);
      const dir = funWindFx.dir;
      const startX = dir > 0 ? -0.18 * W : 1.18 * W;
      const endX = dir > 0 ? 1.18 * W : -0.18 * W;
      const wx = startX + (endX - startX) * p;
      const wy = H * 0.44 + Math.sin(p * Math.PI * 3) * 10;
      const hasWind = wind.crop && wind.img.complete && wind.img.naturalWidth > 0;

      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.05);
      if (hasWind) {
        const wDrawW = FUN_WIND_MAX_W * W;
        const wDrawH = wDrawW * (wind.crop.sh / wind.crop.sw);
        for (let k = 0; k < 2; k++) {
          const offsetX = -dir * k * 56;
          const offsetY = k === 0 ? -10 : 22;
          const scale = k === 0 ? 1 : 0.72;
          ctx.save();
          ctx.translate(wx + offsetX, wy + offsetY);
          ctx.scale(dir * scale, scale);
          ctx.drawImage(
            wind.img,
            wind.crop.sx, wind.crop.sy, wind.crop.sw, wind.crop.sh,
            -wDrawW / 2, -wDrawH / 2, wDrawW, wDrawH
          );
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(wx - dir * 45, wy + k * 20);
          ctx.lineTo(wx + dir * 25, wy + k * 20);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Jauge horizontale d'équilibre en bas (-30° à +30°)
  const gaugeW = W * 0.66;
  const gaugeH = 12;
  const gx = (W - gaugeW) / 2;
  const gy = H - 38;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.beginPath();
  ctx.roundRect(gx - 3, gy - 3, gaugeW + 6, gaugeH + 6, 999);
  ctx.fill();

  const gGrad = ctx.createLinearGradient(gx, 0, gx + gaugeW, 0);
  gGrad.addColorStop(0.0, "#ff4d6d");
  gGrad.addColorStop(0.22, "#fb923c");
  gGrad.addColorStop(0.5, "#22c55e");
  gGrad.addColorStop(0.78, "#fb923c");
  gGrad.addColorStop(1.0, "#ff4d6d");
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.roundRect(gx, gy, gaugeW, gaugeH, 999);
  ctx.fill();

  // Trait central 0°
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(cx - 1.5, gy - 3, 3, gaugeH + 6);

  // Curseur d'angle actuel
  const norm = Math.max(-1, Math.min(1, angle / FUN_MAX_ANGLE));
  const markerX = cx + norm * (gaugeW / 2);
  ctx.fillStyle = absAngle >= 22 ? "#ff4d6d" : (absAngle >= 14 ? "#facc15" : "#fff");
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(markerX, gy + gaugeH / 2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Étiquettes -30° / angle / +30°
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.textAlign = "left";
  ctx.fillText("-" + FUN_MAX_ANGLE + "°", gx, gy + gaugeH + 16);
  ctx.textAlign = "right";
  ctx.fillText("+" + FUN_MAX_ANGLE + "°", gx + gaugeW, gy + gaugeH + 16);
  ctx.textAlign = "center";
  ctx.fillStyle = absAngle >= 22 ? "#fda4af" : (absAngle >= 14 ? "#fde047" : "#86efac");
  ctx.fillText((angle >= 0 ? "+" : "") + angle.toFixed(1) + "°", cx, gy + gaugeH + 16);
  ctx.restore();
}

// ==========================================
// RENDU TV (HÔTE)
// ==========================================
export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  if (cr.roundId !== tvRoundId) {
    stopLoops();
    tvRoundId = cr.roundId;
    flappyLastSabAt = 0;
    reflexLastFakeAt = 0;
    reflexFakeUntil = 0;
    reflexGoPlayed = false;
    reflexAutoGoSent = false;
    reflexLocalStartMs = 0;
    lastReflexTvGame = null;
    memRevealFinishSent = false;
    memRevealSoundPlayed = false;
    stroopLastWaveAt = 0;
    stroopClearedWaveAt = 0;
    lastStroopTvGame = null;
    calcLastShuffleAt = 0;
    calcClearedShuffleAt = 0;
    lastCalcTvGame = null;
    funLastGustAt = 0;
    funWindFx = null;
    funTvSnap = null;
  }

  // #3 FLAPPY CLIMB — Miroir en direct 60 fps depuis /live/{roundId}
  if (cr.gameId === 3) {
    if (document.getElementById("tv-flappy-canvas")) {
      triggerFlappySabotage("tv-flappy-box", "tv-flappy-sab", g.lastSabotage);
      return;
    }

    const activeName = active && active.pseudo ? active.pseudo : "Joueur";
    const pawnColor = active && active.color ? active.color : "red";

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-flappy-tv.webp\');">' +
        '<div class="arena-panel" style="padding:18px 22px;width:min(680px,94vw);">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:12px;">' +
            '<div style="text-align:left;">' +
              '<div style="color:var(--accent-2);font-weight:700;font-size:0.9rem;">#3 · FLAPPY CLIMB</div>' +
              '<div style="font-family:var(--font-title);font-size:1.35rem;">' + activeName + ' — Objectif : ' + FLAPPY_TARGET + ' obstacles</div>' +
            '</div>' +
            '<div id="tv-flappy-score" class="timer-pill" style="margin:0;font-size:2rem;">0 / ' + FLAPPY_TARGET + '</div>' +
          '</div>' +
          '<div id="tv-flappy-box" class="flappy-stage-box flappy-stage-box-tv">' +
            '<canvas id="tv-flappy-canvas" class="flappy-canvas-tv" width="' + FLAPPY_W + '" height="' + FLAPPY_H + '"></canvas>' +
            '<div id="tv-flappy-sab" class="flappy-sab-banner hidden"></div>' +
            '<div id="tv-flappy-overlay" class="flappy-overlay">' +
              '<div style="font-family:var(--font-title);font-size:1.4rem;color:var(--accent);">⏳ En attente de ' + activeName + '</div>' +
              '<p style="color:var(--text-muted);font-size:1rem;">Le joueur doit appuyer sur « PRÊT ! » sur son téléphone.</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const canvas = document.getElementById("tv-flappy-canvas");
    const ctx = canvas.getContext("2d");
    const overlay = document.getElementById("tv-flappy-overlay");
    const scoreEl = document.getElementById("tv-flappy-score");

    flappyTvSnap = { status: "WAITING", countdown: 0, y: 0.45, vy: 0, passed: 0, pipes: [] };
    flappyTvSnapAt = performance.now();

    flappyLiveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);
    onValue(flappyLiveRef, (snap) => {
      if (!snap.exists()) return;
      flappyTvSnap = snap.val();
      flappyTvSnapAt = performance.now();

      if (scoreEl) scoreEl.textContent = (flappyTvSnap.passed || 0) + " / " + FLAPPY_TARGET;

      if (overlay) {
        if (flappyTvSnap.status === "WAITING") {
          overlay.classList.remove("hidden");
          overlay.innerHTML =
            '<div style="font-family:var(--font-title);font-size:1.4rem;color:var(--accent);">⏳ En attente de ' + activeName + '</div>' +
            '<p style="color:var(--text-muted);font-size:1rem;">Le joueur doit appuyer sur « PRÊT ! » sur son téléphone.</p>';
        } else if (flappyTvSnap.status === "COUNTDOWN") {
          overlay.classList.remove("hidden");
          const c = flappyTvSnap.countdown > 0 ? String(flappyTvSnap.countdown) : "GO !";
          overlay.innerHTML = '<div class="flappy-countdown">' + c + '</div>';
        } else if (flappyTvSnap.status === "WIN") {
          overlay.classList.remove("hidden");
          overlay.innerHTML = '<div class="flappy-countdown" style="color:var(--success);font-size:3rem;">🎉 ' + FLAPPY_TARGET + '/' + FLAPPY_TARGET + ' !</div>';
        } else if (flappyTvSnap.status === "CRASH") {
          overlay.classList.remove("hidden");
          overlay.innerHTML = '<div class="flappy-countdown" style="color:var(--danger);font-size:3rem;">💥 CRASH !</div>';
        } else {
          overlay.classList.add("hidden");
        }
      }
    });

    const tickTv = (now) => {
      if (!document.getElementById("tv-flappy-canvas")) return;
      const snap = flappyTvSnap || { status: "WAITING", y: 0.45, vy: 0, pipes: [] };
      const view = {
        y: snap.y != null ? snap.y : 0.45,
        vy: snap.vy || 0,
        pipes: (snap.pipes || []).map(p => ({ x: p.x, topH: p.topH, gap: p.gap }))
      };

      if (snap.status === "WAITING" || snap.status === "COUNTDOWN") {
        view.y = 0.45 + Math.sin(now * 0.005) * 0.025;
        view.vy = 0;
      } else if (snap.status === "PLAYING") {
        const dt = Math.min(0.10, Math.max(0, (now - flappyTvSnapAt) / 1000));
        view.y = Math.max(0, Math.min(1, view.y + view.vy * dt + 0.5 * FLAPPY_GRAVITY * dt * dt));
        view.vy = view.vy + FLAPPY_GRAVITY * dt;
        view.pipes = view.pipes.map(p => ({ x: p.x - FLAPPY_PIPE_SPEED * dt, topH: p.topH, gap: p.gap }));
      }

      drawFlappyFrame(ctx, view, pawnColor, now);
      loopId = requestAnimationFrame(tickTv);
    };
    loopId = requestAnimationFrame(tickTv);
    triggerFlappySabotage("tv-flappy-box", "tv-flappy-sab", g.lastSabotage);
    return;
  }

  // #4 RÉFLEXE ÉCLAIR
  if (cr.gameId === 4) {
    lastReflexTvGame = g;
    if (document.getElementById("tv-reflex-panel")) {
      applyReflexTvState(g, audio);
      scheduleReflexAutoGo(g, state.roomId, callFn, () => lastReflexTvGame, 300);
      return;
    }

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
        '<div id="tv-reflex-panel" class="arena-panel reflex-panel-idle">' +
          '<div style="color:var(--accent-2);font-weight:700;">#4 · RÉFLEXE ÉCLAIR</div>' +
          '<h2 style="font-family:var(--font-title);margin:8px 0;">' + (active ? active.pseudo : "") + ' : appuie UNIQUEMENT AU VERT !</h2>' +
          '<img id="tv-reflex-img" src="assets/minigames/reflex-idle.png" style="width:220px;margin:14px auto;display:block;" />' +
          '<p id="tv-reflex-status" style="color:var(--text-muted);font-weight:700;">Le Piégeur peut déclencher le VERT à tout moment…</p>' +
        '</div>' +
      '</div>';

    applyReflexTvState(g, audio);
    scheduleReflexAutoGo(g, state.roomId, callFn, () => lastReflexTvGame, 300);
    return;
  }

  // #5 MÉMOIRE 9 CARTES
  if (cr.gameId === 5) {
    ensureServerTimeOffset();
    const activeName = active && active.pseudo ? active.pseudo : "Joueur";
    const isReveal = g.step === "REVEAL" || g.step === "FINISHING";

    if (isReveal) {
      if (memTimer) { clearTimeout(memTimer); memTimer = null; }
      if (document.getElementById("tv-mem-reveal")) return;

      clearMemoryTimers();
      if (!memRevealSoundPlayed && audio && audio.playSfx) {
        memRevealSoundPlayed = true;
        audio.playSfx(g.revealSuccess ? "win" : "fail");
      }

      const nowServer = Date.now() + serverTimeOffset;
      const deadline = Number(g.revealDeadline) || (nowServer + MEM_REVEAL_MS);
      const waitMs = Math.max(1500, Math.min(8000, deadline - nowServer));
      const endPerf = performance.now() + waitMs;
      const nextLabel = state.pub.testMode ? "🏠 Lobby" : "Continuer ➔";

      container.innerHTML =
        '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
          '<div id="tv-mem-reveal" class="arena-panel" style="padding:14px 20px;width:min(560px,94vw);">' +
            '<div style="color:var(--accent-2);font-weight:700;font-size:0.9rem;">#5 · MÉMOIRE 9 CARTES — RÉVÉLATION</div>' +
            buildMemoryRevealHtml(g, activeName, false) +
            '<div class="mem-reveal-footer">' +
              '<span id="tv-mem-reveal-timer" class="timer-pill" style="margin:0;font-size:1.1rem;padding:6px 14px;">' + Math.ceil(waitMs / 1000) + ' s</span>' +
              '<button id="btn-mem-next" class="btn btn-cyan" type="button">' + nextLabel + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      const finishReveal = () => {
        if (memRevealFinishSent) return;
        memRevealFinishSent = true;
        clearMemoryTimers();
        const timerEl = document.getElementById("tv-mem-reveal-timer");
        const nextBtnEl = document.getElementById("btn-mem-next");
        if (timerEl) timerEl.textContent = "⏳";
        if (nextBtnEl) nextBtnEl.disabled = true;

        callFn("submitAction", { roomId: state.roomId, type: "FINISH_REVEAL" })
          .then((res) => {
            if (!res || res.phase !== "ROUND_RESULT") {
              setTimeout(() => {
                if (!document.getElementById("tv-mem-reveal")) return;
                memRevealFinishSent = false;
                const b = document.getElementById("btn-mem-next");
                if (b) b.disabled = false;
              }, 600);
            }
          })
          .catch(() => {
            memRevealFinishSent = false;
            const b = document.getElementById("btn-mem-next");
            if (b) b.disabled = false;
          });
      };

      const nextBtn = document.getElementById("btn-mem-next");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          nextBtn.disabled = true;
          finishReveal();
        });
      }

      if (g.step === "REVEAL") {
        memRevealTimer = setTimeout(() => {
          memRevealTimer = null;
          if (!document.getElementById("tv-mem-reveal")) return;
          finishReveal();
        }, waitMs);

        memCountdownInterval = setInterval(() => {
          const el = document.getElementById("tv-mem-reveal-timer");
          if (!el) {
            clearInterval(memCountdownInterval);
            memCountdownInterval = null;
            return;
          }
          const remSec = Math.max(0, Math.ceil((endPerf - performance.now()) / 1000));
          el.textContent = remSec + " s";
        }, 200);
      }
      return;
    }

    const showCards = g.step === "MEMORIZE" && Array.isArray(g.cards);
    if (showCards) {
      if (document.getElementById("tv-mem-memorize")) return;
      clearMemoryTimers();

      const endPerf = performance.now() + MEM_MEMORIZE_MS;
      const gridHtml = Array.from({ length: 9 }, (_, i) => {
        return '<div class="mem-card"><img src="assets/minigames/card-0' + g.cards[i] + '.png" /></div>';
      }).join("");

      container.innerHTML =
        '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
          '<div id="tv-mem-memorize" class="arena-panel">' +
            '<div style="display:flex;justify-content:center;align-items:center;gap:12px;">' +
              '<span style="color:var(--accent-2);font-weight:700;">#5 · MÉMOIRE 9 CARTES</span>' +
              '<span id="tv-mem-timer" class="timer-pill" style="margin:0;font-size:1.15rem;padding:4px 12px;">12 s</span>' +
            '</div>' +
            '<h2 style="font-family:var(--font-title);margin:6px 0;">🧠 ' + activeName + ', mémorise la grille !</h2>' +
            '<div class="grid-3x3">' + gridHtml + '</div>' +
          '</div>' +
        '</div>';

      memTimer = setTimeout(() => {
        memTimer = null;
        if (!document.getElementById("tv-mem-memorize")) return;
        callFn("submitAction", { roomId: state.roomId, type: "HIDE_CARDS" }).catch(() => {});
      }, MEM_MEMORIZE_MS);

      memCountdownInterval = setInterval(() => {
        const el = document.getElementById("tv-mem-timer");
        if (!el) {
          clearInterval(memCountdownInterval);
          memCountdownInterval = null;
          return;
        }
        const remSec = Math.max(0, Math.ceil((endPerf - performance.now()) / 1000));
        el.textContent = remSec + " s";
      }, 200);
      return;
    }

    clearMemoryTimers();
    const targetsHtml = g.targets
      ? '<div style="display:flex;justify-content:center;gap:16px;margin:10px 0;">' +
          g.targets.map(n => '<img src="assets/minigames/card-0' + n + '.png" style="width:72px;border-radius:10px;border:3px solid var(--accent);" />').join("") +
        '</div>'
      : "";

    const backGridHtml = Array.from({ length: 9 }, () => {
      return '<div class="mem-card"><img src="assets/minigames/card-back.png" /></div>';
    }).join("");

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
        '<div class="arena-panel">' +
          '<div style="color:var(--accent-2);font-weight:700;">#5 · MÉMOIRE 9 CARTES</div>' +
          '<h2 style="font-family:var(--font-title);margin:6px 0;">🎯 Retrouve les 2 cartes cibles sur ton téléphone !</h2>' +
          targetsHtml +
          '<div class="grid-3x3">' + backGridHtml + '</div>' +
        '</div>' +
      '</div>';
    return;
  }

  // #6 CHRONO AVEUGLE
  if (cr.gameId === 6) {
    const isJammed = Date.now() - (g.lastJamAt || 0) < 1200;
    if (isJammed) audio.playSfx("jam");
    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
        '<div class="arena-panel">' +
          '<div style="color:var(--accent-2);font-weight:700;">#6 · LE CHRONO AVEUGLE</div>' +
          '<h2 style="font-family:var(--font-title);margin:8px 0;">' + (active ? active.pseudo : "") + ' : stoppe à 10.00 s !</h2>' +
          '<div id="tv-blind-chrono" class="timer-pill" style="font-size:4.2rem;margin:20px 0;">0.00 s</div>' +
          (isJammed
            ? '<p style="color:var(--danger);font-weight:800;">⚡ BROUILLAGE PAR ' + g.lastJammer + ' : ' + g.fakeTime + ' s !!</p>'
            : '<p style="color:var(--text-muted);">Le chrono disparaît après 3.00 s…</p>') +
        '</div>' +
      '</div>';

    const el = document.getElementById("tv-blind-chrono");
    const startedAt = g.startedAt || Date.now();
    const tick = () => {
      if (!document.getElementById("tv-blind-chrono")) return;
      const elapsed = (Date.now() - startedAt) / 1000;
      if (elapsed >= 15) {
        callFn("advancePhase", { roomId: state.roomId }).catch(() => {});
        return;
      }
      el.textContent = elapsed <= 3.0 ? elapsed.toFixed(2) + " s" : "??.?? s";
      loopId = requestAnimationFrame(tick);
    };
    loopId = requestAnimationFrame(tick);
    return;
  }

  // #7 PIÈGE DES COULEURS (STROOP)
  if (cr.gameId === 7) {
    lastStroopTvGame = g;
    if (document.getElementById("tv-stroop-panel")) {
      applyStroopTvState(g, audio);
      return;
    }

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
        '<div id="tv-stroop-panel" class="arena-panel">' +
          '<div id="tv-stroop-header" style="color:var(--accent-2);font-weight:700;">#7 · PIÈGE DES COULEURS (1/5)</div>' +
          '<p style="margin-top:6px;">' + (active ? active.pseudo : "") + ' : donne la <strong>COULEUR DE L\'ENCRE</strong> !</p>' +
          '<div id="tv-stroop-sab" class="stroop-sab-banner hidden"></div>' +
          '<div id="tv-stroop-word" class="stroop-word"></div>' +
        '</div>' +
      '</div>';

    applyStroopTvState(g, audio);
    return;
  }

  // #8 CALCUL EXPRESS
  if (cr.gameId === 8) {
    lastCalcTvGame = g;
    if (document.getElementById("tv-calc-panel")) {
      applyCalcTvState(g, audio);
      return;
    }

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
        '<div id="tv-calc-panel" class="arena-panel">' +
          '<div id="tv-calc-header" style="color:var(--accent-2);font-weight:700;">#8 · CALCUL EXPRESS (1/5)</div>' +
          '<div id="tv-calc-sab" class="calc-sab-banner hidden"></div>' +
          '<h1 id="tv-calc-expr" style="font-family:var(--font-title);font-size:4rem;margin:20px 0;color:var(--accent);"></h1>' +
          '<p style="color:var(--text-muted);">15 secondes max · 1 erreur = fin de l\'essai !</p>' +
        '</div>' +
      '</div>';

    applyCalcTvState(g, audio);
    return;
  }

  // #9 LE FUNAMBULE — Miroir en direct 60 fps depuis /live/{roundId}
  if (cr.gameId === 9) {
    if (document.getElementById("tv-fun-canvas")) {
      const gustsEl = document.getElementById("tv-fun-gusts");
      if (gustsEl) gustsEl.textContent = "💨 " + (g.gustsLeft != null ? g.gustsLeft : 4);
      triggerFunGustFx("tv-fun-box", "tv-fun-sab", g.lastGust, audio, false);
      return;
    }

    const activeName = active && active.pseudo ? active.pseudo : "Joueur";
    const pawnColor = active && active.color ? active.color : "red";
    const gustsLeft = g.gustsLeft != null ? g.gustsLeft : 4;

    container.innerHTML =
      '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-funambule-tv.webp\');">' +
        '<div class="arena-panel" style="padding:14px 20px;width:min(760px,95vw);">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:12px;flex-wrap:wrap;">' +
            '<div style="text-align:left;">' +
              '<div style="color:var(--accent-2);font-weight:700;font-size:0.9rem;">#9 · LE FUNAMBULE</div>' +
              '<div style="font-family:var(--font-title);font-size:1.3rem;">' + activeName + ' — Tiens ' + FUN_DURATION.toFixed(0) + ' s !</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
              '<div id="tv-fun-gusts" class="timer-pill" style="margin:0;font-size:1.15rem;padding:6px 12px;">💨 ' + gustsLeft + '</div>' +
              '<div id="tv-fun-time" class="timer-pill" style="margin:0;font-size:1.6rem;padding:6px 14px;">' + FUN_DURATION.toFixed(1) + ' s</div>' +
            '</div>' +
          '</div>' +
          '<div id="tv-fun-box" class="fun-stage-box fun-stage-box-tv">' +
            '<canvas id="tv-fun-canvas" class="fun-canvas-tv" width="' + FUN_W + '" height="' + FUN_H + '"></canvas>' +
            '<div id="tv-fun-sab" class="fun-sab-banner hidden"></div>' +
            '<div id="tv-fun-overlay" class="fun-overlay">' +
              '<div style="font-family:var(--font-title);font-size:1.4rem;color:var(--accent);">⏳ En attente de ' + activeName + '</div>' +
              '<p style="color:var(--text-muted);font-size:0.95rem;">Le joueur doit appuyer sur « PRÊT ! » sur son téléphone.</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const canvas = document.getElementById("tv-fun-canvas");
    const ctx = canvas.getContext("2d");
    const overlay = document.getElementById("tv-fun-overlay");
    const timeEl = document.getElementById("tv-fun-time");

    funTvSnap = { status: "WAITING", countdown: 0, angle: 0, timeLeft: FUN_DURATION };
    funTvSnapAt = performance.now();

    funLiveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);
    onValue(funLiveRef, (snap) => {
      if (!snap.exists()) return;
      funTvSnap = snap.val();
      funTvSnapAt = performance.now();

      if (timeEl && funTvSnap.timeLeft != null) {
        timeEl.textContent = Math.max(0, Number(funTvSnap.timeLeft)).toFixed(1) + " s";
      }

      if (overlay) {
        if (funTvSnap.status === "WAITING") {
          overlay.classList.remove("hidden");
          overlay.innerHTML =
            '<div style="font-family:var(--font-title);font-size:1.4rem;color:var(--accent);">⏳ En attente de ' + activeName + '</div>' +
            '<p style="color:var(--text-muted);font-size:0.95rem;">Le joueur doit appuyer sur « PRÊT ! » sur son téléphone.</p>';
        } else if (funTvSnap.status === "COUNTDOWN") {
          overlay.classList.remove("hidden");
          const c = funTvSnap.countdown > 0 ? String(funTvSnap.countdown) : "GO !";
          overlay.innerHTML = '<div class="fun-countdown">' + c + '</div>';
        } else if (funTvSnap.status === "WIN") {
          overlay.classList.remove("hidden");
          overlay.innerHTML = '<div class="fun-countdown" style="color:var(--success);font-size:2.6rem;">🎉 RÉUSSI !</div>';
        } else if (funTvSnap.status === "FALL") {
          overlay.classList.remove("hidden");
          overlay.innerHTML = '<div class="fun-countdown" style="color:var(--danger);font-size:2.6rem;">💥 CHUTE !</div>';
        } else {
          overlay.classList.add("hidden");
        }
      }
    });

    const tickTv = (now) => {
      if (!document.getElementById("tv-fun-canvas")) return;
      const snap = funTvSnap || { status: "WAITING", angle: 0, timeLeft: FUN_DURATION };
      let viewAngle = Number(snap.angle || 0);
      let viewTime = snap.timeLeft != null ? Number(snap.timeLeft) : FUN_DURATION;

      if (snap.status === "WAITING" || snap.status === "COUNTDOWN") {
        viewAngle = Math.sin(now * 0.002) * 2.5;
      } else if (snap.status === "PLAYING") {
        const dt = Math.min(0.10, Math.max(0, (now - funTvSnapAt) / 1000));
        const drift = (viewAngle >= 0 ? 1 : -1) * (6 + Math.abs(viewAngle) * 0.45) * dt;
        viewAngle = Math.max(-34, Math.min(34, viewAngle + drift));
        viewTime = Math.max(0, viewTime - dt);
        if (timeEl) timeEl.textContent = viewTime.toFixed(1) + " s";
      }

      drawFunambuleFrame(ctx, { angle: viewAngle, timeLeft: viewTime }, pawnColor, now);
      loopId = requestAnimationFrame(tickTv);
    };
    loopId = requestAnimationFrame(tickTv);
    triggerFunGustFx("tv-fun-box", "tv-fun-sab", g.lastGust, audio, false);
  }
}

// ==========================================
// RENDU MOBILE (CONTRÔLEUR)
// ==========================================
export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const isActive = state.uid === cr.activeUid;
  const role = (cr.roles || {})[state.uid];
  const activePlayer = state.pub.players[cr.activeUid];

  if (cr.roundId !== activeRoundId) {
    stopLoops();
    activeRoundId = cr.roundId;
    memSelected = [];
    memSubmitPending = false;
    memRevealSoundPlayed = false;
    calcInput = "";
    flappyLastSabAt = 0;
    flappySabCooldownUntil = 0;
    reflexLastFakeAt = 0;
    reflexFakeUntil = 0;
    reflexGoPlayed = false;
    reflexBuzzed = false;
    reflexTrapCooldownUntil = 0;
    reflexAutoGoSent = false;
    reflexTriggerSent = false;
    reflexLocalStartMs = 0;
    lastReflexMobGame = null;
    stroopLastWaveAt = 0;
    stroopClearedWaveAt = 0;
    stroopActiveClearedWaveAt = 0;
    stroopSpecClearedWaveAt = 0;
    stroopLocalWaveUntil = 0;
    stroopLocalCooldownUntil = 0;
    stroopWavePending = false;
    lastStroopMobGame = null;
    calcLastShuffleAt = 0;
    calcClearedShuffleAt = 0;
    calcActiveClearedAt = 0;
    calcSpecClearedAt = 0;
    calcLocalCooldownUntil = 0;
    calcShufflePending = false;
    calcLastRenderedSeed = null;
    calcLastRenderedIndex = null;
    lastCalcMobGame = null;
    funLastGustAt = 0;
    funGustCooldownUntil = 0;
    funLastGustsLeft = null;
    funLastLiveStatus = "WAITING";
    funWindFx = null;
    funCurrent = null;
  }

  // --- #3 FLAPPY CLIMB ---
  if (cr.gameId === 3) {
    if (!isActive) {
      if (document.getElementById("btn-flappy-sab")) return;
      const activeName = activePlayer && activePlayer.pseudo ? activePlayer.pseudo : "le joueur";
      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">😈 Sabotage visuel</h2>' +
          '<p id="flappy-sab-status" style="color:var(--text-muted);margin:8px 0 16px;">En attente que ' + activeName + ' appuie sur PRÊT…</p>' +
          '<button id="btn-flappy-sab" class="btn btn-danger" style="width:100%;" disabled>🧻 Lancer du PQ ! (1 s)</button>' +
          '<p style="color:var(--text-muted);font-size:0.8rem;margin-top:10px;">Effet purement visuel (ne modifie pas la physique).</p>' +
        '</div>';

      const sabBtn = document.getElementById("btn-flappy-sab");
      const sabStatus = document.getElementById("flappy-sab-status");

      flappyLiveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);
      onValue(flappyLiveRef, (snap) => {
        const s = snap.exists() ? snap.val() : null;
        if (!sabBtn || !sabStatus) return;
        if (s && s.status === "PLAYING") {
          sabStatus.textContent = "Déconcentre " + activeName + " ! (" + (s.passed || 0) + "/" + FLAPPY_TARGET + ")";
          if (Date.now() >= flappySabCooldownUntil) sabBtn.disabled = false;
        } else if (s && s.status === "COUNTDOWN") {
          sabStatus.textContent = "Départ imminent…";
          sabBtn.disabled = true;
        } else if (s && (s.status === "WIN" || s.status === "CRASH")) {
          sabStatus.textContent = s.status === "WIN" ? "🎉 Réussi !" : "💥 Crash !";
          sabBtn.disabled = true;
        } else {
          sabStatus.textContent = "En attente que " + activeName + " appuie sur PRÊT…";
          sabBtn.disabled = true;
        }
      });

      sabBtn.addEventListener("click", () => {
        if (Date.now() < flappySabCooldownUntil) return;
        flappySabCooldownUntil = Date.now() + 1500;
        sabBtn.disabled = true;
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "SABOTAGE" }).catch(() => {});
        setTimeout(() => {
          if (document.getElementById("btn-flappy-sab")) sabBtn.disabled = false;
        }, 1500);
      });
      return;
    }

    if (document.getElementById("flappy-canvas")) {
      triggerFlappySabotage("mob-flappy-box", "mob-flappy-sab", g.lastSabotage);
      return;
    }

    const pawnColor = activePlayer && activePlayer.color ? activePlayer.color : "red";

    container.innerHTML =
      '<div class="mobile-shell" style="align-items:center;padding-top:8px;">' +
        '<div style="width:min(100%,340px);display:flex;justify-content:space-between;align-items:center;">' +
          '<strong style="font-family:var(--font-title);">Flappy Climb</strong>' +
          '<strong id="flappy-score" style="color:var(--accent);font-family:var(--font-title);font-size:1.25rem;">0 / ' + FLAPPY_TARGET + '</strong>' +
        '</div>' +
        '<div id="mob-flappy-box" class="flappy-stage-box flappy-stage-box-mob">' +
          '<canvas id="flappy-canvas" class="flappy-canvas-mob" width="' + FLAPPY_W + '" height="' + FLAPPY_H + '"></canvas>' +
          '<div id="mob-flappy-sab" class="flappy-sab-banner hidden"></div>' +
          '<div id="mob-flappy-overlay" class="flappy-overlay">' +
            '<h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.6rem;">Prêt à décoller ?</h2>' +
            '<p style="font-size:0.95rem;color:var(--text);">Franchis <strong>' + FLAPPY_TARGET + ' obstacles</strong>.<br/>Victoire : <strong style="color:var(--success);">+2</strong> · Échec : <strong>0</strong></p>' +
            '<button id="btn-flappy-ready" class="btn btn-success" style="font-size:1.3rem;padding:16px 34px;">🚀 PRÊT !</button>' +
          '</div>' +
        '</div>' +
        '<button id="btn-flappy-tap" class="flappy-tap-btn hidden" type="button">⬆️ TAP !</button>' +
      '</div>';

    const canvas = document.getElementById("flappy-canvas");
    const ctx = canvas.getContext("2d");
    const overlay = document.getElementById("mob-flappy-overlay");
    const readyBtn = document.getElementById("btn-flappy-ready");
    const tapBtn = document.getElementById("btn-flappy-tap");
    const scoreEl = document.getElementById("flappy-score");
    const liveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);

    flappyCurrent = {
      status: "WAITING",
      countdown: 0,
      y: 0.45,
      vy: 0,
      pipes: [],
      passed: 0,
      spawnTimer: 1.0,
      lastSyncAt: 0,
      lastTime: performance.now(),
      ended: false
    };

    const pushLive = (force) => {
      const now = performance.now();
      if (!force && now - flappyCurrent.lastSyncAt < 65) return;
      flappyCurrent.lastSyncAt = now;
      set(liveRef, {
        status: flappyCurrent.status,
        countdown: flappyCurrent.countdown,
        y: Number(flappyCurrent.y.toFixed(4)),
        vy: Number(flappyCurrent.vy.toFixed(4)),
        passed: flappyCurrent.passed,
        pipes: flappyCurrent.pipes.map(p => ({
          x: Number(p.x.toFixed(4)),
          topH: Number(p.topH.toFixed(4)),
          gap: p.gap
        })),
        ts: Date.now()
      }).catch(() => {});
    };

    pushLive(true);

    const doFlap = (e) => {
      if (e) e.preventDefault();
      if (!flappyCurrent || flappyCurrent.status !== "PLAYING" || flappyCurrent.ended) return;
      flappyCurrent.vy = FLAPPY_FLAP_VY;
      audio.playSfx("click");
      pushLive(true);
    };

    canvas.addEventListener("pointerdown", doFlap);
    tapBtn.addEventListener("pointerdown", doFlap);

    const finishGame = (success) => {
      if (!flappyCurrent || flappyCurrent.ended) return;
      flappyCurrent.ended = true;
      flappyCurrent.status = success ? "WIN" : "CRASH";
      tapBtn.classList.add("hidden");
      overlay.classList.remove("hidden");
      overlay.innerHTML = success
        ? '<div class="flappy-countdown" style="color:var(--success);font-size:2.6rem;">🎉 VICTOIRE !</div><p>+2 échelons !</p>'
        : '<div class="flappy-countdown" style="color:var(--danger);font-size:2.6rem;">💥 CRASH !</div><p>0 échelon</p>';
      audio.playSfx(success ? "win" : "fail");
      pushLive(true);
      callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success } });
    };

    readyBtn.addEventListener("click", () => {
      if (!flappyCurrent || flappyCurrent.status !== "WAITING") return;
      audio.unlock();
      audio.playSfx("tick");
      flappyCurrent.status = "COUNTDOWN";
      flappyCurrent.countdown = 3;
      overlay.innerHTML = '<div class="flappy-countdown">3</div>';
      pushLive(true);

      let c = 3;
      flappyCountdownTimer = setInterval(() => {
        if (!document.getElementById("flappy-canvas") || !flappyCurrent) {
          clearInterval(flappyCountdownTimer);
          flappyCountdownTimer = null;
          return;
        }
        c -= 1;
        if (c > 0) {
          flappyCurrent.countdown = c;
          audio.playSfx("tick");
          overlay.innerHTML = '<div class="flappy-countdown">' + c + '</div>';
          pushLive(true);
        } else if (c === 0) {
          flappyCurrent.countdown = 0;
          audio.playSfx("buzz");
          overlay.innerHTML = '<div class="flappy-countdown" style="color:var(--success);">GO !</div>';
          pushLive(true);
          setTimeout(() => {
            if (!flappyCurrent || flappyCurrent.ended) return;
            overlay.classList.add("hidden");
            tapBtn.classList.remove("hidden");
            flappyCurrent.status = "PLAYING";
            flappyCurrent.vy = -0.22;
            flappyCurrent.lastTime = performance.now();
            pushLive(true);
          }, 300);
          clearInterval(flappyCountdownTimer);
          flappyCountdownTimer = null;
        }
      }, 900);
    });

    const step = (now) => {
      if (!document.getElementById("flappy-canvas") || !flappyCurrent) return;
      const dt = Math.min(0.05, Math.max(0, (now - flappyCurrent.lastTime) / 1000));
      flappyCurrent.lastTime = now;

      if (flappyCurrent.status === "WAITING" || flappyCurrent.status === "COUNTDOWN") {
        flappyCurrent.y = 0.45 + Math.sin(now * 0.005) * 0.025;
        flappyCurrent.vy = 0;
        drawFlappyFrame(ctx, flappyCurrent, pawnColor, now);
        loopId = requestAnimationFrame(step);
        return;
      }

      if (flappyCurrent.status === "PLAYING" && !flappyCurrent.ended) {
        flappyCurrent.vy += FLAPPY_GRAVITY * dt;
        flappyCurrent.y += flappyCurrent.vy * dt;
        flappyCurrent.spawnTimer += dt;

        let changed = false;
        if (flappyCurrent.spawnTimer >= FLAPPY_INTERVAL) {
          flappyCurrent.spawnTimer = 0;
          const minTop = 0.14;
          const maxTop = 1 - FLAPPY_PIPE_GAP - 0.14;
          const topH = minTop + Math.random() * (maxTop - minTop);
          flappyCurrent.pipes.push({ x: 1.06, topH, gap: FLAPPY_PIPE_GAP, scored: false });
          changed = true;
        }

        const bird = getBirdMetrics(pawnColor);
        const bx = FLAPPY_BIRD_X * FLAPPY_W;
        const by = flappyCurrent.y * FLAPPY_H;
        const pw = FLAPPY_PIPE_W * FLAPPY_W;

        for (let i = flappyCurrent.pipes.length - 1; i >= 0; i--) {
          const p = flappyCurrent.pipes[i];
          p.x -= FLAPPY_PIPE_SPEED * dt;

          if (!p.scored && p.x + FLAPPY_PIPE_W < FLAPPY_BIRD_X) {
            p.scored = true;
            flappyCurrent.passed += 1;
            changed = true;
            if (scoreEl) scoreEl.textContent = flappyCurrent.passed + " / " + FLAPPY_TARGET;
            if (flappyCurrent.passed >= FLAPPY_TARGET) {
              drawFlappyFrame(ctx, flappyCurrent, pawnColor, now);
              finishGame(true);
              return;
            }
          }

          const px = p.x * FLAPPY_W;
          const topH = p.topH * FLAPPY_H;
          const botY = (p.topH + p.gap) * FLAPPY_H;
          const hitTop = circleRectHit(bx, by, bird.r, px, 0, pw, topH);
          const hitBot = circleRectHit(bx, by, bird.r, px, botY, pw, FLAPPY_H - botY);

          if (hitTop || hitBot) {
            drawFlappyFrame(ctx, flappyCurrent, pawnColor, now);
            finishGame(false);
            return;
          }

          if (p.x + FLAPPY_PIPE_W < -0.1) {
            flappyCurrent.pipes.splice(i, 1);
          }
        }

        if (by - bird.r < 0 || by + bird.r > FLAPPY_H) {
          drawFlappyFrame(ctx, flappyCurrent, pawnColor, now);
          finishGame(false);
          return;
        }

        drawFlappyFrame(ctx, flappyCurrent, pawnColor, now);
        pushLive(changed);
      }

      loopId = requestAnimationFrame(step);
    };
    loopId = requestAnimationFrame(step);
    return;
  }

  // --- #4 RÉFLEXE ÉCLAIR ---
  if (cr.gameId === 4) {
    lastReflexMobGame = g;

    if (isActive) {
      if (document.getElementById("btn-reflex-buzz")) {
        applyReflexMobState(g, audio);
        return;
      }

      container.innerHTML =
        '<div id="mob-reflex-card" class="mobile-shell card reflex-card-idle" style="text-align:center;gap:14px;">' +
          '<h2 id="mob-reflex-title" style="font-family:var(--font-title);">Tiens-toi prêt…</h2>' +
          '<p id="mob-reflex-sub" style="color:var(--text-muted);font-size:0.95rem;">Appuie UNIQUEMENT quand ça passe au VERT !</p>' +
          '<button id="btn-reflex-buzz" class="big-buzzer reflex-btn reflex-btn-idle" type="button">🔴 ATTENDS…</button>' +
        '</div>';

      const buzzBtn = document.getElementById("btn-reflex-buzz");
      buzzBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (reflexBuzzed) return;
        reflexBuzzed = true;
        buzzBtn.textContent = "⚡ BUZZ ENVOYÉ !";
        if (audio && audio.playSfx) audio.playSfx("buzz");
        callFn("submitAction", { roomId: state.roomId, type: "BUZZ" }).catch(() => {
          reflexBuzzed = false;
          applyReflexMobState(lastReflexMobGame || {}, audio);
        });
      });

      applyReflexMobState(g, audio);
    } else if (role === "trapper") {
      if (document.getElementById("btn-reflex-trap")) {
        updateReflexTrapUi(g);
        scheduleReflexAutoGo(g, state.roomId, callFn, () => lastReflexMobGame, 0);
        return;
      }

      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;gap:12px;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">😈 Tu es le Piégeur !</h2>' +
          '<div id="mob-reflex-trap-timer" class="reflex-trap-timer">⏱️ Auto-vert dans 15 s</div>' +
          '<p id="mob-reflex-trap-status" style="color:var(--text-muted);font-size:0.9rem;margin:0;">Bluffe avec l\'orange, puis déclenche le VERT quand tu veux !</p>' +
          '<div class="reflex-trap-actions">' +
            '<button id="btn-reflex-trap" class="big-buzzer reflex-btn reflex-trap-fake" type="button">🟠 FAUX FLASH</button>' +
            '<button id="btn-reflex-go" class="big-buzzer reflex-btn reflex-trap-go" type="button">🟢 DÉCLENCHER LE VERT !</button>' +
          '</div>' +
        '</div>';

      const trapBtn = document.getElementById("btn-reflex-trap");
      const goBtn = document.getElementById("btn-reflex-go");

      trapBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (Date.now() < reflexTrapCooldownUntil || reflexTriggerSent) return;
        if (lastReflexMobGame && lastReflexMobGame.signal === "GO") return;
        reflexTrapCooldownUntil = Date.now() + 1000;
        trapBtn.disabled = true;
        trapBtn.textContent = "⏳ Recharge (1 s)…";
        const stEl = document.getElementById("mob-reflex-trap-status");
        if (stEl) stEl.textContent = "⚡ Faux flash envoyé !";
        if (audio && audio.playSfx) audio.playSfx("flash");
        callFn("submitAction", { roomId: state.roomId, type: "FAKE_FLASH" }).catch(() => {});

        if (reflexTrapCooldownTimer) clearTimeout(reflexTrapCooldownTimer);
        reflexTrapCooldownTimer = setTimeout(() => {
          reflexTrapCooldownTimer = null;
          const b = document.getElementById("btn-reflex-trap");
          const st = document.getElementById("mob-reflex-trap-status");
          if (!b) return;
          if (reflexTriggerSent || (lastReflexMobGame && lastReflexMobGame.signal === "GO")) {
            b.disabled = true;
          } else {
            b.disabled = false;
            b.textContent = "🟠 FAUX FLASH";
            if (st) st.textContent = "Bluffe avec l'orange, puis déclenche le VERT quand tu veux !";
          }
        }, 1000);
      });

      goBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (reflexTriggerSent || (lastReflexMobGame && lastReflexMobGame.signal === "GO")) return;
        reflexTriggerSent = true;
        reflexAutoGoSent = true;
        if (reflexAutoGoTimer) { clearTimeout(reflexAutoGoTimer); reflexAutoGoTimer = null; }
        trapBtn.disabled = true;
        goBtn.disabled = true;
        goBtn.textContent = "🟢 VERT ENVOYÉ !";
        const stEl = document.getElementById("mob-reflex-trap-status");
        if (stEl) stEl.textContent = "Signal VERT déclenché !";
        if (audio && audio.playSfx) audio.playSfx("buzz");
        callFn("submitAction", { roomId: state.roomId, type: "TRIGGER_GO" }).catch(() => {
          if (lastReflexMobGame && lastReflexMobGame.signal === "GO") return;
          reflexTriggerSent = false;
          reflexAutoGoSent = false;
          goBtn.disabled = false;
          goBtn.textContent = "🟢 DÉCLENCHER LE VERT !";
          if (Date.now() >= reflexTrapCooldownUntil) trapBtn.disabled = false;
        });
      });

      ensureServerTimeOffset();
      if (reflexCountdownInterval) clearInterval(reflexCountdownInterval);
      reflexCountdownInterval = setInterval(() => {
        const el = document.getElementById("mob-reflex-trap-timer");
        if (!el) {
          clearInterval(reflexCountdownInterval);
          reflexCountdownInterval = null;
          return;
        }
        if (lastReflexMobGame && lastReflexMobGame.signal === "GO") {
          el.textContent = "🟢 Signal envoyé !";
          clearInterval(reflexCountdownInterval);
          reflexCountdownInterval = null;
          return;
        }
        const startMs = getReflexStartMs(lastReflexMobGame);
        const remMs = Math.max(0, REFLEX_AUTO_GO_MS - ((Date.now() + serverTimeOffset) - startMs));
        el.textContent = "⏱️ Auto-vert dans " + Math.ceil(remMs / 1000) + " s";
      }, 200);

      updateReflexTrapUi(g);
      scheduleReflexAutoGo(g, state.roomId, callFn, () => lastReflexMobGame, 0);
    } else {
      if (document.getElementById("mob-reflex-spec-card")) {
        applyReflexSpecState(g, audio);
        return;
      }

      container.innerHTML =
        '<div id="mob-reflex-spec-card" class="mobile-shell card reflex-card-idle" style="text-align:center;gap:10px;">' +
          '<h2 id="mob-reflex-spec-title" style="font-family:var(--font-title);">👀 Duel de nerfs</h2>' +
          '<p id="mob-reflex-spec-sub" style="color:var(--text-muted);">Surveille le signal vert avec la TV !</p>' +
        '</div>';

      applyReflexSpecState(g, audio);
    }
    return;
  }

  // --- #5 MÉMOIRE 9 CARTES ---
  if (cr.gameId === 5) {
    const activeName = activePlayer && activePlayer.pseudo ? activePlayer.pseudo : "Joueur";
    const isReveal = g.step === "REVEAL" || g.step === "FINISHING";

    if (isReveal) {
      if (document.getElementById("mob-mem-reveal")) return;
      if (isActive && !memRevealSoundPlayed && audio && audio.playSfx) {
        memRevealSoundPlayed = true;
        audio.playSfx(g.revealSuccess ? "win" : "fail");
      }

      container.innerHTML =
        '<div id="mob-mem-reveal" class="mobile-shell card" style="text-align:center;padding:14px;">' +
          buildMemoryRevealHtml(g, activeName, true) +
          '<p style="color:var(--text-muted);font-size:0.85rem;margin-top:4px;">Retour aux scores dans quelques secondes…</p>' +
        '</div>';
      return;
    }

    if (!isActive) {
      container.innerHTML = '<div class="mobile-shell card" style="text-align:center;">🧠 Regarde ' + activeName + ' tester sa mémoire sur la TV !</div>';
      return;
    }
    if (g.step === "MEMORIZE") {
      container.innerHTML = '<div class="mobile-shell card" style="text-align:center;">👀 Regarde bien la grille sur la TV (12 s) !</div>';
      return;
    }

    const gridHtml = Array.from({ length: 9 }, (_, i) =>
      '<div class="mem-card ' + (memSelected.includes(i) ? "selected" : "") + '" data-idx="' + i + '">' +
        '<img src="assets/minigames/card-back.png" />' +
      '</div>'
    ).join("");
    container.innerHTML =
      '<div class="mobile-shell card" style="text-align:center;">' +
        '<h2 style="font-family:var(--font-title);color:var(--accent);">Sélectionne les 2 cartes cibles</h2>' +
        '<div class="grid-3x3">' + gridHtml + '</div>' +
        '<button id="btn-mem-val" class="btn btn-success" style="width:100%;" ' + ((memSelected.length !== 2 || memSubmitPending) ? "disabled" : "") + '>' +
          (memSubmitPending ? "⏳ Vérification…" : "✅ Valider") +
        '</button>' +
      '</div>';

    container.querySelectorAll(".mem-card").forEach(el => el.addEventListener("click", () => {
      if (memSubmitPending) return;
      const idx = Number(el.dataset.idx);
      if (memSelected.includes(idx)) memSelected = memSelected.filter(x => x !== idx);
      else if (memSelected.length < 2) memSelected.push(idx);
      renderMobile(container, state, { callFn, audio });
    }));

    const valBtn = document.getElementById("btn-mem-val");
    if (valBtn) {
      valBtn.addEventListener("click", () => {
        if (memSubmitPending || memSelected.length !== 2) return;
        memSubmitPending = true;
        valBtn.disabled = true;
        valBtn.textContent = "⏳ Vérification…";
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "SUBMIT_MEMORY", payload: { indices: memSelected } }).catch(() => {
          memSubmitPending = false;
          if (document.getElementById("btn-mem-val")) {
            renderMobile(container, state, { callFn, audio });
          }
        });
      });
    }
    return;
  }

  // --- #6 CHRONO AVEUGLE ---
  if (cr.gameId === 6) {
    if (isActive) {
      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;">' +
          '<h2 style="font-family:var(--font-title);">Stoppe le chrono à 10.00 s !</h2>' +
          '<button id="btn-chrono-stop" class="btn btn-danger big-buzzer">🛑 STOP</button>' +
        '</div>';
      document.getElementById("btn-chrono-stop").addEventListener("pointerdown", () => {
        audio.playSfx("buzz");
        callFn("submitAction", { roomId: state.roomId, type: "STOP" });
      });
    } else {
      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">⚡ Brouille le chrono !</h2>' +
          '<button id="btn-chrono-jam" class="btn btn-cyan big-buzzer">📡 BROUILLER</button>' +
        '</div>';
      document.getElementById("btn-chrono-jam").addEventListener("pointerdown", () => {
        audio.playSfx("jam");
        callFn("submitAction", { roomId: state.roomId, type: "JAM" });
      });
    }
    return;
  }

  // --- #7 PIÈGE DES COULEURS (STROOP) ---
  if (cr.gameId === 7) {
    lastStroopMobGame = g;

    if (isActive) {
      if (document.getElementById("mob-stroop-active")) {
        applyStroopActiveUi(g);
        return;
      }

      const btns = [
        { k: "red", label: "ROUGE", bg: "#e53e3e" },
        { k: "blue", label: "BLEU", bg: "#3182ce" },
        { k: "green", label: "VERT", bg: "#38a169" },
        { k: "yellow", label: "JAUNE", bg: "#ecc94b" }
      ];
      container.innerHTML =
        '<div id="mob-stroop-active" class="mobile-shell card" style="text-align:center;">' +
          '<h2 id="mob-stroop-title" style="font-family:var(--font-title);">Couleur de l\'ENCRE (' + ((g.index || 0) + 1) + '/5)</h2>' +
          '<div id="mob-stroop-sab" class="stroop-sab-badge hidden">🌊 Brouillage sur la TV !</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;">' +
            btns.map(b => '<button class="btn stroop-btn" data-col="' + b.k + '" style="background:' + b.bg + ';color:#fff;padding:22px;" type="button">' + b.label + '</button>').join("") +
          '</div>' +
        '</div>';

      container.querySelectorAll(".stroop-btn").forEach(b => b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { color: b.dataset.col } }).catch(() => {});
      }));

      applyStroopActiveUi(g);
    } else if (role === "saboteur") {
      if (document.getElementById("btn-stroop-wave")) {
        updateStroopSabUi(g);
        return;
      }

      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;gap:12px;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">😈 Tu es le Saboteur !</h2>' +
          '<p id="mob-stroop-sab-status" style="color:var(--text-muted);font-size:0.92rem;margin:0;">Prêt ! Brouille la TV pendant 2 s (recharge 4 s).</p>' +
          '<button id="btn-stroop-wave" class="btn btn-danger big-buzzer stroop-sab-btn" type="button">🌊 BROUILLER (2 s)</button>' +
        '</div>';

      const waveBtn = document.getElementById("btn-stroop-wave");
      waveBtn.addEventListener("click", () => {
        if (stroopWavePending) return;
        ensureServerTimeOffset();
        const nowServer = Date.now() + serverTimeOffset;
        const latest = lastStroopMobGame || {};
        const waveUntil = Math.max(Number(latest.waveUntil || 0), stroopLocalWaveUntil);
        const cdUntil = Math.max(Number(latest.waveCooldownUntil || 0), stroopLocalCooldownUntil);
        if (nowServer < waveUntil || nowServer < cdUntil) {
          updateStroopSabUi(latest);
          return;
        }

        stroopWavePending = true;
        updateStroopSabUi(latest);
        callFn("submitAction", { roomId: state.roomId, type: "WAVE" })
          .then((res) => {
            stroopWavePending = false;
            if (res && res.ok) {
              stroopLocalWaveUntil = Number(res.waveUntil || (Date.now() + serverTimeOffset + STROOP_WAVE_DURATION_MS));
              stroopLocalCooldownUntil = Number(res.waveCooldownUntil || (stroopLocalWaveUntil + STROOP_WAVE_COOLDOWN_MS));
              if (audio && audio.playSfx) audio.playSfx("flash");
            }
            updateStroopSabUi(lastStroopMobGame || {});
          })
          .catch(() => {
            stroopWavePending = false;
            updateStroopSabUi(lastStroopMobGame || {});
          });
      });

      updateStroopSabUi(g);
    } else {
      const sabUid = Object.keys(cr.roles || {}).find(u => cr.roles[u] === "saboteur");
      const sabName = sabUid && state.pub.players[sabUid] ? state.pub.players[sabUid].pseudo : "le saboteur";
      const activeName = activePlayer && activePlayer.pseudo ? activePlayer.pseudo : "le joueur";

      if (document.getElementById("mob-stroop-spec")) {
        applyStroopSpecUi(g, sabName);
        return;
      }

      container.innerHTML =
        '<div id="mob-stroop-spec" class="mobile-shell card" style="text-align:center;gap:10px;">' +
          '<h2 style="font-family:var(--font-title);">🌈 Piège des Couleurs</h2>' +
          '<p style="color:var(--text-muted);margin:0;">Regarde <strong>' + activeName + '</strong> sur la TV !<br/>Saboteur : <strong>' + sabName + '</strong></p>' +
          '<div id="mob-stroop-spec-sab" class="stroop-sab-badge hidden"></div>' +
        '</div>';

      applyStroopSpecUi(g, sabName);
    }
    return;
  }

  // --- #8 CALCUL EXPRESS ---
  if (cr.gameId === 8) {
    lastCalcMobGame = g;

    if (isActive) {
      const idx = g.index || 0;
      const seed = g.shuffleSeed || 1;
      const op = g.ops ? g.ops[idx] : null;

      if (!document.getElementById("mob-calc-active")) {
        container.innerHTML =
          '<div id="mob-calc-active" class="mobile-shell card" style="text-align:center;">' +
            '<div id="mob-calc-header" style="color:var(--accent-2);font-weight:700;font-size:0.85rem;">Calcul ' + (idx + 1) + '/5</div>' +
            '<div id="mob-calc-sab" class="calc-sab-badge hidden"></div>' +
            '<div style="font-size:1.7rem;font-family:var(--font-title);color:var(--accent);margin-top:4px;">' +
              '<span id="mob-calc-expr">' + (op ? op.expr : "") + '</span> = <span id="calc-disp">' + (calcInput || "_") + '</span>' +
            '</div>' +
            '<div id="mob-calc-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0;"></div>' +
          '</div>';
      }

      const idxChanged = calcLastRenderedIndex !== null && calcLastRenderedIndex !== idx;
      const seedChanged = calcLastRenderedSeed !== seed;

      if (idxChanged) {
        calcInput = "";
        const dispEl = document.getElementById("calc-disp");
        if (dispEl) dispEl.textContent = "_";
      }

      if (calcLastRenderedSeed === null || seedChanged || idxChanged) {
        renderCalcKeypad(document.getElementById("mob-calc-grid"), g, state, callFn, audio);
        calcLastRenderedSeed = seed;
        calcLastRenderedIndex = idx;
      }

      applyCalcActiveUi(g, audio);
      return;
    }

    if (role === "saboteur") {
      if (document.getElementById("btn-calc-shuffle")) {
        updateCalcSabUi(g);
        return;
      }

      container.innerHTML =
        '<div class="mobile-shell card" style="text-align:center;gap:12px;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">😈 Tu es le Saboteur !</h2>' +
          '<p id="mob-calc-sab-status" style="color:var(--text-muted);font-size:0.92rem;margin:0;">Prêt ! Mélange son pavé (recharge ' + Math.round(CALC_SHUFFLE_COOLDOWN_MS / 1000) + ' s).</p>' +
          '<button id="btn-calc-shuffle" class="btn btn-danger big-buzzer calc-sab-btn" type="button">🔀 MÉLANGER</button>' +
        '</div>';

      const shuffleBtn = document.getElementById("btn-calc-shuffle");
      shuffleBtn.addEventListener("click", () => {
        if (calcShufflePending) return;
        ensureServerTimeOffset();
        const nowServer = Date.now() + serverTimeOffset;
        const latest = lastCalcMobGame || {};
        const cdUntil = Math.max(Number(latest.shuffleCooldownUntil || 0), calcLocalCooldownUntil);
        if (nowServer < cdUntil) {
          updateCalcSabUi(latest);
          return;
        }

        calcShufflePending = true;
        updateCalcSabUi(latest);
        callFn("submitAction", { roomId: state.roomId, type: "SHUFFLE" })
          .then((res) => {
            calcShufflePending = false;
            if (res && res.ok) {
              calcLocalCooldownUntil = Number(res.shuffleCooldownUntil || (Date.now() + serverTimeOffset + CALC_SHUFFLE_COOLDOWN_MS));
              if (audio && audio.playSfx) audio.playSfx("click");
            }
            updateCalcSabUi(lastCalcMobGame || {});
          })
          .catch(() => {
            calcShufflePending = false;
            updateCalcSabUi(lastCalcMobGame || {});
          });
      });

      updateCalcSabUi(g);
      return;
    }

    const sabUid = Object.keys(cr.roles || {}).find(u => cr.roles[u] === "saboteur");
    const sabName = sabUid && state.pub.players[sabUid] ? state.pub.players[sabUid].pseudo : "le saboteur";
    const activeName = activePlayer && activePlayer.pseudo ? activePlayer.pseudo : "le joueur";

    if (document.getElementById("mob-calc-spec")) {
      applyCalcSpecUi(g, sabName);
      return;
    }

    container.innerHTML =
      '<div id="mob-calc-spec" class="mobile-shell card" style="text-align:center;gap:10px;">' +
        '<h2 style="font-family:var(--font-title);">🧮 Calcul Express</h2>' +
        '<p style="color:var(--text-muted);margin:0;">Regarde <strong>' + activeName + '</strong> sur la TV !<br/>Saboteur : <strong>' + sabName + '</strong></p>' +
        '<div id="mob-calc-spec-sab" class="calc-sab-badge hidden"></div>' +
      '</div>';

    applyCalcSpecUi(g, sabName);
    return;
  }

  // --- #9 LE FUNAMBULE ---
  if (cr.gameId === 9) {
    if (!isActive) {
      funLastGustsLeft = g.gustsLeft != null ? g.gustsLeft : 4;
      if (document.getElementById("mob-fun-sab")) {
        updateFunSabButtons();
        return;
      }

      container.innerHTML =
        '<div id="mob-fun-sab" class="mobile-shell card" style="text-align:center;">' +
          '<h2 style="font-family:var(--font-title);color:var(--accent);">💨 Rafales de vent</h2>' +
          '<p style="color:var(--text-muted);margin:6px 0 4px;">Rafales restantes : <strong id="mob-fun-gusts">' + funLastGustsLeft + '</strong></p>' +
          '<p id="mob-fun-sab-status" style="color:var(--text-muted);font-size:0.9rem;margin:0;">En attente du départ…</p>' +
          '<div class="fun-gust-row">' +
            '<button class="btn btn-cyan gust-btn fun-gust-btn" data-dir="-1" type="button" disabled>' +
              '<img class="fun-gust-icon fun-gust-icon-left" src="assets/minigames/funambule-wind.png" alt="Vent gauche" onerror="this.style.display=\'none\'" />' +
              '<span>Vent Gauche</span>' +
            '</button>' +
            '<button class="btn btn-cyan gust-btn fun-gust-btn" data-dir="1" type="button" disabled>' +
              '<img class="fun-gust-icon" src="assets/minigames/funambule-wind.png" alt="Vent droite" onerror="this.style.display=\'none\'" />' +
              '<span>Vent Droite</span>' +
            '</button>' +
          '</div>' +
        '</div>';

      funLiveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);
      onValue(funLiveRef, (snap) => {
        const s = snap.exists() ? snap.val() : null;
        funLastLiveStatus = s && s.status ? s.status : "WAITING";
        updateFunSabButtons();
      });

      container.querySelectorAll(".gust-btn").forEach((b) => {
        b.addEventListener("click", () => {
          if (funLastLiveStatus !== "PLAYING") return;
          if (funLastGustsLeft != null && funLastGustsLeft <= 0) return;
          if (Date.now() < funGustCooldownUntil) return;

          funGustCooldownUntil = Date.now() + FUN_GUST_COOLDOWN_MS;
          updateFunSabButtons();
          if (audio && audio.playSfx) audio.playSfx("flash");
          callFn("submitAction", { roomId: state.roomId, type: "GUST", payload: { dir: Number(b.dataset.dir) } }).catch(() => {});
          setTimeout(() => {
            if (document.getElementById("mob-fun-sab")) updateFunSabButtons();
          }, FUN_GUST_COOLDOWN_MS + 20);
        });
      });

      updateFunSabButtons();
      return;
    }

    // Joueur actif : ne pas recréer le canvas lors des updates RTDB (ex. rafale)
    if (document.getElementById("fun-canvas")) {
      triggerFunGustFx("mob-fun-box", "mob-fun-sab", g.lastGust, audio, true);
      return;
    }

    const pawnColor = activePlayer && activePlayer.color ? activePlayer.color : "red";

    container.innerHTML =
      '<div class="mobile-shell" style="align-items:center;padding-top:8px;">' +
        '<div style="width:min(100%,360px);display:flex;justify-content:space-between;align-items:center;">' +
          '<strong style="font-family:var(--font-title);">Le Funambule</strong>' +
          '<strong id="fun-time" style="color:var(--accent);font-family:var(--font-title);font-size:1.25rem;">' + FUN_DURATION.toFixed(1) + ' s</strong>' +
        '</div>' +
        '<div id="mob-fun-box" class="fun-stage-box fun-stage-box-mob">' +
          '<canvas id="fun-canvas" class="fun-canvas-mob" width="' + FUN_W + '" height="' + FUN_H + '"></canvas>' +
          '<div id="mob-fun-sab" class="fun-sab-banner hidden"></div>' +
          '<div id="mob-fun-overlay" class="fun-overlay">' +
            '<h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.45rem;">Prêt à marcher sur le fil ?</h2>' +
            '<p style="font-size:0.92rem;color:var(--text);">Tiens <strong>' + FUN_DURATION.toFixed(0) + ' s</strong> sans dépasser ±' + FUN_MAX_ANGLE + '°.</p>' +
            '<button id="btn-fun-ready" class="btn btn-success" style="font-size:1.2rem;padding:14px 30px;" type="button">🚀 PRÊT !</button>' +
          '</div>' +
        '</div>' +
        '<div id="fun-controls" class="fun-controls hidden">' +
          '<button id="fun-left" class="fun-arrow-btn" type="button" aria-label="Pencher à gauche">' +
            '<img src="assets/minigames/btn-arrow-left.png" alt="Gauche" onerror="this.style.display=\'none\';this.nextElementSibling.classList.remove(\'hidden\');" />' +
            '<span class="fun-arrow-fallback hidden">⬅️</span>' +
            '<span class="fun-arrow-label">-' + FUN_TAP_DEG + '°</span>' +
          '</button>' +
          '<button id="fun-right" class="fun-arrow-btn" type="button" aria-label="Pencher à droite">' +
            '<img class="fun-arrow-flip" src="assets/minigames/btn-arrow-left.png" alt="Droite" onerror="this.style.display=\'none\';this.nextElementSibling.classList.remove(\'hidden\');" />' +
            '<span class="fun-arrow-fallback hidden">➡️</span>' +
            '<span class="fun-arrow-label">+' + FUN_TAP_DEG + '°</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    const canvas = document.getElementById("fun-canvas");
    const ctx = canvas.getContext("2d");
    const overlay = document.getElementById("mob-fun-overlay");
    const readyBtn = document.getElementById("btn-fun-ready");
    const controlsEl = document.getElementById("fun-controls");
    const timeEl = document.getElementById("fun-time");
    const liveRef = ref(db, ROOMS_ROOT + "/" + state.roomId + "/live/" + cr.roundId);

    funCurrent = {
      status: "WAITING",
      countdown: 0,
      angle: 0,
      timeLeft: FUN_DURATION,
      gustPending: 0,
      lastSyncAt: 0,
      needsSync: false,
      lastTime: performance.now(),
      ended: false
    };

    const pushLive = (force) => {
      if (!funCurrent) return;
      const now = performance.now();
      if (!force && now - funCurrent.lastSyncAt < 65) return;
      funCurrent.lastSyncAt = now;
      funCurrent.needsSync = false;
      set(liveRef, {
        status: funCurrent.status,
        countdown: funCurrent.countdown,
        angle: Number(funCurrent.angle.toFixed(2)),
        timeLeft: Number(Math.max(0, funCurrent.timeLeft).toFixed(2)),
        ts: Date.now()
      }).catch(() => {});
    };

    pushLive(true);

    const steer = (deltaDeg, e) => {
      if (e) e.preventDefault();
      if (!funCurrent || funCurrent.status !== "PLAYING" || funCurrent.ended) return;
      funCurrent.angle += deltaDeg;
      funCurrent.needsSync = true;
      if (audio && audio.playSfx) audio.playSfx("click");
    };

    document.getElementById("fun-left").addEventListener("pointerdown", (e) => steer(-FUN_TAP_DEG, e));
    document.getElementById("fun-right").addEventListener("pointerdown", (e) => steer(FUN_TAP_DEG, e));

    const finishGame = (success) => {
      if (!funCurrent || funCurrent.ended) return;
      funCurrent.ended = true;
      funCurrent.status = success ? "WIN" : "FALL";
      controlsEl.classList.add("hidden");
      overlay.classList.remove("hidden");
      overlay.innerHTML = success
        ? '<div class="fun-countdown" style="color:var(--success);font-size:2.2rem;">🎉 RÉUSSI !</div><p>Équilibre parfait !</p>'
        : '<div class="fun-countdown" style="color:var(--danger);font-size:2.2rem;">💥 CHUTE !</div><p>Au-delà de ±' + FUN_MAX_ANGLE + '°</p>';
      if (audio && audio.playSfx) audio.playSfx(success ? "win" : "fail");
      pushLive(true);
      callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success } });
    };

    readyBtn.addEventListener("click", () => {
      if (!funCurrent || funCurrent.status !== "WAITING") return;
      if (audio && audio.unlock) audio.unlock();
      if (audio && audio.playSfx) audio.playSfx("tick");
      funCurrent.status = "COUNTDOWN";
      funCurrent.countdown = 3;
      overlay.innerHTML = '<div class="fun-countdown">3</div>';
      pushLive(true);

      let c = 3;
      funCountdownTimer = setInterval(() => {
        if (!document.getElementById("fun-canvas") || !funCurrent) {
          clearInterval(funCountdownTimer);
          funCountdownTimer = null;
          return;
        }
        c -= 1;
        if (c > 0) {
          funCurrent.countdown = c;
          if (audio && audio.playSfx) audio.playSfx("tick");
          overlay.innerHTML = '<div class="fun-countdown">' + c + '</div>';
          pushLive(true);
        } else if (c === 0) {
          funCurrent.countdown = 0;
          if (audio && audio.playSfx) audio.playSfx("buzz");
          overlay.innerHTML = '<div class="fun-countdown" style="color:var(--success);">GO !</div>';
          pushLive(true);
          setTimeout(() => {
            if (!funCurrent || funCurrent.ended) return;
            overlay.classList.add("hidden");
            controlsEl.classList.remove("hidden");
            funCurrent.status = "PLAYING";
            funCurrent.angle = Math.random() < 0.5 ? -3 : 3;
            funCurrent.timeLeft = FUN_DURATION;
            funCurrent.gustPending = 0;
            funCurrent.lastTime = performance.now();
            pushLive(true);
          }, 300);
          clearInterval(funCountdownTimer);
          funCountdownTimer = null;
        }
      }, 850);
    });

    const step = (now) => {
      if (!document.getElementById("fun-canvas") || !funCurrent) return;
      const dt = Math.min(0.05, Math.max(0, (now - funCurrent.lastTime) / 1000));
      funCurrent.lastTime = now;

      if (funCurrent.status === "WAITING" || funCurrent.status === "COUNTDOWN") {
        funCurrent.angle = Math.sin(now * 0.002) * 2.5;
        drawFunambuleFrame(ctx, funCurrent, pawnColor, now);
        loopId = requestAnimationFrame(step);
        return;
      }

      if (funCurrent.status === "PLAYING" && !funCurrent.ended) {
        funCurrent.timeLeft -= dt;

        const drift = (funCurrent.angle >= 0 ? 1 : -1) * (6 + Math.abs(funCurrent.angle) * 0.45) * dt;
        funCurrent.angle += drift;

        if (funCurrent.gustPending) {
          const chunk = funCurrent.gustPending * Math.min(1, dt * 6);
          funCurrent.angle += chunk;
          funCurrent.gustPending -= chunk;
          if (Math.abs(funCurrent.gustPending) < 0.05) funCurrent.gustPending = 0;
        }

        if (timeEl) timeEl.textContent = Math.max(0, funCurrent.timeLeft).toFixed(1) + " s";

        if (Math.abs(funCurrent.angle) > FUN_MAX_ANGLE) {
          drawFunambuleFrame(ctx, funCurrent, pawnColor, now);
          finishGame(false);
          return;
        }
        if (funCurrent.timeLeft <= 0) {
          funCurrent.timeLeft = 0;
          drawFunambuleFrame(ctx, funCurrent, pawnColor, now);
          finishGame(true);
          return;
        }

        drawFunambuleFrame(ctx, funCurrent, pawnColor, now);
        pushLive(funCurrent.needsSync);
      }

      loopId = requestAnimationFrame(step);
    };
    loopId = requestAnimationFrame(step);
  }
}
