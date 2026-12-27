/**
 * SBEUL PARTY — Écran Hôte (TV / PC)
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js";
import * as cat3 from "./minigames/cat3-collectif.js";
import * as cat4 from "./minigames/cat4-duels.js";

const MINIGAME_LIST = [
  { id: 1,  name: "1. Vérité du Groupe",     thumb: "thumb-01.webp" },
  { id: 2,  name: "2. Tu Connais tes Potes ?", thumb: "thumb-02.webp" },
  { id: 3,  name: "3. Flappy Climb",         thumb: "thumb-03.webp" },
  { id: 4,  name: "4. Réflexe Éclair",       thumb: "thumb-04.webp" },
  { id: 5,  name: "5. Mémoire 9 Cartes",     thumb: "thumb-05.webp" },
  { id: 6,  name: "6. Le Chrono Aveugle",    thumb: "thumb-06.webp" },
  { id: 7,  name: "7. Piège des Couleurs",   thumb: "thumb-07.webp" },
  { id: 8,  name: "8. Calcul Express",       thumb: "thumb-08.webp" },
  { id: 9,  name: "9. Le Funambule",         thumb: "thumb-09.webp" },
  { id: 10, name: "10. Le Mime — Animaux",   thumb: "thumb-10.webp" },
  { id: 11, name: "11. Pictionary — Objets", thumb: "thumb-11.webp" },
  { id: 12, name: "12. Quiz Buzzer",         thumb: "thumb-12.webp" },
  { id: 13, name: "13. Pierre-Feuille-Ciseaux", thumb: "thumb-13.webp" },
  { id: 14, name: "14. Clavier Fou",         thumb: "thumb-14.webp" },
  { id: 15, name: "15. La Bombe",            thumb: "thumb-15.webp" }
];

let phaseTimer = null;
let lastPhaseKey = null;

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
  return players.some(p => p.pos >= 17) ? "bgm-board-final.mp3" : "bgm-board.mp3";
}

export function renderHost(container, state) {
  const pub = state.pub;
  const phaseKey = `${pub.phase}_${pub.currentRound?.roundId \vert{}\vert{} ""}_${pub.activeWheel?.effect?.id || ""}`;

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
      const mod = getCategoryModule(pub.currentRound.gameId);
      return mod.renderTv(container, state, { callFn, audio });
    }
    case "ROUND_RESULT":
      return renderBoardWithOverlay(container, state, buildResultOverlay(pub, state.roomId));
    case "WHEELS":
      return renderBoardWithOverlay(container, state, buildWheelOverlay(pub, state.roomId));
    case "VICTORY":
      return renderVictory(container, state);
    default:
      container.innerHTML = `<div class="card">Phase inconnue : ${pub.phase}</div>`; } }  function handlePhaseTransition(pub, roomId) { if (pub.phase === "LOBBY") { audio.playBgm("bgm-social.mp3", 0.35); } else if (pub.phase === "CHOOSE_GAME") { audio.playBgm(getBoardBgm(pub), 0.45); const delay = Math.max(500, (pub.currentRound.deadline \vert{}\vert{} Date.now() + 10000) - Date.now()); phaseTimer = setTimeout(() => { callFn("selectMinigame", { roomId }).catch(() => {}); }, delay); } else if (pub.phase === "BETTING") { audio.playBetsJingle(); const delay = Math.max(500, (pub.currentRound.betDeadline \vert{}\vert{} Date.now() + 5000) - Date.now()); phaseTimer = setTimeout(() => { callFn("advancePhase", { roomId }).catch(() => {}); }, delay); } else if (pub.phase === "PLAYING") { audio.playBgm(pub.currentRound.bgm, 0.4); } else if (pub.phase === "ROUND_RESULT") { audio.playScoresJingle(); audio.playBgm(getBoardBgm(pub), 0.35); phaseTimer = setTimeout(() => { callFn("advancePhase", { roomId }).catch(() => {}); }, 5500); } else if (pub.phase === "WHEELS" && pub.activeWheel) { audio.playWheelJingle(pub.activeWheel.type); phaseTimer = setTimeout(() => { callFn("advancePhase", { roomId }).catch(() => {}); }, 5000); } else if (pub.phase === "VICTORY") { audio.stopBgm(); audio.playVictoryJingle(); } }  // --- 1. LOBBY + SÉLECTEUR DE TEST 1 À 1 ---  function renderLobby(container, state) { const pub = state.pub; const players = (pub.turnOrder \vert{}\vert{} []).map(u => pub.players?.[u]).filter(Boolean); const joinUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomId}`;

  container.innerHTML = `
    <div class="lobby-grid">
      <div class="card" style="text-align:center;">
        <img src="assets/ui/logo-title.png" alt="Sbeul Party" style="max-width:260px;margin-bottom:8px;" onerror="this.style.display='none'" />
        <p style="color:var(--text-muted);font-size:0.9rem;">Scanne pour rejoindre sur mobile</p>
        <div id="qr-target" class="qr-box"></div>
        <div style="font-family:var(--font-title);font-size:2rem;letter-spacing:4px;color:var(--accent-2);">${state.roomId}</div>

        <h3 style="margin-top:16px;text-align:left;">Joueurs (${players.length}/10)</h3>
        <div class="players-list">
          ${players.length === 0
            ? `<p style="color:var(--text-muted);font-size:0.9rem;">En attente d'au moins 2 joueurs…</p>`
            : players.map(p => `
                <div class="player-pill">
                  <img src="./Party%20game%20assets/Pion-${p.color}.png" alt="${p.color}" />
                  <span>${p.pseudo}</span>
                </div>
              `).join("")}
        </div>

        <button id="btn-start-full" class="btn btn-success" style="width:100%;margin-top:20px;" ${players.length < 2 ? "disabled" : ""}>
          🚀 Lancer la partie complète
        </button>
      </div>

      <div class="card">
        <h2 style="font-family:var(--font-title);color:var(--accent);">🧪 Mode Test Libre (1 à 1)</h2>
        <p style="color:var(--text-muted);font-size:0.9rem;margin-top:4px;">
          Clique sur n'importe quel mini-jeu ou mini-roue pour le tester immédiatement avec les joueurs connectés, puis revenir au lobby.
        </p>

        <div class="wheel-test-row">
          <button class="btn btn-ghost test-wheel-btn" data-wheel="bonus" ${players.length < 2 ? "disabled" : ""}>★ Tester Roue Bonus</button>
          <button class="btn btn-ghost test-wheel-btn" data-wheel="trap" ${players.length < 2 ? "disabled" : ""}>⚠️ Tester Roue Piège</button>
          <button class="btn btn-ghost test-wheel-btn" data-wheel="event" ${players.length < 2 ? "disabled" : ""}>❓ Tester Roue Événement</button>
        </div>

        <div class="test-grid">
          ${MINIGAME_LIST.map(g => `
            <div class="test-card" data-gid="${g.id}">
              <img src="assets/minigames/${g.thumb}" alt="${g.name}" onerror="this.style.opacity=0.2" />
              <span>${g.name}</span>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  // Génération QR Code
  const qrEl = document.getElementById("qr-target");
  if (qrEl && window.QRCode) {
    new window.QRCode(qrEl, { text: joinUrl, width: 170, height: 170 });
  }

  document.getElementById("btn-start-full")?.addEventListener("click", () => {
    audio.unlock();
    callFn("startGame", { roomId: state.roomId, resetPositions: true });
  });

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
  const pub = state.pub;
  const players = (pub.turnOrder || []).map(u => pub.players?.[u]).filter(Boolean);

  container.innerHTML = `
    <div class="board-stage">
      <div class="ladders-row">
        ${players.map(p => {
          const bottomPct = 6 + (p.pos / 20) * 82;
          return `
            <div class="ladder-col">
              <div class="pawn-wrap" style="bottom:${bottomPct}%;">
                <div class="pawn-badges">
                  ${p.shield ? `<img src="assets/ui/badge-shield.png" title="Bouclier" />` : ""}
                  ${p.doubleMise ? `<img src="assets/ui/badge-double.png" title="Double Mise" />` : ""}
                  ${p.brake ? `<img src="assets/ui/badge-brake.png" title="Coup de frein" />` : ""}
                </div>
                <img class="pawn-img" src="./Party%20game%20assets/Pion-${p.color}.png" alt="${p.pseudo}" />
              </div>
              <img class="ladder-img" src="./Party%20game%20assets/Ladder-${p.color}.png" alt="Échelle ${p.color}" />
              <div class="ladder-label">${p.pseudo} (${p.pos}/20)</div>
            </div>
          `;
        }).join("")}
      </div>
      ${overlayHtml}
    </div>
  `;

  document.getElementById("btn-skip-phase")?.addEventListener("click", () => {
    clearPhaseTimer();
    callFn("advancePhase", { roomId: state.roomId });
  });
}

function buildChooseGameOverlay(pub) {
  const active = pub.players[pub.currentRound.activeUid];
  const choices = pub.currentRound.choices || [];
  return `
    <div class="arena-panel" style="margin-top:12px;">
      <h2 style="font-family:var(--font-title);color:var(--accent);">
        Tour de ${active?.pseudo || "Joueur"} — Choix du mini-jeu (10 s)
      </h2>
      <div style="display:flex;justify-content:center;gap:20px;margin-top:14px;">
        ${choices.map(id => {
          const g = MINIGAME_LIST.find(x => x.id === id);
          return `
            <div class="card" style="width:180px;text-align:center;">
              <img src="assets/minigames/${g.thumb}" style="width:120px;border-radius:12px;" />
              <div style="font-family:var(--font-title);margin-top:8px;">${g.name}</div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function buildResultOverlay(pub, roomId) {
  const res = pub.currentRound?.result || { summary: "", deltas: {} };
  const rows = Object.entries(res.deltas || {}).map(([uid, d]) => {
    const p = pub.players[uid];
    const sign = d > 0 ? `+${d}` : `${d}`;
    const col = d > 0 ? "var(--success)" : d < 0 ? "var(--danger)" : "var(--text-muted)";
    return `<span class="player-pill">${p?.pseudo}: <strong style="color:${col}">${sign}</strong></span>`;
  }).join("");

  return `
    <div class="arena-panel" style="margin-top:12px;">
      <h2 style="font-family:var(--font-title);color:var(--accent);">${pub.currentRound?.name || "Résultat"}</h2>
      <p style="font-size:1.25rem;margin:8px 0 14px;">${res.summary}</p>
      <div class="players-list" style="justify-content:center;">${rows}</div>
      <button id="btn-skip-phase" class="btn btn-cyan" style="margin-top:16px;">
        ${pub.testMode ? "🏠 Retour au Lobby" : "Suivant ➔"}
      </button>
    </div>
  `;
}

function buildWheelOverlay(pub) {
  const w = pub.activeWheel;
  if (!w) return "";
  const imgMap = { bonus: "wheel-bonus.png", trap: "wheel-trap.png", event: "wheel-event.png" };
  return `
    <div class="arena-panel" style="margin-top:12px;">
      <h2 style="font-family:var(--font-title);color:var(--accent);">🎡 Mini-Roue pour ${w.pseudo} !</h2>
      <img class="wheel-img" src="assets/ui/${imgMap[w.type]}" alt="Roue ${w.type}" />
      <h3 style="font-family:var(--font-title);font-size:1.6rem;margin-top:8px;">${w.effect.label}</h3>
      <p style="color:var(--text-muted);margin:6px 0 14px;">${w.detail}</p>
      <button id="btn-skip-phase" class="btn btn-cyan">
        ${pub.testMode ? "🏠 Retour au Lobby" : "Continuer ➔"}
      </button>
    </div>
  `;
}

// --- 3. PARIS & VICTOIRE ---

function renderBetting(container, state) {
  const cr = state.pub.currentRound;
  const active = state.pub.players[cr.activeUid];
  container.innerHTML = `
    <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
      <div class="arena-panel">
        <div class="timer-pill">🎰 FAITES VOS JEUX (5 s)</div>
        <h1 style="font-family:var(--font-title);font-size:2.4rem;">${cr.name}</h1>
        <p style="font-size:1.2rem;margin-top:10px;">Joueur actif : <strong style="color:var(--accent);">${active?.pseudo}</strong></p>
        <p style="color:var(--text-muted);margin-top:8px;">Paris enregistrés : <strong>${cr.betsCount || 0}</strong> (Réussite = +1 / Raté = -1)</p>
      </div>
    </div>
  `;
}

function renderVictory(container, state) {
  const winners = (state.pub.winners || []).map(u => state.pub.players[u]).filter(Boolean);
  container.innerHTML = `
    <div class="arena-tv" style="background-image:url('./Party%20game
