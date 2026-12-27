/**
 * SBEUL PARTY — Contrôleur Mobile
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js?v=10";
import * as cat3 from "./minigames/cat3-collectif.js?v=3";
import * as cat4 from "./minigames/cat4-duels.js?v=2";

const COLORS = ["red", "orange", "yellow", "olive", "darkgreen", "cyan", "darkblue", "purple", "magenta", "pink"];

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
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" />' +
    '<path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" />' +
  '</svg>';

const ICON_FS_EXIT =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M9 3v4a2 2 0 0 1-2 2H3" /><path d="M15 3v4a2 2 0 0 0 2 2h4" />' +
    '<path d="M9 21v-4a2 2 0 0 0-2-2H3" /><path d="M15 21v-4a2 2 0 0 1 2-2h4" />' +
  '</svg>';

let selectedColor = null;
let myBetPlaced = null;
let betPending = false;
let lastRoundId = null;

// État plein écran + choix de mini-jeu
let fsListenerBound = false;
let mobChooseTimer = null;
let mobChooseSentKey = null;
let lastRenderedChooseKey = null;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clearMobChooseTimer() {
  if (mobChooseTimer) {
    clearInterval(mobChooseTimer);
    mobChooseTimer = null;
  }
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
      showToast("Utilise « Ajouter à l'écran d'accueil » pour le plein écran.");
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
    btn.addEventListener("click", toggleFullscreen);
  }

  const anchor = document.getElementById("btn-audio-toggle") ||
    Array.from(document.querySelectorAll("button")).find(b => b.id !== "btn-fullscreen" && (!container || !container.contains(b)));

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

function getCategoryModule(gameId) {
  if (gameId <= 2) return cat1;
  if (gameId <= 9) return cat2;
  if (gameId <= 12) return cat3;
  return cat4;
}

export function renderMobile(container, state) {
  ensureFullscreenButton(container);

  const pub = state.pub;
  const me = pub.players ? pub.players[state.uid] : null;

  // Reset des états locaux à chaque nouvelle manche
  const rid = pub.currentRound?.roundId || null;
  if (rid !== lastRoundId) {
    lastRoundId = rid;
    myBetPlaced = null;
    betPending = false;
    mobChooseSentKey = null;
    lastRenderedChooseKey = null;
  }

  if (pub.phase !== "CHOOSE_GAME") {
    clearMobChooseTimer();
    lastRenderedChooseKey = null;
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
      return renderMobileWatchTv(
        container,
        me,
        pub.phase === "WHEELS" ? "🎡 Regarde la mini-roue sur la TV !" : "📊 Regarde les scores sur la TV !"
      );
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
        <h2 style="font-family:var(--font-title);text-align:center;">Rejoindre la salle ${escapeHtml(state.roomId)}</h2>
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
        <img src="./Party%20game%20assets/Pion-${escapeHtml(me.color)}.png" style="width:90px;margin-bottom:10px;" />
        <h2 style="font-family:var(--font-title);">${escapeHtml(me.pseudo)}</h2>
        <p style="color:var(--success);margin-top:8px;">Connecté ! En attente du lancement sur la TV…</p>
      </div>
    </div>
  `;
}

function renderMobileChooseGame(container, state, me) {
  const cr = state.pub.currentRound || {};
  const roundKey = cr.roundId || "";
  const isActive = cr.activeUid === me.uid;
  const choices = cr.choices || [];
  const chooseKey = `${roundKey}_${isActive ? "A" : "W"}_${choices.join("-")}`;

  if (!isActive) {
    clearMobChooseTimer();
    lastRenderedChooseKey = chooseKey;
    const active = state.pub.players[cr.activeUid];
    return renderMobileWatchTv(container, me, `⏳ ${escapeHtml(active?.pseudo || "Le joueur actif")} choisit le mini-jeu…`);
  }

  // Évite de recréer les cartes pendant le compte à rebours ou après un clic
  if (lastRenderedChooseKey === chooseKey && document.getElementById("mob-choose-grid")) {
    return;
  }

  clearMobChooseTimer();
  lastRenderedChooseKey = chooseKey;

  const deadline = cr.deadline || (Date.now() + 10000);
  const initSec = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

  const cardsHtml = choices.map(id => {
    const g = MINIGAME_LIST.find(x => x.id === Number(id)) || { id, name: `Mini-jeu #${id}`, thumb: "" };
    const imgHtml = g.thumb
      ? `<img src="assets/minigames/${g.thumb}" alt="${escapeHtml(g.name)}" onerror="this.style.opacity=0.25" />`
      : "";
    return `
      <button class="mob-choose-card" data-gid="${g.id}" type="button">
        ${imgHtml}
        <span class="mob-choose-name">${escapeHtml(g.name)}</span>
      </button>
    `;
  }).join("");

  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);margin:0;">
          Choisis le mini-jeu ! (<span id="mob-choose-sec">${initSec}</span> s)
        </h2>
        <div id="mob-choose-grid" class="mob-choose-grid">${cardsHtml}</div>
      </div>
    </div>
  `;

  mobChooseTimer = setInterval(() => {
    const el = document.getElementById("mob-choose-sec");
    if (!el) {
      clearMobChooseTimer();
      return;
    }
    el.textContent = String(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  }, 250);

  container.querySelectorAll(".mob-choose-card").forEach(btn => {
    btn.addEventListener("click", () => {
      if (mobChooseSentKey === roundKey) return;
      mobChooseSentKey = roundKey;
      const gid = Number(btn.dataset.gid);
      container.querySelectorAll(".mob-choose-card").forEach(b => {
        b.disabled = true;
        b.classList.toggle("is-picked", Number(b.dataset.gid) === gid);
      });
      audio.playSfx("click");
      callFn("selectMinigame", { roomId: state.roomId, gameId: gid }).catch(() => {
        mobChooseSentKey = null;
        container.querySelectorAll(".mob-choose-card").forEach(b => {
          b.disabled = false;
          b.classList.remove("is-picked");
        });
      });
    });
  });
}

function renderMobileBetting(container, state, me) {
  const cr = state.pub.currentRound;
  const role = cr.roles[me.uid];

  if (role !== "bettor") {
    return renderMobileWatchTv(container, me, `🎯 Tu participes à ${escapeHtml(cr.name)} ! Prépare-toi…`);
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
      label: `🏆 Victoire ${escapeHtml(state.pub.players[u]?.pseudo)}`
    }));
  } else if (cr.gameId === 15) {
    options = (cr.game.participants || []).map(u => ({
      val: u,
      label: `💣 ${escapeHtml(state.pub.players[u]?.pseudo)} explose !`
    }));
  }

  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">🎰 Parie vite (5 s) !</h2>
        <p style="color:var(--text-muted);font-size:0.9rem;margin:6px 0 14px;">${escapeHtml(cr.name)}</p>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${options.map(o => `
            <button class="btn btn-cyan bet-btn" data-val="${escapeHtml(o.val)}" type="button">${o.label}</button>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".bet-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (betPending || myBetPlaced) return;
      betPending = true;
      container.querySelectorAll(".bet-btn").forEach(b => { b.disabled = true; });
      audio.playSfx("click");
      const choice = btn.dataset.val;
      try {
        await callFn("placeBet", { roomId: state.roomId, choice });
        myBetPlaced = choice;
        renderMobileBetting(container, state, me);
      } catch {
        betPending = false;
        container.querySelectorAll(".bet-btn").forEach(b => { b.disabled = false; });
      }
    });
  });
}

function renderMobileWatchTv(container, me, text) {
  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;">
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:12px;">
          <img src="./Party%20game%20assets/Pion-${escapeHtml(me.color)}.png" style="width:36px;" />
          <strong>${escapeHtml(me.pseudo)} · Échelon ${me.pos}/20</strong>
        </div>
        <p style="font-size:1.15rem;">${text}</p>
      </div>
    </div>
  `;
}
