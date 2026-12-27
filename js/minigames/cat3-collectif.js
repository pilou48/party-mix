/**
 * SBEUL PARTY — Catégorie 3 : Mini-Jeux Collectifs (#10 Mime, #11 Pictionary, #12 Quiz)
 */

import { db, ref, onValue, off, ROOMS_ROOT, showToast } from "../firebase-init.js";

let drawingRef = null;
let lastDrawingRound = null;
let localAttempts = 0;
let localFound = false;
let lastRoundId = null;

function detachDrawing() {
  if (drawingRef) { off(drawingRef); drawingRef = null; }
}

export function renderTv(container, state, { callFn }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  // #10 LE MIME
  if (cr.gameId === 10) {
    detachDrawing();
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#10 · LE MIME — ANIMAUX</div>
          <h1 style="font-family:var(--font-title);margin:12px 0;">🎭 ${active?.pseudo} mime un animal !</h1>
          <p style="font-size:1.3rem;color:var(--accent);">Trouvé par <strong>${g.foundCount || 0}</strong> joueur(s)</p>
          <p style="color:var(--text-muted);margin:10px 0 18px;">Tapez vos propositions sur votre téléphone (3 essais max).</p>
          <button id="tv-mime-end" class="btn btn-ghost">Terminer le chrono</button>
        </div>
      </div>`;
    document.getElementById("tv-mime-end").addEventListener("click", () => {
      callFn("advancePhase", { roomId: state.roomId });
    });
    return;
  }

  // #11 PICTIONARY
  if (cr.gameId === 11) {
    if (lastDrawingRound !== cr.roundId || !document.getElementById("tv-pictionary-canvas")) {
      detachDrawing();
      lastDrawingRound = cr.roundId;
      container.innerHTML = `
        <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
          <div class="arena-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong style="color:var(--accent-2);">#11 · PICTIONARY (${active?.pseudo})</strong>
              <strong id="pic-found-count" style="color:var(--accent);">Trouvé : ${g.foundCount || 0}</strong>
            </div>
            <canvas id="tv-pictionary-canvas" class="game-canvas" width="640" height="360"></canvas>
            <div style="margin-top:12px;">
              <button id="tv-pic-end" class="btn btn-ghost">Terminer le chrono</button>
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
        <h1 style="font-family:var(--font-title);font-size:clamp(1.6rem,3vw,2.4rem);margin-bottom:18px;">${g.question}</h1>
        <p style="font-size:1.3rem;color:var(--accent);margin-bottom:16px;">
          ${lockedPlayer ? `🔔 ${lockedPlayer.pseudo} a la main et tape sa réponse (10 s) !` : "🚨 BUZZER OUVERT ! Qui sera le plus rapide ?"}
        </p>
        <button id="tv-quiz-end" class="btn btn-ghost">Clore la question</button>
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

  if (cr.roundId !== lastRoundId) {
    lastRoundId = cr.roundId;
    localAttempts = 0;
    localFound = false;
  }

  // #10 LE MIME
  if (cr.gameId === 10) {
    if (isActive) {
      const word = state.priv?.secretWord || "Chargement…";
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <p style="color:var(--text-muted);">Ton animal secret à mimer :</p>
          <h1 style="font-family:var(--font-title);font-size:2.4rem;color:var(--accent);margin:18px 0;">${word}</h1>
          <p>Chut ! Pas un bruit 🤫</p>
        </div>`;
      return;
    }
    return renderGuessBox(container, state, callFn, audio, "Devine l'animal mimé !");
  }

  // #11 PICTIONARY
  if (cr.gameId === 11) {
    if (isActive) {
      if (document.getElementById("mob-draw-canvas")) return;
      const word = state.priv?.secretWord || "Chargement…";
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <div style="margin-bottom:8px;">Dessine : <strong style="color:var(--accent);font-size:1.3rem;">${word}</strong></div>
          <canvas id="mob-draw-canvas" class="game-canvas" width="320" height="260"></canvas>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:10px;">
            <button class="btn btn-ghost draw-col" data-c="#111111" style="padding:8px 12px;">⚫</button>
            <button class="btn btn-ghost draw-col" data-c="#e53e3e" style="padding:8px 12px;">🔴</button>
            <button class="btn btn-ghost draw-col" data-c="#3182ce" style="padding:8px 12px;">🔵</button>
            <button id="btn-draw-clear" class="btn btn-danger" style="padding:8px 14px;">🗑️</button>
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

      canvas.addEventListener("pointerdown", (e) => { drawing = true; lastPos = getPos(e); });
      canvas.addEventListener("pointerup", () => { drawing = false; lastPos = null; });
      canvas.addEventListener("pointermove", (e) => {
        if (!drawing || !lastPos) return;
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
    return renderGuessBox(container, state, callFn, audio, "Devine l'objet dessiné !");
  }

  // #12 QUIZ BUZZER
  const alreadyBuzzed = g.buzzedUids && g.buzzedUids[state.uid];
  if (g.lockedBy === state.uid) {
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">🔔 Tu as la main (10 s) !</h2>
        <input id="quiz-ans" class="input-field" placeholder="Ta réponse…" autocomplete="off" style="margin:14px 0;" />
        <button id="btn-quiz-send" class="btn btn-success" style="width:100%;">Valider</button>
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
      <p style="margin-bottom:10px;">${g.question}</p>
      ${alreadyBuzzed
        ? `<p style="color:var(--text-muted);">Tu as déjà utilisé ton buzz sur cette question.</p>`
        : `<button id="btn-quiz-buzz" class="btn btn-danger big-buzzer" ${!g.buzzerOpen ? "disabled" : ""}>🚨 BUZZ !</button>`}
    </div>`;
  document.getElementById("btn-quiz-buzz")?.addEventListener("pointerdown", () => {
    audio.playSfx("buzz");
    callFn("submitAction", { roomId: state.roomId, type: "BUZZ" });
  });
}

function renderGuessBox(container, state, callFn, audio, title) {
  if (localFound) {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;color:var(--success);">🎉 Bien joué ! Mot trouvé !</div>`;
    return;
  }
  if (localAttempts >= 3) {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;color:var(--danger);">❌ 3 essais utilisés. Attends la révélation sur la TV.</div>`;
    return;
  }
  container.innerHTML = `
    <div class="mobile-shell card" style="text-align:center;">
      <h2 style="font-family:var(--font-title);color:var(--accent);">${title}</h2>
      <p style="color:var(--text-muted);margin:6px 0 12px;">Essais restants : ${3 - localAttempts}</p>
      <input id="guess-input" class="input-field" placeholder="Ta proposition…" autocomplete="off" />
      <button id="btn-guess-send" class="btn btn-cyan" style="width:100%;margin-top:12px;">Envoyer</button>
    </div>`;
  document.getElementById("btn-guess-send").addEventListener("click", async () => {
    const text = document.getElementById("guess-input").value.trim();
    if (!text) return;
    audio.playSfx("click");
    const res = await callFn("submitAction", { roomId: state.roomId, type: "GUESS", payload: { text } });
    if (res?.correct) {
      localFound = true;
      audio.playSfx("win");
    } else {
      localAttempts++;
      showToast("Raté ! Essaie encore.");
    }
    renderGuessBox(container, state, callFn, audio, title);
  });
}
