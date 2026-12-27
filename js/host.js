/**
 * SBEUL PARTY — Écran Hôte (TV / PC / Tablette)
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js?v=4";
import * as cat3 from "./minigames/cat3-collectif.js";
import * as cat4 from "./minigames/cat4-duels.js";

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
let lastPhaseKey = null;
let fsListenerBound = false;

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

  // Place le bouton dans la barre du haut (à gauche du bouton Son / Lobby)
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

export function renderHost(container, state) {
  ensureFullscreenButton(container);

  const pub = state.pub;
  const roundId = pub.currentRound && pub.currentRound.roundId ? pub.currentRound.roundId : "";
  const effectId = pub.activeWheel && pub.activeWheel.effect && pub.activeWheel.effect.id ? pub.activeWheel.effect.id : "";
  const phaseKey = [pub.phase, roundId, effectId].join("_");

  // Gestion audio + timers automatiques uniquement lors d'un changement de phase
  if (phaseKey !== lastPhaseKey) {
    clearPhaseTimer();
    lastPhaseKey = phaseKey;
    handlePhaseTransition(pub, state.roomId);
  }

  switch (pub.phase) {
    case "LOBBY":
      return renderLobby(container, state);
    case "CHOOSE_GAME":
      return renderBoardWithOverlay(container, state, buildChooseGameOverlay(pub));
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
      return renderBoardWithOverlay(container, state, buildResultOverlay(pub));
    case "WHEELS":
      return renderBoardWithOverlay(container, state, buildWheelOverlay(pub));
    case "VICTORY":
      return renderVictory(container, state);
    default:
      container.innerHTML = '<div class="card">Phase inconnue : ' + pub.phase + '</div>';
  }
}

function handlePhaseTransition(pub, roomId) {
  if (pub.phase === "LOBBY") {
    audio.playBgm("bgm-social.mp3", 0.35);
  } else if (pub.phase === "CHOOSE_GAME") {
    audio.playBgm(getBoardBgm(pub), 0.45);
    const deadline = pub.currentRound && pub.currentRound.deadline ? pub.currentRound.deadline : Date.now() + 10000;
    const delay = Math.max(500, deadline - Date.now());
    phaseTimer = setTimeout(() => {
      callFn("selectMinigame", { roomId }).catch(() => {});
    }, delay);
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
    phaseTimer = setTimeout(() => {
      callFn("advancePhase", { roomId }).catch(() => {});
    }, 5500);
  } else if (pub.phase === "WHEELS" && pub.activeWheel) {
    audio.playWheelJingle(pub.activeWheel.type);
    phaseTimer = setTimeout(() => {
      callFn("advancePhase", { roomId }).catch(() => {});
    }, 5000);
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
        '<img src="./Party%20game%20assets/Pion-' + p.color + '.png" alt="' + p.color + '" />' +
        '<span>' + p.pseudo + '</span>' +
      '</div>';
    }).join("");
  }

  const testCardsHtml = MINIGAME_LIST.map(g => {
    return '<div class="test-card" data-gid="' + g.id + '">' +
      '<img src="assets/minigames/' + g.thumb + '" alt="' + g.name + '" onerror="this.style.opacity=0.2" />' +
      '<span>' + g.name + '</span>' +
    '</div>';
  }).join("");

  container.innerHTML =
    '<div class="lobby-grid">' +
      '<div class="card" style="text-align:center;">' +
        '<img src="assets/ui/logo-title.png" alt="Sbeul Party" style="max-width:260px;margin-bottom:8px;" onerror="this.style.display=\'none\'" />' +
        '<p style="color:var(--text-muted);font-size:0.9rem;">Scanne pour rejoindre sur mobile</p>' +
        '<div id="qr-target" class="qr-box"></div>' +
        '<div style="font-family:var(--font-title);font-size:2rem;letter-spacing:4px;color:var(--accent-2);">' + state.roomId + '</div>' +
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

  // Génération QR Code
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

// --- 2. PLATEAU 20 ÉCHELONS + OVERLAYS ---

function renderBoardWithOverlay(container, state, overlayHtml) {
  const players = getOrderedPlayers(state.pub);

  const laddersHtml = players.map(p => {
    const bottomPct = 6 + (p.pos / 20) * 82;
    const badges =
      (p.shield ? '<img src="assets/ui/badge-shield.png" title="Bouclier" />' : "") +
      (p.doubleMise ? '<img src="assets/ui/badge-double.png" title="Double Mise" />' : "") +
      (p.brake ? '<img src="assets/ui/badge-brake.png" title="Coup de frein" />' : "");

    return '<div class="ladder-col">' +
      '<div class="pawn-wrap" style="bottom:' + bottomPct + '%;">' +
        '<div class="pawn-badges">' + badges + '</div>' +
        '<img class="pawn-img" src="./Party%20game%20assets/Pion-' + p.color + '.png" alt="' + p.pseudo + '" />' +
      '</div>' +
      '<img class="ladder-img" src="./Party%20game%20assets/Ladder-' + p.color + '.png" alt="Échelle ' + p.color + '" />' +
      '<div class="ladder-label">' + p.pseudo + ' (' + p.pos + '/20)</div>' +
    '</div>';
  }).join("");

  container.innerHTML =
    '<div class="board-stage">' +
      '<div class="ladders-row">' + laddersHtml + '</div>' +
      overlayHtml +
    '</div>';

  const skipBtn = document.getElementById("btn-skip-phase");
  if (skipBtn) {
    skipBtn.addEventListener("click", () => {
      clearPhaseTimer();
      callFn("advancePhase", { roomId: state.roomId });
    });
  }
}

function buildChooseGameOverlay(pub) {
  const cr = pub.currentRound || {};
  const active = pub.players && cr.activeUid ? pub.players[cr.activeUid] : null;
  const activeName = active && active.pseudo ? active.pseudo : "Joueur";
  const choices = cr.choices || [];

  const choicesHtml = choices.map(id => {
    const g = MINIGAME_LIST.find(x => x.id === id);
    if (!g) return "";
    return '<div class="card" style="width:180px;text-align:center;">' +
      '<img src="assets/minigames/' + g.thumb + '" style="width:120px;border-radius:12px;" />' +
      '<div style="font-family:var(--font-title);margin-top:8px;">' + g.name + '</div>' +
    '</div>';
  }).join("");

  return '<div class="arena-panel" style="margin-top:12px;">' +
    '<h2 style="font-family:var(--font-title);color:var(--accent);">' +
      'Tour de ' + activeName + ' — Choix du mini-jeu (10 s)' +
    '</h2>' +
    '<div style="display:flex;justify-content:center;gap:20px;margin-top:14px;">' +
      choicesHtml +
    '</div>' +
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
    return '<span class="player-pill">' + pseudo + ': <strong style="color:' + col + '">' + sign + '</strong></span>';
  }).join("");

  const title = cr.name || "Résultat";
  const btnLabel = pub.testMode ? "🏠 Retour au Lobby" : "Suivant ➔";

  return '<div class="arena-panel" style="margin-top:12px;">' +
    '<h2 style="font-family:var(--font-title);color:var(--accent);">' + title + '</h2>' +
    '<p style="font-size:1.25rem;margin:8px 0 14px;">' + (res.summary || "") + '</p>' +
    '<div class="players-list" style="justify-content:center;">' + rowsHtml + '</div>' +
    '<button id="btn-skip-phase" class="btn btn-cyan" style="margin-top:16px;">' + btnLabel + '</button>' +
  '</div>';
}

function buildWheelOverlay(pub) {
  const w = pub.activeWheel;
  if (!w) return "";
  const imgMap = {
    bonus: "wheel-bonus.png",
    trap: "wheel-trap.png",
    event: "wheel-event.png"
  };
  const imgSrc = imgMap[w.type] || "wheel-event.png";
  const btnLabel = pub.testMode ? "🏠 Retour au Lobby" : "Continuer ➔";

  return '<div class="arena-panel" style="margin-top:12px;">' +
    '<h2 style="font-family:var(--font-title);color:var(--accent);">🎡 Mini-Roue pour ' + w.pseudo + ' !</h2>' +
    '<img class="wheel-img" src="assets/ui/' + imgSrc + '" alt="Roue ' + w.type + '" />' +
    '<h3 style="font-family:var(--font-title);font-size:1.6rem;margin-top:8px;">' + w.effect.label + '</h3>' +
    '<p style="color:var(--text-muted);margin:6px 0 14px;">' + w.detail + '</p>' +
    '<button id="btn-skip-phase" class="btn btn-cyan">' + btnLabel + '</button>' +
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
        '<h1 style="font-family:var(--font-title);font-size:2.4rem;">' + (cr.name || "") + '</h1>' +
        '<p style="font-size:1.2rem;margin-top:10px;">Joueur actif : <strong style="color:var(--accent);">' + activeName + '</strong></p>' +
        '<p style="color:var(--text-muted);margin-top:8px;">Paris enregistrés : <strong>' + (cr.betsCount || 0) + '</strong> (Réussite = +1 / Raté = -1)</p>' +
      '</div>' +
    '</div>';
}

function renderVictory(container, state) {
  const map = state.pub.players || {};
  const winners = (state.pub.winners || []).map(u => map[u]).filter(Boolean);

  const winnersHtml = winners.map(w => {
    return '<div class="player-pill" style="font-size:1.4rem;padding:12px 20px;">' +
      '<img src="./Party%20game%20assets/Pion-' + w.color + '.png" style="width:44px;height:44px;" />' +
      '<span>' + w.pseudo + '</span>' +
    '</div>';
  }).join("");

  container.innerHTML =
    '<div class="arena-tv" style="background-image:url(\'./Party%20game%20assets/Background.png\');">' +
      '<div class="arena-panel">' +
        '<h1 style="font-family:var(--font-title);font-size:3rem;color:var(--accent);">🏆 VICTOIRE !</h1>' +
        '<div class="players-list" style="justify-content:center;margin:20px 0;">' + winnersHtml + '</div>' +
        '<button id="btn-victory-lobby" class="btn btn-success">🏠 Retour au Lobby</button>' +
      '</div>' +
    '</div>';

  const lobbyBtn = document.getElementById("btn-victory-lobby");
  if (lobbyBtn) {
    lobbyBtn.addEventListener("click", () => {
      callFn("returnToLobby", { roomId: state.roomId });
    });
  }
}
