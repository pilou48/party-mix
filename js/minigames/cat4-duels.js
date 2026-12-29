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
    const sc = Number((g.scores &&
