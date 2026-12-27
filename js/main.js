/**
 * SBEUL PARTY — Routeur principal (Écran Hôte TV / Contrôleur Mobile)
 */

import { ensureAuth, db, ref, onValue, off, callFn, ROOMS_ROOT, showToast } from "./firebase-init.js";
import { audio } from "./audio.js";
import { renderHost } from "./host.js";
import { renderMobile } from "./mobile.js";

const appEl = document.getElementById("app");
const roomBadge = document.getElementById("room-badge");
const roomCodeDisplay = document.getElementById("room-code-display");
const btnAudio = document.getElementById("btn-audio-toggle");
const btnBackLobby = document.getElementById("btn-back-lobby");

export const state = {
  uid: null,
  role: null, // "host" | "mobile"
  roomId: null,
  pub: null,
  priv: null
};

let pubRef = null;
let privRef = null;

// Boutons de la barre supérieure
btnAudio.addEventListener("click", () => {
  audio.unlock();
  const muted = audio.toggleMute();
  btnAudio.textContent = muted ? "🔇" : "🔊";
});

btnBackLobby.addEventListener("click", async () => {
  if (!state.roomId) return;
  if (!confirm("Revenir au Lobby avec les joueurs connectés ?")) return;
  await callFn("returnToLobby", { roomId: state.roomId });
});

async function init() {
  try {
    const user = await ensureAuth();
    state.uid = user.uid;

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");

    if (roomParam) {
      connectToRoom(roomParam.toUpperCase(), "mobile");
    } else {
      renderLanding();
    }
  } catch (err) {
    appEl.innerHTML = `
      <div class="landing-box card">
        <h2>Erreur Firebase</h2>
        <p style="color:var(--text-muted)">Vérifie ta config dans <code>js/firebase-init.js</code> et active l'authentification Anonyme.</p>
      </div>`;
  }
}

function renderLanding() {
  appEl.innerHTML = `
    <div class="landing-box">
      <img src="assets/ui/logo-title.png" alt="Sbeul Party" class="logo-hero" onerror="this.style.display='none'" />
      <div class="card" style="display:flex;flex-direction:column;gap:14px;">
        <button id="btn-create-host" class="btn">📺 Créer une salle (TV / Hôte)</button>
        <hr style="border:1px solid var(--border);margin:4px 0;" />
        <input id="input-room-code" class="input-field" maxlength="4" placeholder="Code salle (ex: A7K2)" style="text-transform:uppercase;text-align:center;font-weight:800;letter-spacing:4px;" />
        <button id="btn-join-mobile" class="btn btn-cyan">📱 Rejoindre (Mobile)</button>
      </div>
    </div>
  `;

  document.getElementById("btn-create-host").addEventListener("click", async () => {
    audio.unlock();
    const btn = document.getElementById("btn-create-host");
    btn.disabled = true;
    btn.textContent = "Création…";
    try {
      const res = await callFn("createRoom");
      connectToRoom(res.roomId, "host");
    } catch {
      btn.disabled = false;
      btn.textContent = "📺 Créer une salle (TV / Hôte)";
    }
  });

  document.getElementById("btn-join-mobile").addEventListener("click", () => {
    audio.unlock();
    const code = document.getElementById("input-room-code").value.trim().toUpperCase();
    if (code.length !== 4) return showToast("Entre un code de 4 caractères.");
    connectToRoom(code, "mobile");
  });
}

export function connectToRoom(roomId, role) {
  if (pubRef) off(pubRef);
  if (privRef) off(privRef);

  state.roomId = roomId;
  state.role = role;

  roomBadge.classList.remove("hidden");
  roomCodeDisplay.textContent = roomId;

  pubRef = ref(db, `${ROOMS_ROOT}/${roomId}/public`);
  privRef = ref(db, `${ROOMS_ROOT}/${roomId}/private/${state.uid}`);

  onValue(pubRef, (snap) => {
    if (!snap.exists()) {
      showToast("Salle introuvable ou expirée.");
      return;
    }
    state.pub = snap.val();
    const isHost = state.role === "host" && state.pub.hostUid === state.uid;
    btnBackLobby.classList.toggle("hidden", !isHost || state.pub.phase === "LOBBY");
    dispatchRender();
  });

  onValue(privRef, (snap) => {
    state.priv = snap.exists() ? snap.val() : null;
    dispatchRender();
  });
}

function dispatchRender() {
  if (!state.pub) return;
  if (state.role === "host") {
    renderHost(appEl, state);
  } else {
    renderMobile(appEl, state);
  }
}

init();
