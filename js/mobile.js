/**
 * SBEUL PARTY — Contrôleur Mobile
 */

import { callFn, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import { MINIGAME_LIST, BONUS_INFO, MINIGAME_RULES, getRoleInfo } from "./rules-data.js?v=1";
import * as cat1 from "./minigames/cat1-social.js";
import * as cat2 from "./minigames/cat2-solo.js?v=10";
import * as cat3 from "./minigames/cat3-collectif.js?v=3";
import * as cat4 from "./minigames/cat4-duels.js?v=2";

const COLORS = ["red", "orange", "yellow", "olive", "darkgreen", "cyan", "darkblue", "purple", "magenta", "pink"];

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

// État plein écran + choix de mini-jeu + écran de règles
let fsListenerBound = false;
let mobChooseTimer = null;
let mobChooseSentKey = null;
let lastRenderedChooseKey = null;
let rulesStartPending = false;
let lastRenderedRulesKey = null;

// État barre & modale des bonus persistants
let lastBonusBarKey = null;
let latestBonusContext = null;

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

function getPlayerBonusTurns(pub, uid) {
  if (!pub || !Array.isArray(pub.bonusTurnQueue)) return 0;
  return pub.bonusTurnQueue.filter(u => u === uid).length;
}

function closeBonusModal() {
  const modal = document.getElementById("mob-bonus-modal-backdrop");
  if (modal) modal.remove();
}

function renderBonusModalContent(backdrop, me, bonusTurns) {
  const statusByKey = {
    shield: Boolean(me && me.shield),
    double: Boolean(me && me.doubleMise),
    brake: Boolean(me && me.brake),
    bonusturn: bonusTurns > 0
  };

  const keys = ["shield", "double", "brake", "bonusturn"].sort((a, b) => {
    return Number(statusByKey[b]) - Number(statusByKey[a]);
  });

  const itemsHtml = keys.map(k => {
    const info = BONUS_INFO[k];
    const active = statusByKey[k];
    const statusLabel = k === "bonusturn"
      ? (bonusTurns > 0 ? `Actif (×${bonusTurns})` : "Inactif")
      : (active ? "Actif" : "Inactif");
    const visual = info.icon
      ? `<img src="${info.icon}" alt="" />`
      : `<span style="font-size:1.35rem;line-height:1;">${info.emoji}</span>`;
    return `
      <div class="mob-bonus-item ${active ? info.cls : ""}" style="${active ? "" : "opacity:0.72;"}">
        <div class="mob-bonus-item-head">
          ${visual}
          <span>${escapeHtml(info.label)}</span>
          <span class="mob-bonus-status">${escapeHtml(statusLabel)}</span>
        </div>
        <p class="mob-bonus-item-rule">${escapeHtml(info.rule)}</p>
        <p class="mob-bonus-item-note">ℹ️ ${escapeHtml(info.note)}</p>
      </div>
    `;
  }).join("");

  backdrop.innerHTML = `
    <div class="mob-bonus-modal" role="dialog" aria-modal="true" aria-label="Mes bonus et règles">
      <div class="mob-bonus-modal-head">
        <h3 class="mob-bonus-modal-title">🎒 Mes bonus & règles</h3>
        <button id="btn-bonus-modal-close" class="mob-bonus-close" type="button" aria-label="Fermer">✕</button>
      </div>
      ${itemsHtml}
    </div>
  `;

  backdrop.querySelector("#btn-bonus-modal-close")?.addEventListener("click", closeBonusModal);
}

function openBonusModal() {
  if (!latestBonusContext || !latestBonusContext.me) return;
  let backdrop = document.getElementById("mob-bonus-modal-backdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "mob-bonus-modal-backdrop";
    backdrop.className = "mob-bonus-modal-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeBonusModal();
    });
    document.body.appendChild(backdrop);
  }
  renderBonusModalContent(backdrop, latestBonusContext.me, latestBonusContext.bonusTurns);
}

function ensureBonusBar(container, state, me) {
  if (!me) {
    const existing = document.getElementById("mob-bonus-bar");
    if (existing) existing.remove();
    closeBonusModal();
    if (container) container.style.paddingTop = "";
    lastBonusBarKey = null;
    latestBonusContext = null;
    return;
  }

  const bonusTurns = getPlayerBonusTurns(state.pub, me.uid);
  latestBonusContext = { me, bonusTurns };

  let bar = document.getElementById("mob-bonus-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "mob-bonus-bar";
    bar.className = "mob-bonus-bar";
    bar.style.marginTop = "62px";
    bar.addEventListener("click", () => {
      openBonusModal();
    });
  }

  if (container && container.parentElement && bar.parentElement !== container.parentElement) {
    container.parentElement.insertBefore(bar, container);
  }
  if (container) {
    container.style.paddingTop = "6px";
  }

  const key = `${me.uid}_${me.shield ? 1 : 0}_${me.doubleMise ? 1 : 0}_${me.brake ? 1 : 0}_${bonusTurns}`;
  if (key === lastBonusBarKey) return;
  lastBonusBarKey = key;

  const pills = [];
  if (me.shield) {
    pills.push(
      `<button class="mob-bonus-pill is-shield" type="button" title="Voir la règle">` +
        `<img src="${BONUS_INFO.shield.icon}" alt="" />` +
        `<span>Bouclier</span>` +
      `</button>`
    );
  }
  if (me.doubleMise) {
    pills.push(
      `<button class="mob-bonus-pill is-double" type="button" title="Voir la règle">` +
        `<img src="${BONUS_INFO.double.icon}" alt="" />` +
        `<span>Double Mise</span>` +
      `</button>`
    );
  }
  if (me.brake) {
    pills.push(
      `<button class="mob-bonus-pill is-brake" type="button" title="Voir la règle">` +
        `<img src="${BONUS_INFO.brake.icon}" alt="" />` +
        `<span>Coup de frein</span>` +
      `</button>`
    );
  }
  if (bonusTurns > 0) {
    pills.push(
      `<button class="mob-bonus-pill is-bonusturn" type="button" title="Voir la règle">` +
        `<span>⚡ Tour Bonus${bonusTurns > 1 ? ` ×${bonusTurns}` : ""}</span>` +
      `</button>`
    );
  }

  if (pills.length === 0) {
    pills.push(
      `<button class="mob-bonus-pill is-empty" type="button">Aucun bonus actif · Voir les règles ?</button>`
    );
  } else {
    pills.push(
      `<button class="mob-bonus-pill mob-bonus-pill-help" type="button" aria-label="Règles des bonus">?</button>`
    );
  }

  bar.innerHTML = pills.join("");

  const openModal = document.getElementById("mob-bonus-modal-backdrop");
  if (openModal) {
    renderBonusModalContent(openModal, me, bonusTurns);
  }
}

function buildMobBonusEventsCardHtml(events, myUid) {
  if (!Array.isArray(events) || events.length === 0) return "";
  const rows = events.map(ev => {
    const info = BONUS_INFO[ev.type] || { icon: null, emoji: "✨" };
    const visual = info.icon
      ? `<img src="${info.icon}" alt="" />`
      : `<span style="font-size:1.15rem;line-height:1;">${info.emoji}</span>`;
    const isMine = ev.uid === myUid;
    return `
      <div class="mob-bonus-event-row" style="${isMine ? "color:#fef08a;font-weight:700;" : ""}">
        ${visual}
        <span>${escapeHtml(ev.text || "")}</span>
      </div>
    `;
  }).join("");
  return `<div class="mob-bonus-event-card">${rows}</div>`;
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
    Array.from(document.querySelectorAll("button")).find(b => {
      return b.id !== "btn-fullscreen" &&
        !b.closest("#mob-bonus-bar") &&
        !b.closest("#mob-bonus-modal-backdrop") &&
        (!container || !container.contains(b));
    });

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

  ensureBonusBar(container, state, me);

  const rid = pub.currentRound?.roundId || null;
  if (rid !== lastRoundId) {
    lastRoundId = rid;
    myBetPlaced = null;
    betPending = false;
    mobChooseSentKey = null;
    lastRenderedChooseKey = null;
    rulesStartPending = false;
    lastRenderedRulesKey = null;
  }

  if (pub.phase !== "CHOOSE_GAME") {
    clearMobChooseTimer();
    lastRenderedChooseKey = null;
  }

  if (pub.phase !== "RULES") {
    rulesStartPending = false;
    lastRenderedRulesKey = null;
  }

  if (!me) {
    return renderJoinForm(container, state);
  }

  switch (pub.phase) {
    case "LOBBY":
      return renderMobileLobby(container, me);
    case "CHOOSE_GAME":
      return renderMobileChooseGame(container, state, me);
    case "RULES":
      return renderMobileRules(container, state, me);
    case "BETTING":
      return renderMobileBetting(container, state, me);
    case "PLAYING": {
      const mod = getCategoryModule(pub.currentRound.gameId);
      return mod.renderMobile(container, state, { callFn, audio });
    }
    case "ROUND_RESULT": {
      const res = (pub.currentRound && pub.currentRound.result) || {};
      const myDelta = res.deltas && res.deltas[me.uid] != null ? Number(res.deltas[me.uid]) : null;
      const deltaLine = myDelta !== null
        ? `<div style="font-family:var(--font-title);font-size:1.25rem;color:${myDelta > 0 ? "var(--success)" : myDelta < 0 ? "var(--danger)" : "var(--text-muted)"};">${myDelta > 0 ? `+${myDelta}` : myDelta} échelon${Math.abs(myDelta) > 1 ? "s" : ""}</div>`
        : "";
      const extraHtml = deltaLine + buildMobBonusEventsCardHtml(res.bonusEvents, me.uid);
      return renderMobileWatchTv(container, me, "📊 Regarde les scores sur la TV !", extraHtml);
    }
    case "WHEELS": {
      const w = pub.activeWheel || {};
      const extraHtml = buildMobBonusEventsCardHtml(w.bonusEvents, me.uid);
      return renderMobileWatchTv(container, me, "🎡 Regarde la mini-roue sur la TV !", extraHtml);
    }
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
  const bonusBannerHtml = (cr.isBonusTurn && cr.bonusTurnNotice)
    ? `<div class="bonus-turn-banner">${escapeHtml(cr.bonusTurnNotice)}</div>`
    : "";
  const chooseKey = `${roundKey}_${isActive ? "A" : "W"}_${choices.join("-")}`;

  if (!isActive) {
    clearMobChooseTimer();
    lastRenderedChooseKey = chooseKey;
    const active = state.pub.players[cr.activeUid];
    return renderMobileWatchTv(
      container,
      me,
      `⏳ ${escapeHtml(active?.pseudo || "Le joueur actif")} choisit le mini-jeu…`,
      bonusBannerHtml
    );
  }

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
        ${bonusBannerHtml}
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

function renderMobileRules(container, state, me) {
  const cr = state.pub.currentRound || {};
  const gid = Number(cr.gameId);
  const isActive = cr.activeUid === me.uid;
  const role = (cr.roles && cr.roles[me.uid]) || (isActive ? "active" : "player");
  const rulesKey = `${cr.roundId || ""}_${gid}_${isActive ? "A" : "W"}_${role}`;

  if (lastRenderedRulesKey === rulesKey && document.getElementById("mob-rules-card")) {
    return;
  }
  lastRenderedRulesKey = rulesKey;

  const meta = MINIGAME_LIST.find(x => x.id === gid) || { id: gid, name: cr.name || `Mini-jeu #${gid}`, thumb: "" };
  const rules = MINIGAME_RULES[gid] || {
    category: "Mini-jeu",
    goal: "Remporte la manche pour grimper sur ton échelle !",
    how: ["Suis les indications affichées sur ton téléphone et sur la TV."],
    scoring: "Les échelons sont distribués à la fin de la manche."
  };
  const roleInfo = getRoleInfo(gid, role, Boolean(cr.is2P));
  const activePlayer = state.pub.players && cr.activeUid ? state.pub.players[cr.activeUid] : null;
  const activeName = activePlayer ? activePlayer.pseudo : "le joueur actif";
  const howHtml = (rules.how || []).map(line => `<li>${escapeHtml(line)}</li>`).join("");

  const betPillHtml = cr.afterRulesPhase === "BETTING"
    ? `<span class="rules-bet-pill">🎰 Paris (5 s)</span>`
    : "";

  const myBonusNotes = [];
  if (me.doubleMise && role !== "bettor") myBonusNotes.push("×2 Double Mise prêt (+1 sur gain de rôle)");
  if (me.shield) myBonusNotes.push("🛡️ Bouclier prêt (absorbe le prochain recul)");
  if (me.brake && role === "bettor") myBonusNotes.push("🛑 Coup de frein : pari bloqué sur cette manche");
  if (cr.isBonusTurn && cr.bonusTurnNotice) myBonusNotes.push(cr.bonusTurnNotice);

  const bonusNoticeHtml = myBonusNotes.length > 0
    ? `<div class="rules-bonus-notice">${myBonusNotes.map(t => `<span>${escapeHtml(t)}</span>`).join(" · ")}</div>`
    : "";

  const actionHtml = isActive
    ? `<button id="btn-rules-start" class="btn btn-success rules-start-btn" type="button" ${rulesStartPending ? "disabled" : ""}>${rulesStartPending ? "⏳ Lancement…" : "🚀 C'est parti !"}</button>`
    : `<div class="rules-mob-wait">⏳ En attente de ${escapeHtml(activeName)} pour lancer…</div>`;

  container.innerHTML = `
    <div class="mobile-shell">
      <div id="mob-rules-card" class="rules-card-mob">
        <div class="rules-mob-head">
          ${meta.thumb ? `<img class="rules-thumb-mob" src="assets/minigames/${meta.thumb}" alt="${escapeHtml(meta.name)}" onerror="this.style.opacity=0.25" />` : ""}
          <div style="min-width:0;flex:1;">
            <div class="rules-badges-row">
              <span class="rules-cat-pill">📖 ${escapeHtml(rules.category)}</span>
              ${betPillHtml}
            </div>
            <h2 class="rules-title-mob">${escapeHtml(meta.name)}</h2>
          </div>
        </div>
        <div class="rules-role-banner ${roleInfo.cls}">${escapeHtml(roleInfo.label)}</div>
        ${bonusNoticeHtml}
        <div class="rules-box">
          <div class="rules-box-label">Objectif</div>
          <p class="rules-box-text">${escapeHtml(rules.goal)}</p>
        </div>
        <div class="rules-box">
          <div class="rules-box-label">Déroulement</div>
          <ul class="rules-list">${howHtml}</ul>
        </div>
        <div class="rules-box is-scoring">
          <div class="rules-box-label">Échelons</div>
          <p class="rules-box-text">${escapeHtml(rules.scoring)}</p>
        </div>
        ${actionHtml}
      </div>
    </div>
  `;

  if (isActive) {
    const startBtn = document.getElementById("btn-rules-start");
    if (startBtn) {
      startBtn.addEventListener("click", async () => {
        if (rulesStartPending) return;
        rulesStartPending = true;
        startBtn.disabled = true;
        startBtn.textContent = "⏳ Lancement…";
        audio.playSfx("click");
        try {
          await callFn("startRound", { roomId: state.roomId });
        } catch {
          rulesStartPending = false;
          const b = document.getElementById("btn-rules-start");
          if (b) {
            b.disabled = false;
            b.textContent = "🚀 C'est parti !";
          }
        }
      });
    }
  }
}

function renderMobileBetting(container, state, me) {
  const cr = state.pub.currentRound;
  const role = cr.roles[me.uid];

  if (role !== "bettor") {
    return renderMobileWatchTv(container, me, `🎯 Tu participes à ${escapeHtml(cr.name)} ! Prépare-toi…`);
  }

  if (me.brake) {
    const brakeInfo = `<div class="mob-bonus-event-card"><div class="mob-bonus-event-row"><img src="${BONUS_INFO.brake.icon}" alt="" /><span>${escapeHtml(BONUS_INFO.brake.rule)}</span></div></div>`;
    return renderMobileWatchTv(container, me, "🛑 Coup de frein actif : tu ne peux pas parier sur cette manche.", brakeInfo);
  }

  if (myBetPlaced) {
    return renderMobileWatchTv(container, me, `✅ Pari verrouillé ! Regarde l'épreuve sur la TV.`);
  }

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

function renderMobileWatchTv(container, me, text, extraHtml = "") {
  container.innerHTML = `
    <div class="mobile-shell">
      <div class="card" style="text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center;">
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;">
          <img src="./Party%20game%20assets/Pion-${escapeHtml(me.color)}.png" style="width:36px;" />
          <strong>${escapeHtml(me.pseudo)} · Échelon ${me.pos}/20</strong>
        </div>
        <p style="font-size:1.15rem;margin:0;">${text}</p>
        ${extraHtml}
      </div>
    </div>
  `;
}
