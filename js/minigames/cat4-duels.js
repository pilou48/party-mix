/**
 * SBEUL PARTY — Catégorie 4 : Duels & Survie (#13 PFC, #14 Clavier Fou, #15 La Bombe)
 */

let lastPfcSub = null;
let pfcSent = false;

export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};

  // #13 PIERRE-FEUILLE-CISEAUX
  if (cr.gameId === 13) {
    const [u1, u2] = g.duelists || [];
    const p1 = state.pub.players[u1];
    const p2 = state.pub.players[u2];
    const icon = (m) => m === "rock" ? "🪨" : m === "paper" ? "📄" : m === "scissors" ? "✂️" : "❓";

    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-duel-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#13 · PIERRE-FEUILLE-CISEAUX · MANCHE ${Math.min(g.subRound || 1, 5)}/5</div>
          <div style="display:flex;justify-content:space-around;align-items:center;margin:24px 0;">
            <div>
              <img src="./Party%20game%20assets/Pion-${p1?.color}.png" style="width:72px;" />
              <h2 style="font-family:var(--font-title);">${p1?.pseudo}</h2>
              <div style="font-size:2.4rem;color:var(--accent);">${g.scores?.[u1] || 0}</div>
              <div style="font-size:2rem;">${g.lastMoves ? icon(g.lastMoves[u1]) : ""}</div>
            </div>
            <div style="font-family:var(--font-title);font-size:2.5rem;color:var(--danger);">VS</div>
            <div>
              <img src="./Party%20game%20assets/Pion-${p2?.color}.png" style="width:72px;" />
              <h2 style="font-family:var(--font-title);">${p2?.pseudo}</h2>
              <div style="font-size:2.4rem;color:var(--accent);">${g.scores?.[u2] || 0}</div>
              <div style="font-size:2rem;">${g.lastMoves ? icon(g.lastMoves[u2]) : ""}</div>
            </div>
          </div>
          <p style="color:var(--text-muted);">Premier à 2 points (5 manches max) !</p>
        </div>
      </div>`;
    return;
  }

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
            ${g.phrase}
          </h1>
          <div style="text-align:left;display:flex;flex-direction:column;gap:14px;margin:20px 0;">
            <div>
              <strong>${p1?.pseudo} (${pct1}%)</strong>
              <div style="height:18px;background:#2d3748;border-radius:9px;overflow:hidden;margin-top:4px;">
                <div style="width:${pct1}%;height:100%;background:var(--accent);transition:width 0.15s;"></div>
              </div>
            </div>
            <div>
              <strong>${p2?.pseudo} (${pct2}%)</strong>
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
          ${g.exploded ? `💥 BOUM sur ${holder?.pseudo} !` : `💣 C'est au tour de ${holder?.pseudo} de pomper !`}
        </h1>
        <div class="players-list" style="justify-content:center;margin-top:16px;">
          ${parts.map(u => {
            const p = state.pub.players[u];
            return `<div class="player-pill" style="${u === holderUid ? "border-color:var(--danger);transform:scale(1.1);" : ""}">
              <img src="./Party%20game%20assets/Pion-${p?.color}.png" />
              <span>${p?.pseudo}</span>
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
    if (!(g.duelists || []).includes(state.uid)) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">🍿 Regarde le duel PFC sur la TV !</div>`;
      return;
    }
    const subKey = `${cr.roundId}_${g.subRound}`;
    if (subKey !== lastPfcSub) {
      lastPfcSub = subKey;
      pfcSent = false;
    }
    if (pfcSent) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">✅ Coup verrouillé ! Attente de l'adversaire…</div>`;
      return;
    }
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">Manche ${g.subRound}/5 : choisis !</h2>
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">
          <button class="btn btn-cyan pfc-btn" data-m="rock">🪨 Pierre</button>
          <button class="btn btn-cyan pfc-btn" data-m="paper">📄 Feuille</button>
          <button class="btn btn-cyan pfc-btn" data-m="scissors">✂️ Ciseaux</button>
        </div>
      </div>`;
    container.querySelectorAll(".pfc-btn").forEach(b => b.addEventListener("click", () => {
      audio.playSfx("click");
      pfcSent = true;
      callFn("submitAction", { roomId: state.roomId, type: "MOVE", payload: { move: b.dataset.m } });
      renderMobile(container, state, { callFn, audio });
    }));
    return;
  }

  // #14 CLAVIER FOU
  if (cr.gameId === 14) {
    if (!(g.duelists || []).includes(state.uid)) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">⌨️ Regarde la course de frappe sur la TV !</div>`;
      return;
    }
    if (document.getElementById("clavier-input")) return;
    container.innerHTML = `
      <div class="mobile-shell card">
        <p style="font-weight:700;color:var(--accent);margin-bottom:10px;">${g.phrase}</p>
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
    container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">😰 C'est au tour de ${state.pub.players[holderUid]?.pseudo}…</div>`;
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
