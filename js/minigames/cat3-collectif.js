/**
 * SBEUL PARTY — Catégorie 3 : Mini-Jeux Collectifs (#10 Mime, #11 Pictionary, #12 Quiz)
 */

import { db, ref, onValue, off, ROOMS_ROOT, showToast } from "../firebase-init.js";

let drawingRef = null;
let lastDrawingRound = null;
let lastTvRoundId = null;
let lastRoundId = null;
let currentRoomId = null;

// Horloge serveur Firebase (partagée pour le décompte TV)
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

function getTotalGuessers(pub, activeUid) {
  const players = pub.players || {};
  const ids = Array.isArray(pub.turnOrder) && pub.turnOrder.length
    ? pub.turnOrder.filter(uid => players[uid])
    : Object.keys(players);
  return ids.filter(uid => uid !== activeUid).length;
}

export function renderTv(container, state, { callFn }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  if (cr.roundId !== lastTvRoundId) {
    lastTvRoundId = cr.roundId;
    clearMimeTimer();
    mimeTimeoutSent = false;
  }

  // #10 LE MIME
  if (cr.gameId === 10) {
    detachDrawing();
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
  const lockedPlayer = g.lockedBy ? state.pub.players[g.lockedBy] : null;
  container.innerHTML = `
    <div class="arena-tv" style="background-image:url('assets/minigames/bg-duel-tv.webp');">
      <div class="arena-panel">
        <div style="color:var(--accent-2);font-weight:700;margin-bottom:8px;">#12 · QUIZ BUZZER CULTURE G</div>
        <h1 style="font-family:var(--font-title);font-size:clamp(1.6rem,3vw,2.4rem);margin-bottom:18px;">${escapeHtml(g.question)}</h1>
        <p style="font-size:1.3rem;color:var(--accent);margin-bottom:16px;">
          ${lockedPlayer ? `🔔 ${escapeHtml(lockedPlayer.pseudo)} a la main et tape sa réponse (10 s) !` : "🚨 BUZZER OUVERT ! Qui sera le plus rapide ?"}
        </p>
        <button id="tv-quiz-end" class="btn btn-ghost" type="button">Clore la question</button>
      </div>
    </div>`;
  document.getElementById("tv-quiz-end").addEventListener("click", () => {
    callFn("advancePhase", { roomId: state.roomId });
  });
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
  }

  // #10 LE MIME
  if (cr.gameId === 10) {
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
  const alreadyBuzzed = g.buzzedUids && g.buzzedUids[state.uid];
  if (g.lockedBy === state.uid) {
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">🔔 Tu as la main (10 s) !</h2>
        <input id="quiz-ans" class="input-field" placeholder="Ta réponse…" autocomplete="off" style="margin:14px 0;" />
        <button id="btn-quiz-send" class="btn btn-success" style="width:100%;" type="button">Valider</button>
      </div>`;
    document.getElementById("btn-quiz-send").addEventListener("click", () => {
      const text = document.getElementById("quiz-ans").value.trim();
      if (!text) return;
      callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { text } });
    });
    return;
  }

  container.innerHTML = `
    <div class="mobile-shell card" style="text-align:center;">
      <p style="margin-bottom:10px;">${escapeHtml(g.question)}</p>
      ${alreadyBuzzed
        ? `<p style="color:var(--text-muted);">Tu as déjà utilisé ton buzz sur cette question.</p>`
        : `<button id="btn-quiz-buzz" class="btn btn-danger big-buzzer" ${!g.buzzerOpen ? "disabled" : ""} type="button">🚨 BUZZ !</button>`}
    </div>`;
  document.getElementById("btn-quiz-buzz")?.addEventListener("pointerdown", () => {
    audio.playSfx("buzz");
    callFn("submitAction", { roomId: state.roomId, type: "BUZZ" });
  });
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
