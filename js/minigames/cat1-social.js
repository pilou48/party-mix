/**
 * SBEUL PARTY — Catégorie 1 : Psychologie & Groupe (#1 Vérité, #2 Potes)
 */

let localVotedRound = null;
let localPickedRound = null;

export function renderTv(container, state, { callFn }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  if (cr.gameId === 1) {
    const stepText = {
      LOCK_BLUFF: `${active?.pseudo} choisit en secret s'il va dire la VÉRITÉ ou MENTIR…`,
      SPEAK: `${active?.pseudo} répond à voix haute !`,
      VOTE: `Votes secrets en cours sur les téléphones (${g.votesCount || 0} reçu(s))…`
    }[g.step] || "";

    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;margin-bottom:8px;">#1 · VÉRITÉ DU GROUPE</div>
          <h1 style="font-family:var(--font-title);font-size:clamp(1.6rem,3vw,2.4rem);margin-bottom:16px;">« ${g.question} »</h1>
          <p style="font-size:1.2rem;color:var(--accent);margin-bottom:18px;">${stepText}</p>
          ${g.step === "SPEAK" ? `<button id="tv-verite-next" class="btn btn-cyan">Passer aux votes ➔</button>` : ""}
          ${g.step === "VOTE" ? `<button id="tv-verite-close" class="btn btn-ghost">Clore les votes maintenant</button>` : ""}
        </div>
      </div>
    `;

    document.getElementById("tv-verite-next")?.addEventListener("click", () => {
      callFn("submitAction", { roomId: state.roomId, type: "DONE_SPEAKING" });
    });
    document.getElementById("tv-verite-close")?.addEventListener("click", () => {
      callFn("advancePhase", { roomId: state.roomId });
    });
    return;
  }

  // JEU #2 : TU CONNAIS TES POTES ?
  const choices = g.choices || [];
  container.innerHTML = `
    <div class="arena-tv" style="background-image:url('assets/minigames/bg-social-tv.webp');">
      <div class="arena-panel">
        <div style="color:var(--accent-2);font-weight:700;margin-bottom:8px;">#2 · TU CONNAIS TES POTES ?</div>
        <h1 style="font-family:var(--font-title);font-size:clamp(1.5rem,3vw,2.2rem);margin-bottom:14px;">${g.question}</h1>
        <p style="color:var(--accent);font-size:1.15rem;margin-bottom:16px;">
          ${g.step === "ACTIVE_PICK"
            ? `⏳ ${active?.pseudo} choisit sa vraie réponse en secret…`
            : `🤔 Les autres devinent ! (${g.guessesCount || 0} réponse(s))`}
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          ${choices.map((c, i) => `<div class="card" style="font-weight:700;">${String.fromCharCode(65 + i)}. ${c}</div>`).join("")}
        </div>
        ${g.step === "GUESS" ? `<button id="tv-potes-close" class="btn btn-ghost" style="margin-top:16px;">Révéler maintenant</button>` : ""}
      </div>
    </div>
  `;
  document.getElementById("tv-potes-close")?.addEventListener("click", () => {
    callFn("advancePhase", { roomId: state.roomId });
  });
}

export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const isActive = state.uid === cr.activeUid;

  // JEU #1 : VÉRITÉ DU GROUPE
  if (cr.gameId === 1) {
    if (isActive) {
      if (g.step === "LOCK_BLUFF") {
        container.innerHTML = `
          <div class="mobile-shell card" style="text-align:center;">
            <h2 style="font-family:var(--font-title);color:var(--accent);">Mode 2 joueurs : choisis ton bluff !</h2>
            <p style="margin:10px 0 16px;">« ${g.question} »</p>
            <div style="display:flex;flex-direction:column;gap:12px;">
              <button class="btn btn-success lock-btn" data-val="TRUTH">😇 Je vais dire la VÉRITÉ</button>
              <button class="btn btn-danger lock-btn" data-val="LIE">😈 Je vais MENTIR</button>
            </div>
          </div>`;
        container.querySelectorAll(".lock-btn").forEach(b => b.addEventListener("click", () => {
          audio.playSfx("click");
          callFn("submitAction", { roomId: state.roomId, type: "LOCK_BLUFF", payload: { value: b.dataset.val } });
        }));
        return;
      }
      if (g.step === "SPEAK") {
        container.innerHTML = `
          <div class="mobile-shell card" style="text-align:center;">
            <h2 style="font-family:var(--font-title);">Réponds à voix haute !</h2>
            <p style="margin:12px 0 18px;font-size:1.1rem;">« ${g.question} »</p>
            <button id="btn-done-speak" class="btn btn-cyan">✅ J'ai répondu</button>
          </div>`;
        document.getElementById("btn-done-speak").addEventListener("click", () => {
          audio.playSfx("click");
          callFn("submitAction", { roomId: state.roomId, type: "DONE_SPEAKING" });
        });
        return;
      }
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">⏳ Les autres votent sur ta sincérité…</div>`;
      return;
    }

    // Autres joueurs (vote)
    if (g.step !== "VOTE") {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">👂 Écoute bien la réponse de ${state.pub.players[cr.activeUid]?.pseudo}…</div>`;
      return;
    }
    if (localVotedRound === cr.roundId) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">✅ Vote secret enregistré !</div>`;
      return;
    }

    const opt1 = cr.is2P ? { val: "TRUTH", label: "😇 Vérité" } : { val: "SINCERE", label: "😇 Sincère" };
    const opt2 = cr.is2P ? { val: "LIE", label: "😈 Mensonge" } : { val: "BLUFF", label: "😈 Bluff" };
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">Alors, sincère ou bluff ?</h2>
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
          <button class="btn btn-success vote-btn" data-val="${opt1.val}">${opt1.label}</button>
          <button class="btn btn-danger vote-btn" data-val="${opt2.val}">${opt2.label}</button>
        </div>
      </div>`;
    container.querySelectorAll(".vote-btn").forEach(b => b.addEventListener("click", () => {
      audio.playSfx("click");
      localVotedRound = cr.roundId;
      callFn("submitAction", { roomId: state.roomId, type: "VOTE", payload: { value: b.dataset.val } });
      renderMobile(container, state, { callFn, audio });
    }));
    return;
  }

  // JEU #2 : TU CONNAIS TES POTES ?
  const choices = g.choices || [];
  if (isActive) {
    if (g.step !== "ACTIVE_PICK") {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">✅ Réponse verrouillée ! Tes potes essaient de deviner…</div>`;
      return;
    }
    container.innerHTML = `
      <div class="mobile-shell card">
        <h2 style="font-family:var(--font-title);color:var(--accent);margin-bottom:8px;">Ta vraie réponse :</h2>
        <p style="margin-bottom:14px;">${g.question}</p>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${choices.map((c, i) => `<button class="btn btn-cyan qcm-btn" data-idx="${i}">${c}</button>`).join("")}
        </div>
      </div>`;
    container.querySelectorAll(".qcm-btn").forEach(b => b.addEventListener("click", () => {
      audio.playSfx("click");
      callFn("submitAction", { roomId: state.roomId, type: "ACTIVE_PICK", payload: { index: Number(b.dataset.idx) } });
    }));
    return;
  }

  if (g.step === "ACTIVE_PICK") {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">⏳ ${state.pub.players[cr.activeUid]?.pseudo} choisit sa réponse…</div>`;
    return;
  }
  if (localPickedRound === cr.roundId) {
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">✅ Réponse envoyée ! Regarde la TV.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="mobile-shell card">
      <h2 style="font-family:var(--font-title);color:var(--accent);margin-bottom:8px;">Devine la réponse !</h2>
      <p style="margin-bottom:14px;">${g.question}</p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${choices.map((c, i) => `<button class="btn btn-cyan guess-btn" data-idx="${i}">${c}</button>`).join("")}
      </div>
    </div>`;
  container.querySelectorAll(".guess-btn").forEach(b => b.addEventListener("click", () => {
    audio.playSfx("click");
    localPickedRound = cr.roundId;
    callFn("submitAction", { roomId: state.roomId, type: "GUESS", payload: { index: Number(b.dataset.idx) } });
    renderMobile(container, state, { callFn, audio });
  }));
}
