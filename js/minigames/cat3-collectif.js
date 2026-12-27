/**
 * SBEUL PARTY — Catégorie 3 : Mini-Jeux Collectifs (#10 Mime, #11 Pictionary, #12 Quiz)
 */

import { db, ref, onValue, off, ROOMS_ROOT, showToast } from "../firebase-init.js";

let drawingRef = null;
let lastDrawingRound = null;
let lastTvRoundId = null;
let lastRoundId = null;
let currentRoomId = null;

// Horloge serveur Firebase (partagée pour les décomptes)
let serverTimeOffset = 0;
let offsetListenerStarted = false;

// État TV (#10 Mime)
let mimeTimerInterval = null;
let mimeTimeoutSent = false;

// État mobile (#10 Mime & #11 Pictionary)
let localAttempts = 0;
let localFound = false;
let localTriedWords = [];
let localFeedback = null; // { type: "error" | "warn", text: string }
let guessPending = false;
let lastGuessCardKey = null;

// État dédié #12 Quiz Buzzer
let quizTvInterval = null;
let quizMobInterval = null;
let quizLatestTvState = null;
let quizLatestMobState = null;
let quizLastTvKey = null;
let quizLastMobKey = null;
let quizTimeoutSentKey = null;
let quizNextSentKey = null;
let quizRevealSoundKey = null;
let quizBuzzPending = false;
let quizAnswerPending = false;
let quizMobFeedback = null;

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

function detachDrawing() {
  if (drawingRef) { off(drawingRef); drawingRef = null; }
}

function clearMimeTimer() {
  if (mimeTimerInterval) { clearInterval(mimeTimerInterval); mimeTimerInterval = null; }
}

function clearQuizTvTimer() {
  if (quizTvInterval) { clearInterval(quizTvInterval); quizTvInterval = null; }
}

function clearQuizMobTimer() {
  if (quizMobInterval) { clearInterval(quizMobInterval); quizMobInterval = null; }
}

function getOrderedPlayers(pub) {
  const players = pub.players || {};
  const ids = Array.isArray(pub.turnOrder) && pub.turnOrder.length
    ? pub.turnOrder.filter(uid => players[uid])
    : Object.keys(players);
  return ids.map(uid => players[uid]).filter(Boolean);
}

function getTotalGuessers(pub, activeUid) {
  return getOrderedPlayers(pub).filter(p => p.uid !== activeUid).length;
}

function buildQuizScoreboardHtml(pub, cr) {
  const g = cr.game || {};
  const scoresMap = g.quizScores || {};
  const players = getOrderedPlayers(pub).slice().sort((a, b) => {
    return Number(scoresMap[b.uid] || 0) - Number(scoresMap[a.uid] || 0);
  });
  const maxScore = players.length ? Math.max(...players.map(p => Number(scoresMap[p.uid] || 0))) : 0;

  return `<div class="quiz-scoreboard">` + players.map(p => {
    const s = Number(scoresMap[p.uid] || 0);
    const isLeader = maxScore > 0 && s === maxScore;
    const isActiveTurn = p.uid === cr.activeUid;
    const classes = ["quiz-score-pill"];
    if (isLeader) classes.push("is-leader");
    if (isActiveTurn) classes.push("is-active-turn");
    return `<span class="${classes.join(" ")}">` +
      `${isActiveTurn ? "★ " : ""}${escapeHtml(p.pseudo)} : <strong>${s} pt${s > 1 ? "s" : ""}</strong>` +
    `</span>`;
  }).join("") + `</div>`;
}

function ensureQuizTvTimer(callFn) {
  if (quizTvInterval) return;
  quizTvInterval = setInterval(() => {
    const panel = document.getElementById("tv-quiz-panel");
    if (!panel || !quizLatestTvState) {
      clearQuizTvTimer();
      return;
    }
    const st = quizLatestTvState;
    const cr = st.pub && st.pub.currentRound;
    if (!cr || cr.gameId !== 12) {
      clearQuizTvTimer();
      return;
    }
    const g = cr.game || {};
    const nowServer = Date.now() + serverTimeOffset;
    const timerEl = document.getElementById("tv-quiz-timer");

    if (g.step === "REVEAL") {
      const deadline = Number(g.revealDeadline || 0);
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} s`;
      const nextKey = `${cr.roundId}_next_${g.questionIndex || 0}`;
      if (deadline > 0 && remMs <= 0 && quizNextSentKey !== nextKey) {
        quizNextSentKey = nextKey;
        callFn("submitAction", { roomId: st.roomId, type: "NEXT_QUESTION" }).catch(() => {
          quizNextSentKey = null;
        });
      }
      return;
    }

    if (g.step === "QUESTION") {
      const deadline = Number(g.lockedBy ? g.answerDeadline : g.questionDeadline) || 0;
      const remMs = deadline > 0 ? deadline - nowServer : 0;
      if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil(remMs / 1000))} s`;
      const timeoutKey = `${cr.roundId}_to_${g.questionIndex || 0}_${g.lockedBy || "open"}_${g.wrongInfo?.at || 0}`;
      if (deadline > 0 && remMs <= 0 && quizTimeoutSentKey !== timeoutKey) {
        quizTimeoutSentKey = timeoutKey;
        callFn("submitAction", { roomId: st.roomId, type: "TIMEOUT_QUESTION" }).catch(() => {
          quizTimeoutSentKey = null;
        });
      }
    }
  }, 200);
}

function ensureQuizMobTimer() {
  if (quizMobInterval) return;
  quizMobInterval = setInterval(() => {
    const wrap = document.getElementById("mob-quiz-wrap");
    if (!wrap || !quizLatestMobState) {
      clearQuizMobTimer();
      return;
    }
    const cr = quizLatestMobState.pub && quizLatestMobState.pub.currentRound;
    if (!cr || cr.gameId !== 12) {
      clearQuizMobTimer();
      return;
    }
    const g = cr.game || {};
    const timerEl = document.getElementById("mob-quiz-timer");
    if (!timerEl) return;
    const nowServer = Date.now() + serverTimeOffset;
    const deadline = Number(
      g.step === "REVEAL" ? g.revealDeadline : (g.lockedBy ? g.answerDeadline : g.questionDeadline)
    ) || 0;
    if (deadline > 0) {
      timerEl.textContent = `${Math.max(0, Math.ceil((deadline - nowServer) / 1000))} s`;
    }
  }, 200);
}

export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  if (cr.roundId !== lastTvRoundId) {
    lastTvRoundId = cr.roundId;
    clearMimeTimer();
    clearQuizTvTimer();
    mimeTimeoutSent = false;
    quizLastTvKey = null;
    quizTimeoutSentKey = null;
    quizNextSentKey = null;
    quizRevealSoundKey = null;
  }

  // #10 LE MIME
  if (cr.gameId === 10) {
    detachDrawing();
    clearQuizTvTimer();
    ensureServerTimeOffset();
    const totalGuessers = getTotalGuessers(state.pub, cr.activeUid);
    const foundCount = g.foundCount || 0;
    const foundText = `Trouvé par <strong>${foundCount} / ${totalGuessers}</strong> joueur(s)`;

    if (!document.getElementById("tv-mime-panel")) {
      const deadline = Number(g.deadline || 0);
      const initSec = deadline > 0
        ? Math.max(0, Math.ceil((deadline - (Date.now() + serverTimeOffset)) / 1000))
        : 90;

      container.innerHTML = `
        <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
          <div id="tv-mime-panel" class="arena-panel">
            <div style="display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;">
              <span style="color:var(--accent-2);font-weight:700;">#10 · LE MIME — ANIMAUX</span>
              <span id="tv-mime-timer" class="timer-pill" style="margin:0;font-size:1.15rem;padding:4px 12px;">${initSec} s</span>
            </div>
            <h1 style="font-family:var(--font-title);margin:12px 0;">🎭 ${escapeHtml(active?.pseudo)} mime un animal !</h1>
            <p id="tv-mime-found" style="font-size:1.3rem;color:var(--accent);">${foundText}</p>
            <p style="color:var(--text-muted);margin:10px 0 18px;">Tapez vos propositions sur votre téléphone (3 essais max · orthographe tolérée).</p>
            <button id="tv-mime-end" class="btn btn-ghost" type="button">Terminer le chrono</button>
          </div>
        </div>`;

      const endBtn = document.getElementById("tv-mime-end");
      const finishMime = () => {
        if (mimeTimeoutSent) return;
        mimeTimeoutSent = true;
        clearMimeTimer();
        if (endBtn) endBtn.disabled = true;
        callFn("advancePhase", { roomId: state.roomId }).catch(() => {
          mimeTimeoutSent = false;
          const b = document.getElementById("tv-mime-end");
          if (b) b.disabled = false;
        });
      };

      if (endBtn) endBtn.addEventListener("click", finishMime);

      clearMimeTimer();
      if (deadline > 0) {
        mimeTimerInterval = setInterval(() => {
          const timerEl = document.getElementById("tv-mime-timer");
          if (!timerEl) {
            clearMimeTimer();
            return;
          }
          const remMs = deadline - (Date.now() + serverTimeOffset);
          const remSec = Math.max(0, Math.ceil(remMs / 1000));
          timerEl.textContent = `${remSec} s`;
          if (remMs <= 0 && !mimeTimeoutSent) {
            finishMime();
          }
        }, 250);
      }
    } else {
      const foundEl = document.getElementById("tv-mime-found");
      if (foundEl) foundEl.innerHTML = foundText;
    }
    return;
  }

  // #11 PICTIONARY
  clearMimeTimer();
  clearQuizTvTimer();
  if (cr.gameId === 11) {
    if (lastDrawingRound !== cr.roundId || !document.getElementById("tv-pictionary-canvas")) {
      detachDrawing();
      lastDrawingRound = cr.roundId;
      container.innerHTML = `
        <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
          <div class="arena-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong style="color:var(--accent-2);">#11 · PICTIONARY (${escapeHtml(active?.pseudo)})</strong>
              <strong id="pic-found-count" style="color:var(--accent);">Trouvé : ${g.foundCount || 0}</strong>
            </div>
            <canvas id="tv-pictionary-canvas" class="game-canvas" width="640" height="360"></canvas>
            <div style="margin-top:12px;">
              <button id="tv-pic-end" class="btn btn-ghost" type="button">Terminer le chrono</button>
            </div>
          </div>
        </div>`;

      document.getElementById("tv-pic-end").addEventListener("click", () => {
        callFn("advancePhase", { roomId: state.roomId });
      });

      const canvas = document.getElementById("tv-pictionary-canvas");
      const ctx = canvas.getContext("2d");
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      drawingRef = ref(db, `${ROOMS_ROOT}/${state.roomId}/drawing/${cr.roundId}`);
      onValue(drawingRef, (snap) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!snap.exists()) return;
        const strokes = Object.values(snap.val());
        for (const s of strokes) {
          ctx.strokeStyle = s.color || "#111";
          ctx.lineWidth = s.size || 4;
          ctx.beginPath();
          ctx.moveTo(s.x0 * canvas.width, s.y0 * canvas.height);
          ctx.lineTo(s.x1 * canvas.width, s.y1 * canvas.height);
          ctx.stroke();
        }
      });
    } else {
      const cnt = document.getElementById("pic-found-count");
      if (cnt) cnt.textContent = `Trouvé : ${g.foundCount || 0}`;
    }
    return;
  }

  // #12 QUIZ BUZZER
  detachDrawing();
  ensureServerTimeOffset();
  quizLatestTvState = state;

  const qIdx = Number(g.questionIndex || 0);
  const totalQ = Number(g.totalQuestions || (getOrderedPlayers(state.pub).length + 1));
  const step = g.step || "QUESTION";
  const isReveal = step === "REVEAL" || step === "ADVANCING";
  const tvKey = `${cr.roundId}_${step}_${qIdx}_${g.lockedBy || "open"}_${g.hasError ? 1 : 0}_${g.wrongInfo?.at || 0}`;

  if (!document.getElementById("tv-quiz-panel")) {
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-duel-tv.webp');">
        <div id="tv-quiz-panel" class="arena-panel" style="width:min(760px,95vw);">
          <div style="display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
            <span id="tv-quiz-header" style="color:var(--accent-2);font-weight:700;"></span>
            <span id="tv-quiz-timer" class="timer-pill" style="margin:0;font-size:1.15rem;padding:4px 12px;">15 s</span>
          </div>
          <div id="tv-quiz-scores"></div>
          <div id="tv-quiz-body"></div>
        </div>
      </div>`;
  }

  const headerEl = document.getElementById("tv-quiz-header");
  const scoresEl = document.getElementById("tv-quiz-scores");
  const bodyEl = document.getElementById("tv-quiz-body");

  if (headerEl) headerEl.textContent = `#12 · QUIZ BUZZER — Question ${qIdx + 1} / ${totalQ}`;
  if (scoresEl) scoresEl.innerHTML = buildQuizScoreboardHtml(state.pub, cr);

  if (tvKey !== quizLastTvKey && bodyEl) {
    quizLastTvKey = tvKey;

    if (isReveal) {
      const r = g.lastReveal || {};
      const soundKey = `${cr.roundId}_rev_${qIdx}`;
      if (quizRevealSoundKey !== soundKey && audio && audio.playSfx) {
        quizRevealSoundKey = soundKey;
        audio.playSfx(r.correct ? "win" : "fail");
      }
      const nextLabel = r.isLastQuestion ? "Voir les résultats ➔" : "Question suivante ➔";

      bodyEl.innerHTML = `
        <h2 style="font-family:var(--font-title);font-size:clamp(1.25rem,2.4vw,1.7rem);color:var(--text-muted);margin:6px 0 10px;">${escapeHtml(g.question)}</h2>
        <div class="quiz-reveal-box ${r.correct ? "is-win" : "is-miss"}">
          <div style="font-family:var(--font-title);font-size:1.25rem;color:${r.correct ? "#4ade80" : "#fda4af"};">
            ${r.correct ? "🎉 " : "💥 "}${escapeHtml(r.message || (r.correct ? "Bonne réponse !" : "Personne n'a trouvé !"))}
          </div>
          <div class="quiz-reveal-answer">Réponse : ${escapeHtml(r.expectedAnswer || "")}</div>
        </div>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:12px;">
          <button id="tv-quiz-next" class="btn btn-cyan" type="button">${nextLabel}</button>
        </div>`;

      const nextBtn = document.getElementById("tv-quiz-next");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          const nextKey = `${cr.roundId}_next_${qIdx}`;
          if (quizNextSentKey === nextKey) return;
          quizNextSentKey = nextKey;
          nextBtn.disabled = true;
          callFn("submitAction", { roomId: state.roomId, type: "NEXT_QUESTION" }).catch(() => {
            quizNextSentKey = null;
            if (document.getElementById("tv-quiz-next")) nextBtn.disabled = false;
          });
        });
      }
    } else {
      const lockedPlayer = g.lockedBy ? state.pub.players[g.lockedBy] : null;
      const wrong = g.wrongInfo && !lockedPlayer ? g.wrongInfo : null;
      const wrongHtml = wrong
        ? `<div class="quiz-wrong-banner">` +
            (wrong.byTimeout
              ? `⏱️ ${escapeHtml(wrong.pseudo)} a dépassé le temps ! Buzzer rouvert !`
              : `❌ ${escapeHtml(wrong.pseudo)} s'est trompé ! Buzzer rouvert (+1 pt en jeu)`) +
          `</div>`
        : "";

      bodyEl.innerHTML = `
        <h1 style="font-family:var(--font-title);font-size:clamp(1.5rem,3vw,2.3rem);margin:10px 0 14px;">${escapeHtml(g.question)}</h1>
        ${wrongHtml}
        <p style="font-size:1.25rem;color:var(--accent);margin-bottom:14px;">
          ${lockedPlayer
            ? `🔔 <strong>${escapeHtml(lockedPlayer.pseudo)}</strong> a la main et tape sa réponse (10 s) !`
            : "🚨 BUZZER OUVERT ! Qui sera le plus rapide ?"}
        </p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button id="tv-quiz-end" class="btn btn-ghost" type="button">Terminer le quiz</button>
        </div>`;

      const endBtn = document.getElementById("tv-quiz-end");
      if (endBtn) {
        endBtn.addEventListener("click", () => {
          endBtn.disabled = true;
          callFn("advancePhase", { roomId: state.roomId }).catch(() => {
            if (document.getElementById("tv-quiz-end")) endBtn.disabled = false;
          });
        });
      }
    }
  }

  ensureQuizTvTimer(callFn);
}

export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const isActive = state.uid === cr.activeUid;
  currentRoomId = state.roomId;

  if (cr.roundId !== lastRoundId) {
    lastRoundId = cr.roundId;
    localAttempts = 0;
    localFound = false;
    localTriedWords = [];
    localFeedback = null;
    guessPending = false;
    lastGuessCardKey = null;
    clearQuizMobTimer();
    quizLastMobKey = null;
    quizBuzzPending = false;
    quizAnswerPending = false;
    quizMobFeedback = null;
    quizRevealSoundKey = null;
  }

  // #10 LE MIME
  if (cr.gameId === 10) {
    clearQuizMobTimer();
    if (isActive) {
      const word = state.priv?.secretWord || "Chargement…";
      const totalGuessers = getTotalGuessers(state.pub, cr.activeUid);
      const foundText = `Trouvé : ${g.foundCount || 0} / ${totalGuessers}`;

      if (!document.getElementById("mob-mime-active")) {
        container.innerHTML = `
          <div id="mob-mime-active" class="mobile-shell card" style="text-align:center;">
            <p style="color:var(--text-muted);">Ton animal secret à mimer :</p>
            <h1 id="mob-mime-word" style="font-family:var(--font-title);font-size:2.4rem;color:var(--accent);margin:18px 0;">${escapeHtml(word)}</h1>
            <p id="mob-mime-found" style="color:var(--accent-2);font-weight:700;margin-bottom:8px;">${foundText}</p>
            <p>Chut ! Pas un bruit 🤫</p>
          </div>`;
      } else {
        const wordEl = document.getElementById("mob-mime-word");
        const foundEl = document.getElementById("mob-mime-found");
        if (wordEl) wordEl.textContent = word;
        if (foundEl) foundEl.textContent = foundText;
      }
      return;
    }
    return renderGuessBox(container, state, callFn, audio, "Devine l'animal mimé !", "mime");
  }

  // #11 PICTIONARY
  clearQuizMobTimer();
  if (cr.gameId === 11) {
    if (isActive) {
      if (document.getElementById("mob-draw-canvas")) return;
      const word = state.priv?.secretWord || "Chargement…";
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <div style="margin-bottom:8px;">Dessine : <strong style="color:var(--accent);font-size:1.3rem;">${escapeHtml(word)}</strong></div>
          <canvas id="mob-draw-canvas" class="game-canvas" width="320" height="260" style="touch-action:none;"></canvas>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:10px;">
            <button class="btn btn-ghost draw-col" data-c="#111111" style="padding:8px 12px;" type="button">⚫</button>
            <button class="btn btn-ghost draw-col" data-c="#e53e3e" style="padding:8px 12px;" type="button">🔴</button>
            <button class="btn btn-ghost draw-col" data-c="#3182ce" style="padding:8px 12px;" type="button">🔵</button>
            <button id="btn-draw-clear" class="btn btn-danger" style="padding:8px 14px;" type="button">🗑️</button>
          </div>
        </div>`;

      const canvas = document.getElementById("mob-draw-canvas");
      const ctx = canvas.getContext("2d");
      ctx.lineCap = "round";
      let drawing = false, lastPos = null, brushColor = "#111111";

      container.querySelectorAll(".draw-col").forEach(b => b.addEventListener("click", () => { brushColor = b.dataset.c; }));
      document.getElementById("btn-draw-clear").addEventListener("click", () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        callFn("submitAction", { roomId: state.roomId, type: "CLEAR_DRAW" });
      });

      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      };
      const stopDraw = () => { drawing = false; lastPos = null; };

      canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); drawing = true; lastPos = getPos(e); });
      canvas.addEventListener("pointerup", stopDraw);
      canvas.addEventListener("pointercancel", stopDraw);
      canvas.addEventListener("pointerleave", stopDraw);
      canvas.addEventListener("pointermove", (e) => {
        if (!drawing || !lastPos) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.strokeStyle = brushColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(lastPos.x * canvas.width, lastPos.y * canvas.height);
        ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
        ctx.stroke();
        const stroke = { x0: lastPos.x, y0: lastPos.y, x1: p.x, y1: p.y, color: brushColor, size: 4 };
        lastPos = p;
        callFn("submitAction", { roomId: state.roomId, type: "DRAW", payload: { stroke } }).catch(() => {});
      });
      return;
    }
    return renderGuessBox(container, state, callFn, audio, "Devine l'objet dessiné !", "pictionary");
  }

  // #12 QUIZ BUZZER
  ensureServerTimeOffset();
  quizLatestMobState = state;

  const qIdx = Number(g.questionIndex || 0);
  const totalQ = Number(g.totalQuestions || (getOrderedPlayers(state.pub).length + 1));
  const step = g.step || "QUESTION";
  const isReveal = step === "REVEAL" || step === "ADVANCING";
  const alreadyBuzzed = Boolean(g.buzzedUids && g.buzzedUids[state.uid]);
  const hasHand = !isReveal && g.lockedBy === state.uid;
  const myScore = Number((g.quizScores && g.quizScores[state.uid]) || 0);

  let mode = "buzzer";
  if (isReveal) mode = "reveal";
  else if (hasHand) mode = "answer";
  else if (alreadyBuzzed) mode = "buzzed";

  const mobKey = `${cr.roundId}_${mode}_${qIdx}_${g.buzzerOpen ? 1 : 0}_${g.lockedBy || "none"}`;

  if (mobKey !== quizLastMobKey || !document.getElementById("mob-quiz-wrap")) {
    if (mode !== "answer") quizAnswerPending = false;
    if (mode === "answer" && quizLastMobKey && !quizLastMobKey.includes("_answer_")) {
      quizMobFeedback = null;
    }
    if (mode !== "buzzer") quizBuzzPending = false;
    quizLastMobKey = mobKey;

    const topBar =
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">` +
        `<span style="color:var(--accent-2);font-weight:700;font-size:0.85rem;">Q ${qIdx + 1}/${totalQ} · ${myScore} pt${myScore > 1 ? "s" : ""}</span>` +
        `<span id="mob-quiz-timer" class="timer-pill" style="margin:0;font-size:0.95rem;padding:3px 10px;">-- s</span>` +
      `</div>`;

    if (mode === "reveal") {
      const r = g.lastReveal || {};
      const soundKey = `${cr.roundId}_mrev_${qIdx}`;
      if (quizRevealSoundKey !== soundKey && audio && audio.playSfx) {
        quizRevealSoundKey = soundKey;
        if (r.winnerUid === state.uid) audio.playSfx("win");
        else if (!r.correct) audio.playSfx("fail");
      }

      container.innerHTML = `
        <div id="mob-quiz-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar}
          <div class="quiz-reveal-box ${r.correct ? "is-win" : "is-miss"}" style="margin:6px 0 10px;">
            <div style="font-family:var(--font-title);font-size:1.1rem;color:${r.correct ? "#4ade80" : "#fda4af"};">
              ${r.correct ? "🎉 " : "💥 "}${escapeHtml(r.message || "")}
            </div>
            <div class="quiz-reveal-answer" style="font-size:1.25rem;">${escapeHtml(r.expectedAnswer || "")}</div>
          </div>
          ${buildQuizScoreboardHtml(state.pub, cr)}
          <p style="color:var(--text-muted);font-size:0.85rem;margin-top:4px;">${r.isLastQuestion ? "Calcul des échelons…" : "Question suivante sur la TV…"}</p>
        </div>`;
    } else if (mode === "answer") {
      container.innerHTML = `
        <div id="mob-quiz-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar}
          <h2 style="font-family:var(--font-title);color:var(--accent);font-size:1.25rem;">🔔 Tu as la main !</h2>
          <p style="font-size:0.95rem;margin:6px 0 10px;">${escapeHtml(g.question)}</p>
          <input id="quiz-ans" class="input-field" placeholder="Ta réponse…" autocomplete="off" enterkeyhint="send" />
          <button id="btn-quiz-send" class="btn btn-success" style="width:100%;margin-top:10px;" type="button">Valider</button>
          <div id="quiz-ans-fb" style="display:none;margin-top:8px;color:#fde047;font-size:0.88rem;font-weight:600;"></div>
        </div>`;

      const input = document.getElementById("quiz-ans");
      const sendBtn = document.getElementById("btn-quiz-send");
      const fbEl = document.getElementById("quiz-ans-fb");

      const submitQuizAnswer = async () => {
        if (quizAnswerPending) return;
        const text = (input.value || "").trim();
        if (!text) return;

        quizAnswerPending = true;
        input.disabled = true;
        sendBtn.disabled = true;
        sendBtn.textContent = "⏳ Vérification…";
        if (fbEl) fbEl.style.display = "none";

        try {
          const res = await callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { text } });
          if (res && res.ok && res.correct === false) {
            showToast("Mauvaise réponse !");
          }
        } catch (_) {
          if (document.getElementById("btn-quiz-send")) {
            quizAnswerPending = false;
            input.disabled = false;
            sendBtn.disabled = false;
            sendBtn.textContent = "Valider";
            if (fbEl) {
              fbEl.textContent = "Erreur réseau, réessaie.";
              fbEl.style.display = "block";
            }
          }
        }
      };

      sendBtn.addEventListener("click", submitQuizAnswer);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submitQuizAnswer();
        }
      });
      setTimeout(() => { if (document.getElementById("quiz-ans")) input.focus(); }, 60);
    } else if (mode === "buzzed") {
      const lockedPlayer = g.lockedBy ? state.pub.players[g.lockedBy] : null;
      container.innerHTML = `
        <div id="mob-quiz-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar}
          <p style="font-size:0.98rem;margin-bottom:8px;">${escapeHtml(g.question)}</p>
          <div class="quiz-buzzer-wrap">
            <button class="quiz-buzzer-btn" type="button" disabled aria-label="Buzzer utilisé">
              <img class="quiz-buzzer-img quiz-buzzer-up" src="assets/minigames/btn-quiz-up.png" alt="BUZZ" />
              <img class="quiz-buzzer-img quiz-buzzer-down" src="assets/minigames/btn-quiz-down.png" alt="BUZZ" />
            </button>
            <div style="color:var(--text-muted);font-size:0.9rem;">
              ${lockedPlayer
                ? `🔔 ${escapeHtml(lockedPlayer.pseudo)} répond…`
                : "Tu as déjà utilisé ton buzz sur cette question."}
            </div>
          </div>
        </div>`;
    } else {
      const lockedPlayer = g.lockedBy ? state.pub.players[g.lockedBy] : null;
      const canBuzz = Boolean(g.buzzerOpen && !quizBuzzPending);
      const hintText = lockedPlayer
        ? `🔔 ${escapeHtml(lockedPlayer.pseudo)} a la main !`
        : "Appuie vite pour prendre la main !";

      container.innerHTML = `
        <div id="mob-quiz-wrap" class="mobile-shell card" style="text-align:center;">
          ${topBar}
          <p style="font-size:0.98rem;margin-bottom:8px;">${escapeHtml(g.question)}</p>
          <div class="quiz-buzzer-wrap">
            <button id="btn-quiz-buzz" class="quiz-buzzer-btn" type="button" ${canBuzz ? "" : "disabled"} aria-label="BUZZ !">
              <img class="quiz-buzzer-img quiz-buzzer-up" src="assets/minigames/btn-quiz-up.png" alt="BUZZ" onerror="this.style.display='none';this.parentElement.querySelector('.quiz-buzzer-fallback').classList.remove('hidden');" />
              <img class="quiz-buzzer-img quiz-buzzer-down" src="assets/minigames/btn-quiz-down.png" alt="BUZZ" onerror="this.style.display='none';" />
              <span class="quiz-buzzer-fallback hidden">🚨 BUZZ !</span>
            </button>
            <div id="mob-quiz-hint" class="quiz-buzzer-hint">${hintText}</div>
          </div>
        </div>`;

      const buzzBtn = document.getElementById("btn-quiz-buzz");
      if (buzzBtn) {
        buzzBtn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          if (quizBuzzPending || !g.buzzerOpen) return;
          quizBuzzPending = true;
          buzzBtn.classList.add("is-pressed");
          if (audio && audio.playSfx) audio.playSfx("buzz");
          callFn("submitAction", { roomId: state.roomId, type: "BUZZ" })
            .then((res) => {
              if (!res || !res.ok) {
                quizBuzzPending = false;
                const b = document.getElementById("btn-quiz-buzz");
                if (b) {
                  b.classList.remove("is-pressed");
                  if (res && res.reason === "LOCKED") showToast("Trop tard ! Quelqu'un a buzzé avant.");
                }
              }
            })
            .catch(() => {
              quizBuzzPending = false;
              const b = document.getElementById("btn-quiz-buzz");
              if (b) b.classList.remove("is-pressed");
            });
        });
      }
    }
  }

  ensureQuizMobTimer();
}

function updateGuessUi() {
  const attemptsEl = document.getElementById("guess-attempts");
  const feedbackEl = document.getElementById("guess-feedback");
  const historyEl = document.getElementById("guess-history");
  const inputEl = document.getElementById("guess-input");
  const sendBtn = document.getElementById("btn-guess-send");

  if (attemptsEl) {
    attemptsEl.textContent = `Essais restants : ${Math.max(0, 3 - localAttempts)} / 3`;
  }

  if (feedbackEl) {
    if (localFeedback && localFeedback.text) {
      feedbackEl.textContent = localFeedback.text;
      feedbackEl.style.display = "block";
      feedbackEl.style.color = localFeedback.type === "error" ? "#fda4af" : "#fde047";
      feedbackEl.style.background = localFeedback.type === "error"
        ? "rgba(255, 77, 109, 0.16)"
        : "rgba(250, 204, 21, 0.14)";
      feedbackEl.style.border = localFeedback.type === "error"
        ? "1px solid rgba(255, 77, 109, 0.45)"
        : "1px solid rgba(250, 204, 21, 0.45)";
    } else {
      feedbackEl.style.display = "none";
      feedbackEl.textContent = "";
    }
  }

  if (historyEl) {
    if (localTriedWords.length > 0) {
      historyEl.style.display = "block";
      historyEl.innerHTML = `Déjà tenté : ${localTriedWords.map(w => `<strong>${escapeHtml(w)}</strong>`).join(" · ")}`;
    } else {
      historyEl.style.display = "none";
      historyEl.textContent = "";
    }
  }

  if (inputEl) inputEl.disabled = guessPending;
  if (sendBtn) {
    sendBtn.disabled = guessPending;
    sendBtn.textContent = guessPending ? "⏳ Vérification…" : "Envoyer";
  }
}

function renderGuessBox(container, state, callFn, audio, title, gameMode) {
  if (localFound) {
    lastGuessCardKey = null;
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;color:var(--success);font-family:var(--font-title);font-size:1.3rem;">🎉 Bien joué ! Mot trouvé !</div>`;
    return;
  }

  if (localAttempts >= 3) {
    lastGuessCardKey = null;
    const triedHtml = localTriedWords.length
      ? `<p style="color:var(--text-muted);font-size:0.9rem;margin-top:10px;">Propositions : ${localTriedWords.map(w => `<strong>${escapeHtml(w)}</strong>`).join(" · ")}</p>`
      : "";
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <div style="color:var(--danger);font-family:var(--font-title);font-size:1.25rem;">❌ 3 essais utilisés</div>
        <p style="color:var(--text-muted);margin-top:8px;">Attends la révélation sur la TV.</p>
        ${triedHtml}
      </div>`;
    return;
  }

  const cardKey = `${lastRoundId}_${gameMode}`;
  if (lastGuessCardKey === cardKey && document.getElementById("mob-guess-card")) {
    updateGuessUi();
    return;
  }

  lastGuessCardKey = cardKey;
  container.innerHTML = `
    <div id="mob-guess-card" class="mobile-shell card" style="text-align:center;">
      <h2 style="font-family:var(--font-title);color:var(--accent);">${escapeHtml(title)}</h2>
      <p id="guess-attempts" style="color:var(--text-muted);margin:6px 0 4px;">Essais restants : ${Math.max(0, 3 - localAttempts)} / 3</p>
      <p style="color:var(--text-muted);font-size:0.78rem;margin:0 0 12px;">Fautes d'orthographe légères tolérées.</p>
      <input id="guess-input" class="input-field" placeholder="Ta proposition…" autocomplete="off" enterkeyhint="send" />
      <button id="btn-guess-send" class="btn btn-cyan" style="width:100%;margin-top:12px;" type="button">Envoyer</button>
      <div id="guess-feedback" style="display:none;margin-top:10px;padding:8px 10px;border-radius:10px;font-size:0.9rem;font-weight:600;"></div>
      <p id="guess-history" style="display:none;color:var(--text-muted);font-size:0.82rem;margin-top:8px;"></p>
    </div>`;

  const submitGuess = async () => {
    if (guessPending || localFound || localAttempts >= 3) return;
    const input = document.getElementById("guess-input");
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;

    const submitRoundId = lastRoundId;
    guessPending = true;
    localFeedback = null;
    updateGuessUi();
    if (audio && audio.playSfx) audio.playSfx("click");

    try {
      const res = await callFn("submitAction", {
        roomId: currentRoomId,
        type: "GUESS",
        payload: { text }
      });

      if (submitRoundId !== lastRoundId || !document.getElementById("mob-guess-card")) return;

      if (res && res.correct) {
        localFound = true;
        if (audio && audio.playSfx) audio.playSfx("win");
      } else if (res && res.reason === "ALREADY_FOUND") {
        localFound = true;
      } else if (res && res.reason === "NO_ATTEMPTS_LEFT") {
        localAttempts = 3;
      } else if (res && res.reason === "TOO_FAST") {
        localFeedback = { type: "warn", text: "Doucement ! Attends un instant avant de renvoyer." };
      } else if (res && res.reason === "EMPTY") {
        localFeedback = { type: "warn", text: "Tape d'abord un mot." };
      } else if (res && res.ok) {
        localTriedWords.push(text);
        if (typeof res.attemptsLeft === "number") {
          localAttempts = Math.max(localAttempts, Math.min(3, 3 - res.attemptsLeft));
        } else {
          localAttempts = Math.min(3, localAttempts + 1);
        }
        const rem = Math.max(0, 3 - localAttempts);
        localFeedback = {
          type: "error",
          text: rem > 0
            ? `Raté pour « ${text} » ! Il te reste ${rem} essai${rem > 1 ? "s" : ""}.`
            : `Raté pour « ${text} » !`
        };
        input.value = "";
        showToast(rem > 0 ? "Raté ! Essaie encore." : "3 essais utilisés !");
      } else {
        localFeedback = { type: "warn", text: "Réponse non prise en compte, réessaie." };
      }
    } catch (_) {
      if (submitRoundId !== lastRoundId || !document.getElementById("mob-guess-card")) return;
      localFeedback = { type: "warn", text: "Erreur réseau, réessaie." };
      showToast("Erreur d'envoi, réessaie.");
    } finally {
      if (submitRoundId === lastRoundId && document.getElementById("mob-guess-card")) {
        guessPending = false;
        renderGuessBox(container, state, callFn, audio, title, gameMode);
        if (!localFound && localAttempts < 3) {
          const el = document.getElementById("guess-input");
          if (el) el.focus();
        }
      }
    }
  };

  document.getElementById("btn-guess-send").addEventListener("click", submitGuess);
  document.getElementById("guess-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitGuess();
    }
  });

  updateGuessUi();
}
