/**
 * SBEUL PARTY — Catégorie 4 : Duels & Survie (#13 PFC, #14 Clavier Fou, #15 La Bombe)
 */

import { db, ref, onValue } from "../firebase-init.js";

// Horloge serveur Firebase (partagée pour les décomptes PFC)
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

export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};

  // #13 PIERRE-FEUILLE-CISEAUX
  if (cr.gameId === 13) {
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
  const parts = g.participants || [];
  const holderUid = parts[g.holderIndex || 0];
  const holder = state.pub.players[holderUid];
  const stage = g.exploded ? "bomb-explode.png" : (g.pumps || 0) >= 8 ? "bomb-stage-3.png" : (g.pumps || 0) >= 4 ? "bomb-stage-2.png" : "bomb-stage-1.png";
  if (g.exploded) audio.playSfx("boom");

  container.innerHTML = `
    <div class="arena-tv" style="background-image:url('assets/minigames/bg-bomb-tv.webp');">
      <div class="arena-panel">
        <div style="color:var(--danger);font-weight:700;">#15 · LA BOMBE · POMPAGES : ${g.pumps || 0}</div>
        <img src="assets/minigames/${stage}" style="width:200px;margin:12px auto;display:block;" />
        <h1 style="font-family:var(--font-title);color:var(--accent);">
          ${g.exploded ? `💥 BOUM sur ${escapeHtml(holder?.pseudo)} !` : `💣 C'est au tour de ${escapeHtml(holder?.pseudo)} de pomper !`}
        </h1>
        <div class="players-list" style="justify-content:center;margin-top:16px;">
          ${parts.map(u => {
            const p = state.pub.players[u];
            return `<div class="player-pill" style="${u === holderUid ? "border-color:var(--danger);transform:scale(1.1);" : ""}">
              <img src="./Party%20game%20assets/Pion-${escapeHtml(p?.color)}.png" />
              <span>${escapeHtml(p?.pseudo)}</span>
            </div>`;
          }).join("")}
        </div>
      </div>
    </div>`;
}

export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};

  // #13 PIERRE-FEUILLE-CISEAUX
  if (cr.gameId === 13) {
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
  const parts = g.participants || [];
  const holderUid = parts[g.holderIndex || 0];
  if (!parts.includes(state.uid)) {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">💣 Regarde la bombe gonfler sur la TV !</div>`;
    return;
  }
  if (holderUid !== state.uid) {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">😰 C'est au tour de ${escapeHtml(state.pub.players[holderUid]?.pseudo)}…</div>`;
    return;
  }

  container.innerHTML = `
    <div class="mobile-shell card" style="text-align:center;">
      <h2 style="font-family:var(--font-title);color:var(--danger);">💣 À TOI DE POMPER !</h2>
      <button id="btn-bomb-pump" class="btn btn-danger big-buzzer">💨 POMPER</button>
    </div>`;
  document.getElementById("btn-bomb-pump").addEventListener("pointerdown", () => {
    audio.playSfx("tick");
    callFn("submitAction", { roomId: state.roomId, type: "PUMP" });
  });
}
