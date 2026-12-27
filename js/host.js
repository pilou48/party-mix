/**
 * SBEUL PARTY — Écran Hôte (TV / PC / Tablette)
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js?v=10";
import * as cat3 from "./minigames/cat3-collectif.js?v=3";
import * as cat4 from "./minigames/cat4-duels.js?v=2";

// --- Réglages rapides plateau & roues ---
const BOARD_SLOT0_PCT = 3.2;     // Centre vertical de l'échelon 0 (bas de l'échelle recadrée)
const BOARD_SLOT20_PCT = 96.8;   // Centre vertical de l'échelon 20 (haut de l'échelle recadrée)
const WHEEL_DISPLAY_MS = 12000;  // Durée d'affichage de l'écran de tirage de roue (12 s)
const RESULT_DISPLAY_MS = 5500;  // Durée d'affichage des scores d'une manche

const MINIGAME_LIST = [
  { id: 1,  name: "1. Vérité du Groupe",        thumb: "thumb-01.webp" },
  { id: 2,  name: "2. Tu Connais tes Potes ?",  thumb: "thumb-02.webp" },
  { id: 3,  name: "3. Flappy Climb",            thumb: "thumb-03.webp" },
  { id: 4,  name: "4. Réflexe Éclair",          thumb: "thumb-04.webp" },
  { id: 5,  name: "5. Mémoire 9 Cartes",        thumb: "thumb-05.webp" },
  { id: 6,  name: "6. Le Chrono Aveugle",       thumb: "thumb-06.webp" },
  { id: 7,  name: "7. Piège des Couleurs",      thumb: "thumb-07.webp" },
  { id: 8,  name: "8. Calcul Express",          thumb: "thumb-08.webp" },
  { id: 9,  name: "9. Le Funambule",            thumb: "thumb-09.webp" },
  { id: 10, name: "10. Le Mime — Animaux",      thumb: "thumb-10.webp" },
  { id: 11, name: "11. Pictionary — Objets",    thumb: "thumb-11.webp" },
  { id: 12, name: "12. Quiz Buzzer",            thumb: "thumb-12.webp" },
  { id: 13, name: "13. Pierre-Feuille-Ciseaux", thumb: "thumb-13.webp" },
  { id: 14, name: "14. Clavier Fou",            thumb: "thumb-14.webp" },
  { id: 15, name: "15. La Bombe",               thumb: "thumb-15.webp" }
];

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
let boardCountdownInterval = null;
let lastPhaseKey = null;
let lastRenderedBoardKey = null;
let fsListenerBound = false;

// État minuterie roue (avec support Pause / Reprendre)
let wheelPaused = false;
let wheelRemainingMs = WHEEL_DISPLAY_MS;
let wheelLastTickAt = 0;

// Cache de recadrage automatique des sprites (échelles & pions)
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

function getTrimmedSpriteUrl(src) {
  if (trimmedSpriteCache.has(src)) return trimmedSpriteCache.get(src);
  if (trimmedSpritePending.has(src)) return src;

  trimmedSpritePending.add(src);
  const img = new Image();
  img.onload = () => {
    try {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      if (!natW || !natH) {
        trimmedSpriteCache.set(src, src);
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

      let minX = sw, minY = sh, maxX = -1, maxY = -1;
      for (let y = 0; y < sh; y++) {
        const row = y * sw * 4;
        for (let x = 0; x < sw; x++) {
          if (data[row + x * 4 + 3] > 60) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      let finalUrl = src;
      if (maxX >= minX && maxY >= minY) {
        const rx = natW / sw;
        const ry = natH / sh;
        const cx = Math.max(0, Math.floor(minX * rx));
        const cy = Math.max(0, Math.floor(minY * ry));
        const cw = Math.min(natW - cx, Math.ceil((maxX - minX + 1) * rx));
        const ch = Math.min(natH - cy, Math.ceil((maxY - minY + 1) * ry));
        if (cw >= 8 && ch >= 8 && (cw < natW - 2 || ch < natH - 2)) {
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

      trimmedSpriteCache.set(src, finalUrl);
      if (finalUrl !== src) {
        document.querySelectorAll("img[data-trim-src]").forEach(el => {
          if (el.getAttribute("data-trim-src") === src) el.src = finalUrl;
        });
      }
    } catch (_) {
      trimmedSpriteCache.set(src, src);
    } finally {
      trimmedSpritePending.delete(src);
    }
  };
  img.onerror = () => {
    trimmedSpritePending.delete(src);
    trimmedSpriteCache.set(src, src);
  };
  img.src = src;
  return src;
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

function ensureFullscreenButton(container) {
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

function syncWheelTimerUi() {
  const timerEl = document.getElementById("board-phase-timer");
  const fillEl = document.getElementById("wheel-progress-fill");
  const pauseBtn = document.getElementById("btn-wheel-pause");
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
}

function startWheelCountdown(roomId) {
  wheelPaused = false;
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
      callFn("advancePhase", { roomId }).catch(() => {});
    }
  }, 150);
}

export function renderHost(container, state) {
  ensureFullscreenButton(container);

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
    handlePhaseTransition(pub, state.roomId);
  }

  switch (pub.phase) {
    case "LOBBY":
      return renderLobby(container, state);
    case "CHOOSE_GAME":
      return renderBoardWithOverlay(container, state, buildChooseGameOverlay(pub), phaseKey, "board-choose-card");
    case "BETTING":
      return renderBetting(container, state);
    case "PLAYING": {
      if (!pub.currentRound) {
        container.innerHTML = '<div class="card">Manche introuvable.</div>';
        return;
      }
      const mod = getCategoryModule(pub.currentRound.gameId);
      return mod.renderTv(container, state, { callFn, audio });
    }
    case "ROUND_RESULT":
      return renderBoardWithOverlay(container, state, buildResultOverlay(pub), phaseKey, "board-result-card");
    case "WHEELS":
      return renderBoardWithOverlay(container, state, buildWheelOverlay(pub), phaseKey, "board-wheel-card");
    case "VICTORY":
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
    audio.playScoresJingle();
    audio.playBgm(getBoardBgm(pub), 0.35);
    startBoardCountdown(RESULT_DISPLAY_MS, () => {
      callFn("advancePhase", { roomId }).catch(() => {});
    });
  } else if (pub.phase === "WHEELS" && pub.activeWheel) {
    audio.playWheelJingle(pub.activeWheel.type);
    startWheelCountdown(roomId);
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

// --- 2. PLATEAU 20 ÉCHELONS + OVERLAYS SUPERPOSÉS ---

function buildLaddersHtml(players) {
  return players.map(p => {
    const pos = Math.max(0, Math.min(20, Number(p.pos || 0)));
    const bottomPct = BOARD_SLOT0_PCT + (pos / 20) * (BOARD_SLOT20_PCT - BOARD_SLOT0_PCT);
    const ladderRaw = "./Party%20game%20assets/Ladder-" + p.color + ".png";
    const pawnRaw = "./Party%20game%20assets/Pion-" + p.color + ".png";
    const ladderSrc = getTrimmedSpriteUrl(ladderRaw);
    const pawnSrc = getTrimmedSpriteUrl(pawnRaw);
    const badges =
      (p.shield ? '<img src="assets/ui/badge-shield.png" title="Bouclier" />' : "") +
      (p.doubleMise ? '<img src="assets/ui/badge-double.png" title="Double Mise" />' : "") +
      (p.brake ? '<img src="assets/ui/badge-brake.png" title="Coup de frein" />' : "");

    return '<div class="ladder-col">' +
      '<div class="ladder-track">' +
        '<img class="ladder-img" data-trim-src="' + escapeHtml(ladderRaw) + '" src="' + ladderSrc + '" alt="Échelle ' + escapeHtml(p.color) + '" />' +
        '<div class="pawn-wrap" style="bottom:' + bottomPct.toFixed(2) + '%;">' +
          '<div class="pawn-badges">' + badges + '</div>' +
          '<img class="pawn-img" data-trim-src="' + escapeHtml(pawnRaw) + '" src="' + pawnSrc + '" alt="' + escapeHtml(p.pseudo) + '" />' +
        '</div>' +
      '</div>' +
      '<div class="ladder-label" title="' + escapeHtml(p.pseudo) + '">' + escapeHtml(p.pseudo) + ' (' + pos + '/20)</div>' +
    '</div>';
  }).join("");
}

function renderBoardWithOverlay(container, state, overlayHtml, phaseKey, cardId) {
  const players = getOrderedPlayers(state.pub);
  const laddersHtml = buildLaddersHtml(players);

  // Ne pas reconstruire la popup si la phase n'a pas changé (conserve l'animation roue et la pause)
  if (phaseKey === lastRenderedBoardKey && cardId && document.getElementById(cardId)) {
    const rowEl = container.querySelector(".ladders-row");
    if (rowEl) {
      rowEl.setAttribute("data-count", String(players.length));
      rowEl.innerHTML = laddersHtml;
    }
    if (cardId === "board-wheel-card") syncWheelTimerUi();
    return;
  }

  lastRenderedBoardKey = phaseKey;
  const backdropHtml = overlayHtml
    ? '<div class="board-overlay-backdrop">' + overlayHtml + '</div>'
    : "";

  container.innerHTML =
    '<div class="board-stage">' +
      '<div class="ladders-row" data-count="' + players.length + '">' + laddersHtml + '</div>' +
      backdropHtml +
    '</div>';

  if (cardId === "board-wheel-card") syncWheelTimerUi();

  const skipBtn = document.getElementById("btn-skip-phase");
  if (skipBtn) {
    skipBtn.addEventListener("click", () => {
      skipBtn.disabled = true;
      clearPhaseTimer();
      callFn("advancePhase", { roomId: state.roomId });
    });
  }

  const pauseBtn = document.getElementById("btn-wheel-pause");
  if (pauseBtn) {
    pauseBtn.addEventListener("click", () => {
      wheelPaused = !wheelPaused;
      wheelLastTickAt = performance.now();
      syncWheelTimerUi();
    });
  }
}

function buildChooseGameOverlay(pub) {
  const cr = pub.currentRound || {};
  const active = pub.players && cr.activeUid ? pub.players[cr.activeUid] : null;
  const activeName = active && active.pseudo ? active.pseudo : "Joueur";
  const choices = cr.choices || [];
  const initSec = cr.deadline ? Math.max(0, Math.ceil((cr.deadline - Date.now()) / 1000)) : 10;

  const choicesHtml = choices.map(id => {
    const g = MINIGAME_LIST.find(x => x.id === id);
    if (!g) return "";
    return '<div class="choose-game-card">' +
      '<img src="assets/minigames/' + g.thumb + '" alt="' + escapeHtml(g.name) + '" />' +
      '<div class="choose-game-title">' + escapeHtml(g.name) + '</div>' +
    '</div>';
  }).join("");

  return '<div id="board-choose-card" class="arena-panel board-overlay-card">' +
    '<div class="board-overlay-header">' +
      '<h2 style="font-family:var(--font-title);color:var(--accent);margin:0;">' +
        'Tour de ' + escapeHtml(activeName) + ' — Choix du mini-jeu' +
      '</h2>' +
      '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
    '</div>' +
    '<div class="choose-game-row">' + choicesHtml + '</div>' +
  '</div>';
}

function buildResultOverlay(pub) {
  const cr = pub.currentRound || {};
  const res = cr.result || { summary: "", deltas: {} };
  const map = pub.players || {};

  const rowsHtml = Object.entries(res.deltas || {}).map(([uid, d]) => {
    const p = map[uid];
    const pseudo = p && p.pseudo ? p.pseudo : "Joueur";
    const sign = d > 0 ? "+" + d : String(d);
    const col = d > 0 ? "var(--success)" : d < 0 ? "var(--danger)" : "var(--text-muted)";
    return '<span class="player-pill">' + escapeHtml(pseudo) + ': <strong style="color:' + col + '">' + sign + '</strong></span>';
  }).join("");

  const title = cr.name || "Résultat";
  const btnLabel = pub.testMode ? "🏠 Retour au Lobby" : "Suivant ➔";
  const initSec = Math.ceil(RESULT_DISPLAY_MS / 1000);

  return '<div id="board-result-card" class="arena-panel board-overlay-card">' +
    '<div class="board-overlay-header">' +
      '<h2 style="font-family:var(--font-title);color:var(--accent);margin:0;">' + escapeHtml(title) + '</h2>' +
      '<span id="board-phase-timer" class="timer-pill board-timer-pill">' + initSec + ' s</span>' +
    '</div>' +
    '<p style="font-size:1.2rem;margin:6px 0 14px;">' + escapeHtml(res.summary || "") + '</p>' +
    '<div class="players-list" style="justify-content:center;">' + rowsHtml + '</div>' +
    '<button id="btn-skip-phase" class="btn btn-cyan" style="margin-top:16px;" type="button">' + btnLabel + '</button>' +
  '</div>';
}

function buildWheelOverlay(pub) {
  const w = pub.activeWheel;
  if (!w) return "";
  const typeMeta = WHEEL_TYPE_META[w.type] || WHEEL_TYPE_META.event;
  const eff = w.effect || {};
  const details = WHEEL_EFFECT_DETAILS[eff.id] || {
    tag: "Effet de roue",
    rule: eff.desc || "Effet spécial appliqué immédiatement sur la partie.",
    note: ""
  };
  const player = pub.players && w.uid ? pub.players[w.uid] : null;
  const pawnSrc = player ? getTrimmedSpriteUrl("./Party%20game%20assets/Pion-" + player.color + ".png") : "";
  const remainingWheels = Array.isArray(pub.wheelQueue) ? pub.wheelQueue.length : 0;
  const btnLabel = pub.testMode ? "🏠 Retour au Lobby" : "Continuer ➔";
  const initSec = Math.max(0, Math.ceil(wheelRemainingMs / 1000));

  return '<div id="board-wheel-card" class="arena-panel board-overlay-card wheel-overlay-card ' + typeMeta.cls + '">' +
    '<div class="wheel-overlay-grid">' +
      '<div class="wheel-visual-col">' +
        '<span class="wheel-type-badge ' + typeMeta.cls + '">' + typeMeta.label + '</span>' +
        '<img class="wheel-img" src="assets/ui/' + typeMeta.img + '" alt="Roue ' + escapeHtml(w.type) + '" />' +
        '<div class="wheel-player-pill">' +
          (pawnSrc ? '<img data-trim-src="' + escapeHtml("./Party%20game%20assets/Pion-" + player.color + ".png") + '" src="' + pawnSrc + '" alt="" />' : "") +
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
      '<button id="btn-wheel-pause" class="btn btn-ghost" type="button">⏸ Pause</button>' +
      '<button id="btn-skip-phase" class="btn btn-cyan" type="button">' + btnLabel + '</button>' +
    '</div>' +
  '</div>';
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
