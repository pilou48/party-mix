/**
 * SBEUL PARTY — Écran Hôte (TV / PC / Tablette)
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import { MINIGAME_LIST, BONUS_INFO, MINIGAME_RULES } from "./rules-data.js?v=1";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js?v=10";
import * as cat3 from "./minigames/cat3-collectif.js?v=3";
import * as cat4 from "./minigames/cat4-duels.js?v=2";

// --- Réglages rapides plateau & roues ---
const BOARD_SLOT1_PCT = 2.8;        // Centre vertical du barreau 1 (pos = 1)
const BOARD_SLOT20_PCT = 97.2;      // Centre vertical du barreau 20 (pos = 20)
const LADDER_FALLBACK_RATIO = 0.16; // Ratio largeur/hauteur estimé avant fin de recadrage
const ANIM_START_DELAY_MS = 380;    // Courte pause à l'ancienne case avant le glissement
const RESULT_DISPLAY_MS = 6500;     // Temps mort résultats (sans popup sur les échelles)
const WHEEL_DISPLAY_MS = 11000;     // Durée d'affichage de la fiche détaillée de roue
const WHEEL_MOVE_MS = 3400;         // Temps mort après fermeture de la roue (avec déplacement)
const WHEEL_BADGE_MS = 2000;        // Temps mort court après une roue de badge (sans déplacement)

const WHEEL_TYPE_META = {
  bonus: { label: "★ ROUE BONUS",      img: "wheel-bonus.png", cls: "is-bonus" },
  trap:  { label: "⚠️ ROUE PIÈGE",      img: "wheel-trap.png",  cls: "is-trap"  },
  event: { label: "❓ ROUE ÉVÉNEMENT",  img: "wheel-event.png", cls: "is-event" }
};

const WHEEL_EFFECT_DETAILS = {
  boost: {
    tag: "Immédiat · +1",
    rule: "Tu grimpes immédiatement de +1 échelon sur ton échelle.",
    note: "Si tu tombes sur une autre case spéciale, un rebond s'enchaîne (1 seul rebond max)."
  },
  double: {
    tag: "Badge persistant",
    rule: "Tu obtiens le badge Double Mise. Sur ton prochain mini-jeu où tu gagnes des échelons grâce à ton rôle, tu reçois +1 échelon bonus.",
    note: "Le badge est consommé dès ce gain. Il ne s'applique pas sur un gain de pari."
  },
  shield: {
    tag: "Badge persistant",
    rule: "Tu obtiens le badge Bouclier. Il absorbe automatiquement le prochain recul (mini-jeu raté, pari perdu ou effet de roue piège/événement).",
    note: "Se brise à la première attaque bloquée. Ne se déclenche pas si tu es déjà à l'échelon 0."
  },
  slip: {
    tag: "Immédiat · -2",
    rule: "Tu glisses immédiatement de 2 échelons vers le bas sur ton échelle.",
    note: "Entièrement annulé si tu as un Bouclier et es au-dessus de l'échelon 0. Peut déclencher un rebond."
  },
  brake: {
    tag: "Malus persistant",
    rule: "Tu reçois le badge Coup de frein. Lors de la prochaine phase de paris où tu es parieur, ton pari est verrouillé et tu ne peux pas miser.",
    note: "Consommé après ce tour de pari. Annulé immédiatement si tu possèdes un Bouclier."
  },
  poison: {
    tag: "Immédiat · -1 / +1",
    rule: "Tu perds 1 échelon (sauf Bouclier au-dessus de 0) et un joueur en dernière position gagne +1 échelon (tiré au sort en cas d'égalité).",
    note: "Le don de +1 au dernier a lieu même si ton Bouclier bloque ta propre perte."
  },
  swap: {
    tag: "Échange immédiat",
    rule: "Tu échanges immédiatement ta position sur l'échelle avec un autre joueur choisi au hasard.",
    note: "Peut te faire bondir en tête ou redescendre brutalement. N'est pas bloqué par un Bouclier."
  },
  elevator: {
    tag: "Collectif · +1 tous",
    rule: "L'ascenseur monte : tous les joueurs de la partie gagnent immédiatement +1 échelon.",
    note: "Si ta nouvelle case est spéciale, elle peut déclencher une roue de rebond (1 seule fois)."
  },
  quake: {
    tag: "Collectif · -1 autres",
    rule: "Tremblement de terre : tous les autres joueurs reculent de 1 échelon. Toi, tu restes intact.",
    note: "Chaque adversaire équipé d'un Bouclier (et au-dessus de 0) brise son Bouclier au lieu de reculer."
  },
  pickpocket: {
    tag: "Immédiat · Vol",
    rule: "Tu avances de +1 échelon. Si tu n'es pas seul en tête, tu voles 1 échelon à un joueur en tête (tiré au sort en cas d'égalité).",
    note: "Si le joueur visé possède un Bouclier au-dessus de 0, son Bouclier se brise à la place."
  },
  coinflip: {
    tag: "Hasard · ±2",
    rule: "Lancer de pièce à 50/50 : Pile te fait gagner +2 échelons, Face te fait reculer de 2 échelons.",
    note: "Sur Face, un Bouclier actif (au-dessus de 0) absorbe le -2. Peut déclencher une roue de rebond."
  },
  bonusturn: {
    tag: "Tour supplémentaire",
    rule: "Tu gagnes un tour bonus ajouté à la file d'attente : tu rejoueras en tant que joueur actif à la fin du cycle de tours actuel.",
    note: "Si plusieurs joueurs obtiennent un tour bonus, ils sont joués dans l'ordre d'obtention."
  }
};

const ICON_FS_ENTER =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M8 3H5a2 2 0 0 0-2 2v3" />' +
    '<path d="M21 8V5a2 2 0 0 0-2-2h-3" />' +
    '<path d="M3 16v3a2 2 0 0 0 2 2h3" />' +
    '<path d="M16 21h3a2 2 0 0 0 2-2v-3" />' +
  '</svg>';

const ICON_FS_EXIT =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M9 3v4a2 2 0 0 1-2 2H3" />' +
    '<path d="M15 3v4a2 2 0 0 0 2 2h4" />' +
    '<path d="M9 21v-4a2 2 0 0 0-2-2H3" />' +
    '<path d="M15 21v-4a2 2 0 0 1 2-2h4" />' +
  '</svg>';

let phaseTimer = null;
let animStartTimer = null;
let boardCountdownInterval = null;
let lastPhaseKey = null;
let lastRenderedBoardKey = null;
let fsListenerBound = false;
let resizeListenerBound = false;

let latestHostContainer = null;
let latestHostState = null;

// Suivi des positions pour animer les déplacements sur l'échelle
let lastKnownPositions = {};
let animStartPositions = {};
let animTargetPositions = {};
let animDeltaBadges = {};
let animHasTriggered = false;
let currentResultWaitMs = RESULT_DISPLAY_MS;

// État spécifique aux roues (temps 1: fiche détaillée / temps 2: déplacement dégagé)
let wheelSubStage = "CARD"; // "CARD" | "MOVE"
let wheelCardHidden = false;
let wheelPaused = false;
let wheelRemainingMs = WHEEL_DISPLAY_MS;
let wheelLastTickAt = 0;
let wheelHasMovement = false;

// Cache de recadrage automatique des sprites : cacheKey -> { url, ratio }
const trimmedSpriteCache = new Map();
const trimmedSpritePending = new Set();

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function posToBottomPct(pos) {
  const clamped = Math.max(0, Math.min(20, Number(pos || 0)));
  if (clamped === 0) return 0; // Pied de l'échelle (avant le 1er barreau)
  return BOARD_SLOT1_PCT + ((clamped - 1) / 19) * (BOARD_SLOT20_PCT - BOARD_SLOT1_PCT);
}

function saveKnownPositions(pub) {
  const map = (pub && pub.players) || {};
  Object.keys(map).forEach(uid => {
    if (map[uid]) lastKnownPositions[uid] = Number(map[uid].pos || 0);
  });
}

function buildBonusEventChipHtml(ev) {
  const info = BONUS_INFO[ev.type] || { cls: "", icon: null, emoji: "✨" };
  const visual = info.icon
    ? '<img src="' + info.icon + '" alt="" />'
    : '<span>' + info.emoji + '</span>';
  return '<span class="bonus-event-chip ' + info.cls + '">' +
    visual +
    '<span>' + escapeHtml(ev.text || "") + '</span>' +
  '</span>';
}

function buildBonusEventsStripHtml(events) {
  if (!Array.isArray(events) || events.length === 0) return "";
  return '<div class="bonus-events-strip">' +
    events.map(buildBonusEventChipHtml).join("") +
  '</div>';
}

function syncLadderLayout() {
  const row = document.querySelector(".board-stage .ladders-row");
  if (!row) return;
  const tracks = Array.from(row.querySelectorAll(".ladder-track"));
  if (tracks.length === 0) return;

  const rowStyle = window.getComputedStyle(row);
  const padTop = parseFloat(rowStyle.paddingTop) || 0;
  const padBottom = parseFloat(rowStyle.paddingBottom) || 0;
  const padLeft = parseFloat(rowStyle.paddingLeft) || 0;
  const padRight = parseFloat(rowStyle.paddingRight) || 0;
  const gapX = parseFloat(rowStyle.columnGap || rowStyle.gap) || 12;

  const availH = Math.max(120, row.clientHeight - padTop - padBottom);
  const availW = Math.max(160, row.clientWidth - padLeft - padRight);

  const labelSample = row.querySelector(".ladder-label");
  const labelH = labelSample ? Math.max(24, labelSample.offsetHeight) : 28;
  const colGapY = 14;
  const topSafe = 18;
  const maxH = Math.max(100, availH - labelH - colGapY - topSafe);

  const ratios = tracks.map(t => {
    const key = t.getAttribute("data-trim-key") || "";
    const cached = trimmedSpriteCache.get(key);
    if (cached && cached.ratio > 0) return cached.ratio;
    return LADDER_FALLBACK_RATIO;
  });

  const totalRatio = ratios.reduce((sum, r) => sum + r, 0);
  const availForLaddersW = Math.max(60, availW - gapX * (tracks.length - 1));
  const maxHByWidth = totalRatio > 0 ? (availForLaddersW / totalRatio) : maxH;

  const targetH = Math.floor(Math.max(100, Math.min(maxH, maxHByWidth)));

  tracks.forEach((t, i) => {
    const w = Math.max(28, Math.round(targetH * ratios[i]));
    t.style.height = targetH + "px";
    t.style.width = w + "px";
  });
}

function scheduleLadderLayout() {
  syncLadderLayout();
  requestAnimationFrame(syncLadderLayout);
}

function getTrimmedSprite(src, isLadder) {
  const cacheKey = (isLadder ? "L:" : "P:") + src;
  if (trimmedSpriteCache.has(cacheKey)) return trimmedSpriteCache.get(cacheKey);

  if (!trimmedSpritePending.has(cacheKey)) {
    trimmedSpritePending.add(cacheKey);
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        if (!natW || !natH) {
          trimmedSpriteCache.set(cacheKey, {
            url: src,
            ratio: isLadder ? LADDER_FALLBACK_RATIO : 1
          });
          return;
        }

        const maxScan = 512;
        const scale = Math.min(1, maxScan / Math.max(natW, natH));
        const sw = Math.max(1, Math.round(natW * scale));
        const sh = Math.max(1, Math.round(natH * scale));
        const tmp = document.createElement("canvas");
        tmp.width = sw;
        tmp.height = sh;
        const tctx = tmp.getContext("2d");
        tctx.drawImage(img, 0, 0, sw, sh);
        const data = tctx.getImageData(0, 0, sw, sh).data;

        const alphaMin = isLadder ? 150 : 90;
        const rowCounts = new Int32Array(sh);
        const colCounts = new Int32Array(sw);
        for (let y = 0; y < sh; y++) {
          const row = y * sw * 4;
          for (let x = 0; x < sw; x++) {
            if (data[row + x * 4 + 3] > alphaMin) {
              rowCounts[y]++;
              colCounts[x]++;
            }
          }
        }

        let maxRow = 0, maxCol = 0;
        for (let y = 0; y < sh; y++) if (rowCounts[y] > maxRow) maxRow = rowCounts[y];
        for (let x = 0; x < sw; x++) if (colCounts[x] > maxCol) maxCol = colCounts[x];

        let finalUrl = src;
        let finalRatio = natW / natH;

        if (maxRow > 0 && maxCol > 0) {
          const rowRatio = isLadder ? 0.15 : 0.04;
          const colRatio = isLadder ? 0.25 : 0.04;
          const rowThresh = Math.max(1, Math.floor(maxRow * rowRatio));
          const colThresh = Math.max(1, Math.floor(maxCol * colRatio));

          let minY = 0, maxY = sh - 1, minX = 0, maxX = sw - 1;
          while (minY < sh && rowCounts[minY] < rowThresh) minY++;
          while (maxY > minY && rowCounts[maxY] < rowThresh) maxY--;
          while (minX < sw && colCounts[minX] < colThresh) minX++;
          while (maxX > minX && colCounts[maxX] < colThresh) maxX--;

          const rx = natW / sw;
          const ry = natH / sh;
          const cx = Math.max(0, Math.floor(minX * rx));
          const cy = Math.max(0, Math.floor(minY * ry));
          const cw = Math.min(natW - cx, Math.ceil((maxX - minX + 1) * rx));
          const ch = Math.min(natH - cy, Math.ceil((maxY - minY + 1) * ry));

          if (cw >= 16 && ch >= 16) {
            finalRatio = cw / ch;
            if (cw < natW - 2 || ch < natH - 2) {
              const outMax = 960;
              const outScale = Math.min(1, outMax / Math.max(cw, ch));
              const ow = Math.max(1, Math.round(cw * outScale));
              const oh = Math.max(1, Math.round(ch * outScale));
              const out = document.createElement("canvas");
              out.width = ow;
              out.height = oh;
              out.getContext("2d").drawImage(img, cx, cy, cw, ch, 0, 0, ow, oh);
              finalUrl = out.toDataURL("image/png");
            }
          }
        }

        trimmedSpriteCache.set(cacheKey, { url: finalUrl, ratio: finalRatio });
        if (finalUrl !== src) {
          document.querySelectorAll("img[data-trim-key]").forEach(el => {
            if (el.getAttribute("data-trim-key") === cacheKey) el.src = finalUrl;
          });
        }
        if (isLadder) scheduleLadderLayout();
      } catch (_) {
        trimmedSpriteCache.set(cacheKey, {
          url: src,
          ratio: isLadder ? LADDER_FALLBACK_RATIO : 1
        });
        if (isLadder) scheduleLadderLayout();
      } finally {
        trimmedSpritePending.delete(cacheKey);
      }
    };
    img.onerror = () => {
      trimmedSpritePending.delete(cacheKey);
      trimmedSpriteCache.set(cacheKey, {
        url: src,
        ratio: isLadder ? LADDER_FALLBACK_RATIO : 1
      });
    };
    img.src = src;
  }

  return {
    url: src,
    ratio: isLadder ? LADDER_FALLBACK_RATIO : 1
  };
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function updateFullscreenButton() {
  const btn = document.getElementById("btn-fullscreen");
  if (!btn) return;
  const active = isFullscreenActive();
  btn.innerHTML = active ? ICON_FS_EXIT : ICON_FS_ENTER;
  btn.title = active ? "Quitter le plein écran" : "Plein écran";
  btn.setAttribute("aria-label", btn.title);
  btn.classList.toggle("is-active", active);
  scheduleLadderLayout();
  setTimeout(syncLadderLayout, 180);
}

function toggleFullscreen() {
  const doc = document;
  const el = doc.documentElement;

  if (!isFullscreenActive()) {
    if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled === false) {
      showToast("Plein écran bloqué : utilise « Ajouter à l'écran d'accueil ».");
      return;
    }

    if (typeof el.requestFullscreen === "function") {
      try {
        const p = el.requestFullscreen({ navigationUI: "hide" });
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            el.requestFullscreen().catch(() => {
              showToast("Plein écran indisponible sur ce navigateur.");
            });
          });
        }
      } catch (_) {
        try {
          const p2 = el.requestFullscreen();
          if (p2 && typeof p2.catch === "function") p2.catch(() => {});
        } catch (__) {
          showToast("Plein écran indisponible sur ce navigateur.");
        }
      }
    } else if (typeof el.webkitRequestFullscreen === "function") {
      try {
        el.webkitRequestFullscreen();
      } catch (_) {
        showToast("Plein écran indisponible sur ce navigateur.");
      }
    } else {
      showToast("Plein écran non supporté : utilise « Ajouter à l'écran d'accueil ».");
    }
  } else {
    if (typeof doc.exitFullscreen === "function") {
      try {
        const p = doc.exitFullscreen();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch (_) {}
    } else if (typeof doc.webkitExitFullscreen === "function") {
      try { doc.webkitExitFullscreen(); } catch (_) {}
    }
  }
}

function ensureGlobalListeners(container) {
  if (!resizeListenerBound) {
    resizeListenerBound = true;
    window.addEventListener("resize", scheduleLadderLayout);
  }
  if (!fsListenerBound) {
    fsListenerBound = true;
    document.addEventListener("fullscreenchange", updateFullscreenButton);
    document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
  }

  let btn = document.getElementById("btn-fullscreen");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "btn-fullscreen";
    btn.type = "button";
    btn.addEventListener("click", () => {
      toggleFullscreen();
    });
  }

  const hudButtons = Array.from(document.querySelectorAll("button")).filter(b => {
    return b.id !== "btn-fullscreen" && (!container || !container.contains(b));
  });
  const anchor = hudButtons.find(b => /lobby/i.test(b.textContent || "")) || hudButtons[0];

  if (anchor && anchor.parentElement && anchor.parentElement !== document.body) {
    const parent = anchor.parentElement;
    if (btn.parentElement !== parent) {
      btn.className = "btn-fullscreen btn-fullscreen-hud";
      parent.insertBefore(btn, parent.firstChild);
    }
  } else if (!btn.parentElement) {
    btn.className = "btn-fullscreen btn-fullscreen-float";
    document.body.appendChild(btn);
  }

  updateFullscreenButton();
}

function clearPhaseTimer() {
  if (phaseTimer) {
    clearTimeout(phaseTimer);
    phaseTimer = null;
  }
  if (animStartTimer) {
    clearTimeout(animStartTimer);
    animStartTimer = null;
  }
  if (boardCountdownInterval) {
    clearInterval(boardCountdownInterval);
    boardCountdownInterval = null;
  }
}

function getCategoryModule(gameId) {
  if (gameId <= 2) return cat1;
  if (gameId <= 9) return cat2;
  if (gameId <= 12) return cat3;
  return cat4;
}

function getBoardBgm(pub) {
  const players = Object.values(pub.players || {});
  return players.some(p => p && p.pos >= 17) ? "bgm-board-final.mp3" : "bgm-board.mp3";
}

function getOrderedPlayers(pub) {
  const map = pub.players || {};
  return (pub.turnOrder || []).map(u => map[u]).filter(Boolean);
}

function startBoardCountdown(durationMs, onDone) {
  const endPerf = performance.now() + durationMs;
  const update = () => {
    const el = document.getElementById("board-phase-timer");
    if (!el) return;
    const remSec = Math.max(0, Math.ceil((endPerf - performance.now()) / 1000));
    el.textContent = remSec + " s";
  };
  update();
  boardCountdownInterval = setInterval(update, 200);
  phaseTimer = setTimeout(() => {
    clearPhaseTimer();
    onDone();
  }, durationMs);
}

function triggerPawnSlideAnimation() {
  if (animStartTimer) clearTimeout(animStartTimer);
  animStartTimer = setTimeout(() => {
    animStartTimer = null;
    animHasTriggered = true;
    document.querySelectorAll(".pawn-wrap[data-uid]").forEach(wrap => {
      const uid = wrap.getAttribute("data-uid");
      if (uid && animTargetPositions[uid] != null) {
        wrap.style.bottom = posToBottomPct(animTargetPositions[uid]).toFixed(2) + "%";
      }
      const pop = wrap.querySelector(".pawn-delta-pop");
      if (pop) pop.classList.add("is-visible");
    });
  }, ANIM_START_DELAY_MS);
}

function syncWheelTimerUi() {
  const timerEl = document.getElementById("board-phase-timer");
  const fillEl = document.getElementById("wheel-progress-fill");
  const pauseBtn = document.getElementById("btn-wheel-pause");
  const peekBtn = document.getElementById("btn-wheel-peek");
  const backdrop = document.getElementById("wheel-backdrop");
  const peekDock = document.getElementById("wheel-peek-dock");

  if (timerEl) {
    const sec = Math.max(0, Math.ceil(wheelRemainingMs / 1000));
    timerEl.textContent = wheelPaused ? "⏸ " + sec + " s" : sec + " s";
  }
  if (fillEl) {
    const pct = Math.max(0, Math.min(100, (wheelRemainingMs / WHEEL_DISPLAY_MS) * 100));
    fillEl.style.width = pct.toFixed(1) + "%";
  }
  if (pauseBtn) {
    pauseBtn.textContent = wheelPaused ? "▶ Reprendre" : "⏸ Pause";
    pauseBtn.classList.toggle("is-paused", wheelPaused);
  }
  if (backdrop) {
    backdrop.classList.toggle("is-hidden", wheelCardHidden);
  }
  if (peekDock) {
    peekDock.style.display = wheelCardHidden ? "flex" : "none";
    scheduleLadderLayout();
  }
  if (peekBtn) {
    peekBtn.textContent = "👁 Voir l'échelle";
  }
}

function enterWheelMoveStage() {
  if (!latestHostContainer || !latestHostState) return;
  const pub = latestHostState.pub;
  const roomId = latestHostState.roomId;
  clearPhaseTimer();

  wheelSubStage = "MOVE";
  wheelCardHidden = false;
  animHasTriggered = false;
  lastRenderedBoardKey = null;

  renderWheelMoveBoard(latestHostContainer, latestHostState);
  triggerPawnSlideAnimation();

  const waitMs = wheelHasMovement ? WHEEL_MOVE_MS : WHEEL_BADGE_MS;
  startBoardCountdown(waitMs, () => {
    saveKnownPositions(pub);
    callFn("advancePhase", { roomId }).catch(() => {});
  });
}

function startWheelCountdown() {
  wheelPaused = false;
  wheelCardHidden = false;
  wheelRemainingMs = WHEEL_DISPLAY_MS;
  wheelLastTickAt = performance.now();
  syncWheelTimerUi();

  boardCountdownInterval = setInterval(() => {
    const now = performance.now();
    if (!wheelPaused) {
      wheelRemainingMs -= (now - wheelLastTickAt);
    }
    wheelLastTickAt = now;
    syncWheelTimerUi();

    if (wheelRemainingMs <= 0) {
      wheelRemainingMs = 0;
      clearPhaseTimer();
      enterWheelMoveStage();
    }
  }, 150);
}

export function renderHost(container, state) {
  latestHostContainer = container;
  latestHostState = state;
  ensureGlobalListeners(container);

  const pub = state.pub;
  const roundId = pub.currentRound && pub.currentRound.roundId ? pub.currentRound.roundId : "";
  const wheelUid = pub.activeWheel && pub.activeWheel.uid ? pub.activeWheel.uid : "";
  const effectId = pub.activeWheel && pub.activeWheel.effect && pub.activeWheel.effect.id ? pub.activeWheel.effect.id : "";
  const queueLen = Array.isArray(pub.wheelQueue) ? pub.wheelQueue.length : 0;
  const phaseKey = [pub.phase, roundId, wheelUid, effectId, queueLen].join("_");

  if (phaseKey !== lastPhaseKey) {
    clearPhaseTimer();
    lastPhaseKey = phaseKey;
    lastRenderedBoardKey = null;
    animHasTriggered = false;
    handlePhaseTransition(pub, state.roomId);
  }

  switch (pub.phase) {
    case "LOBBY":
      saveKnownPositions(pub);
      return renderLobby(container, state);
    case "CHOOSE_GAME":
      saveKnownPositions(pub);
      return renderChooseGameBoard(container, state, phaseKey);
    case "RULES":
      saveKnownPositions(pub);
      return renderRulesBoard(container, state, phaseKey);
    case "BETTING":
      saveKnownPositions(pub);
      return renderBetting(container, state);
    case "PLAYING": {
      saveKnownPositions(pub);
      if (!pub.currentRound) {
        container.innerHTML = '<div class="card">Manche introuvable.</div>';
        return;
      }
      const mod = getCategoryModule(pub.currentRound.gameId);
      return mod.renderTv(container, state, { callFn, audio });
    }
    case "ROUND_RESULT":
      return renderResultBoard(container, state, phaseKey);
    case "WHEELS":
      if (wheelSubStage === "MOVE") {
        return renderWheelMoveBoard(container, state);
      }
      return renderWheelCardBoard(container, state, phaseKey);
    case "VICTORY":
      saveKnownPositions(pub);
      return renderVictory(container, state);
    default:
      container.innerHTML = '<div class="card">Phase inconnue : ' + escapeHtml(pub.phase) + '</div>';
  }
}

function handlePhaseTransition(pub, roomId) {
  if (pub.phase === "LOBBY") {
    audio.playBgm("bgm-social.mp3", 0.35);
  } else if (pub.phase === "CHOOSE_GAME") {
    audio.playBgm(getBoardBgm(pub), 0.45);
    const deadline = pub.currentRound && pub.currentRound.deadline ? pub.currentRound.deadline : Date.now() + 10000;
    const delay = Math.max(500, deadline - Date.now());
    startBoardCountdown(delay, () => {
      callFn("selectMinigame", { roomId }).catch(() => {});
    });
  } else if (pub.phase === "RULES") {
    // Aucun chrono auto : seul le joueur actif peut quitter cet écran depuis son téléphone
    audio.playBgm(getBoardBgm(pub), 0.25);
  } else if (pub.phase === "BETTING") {
    audio.playBetsJingle();
    const betDeadline = pub.currentRound && pub.currentRound.betDeadline ? pub.currentRound.betDeadline : Date.now() + 5000;
    const delay = Math.max(500, betDeadline - Date.now());
    phaseTimer = setTimeout(() => {
      callFn("advancePhase", { roomId }).catch(() => {});
    }, delay);
  } else if (pub.phase === "PLAYING") {
    if (pub.currentRound && pub.currentRound.bgm) {
      audio.playBgm(pub.currentRound.bgm, 0.4);
    }
  } else if (pub.phase === "ROUND_RESULT") {
    const cr = pub.currentRound || {};
    const deltas = (cr.result && cr.result.deltas) || {};
    const bonusEvents = (cr.result && Array.isArray(cr.result.bonusEvents)) ? cr.result.bonusEvents : [];
    const usedByUid = {};
    bonusEvents.forEach(ev => {
      if (!usedByUid[ev.uid]) usedByUid[ev.uid] = [];
      usedByUid[ev.uid].push(ev.type);
    });

    const players = getOrderedPlayers(pub);
    animStartPositions = {};
    animTargetPositions = {};
    animDeltaBadges = {};

    players.forEach(p => {
      const newPos = Number(p.pos || 0);
      const d = deltas[p.uid] != null
        ? Number(deltas[p.uid])
        : (lastKnownPositions[p.uid] != null ? newPos - lastKnownPositions[p.uid] : 0);
      const oldPos = Math.max(0, Math.min(20, newPos - d));
      animStartPositions[p.uid] = oldPos;
      animTargetPositions[p.uid] = newPos;

      const usedTypes = usedByUid[p.uid] || [];
      if (d !== 0) {
        const hasDouble = usedTypes.includes("double") && d > 0;
        animDeltaBadges[p.uid] = {
          text: (d > 0 ? "+" + d : String(d)) + (hasDouble ? " · ×2" : ""),
          cls: d > 0 ? "is-pos" : "is-neg"
        };
      } else if (usedTypes.includes("shield")) {
        animDeltaBadges[p.uid] = { text: "🛡️", cls: "is-neutral" };
      } else if (usedTypes.includes("brake")) {
        animDeltaBadges[p.uid] = { text: "🛑", cls: "is-neg" };
      }
      lastKnownPositions[p.uid] = newPos;
    });

    currentResultWaitMs = bonusEvents.length > 0 ? RESULT_DISPLAY_MS + 2000 : RESULT_DISPLAY_MS;

    audio.playScoresJingle();
    audio.playBgm(getBoardBgm(pub), 0.35);
    triggerPawnSlideAnimation();
    startBoardCountdown(currentResultWaitMs, () => {
      callFn("advancePhase", { roomId }).catch(() => {});
    });
  } else if (pub.phase === "WHEELS" && pub.activeWheel) {
    wheelSubStage = "CARD";
    wheelCardHidden = false;
    wheelHasMovement = false;
    animStartPositions = {};
    animTargetPositions = {};
    animDeltaBadges = {};

    const w = pub.activeWheel;
    const effId = w.effect && w.effect.id ? w.effect.id : "";
    const detailTxt = String(w.detail || "");
    const evs = Array.isArray(w.bonusEvents) ? w.bonusEvents : [];
    const shieldUsedUids = new Set(evs.filter(ev => ev.type === "shield").map(ev => ev.uid));
    if (shieldUsedUids.size > 0) wheelHasMovement = true;

    const players = getOrderedPlayers(pub);

    players.forEach(p => {
      const newPos = Number(p.pos || 0);
      const oldPos = lastKnownPositions[p.uid] != null ? lastKnownPositions[p.uid] : newPos;
      animStartPositions[p.uid] = oldPos;
      animTargetPositions[p.uid] = newPos;

      const d = newPos - oldPos;
      if (d !== 0) {
        wheelHasMovement = true;
        animDeltaBadges[p.uid] = {
          text: effId === "swap" ? "⇄ " + (d > 0 ? "+" + d : d) : (d > 0 ? "+" + d : String(d)),
          cls: d > 0 ? "is-pos" : "is-neg"
        };
      } else if (shieldUsedUids.has(p.uid)) {
        animDeltaBadges[p.uid] = { text: "🛡️", cls: "is-neutral" };
      } else if (p.uid === w.uid) {
        if (effId === "shield") animDeltaBadges[p.uid] = { text: "🛡️", cls: "is-neutral" };
        else if (effId === "double") animDeltaBadges[p.uid] = { text: "×2", cls: "is-neutral" };
        else if (effId === "brake") animDeltaBadges[p.uid] = { text: "🛑", cls: "is-neg" };
        else if (effId === "bonusturn") animDeltaBadges[p.uid] = { text: "⚡ +1 tour", cls: "is-pos" };
        else if (/bouclier/i.test(detailTxt)) animDeltaBadges[p.uid] = { text: "🛡️", cls: "is-neutral" };
      }
    });

    audio.playWheelJingle(pub.activeWheel.type);
    startWheelCountdown();
  } else if (pub.phase === "VICTORY") {
    audio.stopBgm();
    audio.playVictoryJingle();
  }
}

// --- 1. LOBBY + SÉLECTEUR DE TEST 1 À 1 ---

function renderLobby(container, state) {
  const pub = state.pub;
  const players = getOrderedPlayers(pub);
  const joinUrl = window.location.origin + window.location.pathname + "?room=" + state.roomId;
  const disabledAttr = players.length < 2 ? "disabled" : "";

  let playersHtml = "";
  if (players.length === 0) {
    playersHtml = '<p style="color:var(--text-muted);font-size:0.9rem;">En attente d\'au moins 2 joueurs…</p>';
  } else {
    playersHtml = players.map(p => {
      return '<div class="player-pill">' +
        '<img src="./Party%20game%20assets/Pion-' + escapeHtml(p.color) + '.png" alt="' + escapeHtml(p.color) + '" />' +
        '<span>' + escapeHtml(p.pseudo) + '</span>' +
      '</div>';
    }).join("");
  }

  const testCardsHtml = MINIGAME_LIST.map(g => {
    return '<div class="test-card" data-gid="' + g.id + '">' +
      '<img src="assets/minigames/' + g.thumb + '" alt="' + escapeHtml(g.name) + '" onerror="this.style.opacity=0.2" />' +
      '<span>' + escapeHtml(g.name) + '</span>' +
    '</div>';
  }).join("");

  container.innerHTML =
    '<div class="lobby-grid">' +
      '<div class="card" style="text-align:center;">' +
        '<img src="assets/ui/logo-title.png" alt="Sbeul Party" style="max-width:260px;margin-bottom:8px;" onerror="this.style.display=\'none\'" />' +
        '<p style="color:var(--text-muted);font-size:0.9rem;">Scanne pour rejoindre sur mobile</p>' +
        '<div id="qr-target" class="qr-box"></div>' +
        '<div style="font-family:var(--font-title);font-size:2rem;letter-spacing:4px;color:var(--accent-2);">' + escapeHtml(state.roomId) + '</div>' +
        '<h3 style="margin-top:16px;text-align:left;">Joueurs (' + players.length + '/10)</h3>' +
        '<div class="players-list">' + playersHtml + '</div>' +
        '<button id="btn-start-full" class="btn btn-success" style="width:100%;margin-top:20px;" ' + disabledAttr + '>' +
          '🚀 Lancer la partie complète' +
        '</button>' +
      '</div>' +
      '<div class="card">' +
        '<h2 style="font-family:var(--font-title);color:var(--accent);">🧪 Mode Test Libre (1 à 1)</h2>' +
        '<p style="color:var(--text-muted);font-size:0.9rem;margin-top:4px;">' +
          'Clique sur n\'importe quel mini-jeu ou mini-roue pour le tester immédiatement avec les joueurs connectés, puis revenir au lobby.' +
        '</p>' +
        '<div class="wheel-test-row">' +
          '<button class="btn btn-ghost test-wheel-btn" data-wheel="bonus" ' + disabledAttr + '>★ Tester Roue Bonus</button>' +
          '<button class="btn btn-ghost test-wheel-btn" data-wheel="trap" ' + disabledAttr + '>⚠️ Tester Roue Piège</button>' +
          '<button class="btn btn-ghost test-wheel-btn" data-wheel="event" ' + disabledAttr + '>❓ Tester Roue Événement</button>' +
        '</div>' +
        '<div class="test-grid">' + testCardsHtml + '</div>' +
      '</div>' +
    '</div>';

  const qrEl = document.getElementById("qr-target");
  if (qrEl && window.QRCode) {
    new window.QRCode(qrEl, { text: joinUrl, width: 170, height: 170 });
  }

  const startBtn = document.getElementById("btn-start-full");
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      audio.unlock();
      callFn("startGame", { roomId: state.roomId, resetPositions: true });
    });
  }

  container.querySelectorAll(".test-card").forEach(card => {
    card.addEventListener("click", () => {
      if (players.length < 2) return showToast("Connecte au moins 2 joueurs pour tester !");
      audio.unlock();
      callFn("startGame", { roomId: state.roomId, testGameId: Number(card.dataset.gid) });
    });
  });

  container.querySelectorAll(".test-wheel-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      audio.unlock();
      callFn("startGame", { roomId: state.roomId, testWheelType: btn.dataset.wheel });
    });
  });
}

// --- 2. PLATEAU 20 ÉCHELONS ---

function buildLaddersHtml(players, positionMap, deltaMap, showPop) {
  return players.map(p => {
    const pos = Math.max(0, Math.min(20, Number(
      positionMap && positionMap[p.uid] != null ? positionMap[p.uid] : p.pos || 0
    )));
    const labelPos = Math.max(0, Math.min(20, Number(p.pos || 0)));
    const bottomPct = posToBottomPct(pos);

    const ladderRaw = "./Party%20game%20assets/Ladder-" + p.color + ".png";
    const pawnRaw = "./Party%20game%20assets/Pion-" + p.color + ".png";
    const ladderKey = "L:" + ladderRaw;
    const pawnKey = "P:" + pawnRaw;
    const ladderSprite = getTrimmedSprite(ladderRaw, true);
    const pawnSprite = getTrimmedSprite(pawnRaw, false);

    const badges =
      (p.shield ? '<img src="assets/ui/badge-shield.png" title="Bouclier" />' : "") +
      (p.doubleMise ? '<img src="assets/ui/badge-double.png" title="Double Mise" />' : "") +
      (p.brake ? '<img src="assets/ui/badge-brake.png" title="Coup de frein" />' : "");

    const deltaInfo = deltaMap && deltaMap[p.uid];
    const deltaHtml = deltaInfo
      ? '<div class="pawn-delta-pop ' + deltaInfo.cls + (showPop ? " is-visible" : "") + '">' + escapeHtml(deltaInfo.text) + '</div>'
      : "";

    return '<div class="ladder-col">' +
      '<div class="ladder-track" data-trim-key="' + escapeHtml(ladderKey) + '">' +
        '<img class="ladder-img" data-trim-key="' + escapeHtml(ladderKey) + '" src="' + ladderSprite.url + '" alt="Échelle ' + escapeHtml(p.color) + '" />' +
        '<div class="pawn-wrap" data-uid="' + escapeHtml(p.uid) + '" style="bottom:' + bottomPct.toFixed(2) + '%;">' +
          deltaHtml +
          '<div class="pawn-badges">' + badges + '</div>' +
          '<img class="pawn-img" data-trim-key="' + escapeHtml(pawnKey) + '" src="' + pawnSprite.url + '" alt="' + escapeHtml(p.pseudo) + '" />' +
        '</div>' +
      '</div>' +
      '<div class="ladder-label" title="' + escapeHtml(p.pseudo) + '">' + escapeHtml(p.pseudo) + ' (' + labelPos + '/20)</div>' +
    '</div>';
  }).join("");
}

function renderChooseGameBoard(container, state, phaseKey) {
  const pub = state.pub;
  const players = getOrderedPlayers(pub);
  const useSideDock = players.length <= 4;
  const renderKey = phaseKey + "_CHOOSE_" + (useSideDock ? "S" : "B");
  if (renderKey === lastRenderedBoardKey && document.getElementById("board-choose-dock")) {
    scheduleLadderLayout();
    return;
  }
  lastRenderedBoardKey = renderKey;

  const cr = pub.currentRound || {};
  const active = pub.players && cr.activeUid ? pub.players[cr.activeUid] : null;
  const activeName = active && active.pseudo ? active.pseudo : "Joueur";
  const choices = cr.choices || [];
  const initSec = cr.deadline ? Math.max(0, Math.ceil((cr.deadline - Date.now()) / 1000)) : 10;
  const laddersHtml = buildLaddersHtml(players, null, null, false);
  const bonusBannerHtml = (cr.isBonusTurn && cr.bonusTurnNotice)
    ? '<div class="bonus-turn-banner">' + escapeHtml(cr.bonusTurnNotice) + '</div>'
    : "";

  if (useSideDock) {
    const cardsHtml = choices.map(id => {
      const g = MINIGAME_LIST.find(x => x.id === id);
      if (!g) return "";
      return '<div class="choose-game-card">' +
        '<img src="assets/minigames/' + g.thumb + '" alt="' + escapeHtml(g.name) + '" />' +
        '<div class="choose-game-title">' + escapeHtml(g.name) + '</div>' +
      '</div>';
    }).join("");

    container.innerHTML =
      '<div class="board-stage">' +
        '<div class="board-main has-side-dock">' +
          '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
          '<div id="board-choose-dock" class="choose-side-dock">' +
            bonusBannerHtml +
            '<div class="board-overlay-header" style="margin-bottom:6px;">' +
              '<span style="color:var(--accent-2);font-weight:700;font-size:0.85rem;">CHOIX DU MINI-JEU</span>' +
              '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
            '</div>' +
            '<h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.15rem;margin:0 0 6px;">Tour de ' + escapeHtml(activeName) + '</h2>' +
            '<div class="choose-game-row">' + cardsHtml + '</div>' +
            '<p style="color:var(--text-muted);font-size:0.8rem;margin:10px 0 0;">Choisis sur ton téléphone !</p>' +
          '</div>' +
        '</div>' +
      '</div>';
  } else {
    const chipsHtml = choices.map(id => {
      const g = MINIGAME_LIST.find(x => x.id === id);
      if (!g) return "";
      return '<div class="board-dock-game-chip">' +
        '<img src="assets/minigames/' + g.thumb + '" alt="' + escapeHtml(g.name) + '" />' +
        '<span>' + escapeHtml(g.name) + '</span>' +
      '</div>';
    }).join("");

    container.innerHTML =
      '<div class="board-stage">' +
        '<div class="board-main">' +
          '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
        '</div>' +
        '<div id="board-choose-dock" class="board-bottom-dock">' +
          '<div class="board-dock-info">' +
            bonusBannerHtml +
            '<h2 class="board-dock-title">Tour de ' + escapeHtml(activeName) + ' — Choix du mini-jeu</h2>' +
            '<p class="board-dock-summary">En attente du choix sur le téléphone…</p>' +
          '</div>' +
          '<div class="board-dock-thumbs">' + chipsHtml + '</div>' +
          '<div class="board-dock-actions">' +
            '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  scheduleLadderLayout();
}

// --- 2b. ÉCRAN DES RÈGLES AVANT CHAQUE MINI-JEU (EXCLUSIVEMENT LANCÉ PAR LE JOUEUR ACTIF) ---

function renderRulesBoard(container, state, phaseKey) {
  const pub = state.pub;
  const cr = pub.currentRound || {};
  const renderKey = phaseKey + "_RULES";
  if (renderKey === lastRenderedBoardKey && document.getElementById("tv-rules-card")) {
    return;
  }
  lastRenderedBoardKey = renderKey;

  const gid = Number(cr.gameId);
  const meta = MINIGAME_LIST.find(x => x.id === gid) || { id: gid, name: cr.name || `Mini-jeu #${gid}`, thumb: "" };
  const rules = MINIGAME_RULES[gid] || {
    category: "Mini-jeu",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Remporte la manche pour grimper sur ton échelle !",
    how: ["Suis les indications affichées sur ton téléphone et sur la TV."],
    scoring: "Les échelons sont distribués à la fin de la manche."
  };
  const active = pub.players && cr.activeUid ? pub.players[cr.activeUid] : null;
  const activeName = active && active.pseudo ? active.pseudo : "le joueur actif";
  const pawnRaw = active ? "./Party%20game%20assets/Pion-" + active.color + ".png" : "";
  const pawnKey = pawnRaw ? "P:" + pawnRaw : "";
  const pawnSprite = pawnRaw ? getTrimmedSprite(pawnRaw, false) : null;

  const betPillHtml = cr.afterRulesPhase === "BETTING"
    ? '<span class="rules-bet-pill">🎰 Paris ouverts juste après (5 s)</span>'
    : "";

  const howHtml = (rules.how || []).map(line => '<li>' + escapeHtml(line) + '</li>').join("");

  const bonusNotices = [];
  if (cr.isBonusTurn && cr.bonusTurnNotice) bonusNotices.push(cr.bonusTurnNotice);
  if (active && active.doubleMise) bonusNotices.push("×2 Double Mise actif pour " + activeName + " (+1 sur un gain de rôle)");
  if (active && active.shield) bonusNotices.push("🛡️ Bouclier actif pour " + activeName + " (absorbe le prochain recul)");

  const bonusNoticeHtml = bonusNotices.length > 0
    ? '<div class="rules-bonus-notice">' + bonusNotices.map(t => '<span>' + escapeHtml(t) + '</span>').join(" · ") + '</div>'
    : "";

  container.innerHTML =
    '<div class="rules-tv-shell" style="background-image:url(\'' + rules.bg + '\');">' +
      '<div id="tv-rules-card" class="rules-card-tv">' +
        '<div class="rules-tv-head">' +
          (meta.thumb
            ? '<img class="rules-thumb-tv" src="assets/minigames/' + meta.thumb + '" alt="' + escapeHtml(meta.name) + '" onerror="this.style.opacity=0.25" />'
            : "") +
          '<div class="rules-head-meta">' +
            '<div class="rules-badges-row">' +
              '<span class="rules-cat-pill">📖 Règles · ' + escapeHtml(rules.category) + '</span>' +
              betPillHtml +
            '</div>' +
            '<h1 class="rules-title-tv">' + escapeHtml(meta.name) + '</h1>' +
            '<div class="rules-active-player">' +
              (pawnSprite ? '<img data-trim-key="' + escapeHtml(pawnKey) + '" src="' + pawnSprite.url + '" alt="" />' : "") +
              '<span>Joueur actif : ' + escapeHtml(activeName) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        bonusNoticeHtml +
        '<div class="rules-tv-grid">' +
          '<div class="rules-box is-full">' +
            '<div class="rules-box-label">Objectif</div>' +
            '<p class="rules-box-text">' + escapeHtml(rules.goal) + '</p>' +
          '</div>' +
          '<div class="rules-box">' +
            '<div class="rules-box-label">Comment jouer</div>' +
            '<ul class="rules-list">' + howHtml + '</ul>' +
          '</div>' +
          '<div class="rules-box is-scoring">' +
            '<div class="rules-box-label">Gains & pertes d\'échelons</div>' +
            '<p class="rules-box-text">' + escapeHtml(rules.scoring) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="rules-tv-footer">' +
          '<span class="rules-wait-pill">⏳ En attente de ' + escapeHtml(activeName) + ' pour démarrer…</span>' +
          '<span class="rules-host-hint">Seul le joueur actif peut lancer depuis son téléphone</span>' +
        '</div>' +
      '</div>' +
    '</div>';
}

function renderResultBoard(container, state, phaseKey) {
  const pub = state.pub;
  const players = getOrderedPlayers(pub);
  const renderKey = phaseKey + "_RESULT";
  if (renderKey === lastRenderedBoardKey && document.getElementById("board-result-dock")) {
    scheduleLadderLayout();
    return;
  }
  lastRenderedBoardKey = renderKey;

  const cr = pub.currentRound || {};
  const res = cr.result || { summary: "", deltas: {}, bonusEvents: [] };
  const map = pub.players || {};

  const rowsHtml = Object.entries(res.deltas || {}).map(([uid, d]) => {
    const p = map[uid];
    const pseudo = p && p.pseudo ? p.pseudo : "Joueur";
    const sign = d > 0 ? "+" + d : String(d);
    const col = d > 0 ? "var(--success)" : d < 0 ? "var(--danger)" : "var(--text-muted)";
    return '<span class="player-pill">' + escapeHtml(pseudo) + ': <strong style="color:' + col + '">' + sign + '</strong></span>';
  }).join("");

  const eventsHtml = buildBonusEventsStripHtml(res.bonusEvents);
  const btnLabel = pub.testMode ? "🏠 Lobby" : "Suivant ➔";
  const initSec = Math.ceil(currentResultWaitMs / 1000);
  const posMap = animHasTriggered ? animTargetPositions : animStartPositions;
  const laddersHtml = buildLaddersHtml(players, posMap, animDeltaBadges, animHasTriggered);

  container.innerHTML =
    '<div class="board-stage">' +
      '<div class="board-main">' +
        '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
      '</div>' +
      '<div id="board-result-dock" class="board-bottom-dock">' +
        '<div class="board-dock-info">' +
          '<h2 class="board-dock-title">' + escapeHtml(cr.name || "Résultat") + '</h2>' +
          '<p class="board-dock-summary">' + escapeHtml(res.summary || "") + '</p>' +
          '<div class="board-dock-deltas">' + rowsHtml + '</div>' +
          eventsHtml +
        '</div>' +
        '<div class="board-dock-actions">' +
          '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
          '<button id="btn-skip-phase" class="btn btn-cyan" type="button">' + btnLabel + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  scheduleLadderLayout();

  const skipBtn = document.getElementById("btn-skip-phase");
  if (skipBtn) {
    skipBtn.addEventListener("click", () => {
      skipBtn.disabled = true;
      clearPhaseTimer();
      callFn("advancePhase", { roomId: state.roomId });
    });
  }
}

function renderWheelCardBoard(container, state, phaseKey) {
  const pub = state.pub;
  const w = pub.activeWheel;
  if (!w) return;

  const renderKey = phaseKey + "_WCARD";
  if (renderKey === lastRenderedBoardKey && document.getElementById("board-wheel-card")) {
    syncWheelTimerUi();
    scheduleLadderLayout();
    return;
  }
  lastRenderedBoardKey = renderKey;

  const players = getOrderedPlayers(pub);
  const typeMeta = WHEEL_TYPE_META[w.type] || WHEEL_TYPE_META.event;
  const eff = w.effect || {};
  const details = WHEEL_EFFECT_DETAILS[eff.id] || {
    tag: "Effet de roue",
    rule: eff.desc || "Effet spécial appliqué immédiatement sur la partie.",
    note: ""
  };
  const targetPlayer = pub.players && w.uid ? pub.players[w.uid] : null;
  const pawnRaw = targetPlayer ? "./Party%20game%20assets/Pion-" + targetPlayer.color + ".png" : "";
  const pawnKey = pawnRaw ? "P:" + pawnRaw : "";
  const pawnSprite = pawnRaw ? getTrimmedSprite(pawnRaw, false) : null;
  const remainingWheels = Array.isArray(pub.wheelQueue) ? pub.wheelQueue.length : 0;
  const initSec = Math.max(0, Math.ceil(wheelRemainingMs / 1000));
  const laddersHtml = buildLaddersHtml(players, animStartPositions, null, false);

  const wheelEventsBoxHtml = (Array.isArray(w.bonusEvents) && w.bonusEvents.length > 0)
    ? '<div class="wheel-events-box">' +
        '<div class="wheel-box-label">Bonus déclenché</div>' +
        buildBonusEventsStripHtml(w.bonusEvents) +
      '</div>'
    : "";

  container.innerHTML =
    '<div class="board-stage">' +
      '<div class="board-main">' +
        '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
        '<div id="wheel-backdrop" class="board-overlay-backdrop">' +
          '<div id="board-wheel-card" class="arena-panel board-overlay-card wheel-overlay-card ' + typeMeta.cls + '">' +
            '<div class="wheel-overlay-grid">' +
              '<div class="wheel-visual-col">' +
                '<span class="wheel-type-badge ' + typeMeta.cls + '">' + typeMeta.label + '</span>' +
                '<img class="wheel-img" src="assets/ui/' + typeMeta.img + '" alt="Roue ' + escapeHtml(w.type) + '" />' +
                '<div class="wheel-player-pill">' +
                  (pawnSprite ? '<img data-trim-key="' + escapeHtml(pawnKey) + '" src="' + pawnSprite.url + '" alt="" />' : "") +
                  '<span>' + escapeHtml(w.pseudo || "Joueur") + '</span>' +
                '</div>' +
              '</div>' +
              '<div class="wheel-info-col">' +
                '<div class="wheel-effect-head">' +
                  '<h2 class="wheel-effect-title">' + escapeHtml(eff.label || "Effet spécial") + '</h2>' +
                  '<span class="wheel-tag-pill">' + escapeHtml(details.tag) + '</span>' +
                '</div>' +
                '<div class="wheel-detail-box">' +
                  '<div class="wheel-box-label">Ce qui vient de se passer</div>' +
                  '<p class="wheel-detail-text">' + escapeHtml(w.detail || eff.desc || "") + '</p>' +
                '</div>' +
                wheelEventsBoxHtml +
                '<div class="wheel-explain-box">' +
                  '<div class="wheel-box-label">Règle détaillée</div>' +
                  '<p class="wheel-explain-text">' + escapeHtml(details.rule) + '</p>' +
                  (details.note ? '<p class="wheel-note-text">ℹ️ ' + escapeHtml(details.note) + '</p>' : "") +
                '</div>' +
                (remainingWheels > 0
                  ? '<p class="wheel-queue-hint">⏳ Encore ' + remainingWheels + ' autre' + (remainingWheels > 1 ? "s" : "") + ' roue' + (remainingWheels > 1 ? "s" : "") + ' en attente après celle-ci.</p>'
                  : "") +
              '</div>' +
            '</div>' +
            '<div class="wheel-progress-track">' +
              '<div id="wheel-progress-fill" class="wheel-progress-fill"></div>' +
            '</div>' +
            '<div class="wheel-actions-row">' +
              '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
              '<button id="btn-wheel-peek" class="btn btn-ghost" type="button">👁 Voir l\'échelle</button>' +
              '<button id="btn-wheel-pause" class="btn btn-ghost" type="button">⏸ Pause</button>' +
              '<button id="btn-skip-phase" class="btn btn-cyan" type="button">Voir le déplacement ➔</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="wheel-peek-dock" class="board-bottom-dock" style="display:none;">' +
        '<div class="board-dock-info">' +
          '<h2 class="board-dock-title">' + typeMeta.label + ' — ' + escapeHtml(eff.label || "") + '</h2>' +
          '<p class="board-dock-summary">' + escapeHtml(w.detail || eff.desc || "") + '</p>' +
        '</div>' +
        '<div class="board-dock-actions">' +
          '<button id="btn-wheel-unpeek" class="btn btn-ghost" type="button">📋 Réafficher</button>' +
          '<button id="btn-wheel-go-move" class="btn btn-cyan" type="button">Déplacer ➔</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  syncWheelTimerUi();
  scheduleLadderLayout();

  document.getElementById("btn-wheel-pause")?.addEventListener("click", () => {
    wheelPaused = !wheelPaused;
    wheelLastTickAt = performance.now();
    syncWheelTimerUi();
  });

  document.getElementById("btn-wheel-peek")?.addEventListener("click", () => {
    wheelCardHidden = true;
    syncWheelTimerUi();
  });

  document.getElementById("btn-wheel-unpeek")?.addEventListener("click", () => {
    wheelCardHidden = false;
    syncWheelTimerUi();
  });

  document.getElementById("btn-skip-phase")?.addEventListener("click", () => {
    enterWheelMoveStage();
  });

  document.getElementById("btn-wheel-go-move")?.addEventListener("click", () => {
    enterWheelMoveStage();
  });
}

function renderWheelMoveBoard(container, state) {
  const pub = state.pub;
  const w = pub.activeWheel || {};
  const eff = w.effect || {};
  const typeMeta = WHEEL_TYPE_META[w.type] || WHEEL_TYPE_META.event;
  const players = getOrderedPlayers(pub);
  const posMap = animHasTriggered ? animTargetPositions : animStartPositions;
  const laddersHtml = buildLaddersHtml(players, posMap, animDeltaBadges, animHasTriggered);
  const eventsHtml = buildBonusEventsStripHtml(w.bonusEvents);
  const btnLabel = pub.testMode ? "🏠 Lobby" : "Suivant ➔";
  const initSec = Math.ceil((wheelHasMovement ? WHEEL_MOVE_MS : WHEEL_BADGE_MS) / 1000);

  container.innerHTML =
    '<div class="board-stage">' +
      '<div class="board-main">' +
        '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
      '</div>' +
      '<div id="wheel-move-dock" class="board-bottom-dock">' +
        '<div class="board-dock-info">' +
          '<h2 class="board-dock-title">' + typeMeta.label + ' — ' + escapeHtml(eff.label || "Effet appliqué") + '</h2>' +
          '<p class="board-dock-summary">' + escapeHtml(w.detail || eff.desc || "") + '</p>' +
          eventsHtml +
        '</div>' +
        '<div class="board-dock-actions">' +
          '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
          '<button id="btn-skip-phase" class="btn btn-cyan" type="button">' + btnLabel + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  scheduleLadderLayout();

  const skipBtn = document.getElementById("btn-skip-phase");
  if (skipBtn) {
    skipBtn.addEventListener("click", () => {
      skipBtn.disabled = true;
      clearPhaseTimer();
      saveKnownPositions(pub);
      callFn("advancePhase", { roomId: state.roomId });
    });
  }
}

// --- 3. PARIS & VICTOIRE ---

function renderBetting(container, state) {
  const cr = state.pub.currentRound || {};
  const active = state.pub.players && cr.activeUid ? state.pub.players[cr.activeUid] : null;
  const activeName = active && active.pseudo ? active.pseudo : "Joueur";

  container.innerHTML =
    '<div class="arena-tv" style="background-image:url(\'assets/minigames/bg-arcade-tv.webp\');">' +
      '<div class="arena-panel">' +
        '<div class="timer-pill">🎰 FAITES VOS JEUX (5 s)</div>' +
        '<h1 style="font-family:var(--font-title);font-size:2.4rem;">' + escapeHtml(cr.name || "") + '</h1>' +
        '<p style="font-size:1.2rem;margin-top:10px;">Joueur actif : <strong style="color:var(--accent);">' + escapeHtml(activeName) + '</strong></p>' +
        '<p style="color:var(--text-muted);margin-top:8px;">Paris enregistrés : <strong>' + (cr.betsCount || 0) + '</strong> (Réussite = +1 / Raté = -1)</p>' +
      '</div>' +
    '</div>';
}

function renderVictory(container, state) {
  const map = state.pub.players || {};
  const winners = (state.pub.winners || []).map(u => map[u]).filter(Boolean);

  const winnersHtml = winners.map(w => {
    return '<div class="player-pill" style="font-size:1.4rem;padding:12px 20px;">' +
      '<img src="./Party%20game%20assets/Pion-' + escapeHtml(w.color) + '.png" style="width:44px;height:44px;" />' +
      '<span>' + escapeHtml(w.pseudo) + '</span>' +
    '</div>';
  }).join("");

  container.innerHTML =
    '<div class="arena-tv" style="background-image:url(\'./Party%20game%20assets/Background.png\');">' +
      '<div class="arena-panel">' +
        '<h1 style="font-family:var(--font-title);font-size:3rem;color:var(--accent);">🏆 VICTOIRE !</h1>' +
        '<div class="players-list" style="justify-content:center;margin:20px 0;">' + winnersHtml + '</div>' +
        '<button id="btn-victory-lobby" class="btn btn-success" type="button">🏠 Retour au Lobby</button>' +
      '</div>' +
    '</div>';

  const lobbyBtn = document.getElementById("btn-victory-lobby");
  if (lobbyBtn) {
    lobbyBtn.addEventListener("click", () => {
      callFn("returnToLobby", { roomId: state.roomId });
    });
  }
}
