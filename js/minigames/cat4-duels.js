/**
 * SBEUL PARTY — Catégorie 4 : Duels & Survie (#13 PFC, #14 Clavier Fou, #15 La Bombe)
 */

import { db, ref, onValue } from "../firebase-init.js";

// Horloge serveur Firebase (partagée pour les décomptes PFC & La Bombe)
let serverTimeOffset = 0;
let offsetListenerStarted = false;

// État dédié #13 Pierre-Feuille-Ciseaux
let pfcTvInterval = null;
let pfcMobInterval = null;
let pfcLatestTvState = null;
let pfcLatestMobState = null;
let pfcTvRoundId = null;
let pfcMobRoundId = null;
let pfcTvLastKey = null;
let pfcMobLastKey = null;
let pfcSelectAutoSentKey = null;
let pfcMoveTimeoutSentKey = null;
let pfcNextSentKey = null;
let pfcRevealSoundKey = null;
let pfcSelectPending = false;
let pfcMovePending = false;
let pfcSelectedMove = null;
let pfcSelectedSub = null;

// État dédié #15 La Bombe
let bombTvInterval = null;
let bombMobInterval = null;
let bombLatestTvState = null;
let bombLatestMobState = null;
let bombTvRoundId = null;
let bombMobRoundId = null;
let bombTvLastKey = null;
let bombMobLastKey = null;
let bombTurnTimeoutSentKey = null;
let bombFinishSentKey = null;
let bombBoomSoundKey = null;
let bombMobBoomSoundKey = null;
let bombLastActionSoundAt = 0;
let bombActionPending = false;
let bombPendingSig = null;

const PFC_MOVES = [
  { key: "rock",     label: "Pierre",  img: "assets/minigames/pfc-pierre.png",  emoji: "🪨" },
  { key: "paper",    label: "Feuille", img: "assets/minigames/pfc-feuille.png", emoji: "📄" },
  { key: "scissors", label: "Ciseaux", img: "assets/minigames/pfc-ciseaux.png", emoji: "✂️" }
];

function ensureServerTimeOffset() {
  if (offsetListenerStarted) return;
  offsetListenerStarted = true;
  try {
    onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
      if (snap.exists()) serverTimeOffset = Number(snap.val()) || 0;
    });
  } catch (_) {}
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getOrderedPlayers(pub) {
  const players = pub.players || {};
  const ids = Array.isArray(pub.turnOrder) && pub.turnOrder.length
    ? pub.turnOrder.filter(uid => players[uid])
    : Object.keys(players);
  return ids.map(uid => players[uid]).filter(Boolean);
}

function getPfcMoveMeta(move) {
  return PFC_MOVES.find(m => m.key === move) || null;
}

function clearPfcTvTimer() {
  if (pfcTvInterval) { clearInterval(pfcTvInterval); pfcTvInterval = null; }
}

function clearPfcMobTimer() {
  if (pfcMobInterval) { clearInterval(pfcMobInterval); pfcMobInterval = null; }
}

function clearBombTvTimer() {
  if (bombTvInterval) { clearInterval(bombTvInterval); bombTvInterval = null; }
}

function clearBombMobTimer() {
  if (bombMobInterval) { clearInterval(bombMobInterval); bombMobInterval = null; }
}

function buildPfcScoreboardHtml(pub, g, highlightWinnerUid) {
  const [u1, u2] = Array.isArray(g.duelists) ? g.duelists : [];
  const p1 = u1 ? pub.players[u1] : null;
  const p2 = u2 ? pub.players[u2] : null;
  const played = g.playedUids || {};
  const isPlay = g.step === "PLAY";

  const pill = (uid, p) => {
    if (!uid || !p) return "";
    const sc = Number((g.scores && g.scores[uid]) || 0);
    const cls = ["pfc-player-pill"];
    if (isPlay && played[uid]) cls.push("is-ready");
    if (highlightWinnerUid && highlightWinnerUid === uid) cls.push("is-winner");
    return (
      `<div class="${cls.join(" ")}">` +
        `<img src="./Party%20game%20assets/Pion-${escapeHtml(p.color)}.png" style="width:28px;height:28px;object-fit:contain;" alt="" />` +
        `<span>${escapeHtml(p.pseudo)}</span>` +
        `<strong style="color:var(--accent);">${sc}</strong>` +
        `${isPlay && played[uid] ? `<span>✅</span>` : ""}` +
      `</div>`
    );
  };

  return `<div class="pfc-scoreboard">${pill(u1, p1)}<span class="pfc-vs">VS</span>${pill(u2, p2)}</div>`;
}

function buildPfcHandCardHtml(p, move, stateClass, isRight, mysteryContent) {
  const meta = move ? getPfcMoveMeta(move) : null;
  const classes = ["pfc-hand-card"];
  if (stateClass) classes.push(stateClass);
  if (isRight) classes.push("is-right");

  const visual = meta
    ? `<img src="${meta.img}" alt="${meta.label}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />` +
      `<div class="pfc-hand-mystery" style="display:none;">${meta.emoji}</div>` +
      `<div style="font-family:var(--font-title);font-size:0.95rem;">${meta.label}</div>`
    : `<div class="pfc-hand-mystery">${mysteryContent || "❓"}</div>` +
      `<div style="font-size:0.85rem;color:var(--text-muted);">${mysteryContent === "✅" ? "Prêt !" : "Réfléchit…"}</div>`;

  return (
    `<div class="${classes.join(" ")}">` +
      `<div style="font-size:0.85rem;font-weight:700;color:var(--text-muted);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p?.pseudo || "Joueur")}</div>` +
      visual +
    `</div>`
  );
}

function ensurePfcTvTimer(callFn) {
  if (pfcTvInterval) return;
  pfcTvInterval = setInterval(() => {
    const panel = document.getElementById("tv-pfc-panel");
    if (!panel || !pfcLatestTvState) {
      clearPfcTvTimer();
      return;
    }
    const st = pfcLatestTvState;
    const cr = st.pub && st.pub.currentRound;
    if (!cr || cr.gameId !== 13 || st.pub.phase !== "PLAYING") {
      clearPfcTvTimer();
      return;
    }
    const g = cr.game || {};
    const step = g.step || "PLAY";
    const nowServer = Date.now() + serverTimeOffset;
    const timerEl = document.getElementById("tv-pfc-timer");

    if (step === "SELECT_OPPONENT") {
      const deadline = Number(g.selectDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl && deadline > 0) timerEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} s`;
      const autoKey = `${cr.roundId}_sel_auto`;
      if (deadline > 0 && remMs <= 0 && pfcSelectAutoSentKey !== autoKey) {
        pfcSelectAutoSentKey = autoKey;
        callFn("submitAction", { roomId: st.roomId, type: "SELECT_OPPONENT", payload: { auto: true } })
          .then((res) => {
            if (res && res.ok === false && res.reason === "NOT_EXPIRED") {
              setTimeout(() => { if (pfcSelectAutoSentKey === autoKey) pfcSelectAutoSentKey = null; }, 500);
            }
          })
          .catch(() => {
            if (pfcSelectAutoSentKey === autoKey) pfcSelectAutoSentKey = null;
          });
      }
      return;
    }

    if (step === "PLAY") {
      const deadline = Number(g.moveDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl && deadline > 0) timerEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} s`;
      const toKey = `${cr.roundId}_move_to_${g.subRound || 1}`;
      if (deadline > 0 && remMs <= 0 && pfcMoveTimeoutSentKey !== toKey) {
        pfcMoveTimeoutSentKey = toKey;
        callFn("submitAction", { roomId: st.roomId, type: "TIMEOUT_MOVE" })
          .then((res) => {
            if (res && res.ok === false && res.reason === "NOT_EXPIRED") {
              setTimeout(() => { if (pfcMoveTimeoutSentKey === toKey) pfcMoveTimeoutSentKey = null; }, 500);
            }
          })
          .catch(() => {
            if (pfcMoveTimeoutSentKey === toKey) pfcMoveTimeoutSentKey = null;
          });
      }
      return;
    }

    if (step === "REVEAL") {
      const deadline = Number(g.revealDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl && deadline > 0) timerEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} s`;
      const nextKey = `${cr.roundId}_next_${g.subRound || 1}`;
      if (deadline > 0 && remMs <= 0 && pfcNextSentKey !== nextKey) {
        pfcNextSentKey = nextKey;
        callFn("submitAction", { roomId: st.roomId, type: "NEXT_SUBROUND" }).catch(() => {
          if (pfcNextSentKey === nextKey) pfcNextSentKey = null;
        });
      }
    }
  }, 200);
}

function ensurePfcMobTimer() {
  if (pfcMobInterval) return;
  pfcMobInterval = setInterval(() => {
    const wrap = document.getElementById("mob-pfc-wrap");
    if (!wrap || !pfcLatestMobState) {
      clearPfcMobTimer();
      return;
    }
    const st = pfcLatestMobState;
    const cr = st.pub && st.pub.currentRound;
    if (!cr || cr.gameId !== 13 || st.pub.phase !== "PLAYING") {
      clearPfcMobTimer();
      return;
    }
    const g = cr.game || {};
    const timerEl = document.getElementById("mob-pfc-timer");
    if (!timerEl) return;
    const step = g.step || "PLAY";
    const deadline = Number(
      step === "SELECT_OPPONENT" ? g.selectDeadline :
      step === "REVEAL" ? g.revealDeadline :
      g.moveDeadline
    ) || 0;
    if (deadline > 0) {
      timerEl.textContent = `${Math.max(0, Math.ceil((deadline - (Date.now() + serverTimeOffset)) / 1000))} s`;
    }
  }, 200);
}

// --- UTILITAIRES #15 LA BOMBE ---

function buildBombPipsHtml(pumpsThisTurn, maxPerTurn) {
  const count = Math.max(1, Number(maxPerTurn || 3));
  const done = Math.max(0, Number(pumpsThisTurn || 0));
  let pips = "";
  for (let i = 0; i < count; i++) {
    pips += `<span class="bomb-pip${i < done ? " is-filled" : ""}"></span>`;
  }
  return `<div class="bomb-turn-pips">${pips}</div>`;
}

function buildBombParticipantsHtml(pub, parts, holderUid, victimUid, isExploded) {
  return (
    `<div class="bomb-participants-row">` +
      parts.map(u => {
        const p = pub.players && pub.players[u];
        const cls = ["bomb-player-pill"];
        if (isExploded && u === victimUid) cls.push("is-victim");
        else if (!isExploded && u === holderUid) cls.push("is-holder");
        const icon = isExploded
          ? (u === victimUid ? "💥" : "✅")
          : (u === holderUid ? "💣" : "");
        return (
          `<div class="${cls.join(" ")}">` +
            `<img src="./Party%20game%20assets/Pion-${escapeHtml(p?.color)}.png" alt="" />` +
            `<span>${escapeHtml(p?.pseudo || "Joueur")}</span>` +
            `${icon ? `<span>${icon}</span>` : ""}` +
          `</div>`
        );
      }).join("") +
    `</div>`
  );
}

function formatBombLastAction(lastAction, maxPerTurn) {
  if (!lastAction || !lastAction.type) return "";
  const by = escapeHtml(lastAction.by || "Joueur");
  const c = Number(lastAction.count || 1);
  const max = Number(maxPerTurn || 3);
  switch (lastAction.type) {
    case "PUMP":
      return `💨 ${by} pompe (${c}/${max})`;
    case "PASS":
      return `➡️ ${by} passe la bombe après ${c} pompage${c > 1 ? "s" : ""}`;
    case "AUTO_PASS":
      return `⚡ ${by} atteint ${max}/${max} pompages — bombe passée auto !`;
    case "TIMEOUT_PUMP":
      return `⏰ Temps écoulé ! 1 pompage forcé pour ${by}, bombe passée.`;
    case "TIMEOUT_PASS":
      return `⏰ Temps écoulé ! ${by} passe la bombe au suivant.`;
    case "EXPLODE":
      return `💥 BOUM sur ${by} !`;
    default:
      return "";
  }
}

function ensureBombTvTimer(callFn) {
  if (bombTvInterval) return;
  bombTvInterval = setInterval(() => {
    const panel = document.getElementById("tv-bomb-panel");
    if (!panel || !bombLatestTvState) {
      clearBombTvTimer();
      return;
    }
    const st = bombLatestTvState;
    const cr = st.pub && st.pub.currentRound;
    if (!cr || cr.gameId !== 15 || st.pub.phase !== "PLAYING") {
      clearBombTvTimer();
      return;
    }
    const g = cr.game || {};
    const step = g.step || (g.exploded ? "EXPLODED" : "PLAY");
    const nowServer = Date.now() + serverTimeOffset;
    const timerEl = document.getElementById("tv-bomb-timer");

    if (step === "PLAY") {
      const deadline = Number(g.turnDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl) {
        timerEl.textContent = deadline > 0 ? `${Math.max(0, Math.ceil(remMs / 1000))} s` : "-- s";
      }
      const toKey = `${cr.roundId}_to_${g.holderIndex || 0}_${g.pumps || 0}_${g.pumpsThisTurn || 0}_${deadline}`;
      if (deadline > 0 && remMs <= 0 && bombTurnTimeoutSentKey !== toKey) {
        bombTurnTimeoutSentKey = toKey;
        callFn("submitAction", { roomId: st.roomId, type: "TIMEOUT_TURN" })
          .then((res) => {
            if (res && (res.reason === "NOT_EXPIRED" || res.busy)) {
              setTimeout(() => { if (bombTurnTimeoutSentKey === toKey) bombTurnTimeoutSentKey = null; }, 500);
            }
          })
          .catch(() => {
            if (bombTurnTimeoutSentKey === toKey) bombTurnTimeoutSentKey = null;
          });
      }
      return;
    }

    if (step === "EXPLODED") {
      const deadline = Number(g.explodeDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl) {
        timerEl.textContent = deadline > 0 ? `${Math.max(0, Math.ceil(remMs / 1000))} s` : "💥";
      }
      const finKey = `${cr.roundId}_finish_explosion`;
      if (deadline > 0 && remMs <= 0 && bombFinishSentKey !== finKey) {
        bombFinishSentKey = finKey;
        callFn("submitAction", { roomId: st.roomId, type: "FINISH_EXPLOSION" }).catch(() => {
          if (bombFinishSentKey === finKey) bombFinishSentKey = null;
        });
      }
    }
  }, 200);
}

function ensureBombMobTimer() {
  if (bombMobInterval) return;
  bombMobInterval = setInterval(() => {
    const wrap = document.getElementById("mob-bomb-wrap");
    if (!wrap || !bombLatestMobState) {
      clearBombMobTimer();
      return;
    }
    const st = bombLatestMobState;
    const cr = st.pub && st.pub.currentRound;
    if (!cr || cr.gameId !== 15 || st.pub.phase !== "PLAYING") {
      clearBombMobTimer();
      return;
    }
    const g = cr.game || {};
    const timerEl = document.getElementById("mob-bomb-timer");
    if (!timerEl) return;
    const step = g.step || (g.exploded ? "EXPLODED" : "PLAY");
    const deadline = Number(step === "EXPLODED" ? g.explodeDeadline : g.turnDeadline) || 0;
    if (deadline > 0) {
      timerEl.textContent = `${Math.max(0, Math.ceil((deadline - (Date.now() + serverTimeOffset)) / 1000))} s`;
    } else {
      timerEl.textContent = step === "EXPLODED" ? "💥" : "-- s";
    }
  }, 200);
}

export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};

  // #13 PIERRE-FEUILLE-CISEAUX
  if (cr.gameId === 13) {
    clearBombTvTimer();
    ensureServerTimeOffset();
    pfcLatestTvState = state;

    if (cr.roundId !== pfcTvRoundId) {
      clearPfcTvTimer();
      pfcTvRoundId = cr.roundId;
      pfcTvLastKey = null;
      pfcSelectAutoSentKey = null;
      pfcMoveTimeoutSentKey = null;
      pfcNextSentKey = null;
      pfcRevealSoundKey = null;
    }

    const step = g.step || "PLAY";
    const sub = Math.min(Number(g.subRound || 1), Number(g.maxSubRounds || 5));
    const maxSub = Number(g.maxSubRounds || 5);
    const [u1, u2] = Array.isArray(g.duelists) ? g.duelists : [];
    const p1 = u1 ? state.pub.players[u1] : null;
    const p2 = u2 ? state.pub.players[u2] : null;
    const played = g.playedUids || {};
    const playedKey = `${played[u1] ? 1 : 0}_${played[u2] ? 1 : 0}`;
    const tvKey = `${cr.roundId}_${step}_${sub}_${u1 || ""}_${u2 || ""}_${playedKey}_${g.lastWinner || ""}`;

    if (!document.getElementById("tv-pfc-panel")) {
      container.innerHTML = `
        <div class="arena-tv" style="background-image:url('assets/minigames/bg-duel-tv.webp');">
          <div id="tv-pfc-panel" class="arena-panel" style="width:min(740px,95vw);">
            <div style="display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
              <span id="tv-pfc-header" style="color:var(--accent-2);font-weight:700;"></span>
              <span id="tv-pfc-timer" class="timer-pill" style="margin:0;font-size:1.1rem;padding:4px 12px;">15 s</span>
            </div>
            <div id="tv-pfc-body"></div>
          </div>
        </div>`;
    }

    const headerEl = document.getElementById("tv-pfc-header");
    const bodyEl = document.getElementById("tv-pfc-body");

    if (headerEl) {
      headerEl.textContent = (step === "SELECT_OPPONENT" || step === "LOCKING_OPPONENT")
        ? "#13 · PIERRE-FEUILLE-CISEAUX — CHOIX DE L'ADVERSAIRE"
        : `#13 · PIERRE-FEUILLE-CISEAUX · MANCHE ${sub}/${maxSub}`;
    }

    if (tvKey !== pfcTvLastKey && bodyEl) {
      pfcTvLastKey = tvKey;

      if (step === "SELECT_OPPONENT" || step === "LOCKING_OPPONENT") {
        const active = state.pub.players[cr.activeUid];
        const candidates = getOrderedPlayers(state.pub).filter(p => p.uid !== cr.activeUid);
        const cardsHtml = candidates.map(c => (
          `<div class="pfc-pick-btn" style="cursor:default;pointer-events:none;">` +
            `<img src="./Party%20game%20assets/Pion-${escapeHtml(c.color)}.png" alt="" />` +
            `<span>${escapeHtml(c.pseudo)}</span>` +
          `</div>`
        )).join("");

        bodyEl.innerHTML =
          `<h1 style="font-family:var(--font-title);margin:10px 0 6px;">⚔️ ${escapeHtml(active?.pseudo || "Joueur")} choisit son adversaire !</h1>` +
          `<p style="color:var(--text-muted);font-size:0.95rem;margin-bottom:8px;">Tirage automatique à la fin du chrono…</p>` +
          `<div class="pfc-pick-grid">${cardsHtml}</div>`;
      } else if (step === "REVEAL" || step === "ADVANCING") {
        const m1 = g.lastMoves && u1 ? g.lastMoves[u1] : null;
        const m2 = g.lastMoves && u2 ? g.lastMoves[u2] : null;
        const lastWinner = g.lastWinner;
        const soundKey = `${cr.roundId}_rev_${sub}`;
        if (pfcRevealSoundKey !== soundKey && audio && audio.playSfx) {
          pfcRevealSoundKey = soundKey;
          audio.playSfx(lastWinner === "DRAW" ? "flash" : "win");
        }

        const c1 = lastWinner === "DRAW" ? "is-draw" : (lastWinner === u1 ? "is-winner" : "is-loser");
        const c2 = lastWinner === "DRAW" ? "is-draw" : (lastWinner === u2 ? "is-winner" : "is-loser");
        const winnerPlayer = lastWinner && lastWinner !== "DRAW" ? state.pub.players[lastWinner] : null;
        const verdict = lastWinner === "DRAW"
          ? "🤝 Égalité sur cette manche !"
          : `🎉 ${escapeHtml(winnerPlayer?.pseudo || "Joueur")} remporte la manche !`;
        const nextLabel = g.isMatchOver ? "Voir les résultats ➔" : "Manche suivante ➔";

        bodyEl.innerHTML =
          buildPfcScoreboardHtml(state.pub, g, winnerPlayer ? winnerPlayer.uid : null) +
          `<div class="pfc-arena-clash">` +
            buildPfcHandCardHtml(p1, m1, c1, false) +
            `<div class="pfc-vs">VS</div>` +
            buildPfcHandCardHtml(p2, m2, c2, true) +
          `</div>` +
          `<div style="font-family:var(--font-title);font-size:1.3rem;color:${lastWinner === "DRAW" ? "#fde047" : "#4ade80"};margin:6px 0 12px;">${verdict}</div>` +
          `<button id="tv-pfc-next" class="btn btn-cyan" type="button">${nextLabel}</button>`;

        const nextBtn = document.getElementById("tv-pfc-next");
        if (nextBtn) {
          nextBtn.addEventListener("click", () => {
            const nextKey = `${cr.roundId}_next_${sub}`;
            if (pfcNextSentKey === nextKey) return;
            pfcNextSentKey = nextKey;
            nextBtn.disabled = true;
            callFn("submitAction", { roomId: state.roomId, type: "NEXT_SUBROUND" }).catch(() => {
              if (pfcNextSentKey === nextKey) pfcNextSentKey = null;
              if (document.getElementById("tv-pfc-next")) nextBtn.disabled = false;
            });
          });
        }
      } else {
        bodyEl.innerHTML =
          buildPfcScoreboardHtml(state.pub, g, null) +
          `<div class="pfc-arena-clash">` +
            buildPfcHandCardHtml(p1, null, played[u1] ? "is-winner" : "", false, played[u1] ? "✅" : "❓") +
            `<div class="pfc-vs">VS</div>` +
            buildPfcHandCardHtml(p2, null, played[u2] ? "is-winner" : "", true, played[u2] ? "✅" : "❓") +
          `</div>` +
          `<p style="color:var(--text-muted);margin:6px 0 12px;">Premier à 2 points (${maxSub} manches max) !</p>` +
          `<button id="tv-pfc-end" class="btn btn-ghost" type="button">Terminer le duel</button>`;

        const endBtn = document.getElementById("tv-pfc-end");
        if (endBtn) {
          endBtn.addEventListener("click", () => {
            endBtn.disabled = true;
            callFn("advancePhase", { roomId: state.roomId }).catch(() => {
              if (document.getElementById("tv-pfc-end")) endBtn.disabled = false;
            });
          });
        }
      }
    }

    ensurePfcTvTimer(callFn);
    return;
  }

  clearPfcTvTimer();

  // #14 CLAVIER FOU
  if (cr.gameId === 14) {
    clearBombTvTimer();
    const [u1, u2] = g.duelists || [];
    const p1 = state.pub.players[u1];
    const p2 = state.pub.players[u2];
    const pct1 = g.progress?.[u1] || 0;
    const pct2 = g.progress?.[u2] || 0;

    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-duel-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#14 · CLAVIER FOU (VÉRIFICATION STRICTE)</div>
          <h1 style="font-family:var(--font-body);font-size:clamp(1.4rem,2.6vw,2rem);margin:18px 0;background:#0b0d17;padding:16px;border-radius:14px;">
            ${escapeHtml(g.phrase)}
          </h1>
          <div style="text-align:left;display:flex;flex-direction:column;gap:14px;margin:20px 0;">
            <div>
              <strong>${escapeHtml(p1?.pseudo)} (${pct1}%)</strong>
              <div style="height:18px;background:#2d3748;border-radius:9px;overflow:hidden;margin-top:4px;">
                <div style="width:${pct1}%;height:100%;background:var(--accent);transition:width 0.15s;"></div>
              </div>
            </div>
            <div>
              <strong>${escapeHtml(p2?.pseudo)} (${pct2}%)</strong>
              <div style="height:18px;background:#2d3748;border-radius:9px;overflow:hidden;margin-top:4px;">
                <div style="width:${pct2}%;height:100%;background:var(--accent-2);transition:width 0.15s;"></div>
              </div>
            </div>
          </div>
          <button id="tv-clavier-end" class="btn btn-ghost">Fin du chrono (35 s)</button>
        </div>
      </div>`;
    document.getElementById("tv-clavier-end").addEventListener("click", () => {
      callFn("advancePhase", { roomId: state.roomId });
    });
    return;
  }

  // #15 LA BOMBE
  ensureServerTimeOffset();
  bombLatestTvState = state;

  if (cr.roundId !== bombTvRoundId) {
    clearBombTvTimer();
    bombTvRoundId = cr.roundId;
    bombTvLastKey = null;
    bombTurnTimeoutSentKey = null;
    bombFinishSentKey = null;
    bombBoomSoundKey = null;
    bombLastActionSoundAt = 0;
  }

  const parts = Array.isArray(g.participants) ? g.participants : [];
  const step = g.step || (g.exploded ? "EXPLODED" : "PLAY");
  const isExploded = step === "EXPLODED" || step === "FINISHING" || Boolean(g.exploded);
  const holderUid = parts[Number(g.holderIndex || 0)] || null;
  const victimUid = g.explodedUid || holderUid;
  const holder = holderUid ? state.pub.players[holderUid] : null;
  const victim = victimUid ? state.pub.players[victimUid] : null;
  const pumps = Number(g.pumps || 0);
  const pumpsThisTurn = Number(g.pumpsThisTurn || 0);
  const maxPerTurn = Number(g.maxPumpsPerTurn || 3);
  const stageNum = isExploded
    ? 4
    : Math.max(1, Math.min(3, Number(g.stage || (pumps >= 8 ? 3 : pumps >= 4 ? 2 : 1))));
  const lastAt = Number((g.lastAction && g.lastAction.at) || 0);

  if (isExploded) {
    const boomKey = `${cr.roundId}_tv_boom`;
    if (bombBoomSoundKey !== boomKey && audio && audio.playSfx) {
      bombBoomSoundKey = boomKey;
      audio.playSfx("boom");
    }
  } else if (lastAt > bombLastActionSoundAt && audio && audio.playSfx) {
    bombLastActionSoundAt = lastAt;
    const actType = g.lastAction && g.lastAction.type;
    if (actType === "PUMP" || actType === "AUTO_PASS" || actType === "TIMEOUT_PUMP") {
      audio.playSfx("tick");
    } else if (actType === "PASS" || actType === "TIMEOUT_PASS") {
      audio.playSfx("click");
    }
  }

  if (!document.getElementById("tv-bomb-panel")) {
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-bomb-tv.webp');">
        <div id="tv-bomb-panel" class="arena-panel" style="width:min(760px,95vw);">
          <div style="display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
            <span id="tv-bomb-header" style="color:var(--danger);font-weight:700;"></span>
            <span id="tv-bomb-timer" class="timer-pill" style="margin:0;font-size:1.1rem;padding:4px 12px;">10 s</span>
          </div>
          <div id="tv-bomb-body"></div>
        </div>
      </div>`;
  }

  const panelEl = document.getElementById("tv-bomb-panel");
  const headerEl = document.getElementById("tv-bomb-header");
  const bodyEl = document.getElementById("tv-bomb-body");

  if (panelEl) {
    panelEl.classList.toggle("bomb-panel-exploded", isExploded);
  }
  if (headerEl) {
    headerEl.textContent = `#15 · LA BOMBE · POMPAGES : ${pumps}`;
  }

  const tvKey = `${cr.roundId}_${step}_${holderUid || ""}_${victimUid || ""}_${pumps}_${pumpsThisTurn}_${stageNum}_${lastAt}`;
  if (tvKey !== bombTvLastKey && bodyEl) {
    bombTvLastKey = tvKey;

    if (isExploded) {
      bodyEl.innerHTML =
        `<div class="bomb-stage-wrap">` +
          `<img class="bomb-sprite stage-explode" src="assets/minigames/bomb-explode.png" alt="Explosion" />` +
        `</div>` +
        `<h1 style="font-family:var(--font-title);color:var(--danger);font-size:clamp(1.6rem,3.4vw,2.4rem);margin-bottom:6px;">` +
          `💥 BOUM ! Elle explose sur ${escapeHtml(victim?.pseudo || "Joueur")} !` +
        `</h1>` +
        `<p style="color:var(--text-muted);margin-bottom:10px;">Explosion après ${pumps} pompage${pumps > 1 ? "s" : ""} au total.</p>` +
        buildBombParticipantsHtml(state.pub, parts, holderUid, victimUid, true) +
        `<button id="tv-bomb-finish" class="btn btn-cyan" type="button" style="margin-top:8px;">Voir les résultats ➔</button>`;

      const finBtn = document.getElementById("tv-bomb-finish");
      if (finBtn) {
        finBtn.addEventListener("click", () => {
          const finKey = `${cr.roundId}_finish_explosion`;
          if (bombFinishSentKey === finKey) return;
          bombFinishSentKey = finKey;
          finBtn.disabled = true;
          callFn("submitAction", { roomId: state.roomId, type: "FINISH_EXPLOSION" }).catch(() => {
            if (bombFinishSentKey === finKey) bombFinishSentKey = null;
            if (document.getElementById("tv-bomb-finish")) finBtn.disabled = false;
          });
        });
      }
    } else {
      const spriteSrc = `assets/minigames/bomb-stage-${stageNum}.png`;
      const actionTxt = formatBombLastAction(g.lastAction, maxPerTurn);
      const turnHint = pumpsThisTurn === 0
        ? "Doit pomper au moins 1 fois (1 à 3 max)"
        : pumpsThisTurn >= maxPerTurn - 1
          ? "Peut passer ou tenter un 3ᵉ pompage (passage auto)"
          : "Peut pomper encore ou passer la bombe !";

      bodyEl.innerHTML =
        `<div class="bomb-stage-wrap">` +
          `<img class="bomb-sprite stage-${stageNum}" src="${spriteSrc}" alt="Bombe niveau ${stageNum}" />` +
        `</div>` +
        `<h1 style="font-family:var(--font-title);color:var(--accent);font-size:clamp(1.5rem,3vw,2.2rem);margin-bottom:4px;">` +
          `💣 Tour de ${escapeHtml(holder?.pseudo || "Joueur")}` +
        `</h1>` +
        buildBombPipsHtml(pumpsThisTurn, maxPerTurn) +
        `<p style="color:var(--text-muted);font-size:0.95rem;">${turnHint}</p>` +
        `${actionTxt ? `<div class="bomb-last-action">${actionTxt}</div>` : ""}` +
        buildBombParticipantsHtml(state.pub, parts, holderUid, null, false);
    }
  }

  ensureBombTvTimer(callFn);
}

export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};

  // #13 PIERRE-FEUILLE-CISEAUX
  if (cr.gameId === 13) {
    clearBombMobTimer();
    ensureServerTimeOffset();
    pfcLatestMobState = state;

    if (cr.roundId !== pfcMobRoundId) {
      clearPfcMobTimer();
      pfcMobRoundId = cr.roundId;
      pfcMobLastKey = null;
      pfcSelectPending = false;
      pfcMovePending = false;
      pfcSelectedMove = null;
      pfcSelectedSub = null;
      pfcRevealSoundKey = null;
    }

    const step = g.step || "PLAY";
    const sub = Math.min(Number(g.subRound || 1), Number(g.maxSubRounds || 5));
    const maxSub = Number(g.maxSubRounds || 5);
    const duelists = Array.isArray(g.duelists) ? g.duelists : [];
    const [u1, u2] = duelists;
    const p1 = u1 ? state.pub.players[u1] : null;
    const p2 = u2 ? state.pub.players[u2] : null;
    const isActive = state.uid === cr.activeUid;
    const isDuelist = duelists.includes(state.uid);
    const played = g.playedUids || {};
    const serverLocked = Boolean(played[state.uid]);
    const localLocked = pfcSelectedSub === sub && Boolean(pfcSelectedMove);
    const isLocked = serverLocked || localLocked;

    if (pfcSelectedSub !== null && pfcSelectedSub !== sub) {
      pfcSelectedMove = null;
      pfcSelectedSub = null;
      pfcMovePending = false;
    }

    const mobKey = `${cr.roundId}_${step}_${sub}_${isDuelist ? "D" : "S"}_${isLocked ? 1 : 0}_${pfcSelectedMove || ""}_${played[u1] ? 1 : 0}_${played[u2] ? 1 : 0}_${g.lastWinner || ""}`;

    if (mobKey !== pfcMobLastKey || !document.getElementById("mob-pfc-wrap")) {
      pfcMobLastKey = mobKey;

      const topBar = (label) => (
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">` +
          `<span style="color:var(--accent-2);font-weight:700;font-size:0.85rem;">${label}</span>` +
          `<span id="mob-pfc-timer" class="timer-pill" style="margin:0;font-size:0.95rem;padding:3px 10px;">-- s</span>` +
        `</div>`
      );

      if (step === "SELECT_OPPONENT" || step === "LOCKING_OPPONENT") {
        if (isActive) {
          const candidates = getOrderedPlayers(state.pub).filter(p => p.uid !== cr.activeUid);
          const btnsHtml = candidates.map(c => (
            `<button class="pfc-pick-btn" data-uid="${escapeHtml(c.uid)}" type="button" ${pfcSelectPending || step === "LOCKING_OPPONENT" ? "disabled" : ""}>` +
              `<img src="./Party%20game%20assets/Pion-${escapeHtml(c.color)}.png" alt="" />` +
              `<span>${escapeHtml(c.pseudo)}</span>` +
            `</button>`
          )).join("");

          container.innerHTML = `
            <div id="mob-pfc-wrap" class="mobile-shell card" style="text-align:center;">
              ${topBar("#13 · PFC — Adversaire")}
              <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.3rem;">⚔️ Qui veux-tu défier ?</h2>
              <p style="color:var(--text-muted);font-size:0.88rem;margin:4px 0 8px;">Les autres joueurs pourront parier sur ce duel.</p>
              <div class="pfc-pick-grid">${btnsHtml}</div>
            </div>`;

          container.querySelectorAll(".pfc-pick-btn").forEach(btn => {
            btn.addEventListener("click", () => {
              if (pfcSelectPending) return;
              const targetUid = btn.dataset.uid;
              pfcSelectPending = true;
              container.querySelectorAll(".pfc-pick-btn").forEach(b => { b.disabled = true; });
              if (audio && audio.playSfx) audio.playSfx("click");
              callFn("submitAction", { roomId: state.roomId, type: "SELECT_OPPONENT", payload: { targetUid } })
                .then((res) => {
                  if (res && res.ok === false) {
                    pfcSelectPending = false;
                    container.querySelectorAll(".pfc-pick-btn").forEach(b => { b.disabled = false; });
                  }
                })
                .catch(() => {
                  pfcSelectPending = false;
                  container.querySelectorAll(".pfc-pick-btn").forEach(b => { b.disabled = false; });
                });
            });
          });
        } else {
          const active = state.pub.players[cr.activeUid];
          container.innerHTML = `
            <div id="mob-pfc-wrap" class="mobile-shell card" style="text-align:center;">
              ${topBar("#13 · Pierre-Feuille-Ciseaux")}
              <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.25rem;">⏳ En attente…</h2>
              <p style="color:var(--text-muted);margin-top:8px;"><strong>${escapeHtml(active?.pseudo || "Le joueur actif")}</strong> choisit son adversaire !</p>
            </div>`;
        }
      } else if (step === "REVEAL" || step === "ADVANCING") {
        const m1 = g.lastMoves && u1 ? g.lastMoves[u1] : null;
        const m2 = g.lastMoves && u2 ? g.lastMoves[u2] : null;
        const lastWinner = g.lastWinner;
        const soundKey = `${cr.roundId}_mrev_${sub}`;
        if (isDuelist && pfcRevealSoundKey !== soundKey && audio && audio.playSfx) {
          pfcRevealSoundKey = soundKey;
          if (lastWinner === "DRAW") audio.playSfx("flash");
          else if (lastWinner === state.uid) audio.playSfx("win");
          else audio.playSfx("fail");
        }

        const c1 = lastWinner === "DRAW" ? "is-draw" : (lastWinner === u1 ? "is-winner" : "is-loser");
        const c2 = lastWinner === "DRAW" ? "is-draw" : (lastWinner === u2 ? "is-winner" : "is-loser");
        const winnerPlayer = lastWinner && lastWinner !== "DRAW" ? state.pub.players[lastWinner] : null;
        const verdict = lastWinner === "DRAW"
          ? "🤝 Égalité !"
          : (lastWinner === state.uid ? "🎉 Point gagné !" : `💥 ${escapeHtml(winnerPlayer?.pseudo || "Adversaire")} gagne la manche !`);

        container.innerHTML = `
          <div id="mob-pfc-wrap" class="mobile-shell card" style="text-align:center;">
            ${topBar(`Manche ${sub}/${maxSub} — Révélation`)}
            ${buildPfcScoreboardHtml(state.pub, g, winnerPlayer ? winnerPlayer.uid : null)}
            <div class="pfc-arena-clash">
              ${buildPfcHandCardHtml(p1, m1, c1, false)}
              <div class="pfc-vs">VS</div>
              ${buildPfcHandCardHtml(p2, m2, c2, true)}
            </div>
            <div style="font-family:var(--font-title);font-size:1.15rem;color:${lastWinner === "DRAW" ? "#fde047" : (lastWinner === state.uid ? "#4ade80" : "#fda4af")};">${verdict}</div>
            <p style="color:var(--text-muted);font-size:0.84rem;margin-top:6px;">${g.isMatchOver ? "Calcul des échelons…" : "Manche suivante sur la TV…"}</p>
          </div>`;
      } else if (!isDuelist) {
        container.innerHTML = `
          <div id="mob-pfc-wrap" class="mobile-shell card" style="text-align:center;">
            ${topBar(`Manche ${sub}/${maxSub} — Spectateur`)}
            ${buildPfcScoreboardHtml(state.pub, g, null)}
            <p style="color:var(--text-muted);margin-top:8px;">🍿 Regarde le duel PFC sur la TV !</p>
          </div>`;
      } else {
        const movesHtml = PFC_MOVES.map(m => {
          const isSel = isLocked && pfcSelectedMove === m.key;
          return (
            `<button class="pfc-move-btn${isSel ? " is-selected" : ""}" data-m="${m.key}" type="button" ${isLocked || pfcMovePending ? "disabled" : ""}>` +
              `<img src="${m.img}" alt="${m.label}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />` +
              `<span style="display:none;font-size:2.4rem;line-height:1;">${m.emoji}</span>` +
              `<span>${m.label}</span>` +
            `</button>`
          );
        }).join("");

        container.innerHTML = `
          <div id="mob-pfc-wrap" class="mobile-shell card" style="text-align:center;">
            ${topBar(`Manche ${sub}/${maxSub}`)}
            ${buildPfcScoreboardHtml(state.pub, g, null)}
            <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.25rem;">
              ${isLocked ? "✅ Coup verrouillé !" : "Choisis ton geste !"}
            </h2>
            <div class="pfc-moves-row">${movesHtml}</div>
            <p style="color:var(--text-muted);font-size:0.86rem;margin-top:10px;">
              ${isLocked ? "En attente du coup de l'adversaire…" : "Premier à 2 victoires !"}
            </p>
          </div>`;

        if (!isLocked) {
          container.querySelectorAll(".pfc-move-btn").forEach(btn => {
            btn.addEventListener("click", () => {
              if (pfcMovePending || isLocked) return;
              const move = btn.dataset.m;
              const roundSnap = cr.roundId;
              const subSnap = sub;
              pfcMovePending = true;
              pfcSelectedMove = move;
              pfcSelectedSub = subSnap;
              if (audio && audio.playSfx) audio.playSfx("click");

              container.querySelectorAll(".pfc-move-btn").forEach(b => {
                b.disabled = true;
                b.classList.toggle("is-selected", b.dataset.m === move);
              });

              callFn("submitAction", { roomId: state.roomId, type: "MOVE", payload: { move } })
                .then((res) => {
                  if (res && res.ok === false && res.reason !== "ALREADY_MOVED") {
                    if (pfcMobRoundId === roundSnap && pfcSelectedSub === subSnap) {
                      pfcMovePending = false;
                      pfcSelectedMove = null;
                      pfcSelectedSub = null;
                      pfcMobLastKey = null;
                      renderMobile(container, pfcLatestMobState || state, { callFn, audio });
                    }
                  } else {
                    pfcMovePending = false;
                  }
                })
                .catch(() => {
                  if (pfcMobRoundId === roundSnap && pfcSelectedSub === subSnap) {
                    pfcMovePending = false;
                    pfcSelectedMove = null;
                    pfcSelectedSub = null;
                    pfcMobLastKey = null;
                    renderMobile(container, pfcLatestMobState || state, { callFn, audio });
                  }
                });
            });
          });
        }
      }
    }

    ensurePfcMobTimer();
    return;
  }

  clearPfcMobTimer();

  // #14 CLAVIER FOU
  if (cr.gameId === 14) {
    clearBombMobTimer();
    if (!(g.duelists || []).includes(state.uid)) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">⌨️ Regarde la course de frappe sur la TV !</div>`;
      return;
    }
    if (document.getElementById("clavier-input")) return;
    container.innerHTML = `
      <div class="mobile-shell card">
        <p style="font-weight:700;color:var(--accent);margin-bottom:10px;">${escapeHtml(g.phrase)}</p>
        <textarea id="clavier-input" class="input-field" rows="3" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Recopie exactement…"></textarea>
        <p id="clavier-err" style="color:var(--danger);font-size:0.9rem;margin-top:6px;"></p>
        <button id="btn-clavier-ok" class="btn btn-success" style="width:100%;margin-top:12px;">✅ Valider la phrase</button>
      </div>`;

    const input = document.getElementById("clavier-input");
    input.addEventListener("paste", (e) => e.preventDefault());
    input.addEventListener("input", () => {
      const pct = Math.min(100, Math.round((input.value.length / g.phrase.length) * 100));
      callFn("submitAction", { roomId: state.roomId, type: "PROGRESS", payload: { pct } }).catch(() => {});
    });
    document.getElementById("btn-clavier-ok").addEventListener("click", async () => {
      const res = await callFn("submitAction", { roomId: state.roomId, type: "SUBMIT_TEXT", payload: { text: input.value } });
      if (res && !res.ok) {
        audio.playSfx("fail");
        document.getElementById("clavier-err").textContent = res.error || "Erreur de frappe !";
      }
    });
    return;
  }

  // #15 LA BOMBE
  ensureServerTimeOffset();
  bombLatestMobState = state;

  if (cr.roundId !== bombMobRoundId) {
    clearBombMobTimer();
    bombMobRoundId = cr.roundId;
    bombMobLastKey = null;
    bombMobBoomSoundKey = null;
    bombActionPending = false;
    bombPendingSig = null;
  }

  const parts = Array.isArray(g.participants) ? g.participants : [];
  const step = g.step || (g.exploded ? "EXPLODED" : "PLAY");
  const isExploded = step === "EXPLODED" || step === "FINISHING" || Boolean(g.exploded);
  const holderIdx = Number(g.holderIndex || 0);
  const holderUid = parts[holderIdx] || null;
  const victimUid = g.explodedUid || holderUid;
  const holder = holderUid ? state.pub.players[holderUid] : null;
  const victim = victimUid ? state.pub.players[victimUid] : null;
  const pumps = Number(g.pumps || 0);
  const pumpsThisTurn = Number(g.pumpsThisTurn || 0);
  const maxPerTurn = Number(g.maxPumpsPerTurn || 3);
  const isParticipant = parts.includes(state.uid);
  const isHolder = !isExploded && holderUid === state.uid;
  const serverBusy = g.lockState && g.lockState !== "PLAY";
  const lastAt = Number((g.lastAction && g.lastAction.at) || 0);

  // Déverrouillage dès que l'état serveur a évolué suite à l'action
  const stateSig = `${holderIdx}_${pumps}_${pumpsThisTurn}_${step}`;
  if (bombActionPending && bombPendingSig && stateSig !== bombPendingSig) {
    bombActionPending = false;
    bombPendingSig = null;
  }

  const mobKey = `${cr.roundId}_${step}_${holderUid || ""}_${victimUid || ""}_${pumps}_${pumpsThisTurn}_${isParticipant ? "P" : "S"}_${isHolder ? "H" : "W"}_${bombActionPending ? 1 : 0}_${serverBusy ? 1 : 0}_${lastAt}`;

  if (mobKey !== bombMobLastKey || !document.getElementById("mob-bomb-wrap")) {
    bombMobLastKey = mobKey;

    const topBar = (label) => (
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">` +
        `<span style="color:var(--danger);font-weight:700;font-size:0.85rem;">${label}</span>` +
        `<span id="mob-bomb-timer" class="timer-pill" style="margin:0;font-size:0.95rem;padding:3px 10px;">-- s</span>` +
      `</div>`
    );

    if (isExploded) {
      const soundKey = `${cr.roundId}_mob_boom`;
      if (isParticipant && bombMobBoomSoundKey !== soundKey && audio && audio.playSfx) {
        bombMobBoomSoundKey = soundKey;
        audio.playSfx("boom");
      }

      const isMeVictim = victimUid === state.uid;
      const title = isMeVictim
        ? "💥 BOUM ! Elle t'a explosé dessus !"
        : isParticipant
          ? `😮‍💨 Ouf ! Elle a explosé sur ${escapeHtml(victim?.pseudo || "Joueur")} !`
          : `💥 BOUM sur ${escapeHtml(victim?.pseudo || "Joueur")} !`;

      container.innerHTML = `
        <div id="mob-bomb-wrap" class="mobile-shell card bomb-panel-exploded" style="text-align:center;">
          ${topBar(`#15 · LA BOMBE · ${pumps} pompage${pumps > 1 ? "s" : ""}`)}
          <img class="bomb-sprite stage-explode" src="assets/minigames/bomb-explode.png" alt="Explosion" style="width:140px;height:140px;margin:4px auto;" />
          <h2 style="font-family:var(--font-title);color:${isMeVictim ? "var(--danger)" : "var(--success)"};font-size:1.3rem;">${title}</h2>
          <p style="color:var(--text-muted);font-size:0.86rem;margin-top:6px;">Calcul des échelons sur la TV…</p>
        </div>`;
    } else if (!isParticipant) {
      const actionTxt = formatBombLastAction(g.lastAction, maxPerTurn);
      container.innerHTML = `
        <div id="mob-bomb-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar(`#15 · Spectateur · ${pumps} pompage${pumps > 1 ? "s" : ""}`)}
          <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.25rem;">🍿 Tour de ${escapeHtml(holder?.pseudo || "Joueur")}</h2>
          ${buildBombPipsHtml(pumpsThisTurn, maxPerTurn)}
          ${actionTxt ? `<div class="bomb-last-action">${actionTxt}</div>` : ""}
          ${buildBombParticipantsHtml(state.pub, parts, holderUid, null, false)}
        </div>`;
    } else if (!isHolder) {
      const actionTxt = formatBombLastAction(g.lastAction, maxPerTurn);
      container.innerHTML = `
        <div id="mob-bomb-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar(`#15 · LA BOMBE · ${pumps} pompage${pumps > 1 ? "s" : ""}`)}
          <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.25rem;">😰 Tour de ${escapeHtml(holder?.pseudo || "Joueur")}…</h2>
          ${buildBombPipsHtml(pumpsThisTurn, maxPerTurn)}
          ${actionTxt ? `<div class="bomb-last-action">${actionTxt}</div>` : ""}
          ${buildBombParticipantsHtml(state.pub, parts, holderUid, null, false)}
        </div>`;
    } else {
      const canPump = !bombActionPending && !serverBusy && pumpsThisTurn < maxPerTurn;
      const canPass = !bombActionPending && !serverBusy && pumpsThisTurn >= 1;
      const hint = pumpsThisTurn === 0
        ? "Pompe au moins 1 fois pour pouvoir passer la bombe !"
        : pumpsThisTurn >= maxPerTurn - 1
          ? "Attention : un 3ᵉ pompage passera la bombe automatiquement !"
          : "Tu peux pomper encore ou passer la bombe maintenant !";

      container.innerHTML = `
        <div id="mob-bomb-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar(`#15 · À TOI ! (${pumpsThisTurn}/${maxPerTurn})`)}
          <h2 style="font-family:var(--font-title);color:var(--danger);font-size:1.35rem;">💣 LA BOMBE EST CHEZ TOI !</h2>
          ${buildBombPipsHtml(pumpsThisTurn, maxPerTurn)}
          <button id="btn-bomb-pump" class="bomb-pump-btn" type="button" ${canPump ? "" : "disabled"}>
            <img src="assets/minigames/btn-bomb-pump.png" alt="Pomper" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex';" />
            <span class="btn btn-danger big-buzzer" style="display:none;margin:0;">💨 POMPER</span>
          </button>
          <p style="color:var(--text-muted);font-size:0.86rem;margin:2px 0 6px;">${hint}</p>
          <button id="btn-bomb-pass" class="btn btn-cyan bomb-pass-btn" type="button" ${canPass ? "" : "disabled"}>
            ${pumpsThisTurn >= 1 ? "➡️ Passer la bombe" : "🔒 Pompe au moins 1 fois"}
          </button>
        </div>`;

      const pumpBtn = document.getElementById("btn-bomb-pump");
      const passBtn = document.getElementById("btn-bomb-pass");

      const unlockIfStillSame = (roundSnap, sigSnap) => {
        if (bombMobRoundId === roundSnap && bombPendingSig === sigSnap) {
          bombActionPending = false;
          bombPendingSig = null;
          bombMobLastKey = null;
          renderMobile(container, bombLatestMobState || state, { callFn, audio });
        }
      };

      if (pumpBtn) {
        pumpBtn.addEventListener("click", () => {
          if (bombActionPending || !canPump) return;
          const roundSnap = cr.roundId;
          const sigSnap = stateSig;
          bombActionPending = true;
          bombPendingSig = sigSnap;
          pumpBtn.disabled = true;
          if (passBtn) passBtn.disabled = true;
          if (audio && audio.playSfx) audio.playSfx("tick");

          callFn("submitAction", { roomId: state.roomId, type: "PUMP" })
            .then((res) => {
              if (!res || res.ok === false) {
                unlockIfStillSame(roundSnap, sigSnap);
              } else {
                setTimeout(() => unlockIfStillSame(roundSnap, sigSnap), 700);
              }
            })
            .catch(() => unlockIfStillSame(roundSnap, sigSnap));
        });
      }

      if (passBtn) {
        passBtn.addEventListener("click", () => {
          if (bombActionPending || !canPass) return;
          const roundSnap = cr.roundId;
          const sigSnap = stateSig;
          bombActionPending = true;
          bombPendingSig = sigSnap;
          passBtn.disabled = true;
          if (pumpBtn) pumpBtn.disabled = true;
          if (audio && audio.playSfx) audio.playSfx("click");

          callFn("submitAction", { roomId: state.roomId, type: "PASS" })
            .then((res) => {
              if (!res || res.ok === false) {
                unlockIfStillSame(roundSnap, sigSnap);
              } else {
                setTimeout(() => unlockIfStillSame(roundSnap, sigSnap), 700);
              }
            })
            .catch(() => unlockIfStillSame(roundSnap, sigSnap));
        });
      }
    }
  }

  ensureBombMobTimer();
}
