/**
 * SBEUL PARTY — Contrôleur Mobile
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js";
import * as cat3 from "./minigames/cat3-collectif.js";
import * as cat4 from "./minigames/cat4-duels.js";

const COLORS = ["red", "orange", "yellow", "olive", "darkgreen", "cyan", "darkblue", "purple", "magenta", "pink"];
let selectedColor = null;
let myBetPlaced = null;
let lastRoundId = null;

function getCategoryModule(gameId) {
  if (gameId <= 2) return cat1;
  if (gameId <= 9) return cat2;
  if (gameId <= 12) return cat3;
  return cat4;
}

export function renderMobile(container, state) {
  const pub = state.pub;
  const me = pub.players ? pub.players[state.uid] : null;

  // Reset du pari local à chaque nouvelle manche
  const rid = pub.currentRound?.roundId || null;
  if (rid !== lastRoundId) {
    lastRoundId = rid;
    myBetPlaced = null;
  }

  // Si pas encore inscrit dans la salle
  if (!me) {
    return renderJoinForm(container, state);
  }

  switch (pub.phase) {
    case "LOBBY":
      return renderMobileLobby(container, me);
    case "CHOOSE_GAME":
      return renderMobileChooseGame(container, state, me);
    case "BETTING":
      return renderMobileBetting(container, state, me);
    case "PLAYING": {
      const mod = getCategoryModule(pub.currentRound.gameId);
      return mod.renderMobile(container, state, { callFn, audio });
    }
    case "ROUND_RESULT":
    case "WHEELS":
      return renderMobileWatchTv(container, me, pub.phase === "WHEELS" ? "🎡 Regarde la mini-roue sur la TV !" : "📊 Regarde les scores sur la TV !");
    case "VICTORY":
      return renderMobileWatchTv(container, me, "🏆 Fin de partie ! Regarde le podium sur la TV !");
    default:
      container.innerHTML = `<div class="mobile-shell card">En attente…</div>`;
  }
}

function renderJoinForm(container, state) {
  const takenColors = Object.values(state.pub.players || {}).map(p => p.color);
  if (!selectedColor || takenColors.includes(selectedColor)) {
    selectedColor = COLORS.find(c => !takenColors.includes(c)) || null;
  }

  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="display:flex;flex-direction:column;gap:14px;">
        <h2 style="font-family:var(--font-title);text-align:center;">Rejoindre la salle ${state.roomId}</h2>
        <input id="join-pseudo" class="input-field" maxlength="14" placeholder="Ton pseudo" autocomplete="off" />
        <p style="color:var(--text-muted);font-size:0.9rem;">Choisis ton pion :</p>
        <div class="color-picker">
          ${COLORS.map(c => `
            <div class="color-swatch ${c === selectedColor ? "selected" : ""} ${takenColors.includes(c) ? "taken" : ""}" data-color="${c}">
              <img src="./Party%20game%20assets/Pion-${c}.png" alt="${c}" />
            </div>
          `).join("")}
        </div>
        <button id="btn-join-submit" class="btn btn-success">✅ C'est parti !</button>
      </div>
    </div>
  `;

  container.querySelectorAll(".color-swatch").forEach(el => {
    el.addEventListener("click", () => {
      selectedColor = el.dataset.color;
      container.querySelectorAll(".color-swatch").forEach(s => s.classList.remove("selected"));
      el.classList.add("selected");
    });
  });

  document.getElementById("btn-join-submit").addEventListener("click", async () => {
    audio.unlock();
    const pseudo = document.getElementById("join-pseudo").value.trim();
    if (!pseudo) return showToast("Entre un pseudo !");
    if (!selectedColor) return showToast("Choisis une couleur !");
    const btn = document.getElementById("btn-join-submit");
    btn.disabled = true;
    try {
      await callFn("joinRoom", { roomId: state.roomId, pseudo, color: selectedColor });
    } catch {
      btn.disabled = false;
    }
  });
}

function renderMobileLobby(container, me) {
  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <img src="./Party%20game%20assets/Pion-${me.color}.png" style="width:90px;margin-bottom:10px;" />
        <h2 style="font-family:var(--font-title);">${me.pseudo}</h2>
        <p style="color:var(--success);margin-top:8px;">Connecté ! En attente du lancement sur la TV…</p>
      </div>
    </div>
  `;
}

function renderMobileChooseGame(container, state, me) {
  const cr = state.pub.currentRound;
  if (cr.activeUid !== me.uid) {
    const active = state.pub.players[cr.activeUid];
    return renderMobileWatchTv(container, me, `⏳ ${active?.pseudo} choisit le mini-jeu…`);
  }

  const choices = cr.choices || [];
  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">Choisis le mini-jeu ! (10 s)</h2>
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
          ${choices.map(id => `
            <button class="btn btn-cyan pick-game-btn" data-gid="${id}">
              Mini-jeu #${id}
            </button>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".pick-game-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      audio.playSfx("click");
      callFn("selectMinigame", { roomId: state.roomId, gameId: Number(btn.dataset.gid) });
    });
  });
}

function renderMobileBetting(container, state, me) {
  const cr = state.pub.currentRound;
  const role = cr.roles[me.uid];

  if (role !== "bettor") {
    return renderMobileWatchTv(container, me, `🎯 Tu participes à ${cr.name} ! Prépare-toi…`);
  }

  if (me.brake) {
    return renderMobileWatchTv(container, me, "🛑 Coup de frein actif : tu ne peux pas parier sur cette manche.");
  }

  if (myBetPlaced) {
    return renderMobileWatchTv(container, me, `✅ Pari verrouillé ! Regarde l'épreuve sur la TV.`);
  }

  // Options de pari selon le type de jeu
  let options = [
    { val: "SUCCESS", label: "👍 Réussite (+1 / -1)" },
    { val: "FAIL",    label: "💀 Échec (+1 / -1)" }
  ];

  if (cr.gameId === 13 || cr.gameId === 14) {
    options = (cr.game.duelists || []).map(u => ({
      val: u,
      label: `🏆 Victoire ${state.pub.players[u]?.pseudo}`
    }));
  } else if (cr.gameId === 15) {
    options = (cr.game.participants || []).map(u => ({
      val: u,
      label: `💣 ${state.pub.players[u]?.pseudo} explose !`
    }));
  }

  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">🎰 Parie vite (5 s) !</h2>
        <p style="color:var(--text-muted);font-size:0.9rem;margin:6px 0 14px;">${cr.name}</p>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${options.map(o => `
            <button class="btn btn-cyan bet-btn" data-val="${o.val}">${o.label}</button>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".bet-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      audio.playSfx("click");
      myBetPlaced = btn.dataset.val;
      await callFn("placeBet", { roomId: state.roomId, choice: myBetPlaced });
      renderMobileBetting(container, state, me);
    });
  });
}

function renderMobileWatchTv(container, me, text) {
  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:12px;">
          <img src="./Party%20game%20assets/Pion-${me.color}.png" style="width:36px;" />
          <strong>${me.pseudo} · Échelon ${me.pos}/20</strong>
        </div>
        <p style="font-size:1.15rem;">${text}</p>
      </div>
    </div>
  `;
}
