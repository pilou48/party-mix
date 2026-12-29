/**
 * SBEUL PARTY v2.9 — Backend Autoritaire (Firebase Cloud Functions v2 + RTDB)
 * Namespace dédié : /party-game-room/{roomId}
 * Inclus : Phase RULES (joueur actif), bonusEvents et #15 La Bombe (1-3 pompages + EXPLODED)
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const {
  LADDERS, WHEELS, MINIGAMES,
  VERITE_QUESTIONS, POTES_QCM, MIME_ANIMALS,
  PICTIONARY_OBJECTS, QUIZ_QUESTIONS, CLAVIER_PHRASES
} = require("./gameData");

admin.initializeApp();
setGlobalOptions({ region: "europe-west1", maxInstances: 20 });

const db = admin.database();
const ROOMS_ROOT = "party-game-room";

// --- UTILITAIRES ---

function genRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function clamp(v, min = 0, max = 20) {
  return Math.max(min, Math.min(max, v));
}

function randItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function normalizeLoose(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`]/g, "'")
    .trim()
    .replace(/^(?:(?:le|la|les|un|une|des)\s+|l'\s*)+/i, "")
    .replace(/[^a-z0-9]/g, "");
}

function damerauLevenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

function toPhoneticFr(norm) {
  return String(norm || "")
    .replace(/ph/g, "f")
    .replace(/qu/g, "k")
    .replace(/eau/g, "o")
    .replace(/au/g, "o")
    .replace(/ch/g, "sh")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/g(?=[eiy])/g, "j")
    .replace(/y/g, "i")
    .replace(/z/g, "s")
    .replace(/h/g, "")
    .replace(/ai|ei/g, "e")
    .replace(/(.)\1+/g, "$1")
    .replace(/(.)s$/, "$1")
    .replace(/([a-z]{3,})e$/, "$1");
}

function isLooseMatch(input, targets) {
  const norm = normalizeLoose(input);
  if (!norm) return false;
  const pn = toPhoneticFr(norm);
  const list = Array.isArray(targets) ? targets : [targets];
  return list.some(t => {
    const nt = normalizeLoose(t);
    if (!nt) return false;
    if (norm === nt) return true;
    if (nt.length <= 3 || /^\d+$/.test(nt)) return false;

    const maxNormDist = nt.length <= 6 ? 1 : (nt.length <= 9 ? 2 : 3);
    if (damerauLevenshtein(norm, nt) <= maxNormDist) return true;

    const pt = toPhoneticFr(nt);
    if (pt.length >= 3 && pn.length >= 3) {
      if (pn === pt) return true;
      if (nt.length >= 5 && damerauLevenshtein(pn, pt) <= 1) return true;
    }
    return false;
  });
}

function normalizeStrictClavier(str) {
  return String(str || "")
    .replace(/[’‘]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\s+([!?])/g, "$1")
    .trim();
}

function getRoomRef(roomId) {
  return db.ref(`${ROOMS_ROOT}/${String(roomId).toUpperCase()}`);
}

async function loadRoom(roomId) {
  const snap = await getRoomRef(roomId).get();
  if (!snap.exists()) throw new HttpsError("not-found", "Salle introuvable.");
  return snap.val();
}

function getOrderedPlayerIds(pub) {
  const order = pub.turnOrder || Object.keys(pub.players || {});
  return order.filter(uid => pub.players && pub.players[uid]);
}

function drawTwoGames(bag) {
  let currentBag = Array.isArray(bag) ? [...bag] : Object.keys(MINIGAMES).map(Number);
  if (currentBag.length === 0) currentBag = Object.keys(MINIGAMES).map(Number);

  if (currentBag.length === 1) {
    const first = currentBag[0];
    const rest = Object.keys(MINIGAMES).map(Number).filter(id => id !== first);
    const second = randItem(rest);
    return { choices: [first, second], nextBag: rest, refilled: true };
  }
  const idx1 = Math.floor(Math.random() * currentBag.length);
  const first = currentBag[idx1];
  const remaining = currentBag.filter(id => id !== first);
  const second = randItem(remaining);
  return { choices: [first, second], nextBag: currentBag, refilled: false };
}

function generateMathOps() {
  const ops = [];
  for (let i = 0; i < 5; i++) {
    const type = randItem(["+", "-", "*"]);
    let a, b, ans;
    if (type === "+") {
      a = randInt(3, 35); b = randInt(2, 50 - a); ans = a + b;
    } else if (type === "-") {
      a = randInt(10, 50); b = randInt(2, a); ans = a - b;
    } else {
      a = randInt(2, 10); b = randInt(2, 10); ans = a * b;
    }
    ops.push({ expr: `${a} ${type === "*" ? "×" : type} ${b}`, ans });
  }
  return ops;
}

function generateStroopItems() {
  const colors = [
    { name: "ROUGE",  key: "red",    hex: "#e53e3e" },
    { name: "BLEU",   key: "blue",   hex: "#3182ce" },
    { name: "VERT",   key: "green",  hex: "#38a169" },
    { name: "JAUNE",  key: "yellow", hex: "#ecc94b" }
  ];
  const items = [];
  for (let i = 0; i < 5; i++) {
    const word = randItem(colors);
    const ink = randItem(colors.filter(c => c.key !== word.key));
    items.push({ word: word.name, inkKey: ink.key, inkHex: ink.hex });
  }
  return items;
}

/**
 * Réinitialise proprement les horodatages et deadlines au lancement réel
 * (sortie de RULES -> BETTING/PLAYING, ou sortie de BETTING -> PLAYING).
 */
function buildGameTimerUpdates(cr, targetPhase, now) {
  if (targetPhase === "BETTING") {
    return {
      "public/phase": "BETTING",
      "public/currentRound/bettingOpen": true,
      "public/currentRound/betDeadline": now + 5000,
      "public/updatedAt": now
    };
  }

  const gid = cr.gameId;
  const g = cr.game || {};
  const updates = {
    "public/phase": "PLAYING",
    "public/currentRound/bettingOpen": false,
    "public/currentRound/game/startedAt": now,
    "public/updatedAt": now
  };

  if (gid === 1) {
    updates["public/currentRound/game/deadline"] = now + (g.step === "LOCK_BLUFF" ? 10000 : 30000);
  } else if (gid === 2) {
    updates["public/currentRound/game/deadline"] = now + 15000;
  } else if (gid === 8) {
    updates["public/currentRound/game/deadline"] = now + 15000;
  } else if (gid === 10 || gid === 11) {
    updates["public/currentRound/game/deadline"] = now + 90000;
  } else if (gid === 12) {
    updates["public/currentRound/game/questionDeadline"] = now + 15000;
  } else if (gid === 13) {
    if (g.step === "SELECT_OPPONENT") {
      updates["public/currentRound/game/selectDeadline"] = now + 15000;
    } else {
      updates["public/currentRound/game/moveDeadline"] = now + 15000;
    }
  } else if (gid === 14) {
    updates["public/currentRound/game/deadline"] = now + 35000;
  } else if (gid === 15) {
    updates["public/currentRound/game/turnDeadline"] = now + 10000;
  }

  return updates;
}

// --- 1. CRÉATION & LOBBY ---

exports.createRoom = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const hostUid = req.auth.uid;
  let roomId = genRoomCode();
  for (let i = 0; i < 5; i++) {
    const exists = (await getRoomRef(roomId).get()).exists();
    if (!exists) break;
    roomId = genRoomCode();
  }

  const initialData = {
    public: {
      roomId,
      hostUid,
      phase: "LOBBY",
      testMode: false,
      roundNumber: 0,
      turnIndex: 0,
      turnOrder: [],
      bonusTurnQueue: [],
      players: {},
      wheelHistory: { bonus: null, trap: null, event: null },
      updatedAt: Date.now()
    },
    secrets: {
      gameBag: Object.keys(MINIGAMES).map(Number)
    }
  };

  await getRoomRef(roomId).set(initialData);
  return { roomId };
});

exports.joinRoom = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const uid = req.auth.uid;
  const { roomId, pseudo, color } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;

  if (pub.players && pub.players[uid]) {
    await getRoomRef(roomId).child(`public/players/${uid}/connected`).set(true);
    return { reconnected: true, player: pub.players[uid] };
  }

  if (pub.phase !== "LOBBY") {
    throw new HttpsError("failed-precondition", "La partie est déjà lancée.");
  }

  const cleanPseudo = String(pseudo || "").trim().slice(0, 14);
  if (!cleanPseudo) throw new HttpsError("invalid-argument", "Pseudo requis.");
  if (!LADDERS[color]) throw new HttpsError("invalid-argument", "Couleur invalide.");

  const players = pub.players || {};
  const list = Object.values(players);
  if (list.length >= 10) throw new HttpsError("resource-exhausted", "Salle pleine (10 joueurs max).");
  if (list.some(p => p.color === color)) throw new HttpsError("already-exists", "Couleur déjà prise.");
  if (list.some(p => p.pseudo.toLowerCase() === cleanPseudo.toLowerCase())) {
    throw new HttpsError("already-exists", "Pseudo déjà pris.");
  }

  const player = {
    uid,
    pseudo: cleanPseudo,
    color,
    pos: 0,
    shield: false,
    doubleMise: false,
    brake: false,
    connected: true,
    joinedAt: Date.now()
  };

  const turnOrder = [...(pub.turnOrder || []), uid];
  await getRoomRef(roomId).child("public").update({
    [`players/${uid}`]: player,
    turnOrder,
    updatedAt: Date.now()
  });

  return { reconnected: false, player };
});

exports.returnToLobby = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const { roomId } = req.data || {};
  const room = await loadRoom(roomId);
  if (room.public.hostUid !== req.auth.uid) {
    throw new HttpsError("permission-denied", "Réservé à l'Hôte.");
  }

  const updates = {
    "public/phase": "LOBBY",
    "public/testMode": false,
    "public/currentRound": null,
    "public/wheelQueue": null,
    "public/activeWheel": null,
    "public/winners": null,
    "public/updatedAt": Date.now(),
    "secrets/round": null,
    "private": null
  };

  await getRoomRef(roomId).update(updates);
  return { ok: true };
});

// --- 2. LANCEMENT PARTIE OU TEST LIBRE 1 À 1 ---

exports.startGame = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const { roomId, testGameId, testWheelType, resetPositions } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;

  if (pub.hostUid !== req.auth.uid) {
    throw new HttpsError("permission-denied", "Seul l'Hôte peut lancer.");
  }

  const playerIds = getOrderedPlayerIds(pub);
  if (playerIds.length < 2) {
    throw new HttpsError("failed-precondition", "Il faut au moins 2 joueurs connectés.");
  }

  const updates = {};
  if (resetPositions || (!testGameId && !testWheelType)) {
    for (const uid of playerIds) {
      updates[`public/players/${uid}/pos`] = 0;
      updates[`public/players/${uid}/shield`] = false;
      updates[`public/players/${uid}/doubleMise`] = false;
      updates[`public/players/${uid}/brake`] = false;
    }
    updates["public/roundNumber"] = 0;
    updates["public/turnIndex"] = 0;
    updates["public/bonusTurnQueue"] = [];
    updates["public/wheelHistory"] = { bonus: null, trap: null, event: null };
    updates["secrets/gameBag"] = Object.keys(MINIGAMES).map(Number);
  }

  if (testWheelType && WHEELS[testWheelType]) {
    const activeUid = playerIds[0];
    updates["public/testMode"] = true;
    updates["public/phase"] = "WHEELS";
    updates["public/wheelQueue"] = [{ uid: activeUid, type: testWheelType, isRebound: false, test: true }];
    updates["public/updatedAt"] = Date.now();
    await getRoomRef(roomId).update(updates);
    return await spinNextWheelInternal(roomId);
  }

  if (testGameId && MINIGAMES[testGameId]) {
    const activeUid = playerIds[0];
    updates["public/testMode"] = true;
    updates["public/roundNumber"] = (pub.roundNumber || 0) + 1;
    await getRoomRef(roomId).update(updates);
    return await prepareMinigameRound(roomId, activeUid, Number(testGameId), true);
  }

  const activeUid = playerIds[0];
  const { choices, nextBag } = drawTwoGames(Object.keys(MINIGAMES).map(Number));
  updates["public/testMode"] = false;
  updates["public/phase"] = "CHOOSE_GAME";
  updates["public/roundNumber"] = 1;
  updates["public/currentRound"] = {
    roundId: `r1_${Date.now()}`,
    activeUid,
    choices,
    isBonusTurn: false,
    bonusTurnNotice: null,
    bonusEvents: [],
    deadline: Date.now() + 10000
  };
  updates["secrets/gameBag"] = nextBag;
  updates["public/updatedAt"] = Date.now();

  await getRoomRef(roomId).update(updates);
  return { ok: true, phase: "CHOOSE_GAME", choices };
});

// --- 3. CHOIX DU MINI-JEU ---

exports.selectMinigame = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const { roomId, gameId } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;

  if (pub.phase !== "CHOOSE_GAME" || !pub.currentRound) {
    throw new HttpsError("failed-precondition", "Pas en phase de choix.");
  }

  const isHostTimeout = pub.hostUid === req.auth.uid && Date.now() >= (pub.currentRound.deadline || 0);
  if (pub.currentRound.activeUid !== req.auth.uid && !isHostTimeout) {
    throw new HttpsError("permission-denied", "Ce n'est pas ton tour de choisir.");
  }

  const choices = pub.currentRound.choices || [];
  const chosenId = choices.includes(Number(gameId)) ? Number(gameId) : randItem(choices);

  const currentBag = (room.secrets && room.secrets.gameBag) || Object.keys(MINIGAMES).map(Number);
  const nextBag = currentBag.filter(id => id !== chosenId);
  await getRoomRef(roomId).child("secrets/gameBag").set(nextBag);

  const roundMeta = {
    isBonusTurn: Boolean(pub.currentRound.isBonusTurn),
    bonusTurnNotice: pub.currentRound.bonusTurnNotice || null,
    bonusEvents: Array.isArray(pub.currentRound.bonusEvents) ? pub.currentRound.bonusEvents : []
  };

  return await prepareMinigameRound(roomId, pub.currentRound.activeUid, chosenId, false, roundMeta);
});

// --- 3b. SORTIE DE L'ÉCRAN DE RÈGLES (EXCLUSIVEMENT JOUEUR ACTIF) ---

exports.startRound = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const { roomId } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;

  if (pub.phase !== "RULES" || !cr) {
    throw new HttpsError("failed-precondition", "La manche n'est pas sur l'écran des règles.");
  }
  if (cr.activeUid !== req.auth.uid) {
    throw new HttpsError("permission-denied", "Seul le joueur actif peut lancer le mini-jeu.");
  }

  const ref = getRoomRef(roomId);
  const rulesRef = ref.child("public/currentRound/rulesState");
  const tx = await rulesRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "OPEN") return;
    return "STARTED";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "STARTED") {
    return { ok: true, alreadyStarted: true };
  }

  try {
    const targetPhase = cr.afterRulesPhase === "BETTING" ? "BETTING" : "PLAYING";
    const updates = buildGameTimerUpdates(cr, targetPhase, Date.now());
    await ref.update(updates);
    return { ok: true, phase: targetPhase };
  } catch (err) {
    await rulesRef.set("OPEN").catch(() => {});
    throw err;
  }
});

// --- PRÉPARATION D'UNE MANCHE DE MINI-JEU (OUVRE TOUJOURS SUR RULES) ---

async function prepareMinigameRound(roomId, activeUid, gameId, isTestMode, roundMeta = {}) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const playerIds = getOrderedPlayerIds(pub);
  const others = playerIds.filter(id => id !== activeUid);
  const is2P = playerIds.length === 2;
  const meta = MINIGAMES[gameId];
  const roundId = `r${pub.roundNumber || 1}_g${gameId}_${Date.now()}`;

  const roles = {};
  roles[activeUid] = "active";

  if (gameId === 4) {
    const trapper = randItem(others);
    roles[trapper] = "trapper";
    others.filter(id => id !== trapper).forEach(id => { roles[id] = "bettor"; });
  } else if (gameId === 7 || gameId === 8) {
    const saboteur = randItem(others);
    roles[saboteur] = "saboteur";
    others.filter(id => id !== saboteur).forEach(id => { roles[id] = "bettor"; });
  } else if (gameId === 13) {
    if (is2P) {
      roles[others[0]] = "duelist";
    } else {
      others.forEach(id => { roles[id] = "candidate"; });
    }
  } else if (gameId === 14) {
    const opp = randItem(others);
    roles[opp] = "duelist";
    others.filter(id => id !== opp).forEach(id => { roles[id] = "bettor"; });
  } else if (gameId === 15) {
    const maxExtra = Math.min(3, others.length);
    const shuffled = shuffle(others);
    const participants = shuffled.slice(0, maxExtra);
    participants.forEach(id => { roles[id] = "participant"; });
    shuffled.slice(maxExtra).forEach(id => { roles[id] = "bettor"; });
  } else if ([3, 6, 9].includes(gameId)) {
    others.forEach(id => { roles[id] = is2P ? "saboteur" : "bettor"; });
  } else if (gameId === 5) {
    others.forEach(id => { roles[id] = "bettor"; });
  } else {
    others.forEach(id => { roles[id] = "player"; });
  }

  const bettors = Object.keys(roles).filter(uid => roles[uid] === "bettor");
  const canBet = meta.betting && bettors.length > 0 && !(is2P && [3, 4, 6, 7, 8, 9, 13, 14, 15].includes(gameId));
  const afterRulesPhase = canBet ? "BETTING" : "PLAYING";

  const gamePublic = { startedAt: Date.now() };
  const gameSecret = {};
  const privateWrites = {};

  if (gameId === 1) {
    gamePublic.question = randItem(VERITE_QUESTIONS);
    gamePublic.step = is2P ? "LOCK_BLUFF" : "SPEAK";
    gamePublic.deadline = null;
    gameSecret.votes = {};
  } else if (gameId === 2) {
    const item = randItem(POTES_QCM);
    gamePublic.question = item.q;
    gamePublic.choices = item.choices;
    gamePublic.step = "ACTIVE_PICK";
    gamePublic.deadline = null;
    gameSecret.guesses = {};
  } else if (gameId === 3) {
    gamePublic.targetObstacles = 10;
  } else if (gameId === 4) {
    gamePublic.signal = "IDLE";
    gamePublic.lastFakeAt = 0;
  } else if (gameId === 5) {
    const deck = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const targets = shuffle(deck).slice(0, 2);
    gamePublic.step = "MEMORIZE";
    gamePublic.cards = deck;
    gamePublic.targets = targets;
    gameSecret.deck = deck;
    gameSecret.targets = targets;
  } else if (gameId === 6) {
    gamePublic.targetSec = 10.0;
    gamePublic.toleranceSec = 0.75;
    gamePublic.lastJamAt = 0;
  } else if (gameId === 7) {
    gamePublic.items = generateStroopItems();
    gamePublic.index = 0;
    gamePublic.waveAt = 0;
    gamePublic.waveUntil = 0;
    gamePublic.waveCooldownUntil = 0;
  } else if (gameId === 8) {
    gamePublic.ops = generateMathOps();
    gamePublic.index = 0;
    gamePublic.shuffleSeed = 1;
    gamePublic.lastShuffleAt = 0;
    gamePublic.shuffleCooldownUntil = 0;
    gamePublic.deadline = null;
  } else if (gameId === 9) {
    gamePublic.durationSec = 12;
    gamePublic.gustsLeft = 4;
  } else if (gameId === 10) {
    const word = randItem(MIME_ANIMALS);
    gamePublic.deadline = null;
    gamePublic.foundCount = 0;
    gameSecret.word = word;
    gameSecret.attempts = {};
    gameSecret.lastGuessAt = {};
    gameSecret.foundOrder = [];
    privateWrites[activeUid] = { secretWord: word };
  } else if (gameId === 11) {
    const word = randItem(PICTIONARY_OBJECTS);
    gamePublic.deadline = null;
    gamePublic.foundCount = 0;
    gameSecret.word = word;
    gameSecret.attempts = {};
    gameSecret.lastGuessAt = {};
    gameSecret.foundOrder = [];
    privateWrites[activeUid] = { secretWord: word };
  } else if (gameId === 12) {
    const totalQuestions = playerIds.length + 1;
    let pool = shuffle(QUIZ_QUESTIONS);
    while (pool.length < totalQuestions && QUIZ_QUESTIONS.length > 0) {
      pool = pool.concat(shuffle(QUIZ_QUESTIONS));
    }
    const selected = pool.slice(0, totalQuestions);
    const quizScores = {};
    playerIds.forEach(u => { quizScores[u] = 0; });

    gamePublic.step = "QUESTION";
    gamePublic.questionIndex = 0;
    gamePublic.totalQuestions = totalQuestions;
    gamePublic.question = selected[0].q;
    gamePublic.quizScores = quizScores;
    gamePublic.buzzerOpen = true;
    gamePublic.lockState = "OPEN";
    gamePublic.lockedBy = null;
    gamePublic.buzzedUids = {};
    gamePublic.hasError = false;
    gamePublic.wrongInfo = null;
    gamePublic.questionDeadline = null;
    gamePublic.answerDeadline = null;
    gamePublic.revealDeadline = null;
    gamePublic.lastReveal = null;

    gameSecret.questions = selected;
  } else if (gameId === 13) {
    gamePublic.subRound = 1;
    gamePublic.maxSubRounds = 5;
    gamePublic.playedUids = {};
    gamePublic.lastMoves = null;
    gamePublic.lastWinner = null;
    gamePublic.isMatchOver = false;
    gamePublic.revealDeadline = null;
    gameSecret.moves = {};

    if (is2P) {
      const duelist = others[0];
      gamePublic.step = "PLAY";
      gamePublic.duelists = [activeUid, duelist];
      gamePublic.scores = { [activeUid]: 0, [duelist]: 0 };
      gamePublic.lockState = "PLAY";
      gamePublic.selectDeadline = null;
      gamePublic.moveDeadline = null;
    } else {
      gamePublic.step = "SELECT_OPPONENT";
      gamePublic.duelists = [activeUid];
      gamePublic.scores = {};
      gamePublic.lockState = "SELECT";
      gamePublic.selectDeadline = null;
      gamePublic.moveDeadline = null;
    }
  } else if (gameId === 14) {
    const duelist = Object.keys(roles).find(u => roles[u] === "duelist");
    gamePublic.duelists = [activeUid, duelist];
    gamePublic.phrase = randItem(CLAVIER_PHRASES);
    gamePublic.progress = { [activeUid]: 0, [duelist]: 0 };
    gamePublic.deadline = null;
  } else if (gameId === 15) {
    const parts = [activeUid, ...Object.keys(roles).filter(u => roles[u] === "participant")];
    const [minT, maxT] = parts.length === 2 ? [8, 18] : parts.length === 3 ? [10, 22] : [12, 26];
    gamePublic.step = "PLAY";
    gamePublic.participants = parts;
    gamePublic.holderIndex = 0;
    gamePublic.pumps = 0;
    gamePublic.pumpsThisTurn = 0;
    gamePublic.maxPumpsPerTurn = 3;
    gamePublic.stage = 1;
    gamePublic.exploded = false;
    gamePublic.explodedUid = null;
    gamePublic.lockState = "PLAY";
    gamePublic.turnDeadline = null;
    gamePublic.explodeDeadline = null;
    gamePublic.lastAction = null;
    gameSecret.threshold = randInt(minT, maxT);
  }

  const currentRound = {
    roundId,
    gameId,
    code: meta.code,
    name: meta.name,
    bgm: meta.bgm,
    activeUid,
    roles,
    is2P,
    bettingOpen: canBet,
    betDeadline: null,
    betsCount: 0,
    rulesState: "OPEN",
    afterRulesPhase,
    isBonusTurn: Boolean(roundMeta && roundMeta.isBonusTurn),
    bonusTurnNotice: (roundMeta && roundMeta.bonusTurnNotice) || null,
    bonusEvents: Array.isArray(roundMeta && roundMeta.bonusEvents) ? roundMeta.bonusEvents : [],
    game: gamePublic
  };

  const updates = {
    "public/phase": "RULES",
    "public/currentRound": currentRound,
    "public/updatedAt": Date.now(),
    "secrets/round": {
      roundId,
      bets: {},
      game: gameSecret
    },
    "private": privateWrites
  };

  await getRoomRef(roomId).update(updates);
  return { ok: true, phase: "RULES", afterRulesPhase, roundId, gameId };
}

// --- 4. PARIS (PHASE 2) ---

exports.placeBet = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const uid = req.auth.uid;
  const { roomId, choice } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;

  if (pub.phase !== "BETTING" || !pub.currentRound) {
    throw new HttpsError("failed-precondition", "Paris fermés.");
  }
  if (pub.currentRound.roles[uid] !== "bettor") {
    throw new HttpsError("permission-denied", "Tu n'es pas parieur sur cette manche.");
  }
  if (pub.players[uid] && pub.players[uid].brake) {
    throw new HttpsError("failed-precondition", "Coup de frein actif : pari verrouillé !");
  }

  await getRoomRef(roomId).child(`secrets/round/bets/${uid}`).set(String(choice));
  const betsSnap = await getRoomRef(roomId).child("secrets/round/bets").get();
  const count = betsSnap.exists() ? Object.keys(betsSnap.val()).length : 1;
  await getRoomRef(roomId).child("public/currentRound/betsCount").set(count);

  return { ok: true };
});
// --- 5. ACTIONS DES 15 MINI-JEUX ---

exports.submitAction = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const uid = req.auth.uid;
  const { roomId, type, payload } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;
  const sec = (room.secrets && room.secrets.round) || {};
  const cr = pub.currentRound;

  if (pub.phase !== "PLAYING" || !cr) {
    throw new HttpsError("failed-precondition", "Aucun mini-jeu en cours.");
  }

  const gid = cr.gameId;
  const ref = getRoomRef(roomId);

  // JEU #1 : VÉRITÉ DU GROUPE
  if (gid === 1) {
    if (type === "LOCK_BLUFF" && uid === cr.activeUid && cr.is2P) {
      await ref.child("secrets/round/game/activeTruth").set(payload.value);
      await ref.child("public/currentRound/game").update({ step: "SPEAK", deadline: Date.now() + 30000 });
      return { ok: true };
    }
    if (type === "DONE_SPEAKING" && (uid === cr.activeUid || uid === pub.hostUid)) {
      await ref.child("public/currentRound/game").update({ step: "VOTE", deadline: Date.now() + 15000 });
      return { ok: true };
    }
    if (type === "VOTE" && uid !== cr.activeUid) {
      await ref.child(`secrets/round/game/votes/${uid}`).set(payload.value);
      const vSnap = await ref.child("secrets/round/game/votes").get();
      const votes = vSnap.val() || {};
      const expected = getOrderedPlayerIds(pub).length - 1;
      await ref.child("public/currentRound/game/votesCount").set(Object.keys(votes).length);
      if (Object.keys(votes).length >= expected) {
        return await finishVerite(roomId);
      }
      return { ok: true };
    }
  }

  // JEU #2 : TU CONNAIS TES POTES ?
  if (gid === 2) {
    if (type === "ACTIVE_PICK" && uid === cr.activeUid) {
      await ref.child("secrets/round/game/solution").set(Number(payload.index));
      await ref.child("public/currentRound/game").update({ step: "GUESS", deadline: Date.now() + 15000 });
      return { ok: true };
    }
    if (type === "GUESS" && uid !== cr.activeUid) {
      await ref.child(`secrets/round/game/guesses/${uid}`).set(Number(payload.index));
      const gSnap = await ref.child("secrets/round/game/guesses").get();
      const guesses = gSnap.val() || {};
      const expected = getOrderedPlayerIds(pub).length - 1;
      await ref.child("public/currentRound/game/guessesCount").set(Object.keys(guesses).length);
      if (Object.keys(guesses).length >= expected) {
        return await finishPotes(roomId);
      }
      return { ok: true };
    }
  }

  // JEU #3 : FLAPPY CLIMB
  if (gid === 3) {
    if (type === "SABOTAGE" && uid !== cr.activeUid) {
      await ref.child("public/currentRound/game/lastSabotage").set({ by: pub.players[uid].pseudo, at: Date.now() });
      return { ok: true };
    }
    if (type === "FINISH" && (uid === cr.activeUid || uid === pub.hostUid)) {
      const success = Boolean(payload.success);
      return await finishSolo(roomId, success, success ? "10 obstacles franchis !" : "Crash en plein vol !");
    }
  }

  // JEU #4 : RÉFLEXE ÉCLAIR
  if (gid === 4) {
    const REFLEX_MAX_REACTION_MS = 800;
    const REFLEX_AUTO_GO_MIN_MS = 14500;

    if (type === "FAKE_FLASH" && cr.roles[uid] === "trapper") {
      if (cr.game.signal === "GO" || (sec.game && sec.game.greenAt)) return { ok: false };
      const now = Date.now();
      if (now - (cr.game.lastFakeAt || 0) < 1000) return { ok: false };
      await ref.child("public/currentRound/game").update({ signal: "ORANGE", lastFakeAt: now });
      return { ok: true };
    }

    if (type === "TRIGGER_GO") {
      if (cr.game.signal === "GO" || (sec.game && sec.game.greenAt)) {
        return { ok: true, alreadyGo: true };
      }
      const now = Date.now();
      const startedAt = Number(cr.game.startedAt || now);
      const isTrapper = cr.roles[uid] === "trapper";
      const isAutoAllowed =
        Boolean(payload && payload.auto) &&
        (isTrapper || uid === pub.hostUid) &&
        (now - startedAt >= REFLEX_AUTO_GO_MIN_MS);

      if (!isTrapper && !isAutoAllowed) {
        return { ok: false };
      }

      await ref.child("secrets/round/game/greenAt").set(now);
      await ref.child("public/currentRound/game").update({ signal: "GO", greenAt: now });
      return { ok: true, goAt: now };
    }

    if (type === "BUZZ" && uid === cr.activeUid) {
      const now = Date.now();
      const greenAt = sec.game && sec.game.greenAt ? Number(sec.game.greenAt) : 0;
      if (!greenAt || now < greenAt) {
        const trapped = (now - (cr.game.lastFakeAt || 0)) <= 1200;
        return await finishReflex(
          roomId,
          false,
          trapped ? "Piégé par le faux flash !" : "Faux départ !"
        );
      }
      const reaction = now - greenAt;
      const success = reaction <= REFLEX_MAX_REACTION_MS;
      return await finishReflex(
        roomId,
        success,
        success
          ? `Réflexe validé : ${reaction} ms !`
          : `Trop lent : ${reaction} ms (max ${REFLEX_MAX_REACTION_MS} ms)`
      );
    }
  }

  // JEU #5 : MÉMOIRE 9 CARTES
  if (gid === 5) {
    if (type === "HIDE_CARDS" && uid === pub.hostUid && cr.game.step === "MEMORIZE") {
      await ref.child("public/currentRound/game").update({ step: "GUESS", cards: null, deadline: Date.now() + 90000 });
      return { ok: true };
    }
    if (type === "SUBMIT_MEMORY" && uid === cr.activeUid && cr.game.step === "GUESS") {
      const rawPicks = Array.isArray(payload && payload.indices) ? payload.indices.map(Number) : [];
      const picks = [...new Set(rawPicks.filter(i => Number.isInteger(i) && i >= 0 && i < 9))];
      if (picks.length !== 2) return { ok: false };

      const deck = (sec.game && sec.game.deck) || [];
      const targets = (sec.game && sec.game.targets) || [];
      const pickedCards = picks.map(i => deck[i]);
      const correctCount = targets.filter(t => pickedCards.includes(t)).length;
      const ok = correctCount === 2;
      const summary = ok
        ? "Mémoire d'éléphant ! (2/2 trouvées)"
        : correctCount === 1
          ? "Presque ! (1/2 trouvée)"
          : "Raté ! (0/2 trouvée)";
      const revealDurationMs = 6000;
      const now = Date.now();

      await ref.child("secrets/round/game").update({
        pendingSuccess: ok,
        pendingSummary: summary
      });
      await ref.child("public/currentRound/game").update({
        step: "REVEAL",
        cards: deck,
        picks,
        targets,
        correctCount,
        revealSuccess: ok,
        revealSummary: summary,
        revealDeadline: now + revealDurationMs
      });
      return { ok: true, step: "REVEAL", correctCount };
    }
    if (type === "FINISH_REVEAL" && (uid === pub.hostUid || uid === cr.activeUid)) {
      return await finishMemoryReveal(roomId);
    }
  }

  // JEU #6 : CHRONO AVEUGLE
  if (gid === 6) {
    if (type === "JAM" && uid !== cr.activeUid) {
      const now = Date.now();
      if (now - (cr.game.lastJamAt || 0) < 1500) return { ok: false };
      await ref.child("public/currentRound/game").update({
        lastJamAt: now,
        lastJammer: pub.players[uid].pseudo,
        fakeTime: (Math.random() * 12 + 2).toFixed(2)
      });
      return { ok: true };
    }
    if (type === "STOP" && uid === cr.activeUid) {
      const elapsed = (Date.now() - (cr.game.startedAt || Date.now())) / 1000;
      const diff = Math.abs(elapsed - cr.game.targetSec);
      const ok = diff <= cr.game.toleranceSec;
      return await finishSolo(roomId, ok, `Arrêté à ${elapsed.toFixed(2)} s (cible : 10.00 s)`);
    }
  }

  // JEU #7 : PIÈGE DES COULEURS (STROOP)
  if (gid === 7) {
    const STROOP_WAVE_DURATION_MS = 2000;
    const STROOP_WAVE_COOLDOWN_MS = 4000;

    if (type === "WAVE") {
      if (cr.roles[uid] !== "saboteur") return { ok: false, reason: "NOT_SABOTEUR" };
      const now = Date.now();
      if (now < Number(cr.game.waveUntil || 0)) return { ok: false, reason: "ACTIVE" };
      if (now < Number(cr.game.waveCooldownUntil || 0)) return { ok: false, reason: "COOLDOWN" };

      const newWaveUntil = now + STROOP_WAVE_DURATION_MS;
      const newCooldownUntil = newWaveUntil + STROOP_WAVE_COOLDOWN_MS;
      const cdRef = ref.child("public/currentRound/game/waveCooldownUntil");
      const tx = await cdRef.transaction((cur) => {
        if (cur === null) return newCooldownUntil;
        if (now < Number(cur)) return;
        return newCooldownUntil;
      }, undefined, false);

      if (!tx.committed || tx.snapshot.val() !== newCooldownUntil) {
        return { ok: false, reason: "COOLDOWN" };
      }

      const byName = (pub.players[uid] && pub.players[uid].pseudo) || "Saboteur";
      await ref.child("public/currentRound/game").update({
        waveAt: now,
        waveUntil: newWaveUntil,
        waveCooldownUntil: newCooldownUntil,
        waveBy: byName
      });
      return { ok: true, waveUntil: newWaveUntil, waveCooldownUntil: newCooldownUntil };
    }
    if (type === "ANSWER" && uid === cr.activeUid) {
      const idx = cr.game.index || 0;
      const expected = cr.game.items[idx].inkKey;
      if (payload.color !== expected) {
        return await finishSolo(roomId, false, "Mauvaise couleur d'encre !");
      }
      if (idx + 1 >= cr.game.items.length) {
        return await finishSolo(roomId, true, "5/5 sans faute !");
      }
      await ref.child("public/currentRound/game/index").set(idx + 1);
      return { ok: true };
    }
  }

  // JEU #8 : CALCUL EXPRESS
  if (gid === 8) {
    const CALC_SHUFFLE_COOLDOWN_MS = 4000;

    if (type === "SHUFFLE") {
      if (cr.roles[uid] !== "saboteur") return { ok: false, reason: "NOT_SABOTEUR" };
      const now = Date.now();
      if (now < Number(cr.game.shuffleCooldownUntil || 0)) {
        return { ok: false, reason: "COOLDOWN" };
      }

      const newCooldownUntil = now + CALC_SHUFFLE_COOLDOWN_MS;
      const cdRef = ref.child("public/currentRound/game/shuffleCooldownUntil");
      const tx = await cdRef.transaction((cur) => {
        if (cur === null) return newCooldownUntil;
        if (now < Number(cur)) return;
        return newCooldownUntil;
      }, undefined, false);

      if (!tx.committed || tx.snapshot.val() !== newCooldownUntil) {
        return { ok: false, reason: "COOLDOWN" };
      }

      const byName = (pub.players[uid] && pub.players[uid].pseudo) || "Saboteur";
      await ref.child("public/currentRound/game").update({
        shuffleSeed: now,
        lastShuffleAt: now,
        shuffleCooldownUntil: newCooldownUntil,
        shuffleBy: byName
      });
      return { ok: true, shuffleSeed: now, shuffleCooldownUntil: newCooldownUntil };
    }
    if (type === "ANSWER" && uid === cr.activeUid) {
      if (!payload || payload.value === null || payload.value === undefined || payload.value === "") {
        return { ok: false };
      }
      const val = Number(payload.value);
      if (Number.isNaN(val)) return { ok: false };
      const idx = cr.game.index || 0;
      const expected = cr.game.ops[idx].ans;
      if (val !== expected) {
        return await finishSolo(roomId, false, `Faux ! La réponse était ${expected}.`);
      }
      if (idx + 1 >= cr.game.ops.length) {
        return await finishSolo(roomId, true, "5 calculs réussis !");
      }
      await ref.child("public/currentRound/game").update({ index: idx + 1, shuffleSeed: Date.now() });
      return { ok: true };
    }
  }

  // JEU #9 : LE FUNAMBULE
  if (gid === 9) {
    if (type === "GUST" && uid !== cr.activeUid) {
      const left = cr.game.gustsLeft || 0;
      if (left <= 0) return { ok: false };
      await ref.child("public/currentRound/game").update({
        gustsLeft: left - 1,
        lastGust: { dir: payload.dir || 1, at: Date.now(), by: pub.players[uid].pseudo }
      });
      return { ok: true };
    }
    if (type === "FINISH" && (uid === cr.activeUid || uid === pub.hostUid)) {
      const ok = Boolean(payload.success);
      return await finishSolo(roomId, ok, ok ? "Équilibre parfait pendant 12 s !" : "Chute dans le vide !");
    }
  }

  // JEUX #10 (MIME) & #11 (PICTIONARY)
  if (gid === 10 || gid === 11) {
    if (gid === 11 && type === "DRAW" && uid === cr.activeUid) {
      await ref.child(`drawing/${cr.roundId}`).push(payload.stroke);
      return { ok: true };
    }
    if (gid === 11 && type === "CLEAR_DRAW" && uid === cr.activeUid) {
      await ref.child(`drawing/${cr.roundId}`).remove();
      return { ok: true };
    }
    if (type === "GUESS" && uid !== cr.activeUid) {
      const text = String((payload && payload.text) || "").trim();
      if (!text) return { ok: false, reason: "EMPTY" };

      const now = Date.now();
      const lastGuessRef = ref.child(`secrets/round/game/lastGuessAt/${uid}`);
      const lgTx = await lastGuessRef.transaction((cur) => {
        if (cur === null) return now;
        if (now - Number(cur) < 600) return;
        return now;
      }, undefined, false);
      if (!lgTx.committed || lgTx.snapshot.val() !== now) {
        return { ok: false, reason: "TOO_FAST" };
      }

      const existingFound = (sec.game && Array.isArray(sec.game.foundOrder)) ? sec.game.foundOrder : [];
      if (existingFound.includes(uid)) {
        return { ok: false, reason: "ALREADY_FOUND", attemptsLeft: 0 };
      }

      const attRef = ref.child(`secrets/round/game/attempts/${uid}`);
      const attTx = await attRef.transaction((cur) => {
        const n = Number(cur || 0);
        if (n >= 3) return;
        return n + 1;
      }, undefined, false);
      if (!attTx.committed) {
        return { ok: false, reason: "NO_ATTEMPTS_LEFT", attemptsLeft: 0 };
      }
      const newAttempts = Number(attTx.snapshot.val());

      const correct = isLooseMatch(text, sec.game && sec.game.word);

      if (correct) {
        const foRef = ref.child("secrets/round/game/foundOrder");
        const foTx = await foRef.transaction((cur) => {
          const list = Array.isArray(cur) ? [...cur] : [];
          if (!list.includes(uid)) list.push(uid);
          return list;
        }, undefined, false);
        const updatedFoundOrder = Array.isArray(foTx.snapshot.val()) ? foTx.snapshot.val() : [...existingFound, uid];
        await ref.child("public/currentRound/game/foundCount").set(updatedFoundOrder.length);
      }

      const [attSnap, foSnap] = await Promise.all([
        ref.child("secrets/round/game/attempts").get(),
        ref.child("secrets/round/game/foundOrder").get()
      ]);
      const allAtt = attSnap.val() || {};
      const allFound = Array.isArray(foSnap.val()) ? foSnap.val() : [];
      const guessers = getOrderedPlayerIds(pub).filter(u => u !== cr.activeUid);
      const allDone = guessers.length > 0 && guessers.every(g => allFound.includes(g) || Number(allAtt[g] || 0) >= 3);
      if (allDone) {
        const result = await finishMimeOrPictionary(roomId);
        return { ...result, correct, attemptsLeft: Math.max(0, 3 - newAttempts) };
      }
      return { ok: true, correct, attemptsLeft: Math.max(0, 3 - newAttempts) };
    }
  }

  // JEU #12 : QUIZ BUZZER (nombre de questions = joueurs + 1)
  if (gid === 12) {
    if (type === "BUZZ") {
      if (cr.game.step !== "QUESTION") return { ok: false, reason: "NOT_QUESTION" };
      if (!cr.game.buzzerOpen || (cr.game.buzzedUids && cr.game.buzzedUids[uid])) {
        return { ok: false, reason: "LOCKED" };
      }

      const lockRef = ref.child("public/currentRound/game/lockState");
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "OPEN") return;
        return uid;
      }, undefined, false);

      if (!tx.committed || tx.snapshot.val() !== uid) {
        return { ok: false, reason: "LOCKED" };
      }

      await ref.child("public/currentRound/game").update({
        buzzerOpen: false,
        lockedBy: uid,
        [`buzzedUids/${uid}`]: true,
        answerDeadline: Date.now() + 10000
      });
      return { ok: true, locked: true };
    }

    if (type === "ANSWER" && cr.game.step === "QUESTION" && cr.game.lockedBy === uid) {
      const text = String((payload && payload.text) || "").trim();
      if (!text) return { ok: false, reason: "EMPTY" };

      const lockRef = ref.child("public/currentRound/game/lockState");
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== uid) return;
        return "CHECKING";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "CHECKING") {
        return { ok: false, reason: "ALREADY_HANDLED" };
      }

      const idx = Number(cr.game.questionIndex || 0);
      const questions = (sec.game && Array.isArray(sec.game.questions)) ? sec.game.questions : [];
      const currentQ = questions[idx] || { a: [] };
      const correct = isLooseMatch(text, currentQ.a);

      if (correct) {
        const pts = cr.game.hasError ? 1 : 2;
        const curScore = Number((cr.game.quizScores && cr.game.quizScores[uid]) || 0);
        await ref.child(`public/currentRound/game/quizScores/${uid}`).set(curScore + pts);
        const pseudo = (pub.players[uid] && pub.players[uid].pseudo) || "Joueur";
        return await revealQuizQuestion(roomId, {
          correct: true,
          winnerUid: uid,
          byTimeout: false,
          pointsAdded: pts,
          message: `${pseudo} marque +${pts} pt${pts > 1 ? "s" : ""} !`
        });
      }

      return await handleQuizWrongAttempt(roomId, uid, text, false);
    }

    if (type === "TIMEOUT_QUESTION" && uid === pub.hostUid && cr.game.step === "QUESTION") {
      const now = Date.now();
      const lockedUid = cr.game.lockedBy;
      const lockRef = ref.child("public/currentRound/game/lockState");

      if (lockedUid) {
        if (now < Number(cr.game.answerDeadline || 0) - 300) return { ok: false, reason: "NOT_EXPIRED" };
        const tx = await lockRef.transaction((cur) => {
          if (cur === null) return null;
          if (cur !== lockedUid) return;
          return "CHECKING";
        }, undefined, false);
        if (!tx.committed || tx.snapshot.val() !== "CHECKING") return { ok: true };
        return await handleQuizWrongAttempt(roomId, lockedUid, "", true);
      }

      if (now < Number(cr.game.questionDeadline || 0) - 300) return { ok: false, reason: "NOT_EXPIRED" };
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "OPEN") return;
        return "REVEALING";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "REVEALING") return { ok: true };
      return await revealQuizQuestion(roomId, {
        correct: false,
        winnerUid: null,
        byTimeout: true,
        pointsAdded: 0,
        message: "Temps écoulé ! Personne n'a buzzé."
      });
    }

    if (type === "NEXT_QUESTION" && (uid === pub.hostUid || uid === cr.activeUid)) {
      const stepRef = ref.child("public/currentRound/game/step");
      const tx = await stepRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "REVEAL") return;
        return "ADVANCING";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "ADVANCING") {
        return { ok: true, alreadyAdvancing: true };
      }

      const idx = Number(cr.game.questionIndex || 0);
      const total = Number(cr.game.totalQuestions || 1);
      const questions = (sec.game && Array.isArray(sec.game.questions)) ? sec.game.questions : [];

      if (idx + 1 >= total) {
        return await finishQuiz(roomId);
      }

      const nextIdx = idx + 1;
      const nextQ = questions[nextIdx];
      await ref.child("public/currentRound/game").update({
        step: "QUESTION",
        questionIndex: nextIdx,
        question: nextQ ? nextQ.q : "",
        buzzerOpen: true,
        lockState: "OPEN",
        lockedBy: null,
        buzzedUids: {},
        hasError: false,
        wrongInfo: null,
        questionDeadline: Date.now() + 15000,
        answerDeadline: null,
        revealDeadline: null,
        lastReveal: null
      });
      return { ok: true, step: "QUESTION", questionIndex: nextIdx };
    }
  }

  // JEU #13 : PIERRE-FEUILLE-CISEAUX (choix adversaire + reveal 3,2 s)
  if (gid === 13) {
    const g = cr.game || {};

    if (type === "SELECT_OPPONENT" && g.step === "SELECT_OPPONENT") {
      const now = Date.now();
      const isActive = uid === cr.activeUid;
      const isAutoAllowed =
        Boolean(payload && payload.auto) &&
        uid === pub.hostUid &&
        now >= Number(g.selectDeadline || 0) - 300;
      if (!isActive && !isAutoAllowed) {
        return { ok: false, reason: "NOT_ALLOWED" };
      }
      return await lockPfcOpponent(roomId, payload && payload.targetUid);
    }

    if (type === "MOVE" && g.step === "PLAY") {
      const duelists = Array.isArray(g.duelists) ? g.duelists : [];
      if (!duelists.includes(uid)) return { ok: false, reason: "NOT_DUELIST" };

      const move = String((payload && payload.move) || "");
      if (!["rock", "paper", "scissors"].includes(move)) {
        return { ok: false, reason: "INVALID_MOVE" };
      }

      const moveRef = ref.child(`secrets/round/game/moves/${uid}`);
      const mTx = await moveRef.transaction((cur) => {
        if (cur) return;
        return move;
      }, undefined, false);
      if (!mTx.committed || mTx.snapshot.val() !== move) {
        return { ok: false, reason: "ALREADY_MOVED" };
      }

      await ref.child(`public/currentRound/game/playedUids/${uid}`).set(true);

      const mSnap = await ref.child("secrets/round/game/moves").get();
      const moves = mSnap.val() || {};
      const [p1, p2] = duelists;
      if (p1 && p2 && moves[p1] && moves[p2]) {
        return await resolvePfcSubRound(roomId, false);
      }
      return { ok: true, locked: true, move };
    }

    if (type === "TIMEOUT_MOVE" && uid === pub.hostUid && g.step === "PLAY") {
      if (Date.now() < Number(g.moveDeadline || 0) - 300) {
        return { ok: false, reason: "NOT_EXPIRED" };
      }
      return await resolvePfcSubRound(roomId, true);
    }

    if (type === "NEXT_SUBROUND" && g.step === "REVEAL") {
      const duelists = Array.isArray(g.duelists) ? g.duelists : [];
      if (uid !== pub.hostUid && !duelists.includes(uid)) {
        return { ok: false, reason: "NOT_ALLOWED" };
      }
      return await advancePfcSubRound(roomId);
    }
  }

  // JEU #14 : CLAVIER FOU
  if (gid === 14) {
    if (type === "PROGRESS" && cr.game.duelists.includes(uid)) {
      await ref.child(`public/currentRound/game/progress/${uid}`).set(Number(payload.pct || 0));
      return { ok: true };
    }
    if (type === "SUBMIT_TEXT" && cr.game.duelists.includes(uid)) {
      const ok = normalizeStrictClavier(payload.text) === normalizeStrictClavier(cr.game.phrase);
      if (ok) {
        return await concludeRound(roomId, { [uid]: 2 }, uid, `${pub.players[uid].pseudo} a tout tapé sans faute !`);
      }
      return { ok: false, error: "Il reste une erreur de frappe !" };
    }
  }

  // JEU #15 : LA BOMBE (1 à 3 pompages + passage + phase EXPLODED 3,2 s)
  if (gid === 15) {
    const g = cr.game || {};
    const lockRef = ref.child("public/currentRound/game/lockState");

    if (type === "PUMP") {
      if (g.step !== "PLAY") return { ok: false, reason: "NOT_PLAYING" };
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "PLAY") return;
        return "LOCKED";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "LOCKED") {
        return { ok: false, reason: "BUSY" };
      }

      try {
        const [gSnap, thSnap] = await Promise.all([
          ref.child("public/currentRound/game").get(),
          ref.child("secrets/round/game/threshold").get()
        ]);
        const freshG = gSnap.val() || {};
        const parts = Array.isArray(freshG.participants) ? freshG.participants : [];
        const hIdx = Number(freshG.holderIndex || 0);
        const holderUid = parts[hIdx];
        const maxPerTurn = Number(freshG.maxPumpsPerTurn || 3);

        if (freshG.step !== "PLAY" || holderUid !== uid || Number(freshG.pumpsThisTurn || 0) >= maxPerTurn) {
          if (freshG.step === "PLAY") await lockRef.set("PLAY");
          return { ok: false, reason: "NOT_ALLOWED" };
        }

        const newPumps = Number(freshG.pumps || 0) + 1;
        const newTurnPumps = Number(freshG.pumpsThisTurn || 0) + 1;
        const threshold = Number(thSnap.val() || 10);
        const now = Date.now();
        const pseudo = (pub.players[uid] && pub.players[uid].pseudo) || "Joueur";

        if (newPumps >= threshold) {
          await ref.child("public/currentRound/game").update({
            step: "EXPLODED",
            pumps: newPumps,
            pumpsThisTurn: newTurnPumps,
            stage: 4,
            exploded: true,
            explodedUid: holderUid,
            lockState: "EXPLODED",
            turnDeadline: null,
            explodeDeadline: now + 3200,
            lastAction: { type: "EXPLODE", by: pseudo, uid: holderUid, count: newTurnPumps, at: now }
          });
          return { ok: true, exploded: true, pumps: newPumps };
        }

        const ratio = newPumps / threshold;
        const stage = ratio >= 0.72 ? 3 : ratio >= 0.38 ? 2 : 1;
        const autoPass = newTurnPumps >= maxPerTurn;
        const nextIdx = autoPass ? (hIdx + 1) % parts.length : hIdx;

        await ref.child("public/currentRound/game").update({
          pumps: newPumps,
          pumpsThisTurn: autoPass ? 0 : newTurnPumps,
          holderIndex: nextIdx,
          stage,
          lockState: "PLAY",
          turnDeadline: now + 10000,
          lastAction: {
            type: autoPass ? "AUTO_PASS" : "PUMP",
            by: pseudo,
            uid: holderUid,
            count: newTurnPumps,
            at: now
          }
        });
        return { ok: true, exploded: false, passed: autoPass, pumps: newPumps, pumpsThisTurn: autoPass ? 0 : newTurnPumps };
      } catch (err) {
        await lockRef.set("PLAY").catch(() => {});
        throw err;
      }
    }

    if (type === "PASS") {
      if (g.step !== "PLAY") return { ok: false, reason: "NOT_PLAYING" };
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "PLAY") return;
        return "LOCKED";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "LOCKED") {
        return { ok: false, reason: "BUSY" };
      }

      try {
        const gSnap = await ref.child("public/currentRound/game").get();
        const freshG = gSnap.val() || {};
        const parts = Array.isArray(freshG.participants) ? freshG.participants : [];
        const hIdx = Number(freshG.holderIndex || 0);
        const holderUid = parts[hIdx];
        const doneThisTurn = Number(freshG.pumpsThisTurn || 0);

        if (freshG.step !== "PLAY" || holderUid !== uid || doneThisTurn < 1) {
          if (freshG.step === "PLAY") await lockRef.set("PLAY");
          return { ok: false, reason: "NEED_ONE_PUMP" };
        }

        const now = Date.now();
        const pseudo = (pub.players[uid] && pub.players[uid].pseudo) || "Joueur";
        const nextIdx = (hIdx + 1) % parts.length;

        await ref.child("public/currentRound/game").update({
          holderIndex: nextIdx,
          pumpsThisTurn: 0,
          lockState: "PLAY",
          turnDeadline: now + 10000,
          lastAction: { type: "PASS", by: pseudo, uid: holderUid, count: doneThisTurn, at: now }
        });
        return { ok: true, passed: true };
      } catch (err) {
        await lockRef.set("PLAY").catch(() => {});
        throw err;
      }
    }

    if (type === "TIMEOUT_TURN" && uid === pub.hostUid && g.step === "PLAY") {
      if (Date.now() < Number(g.turnDeadline || 0) - 300) {
        return { ok: false, reason: "NOT_EXPIRED" };
      }
      const tx = await lockRef.transaction((cur) => {
        if (cur === null) return null;
        if (cur !== "PLAY") return;
        return "LOCKED";
      }, undefined, false);
      if (!tx.committed || tx.snapshot.val() !== "LOCKED") {
        return { ok: true, busy: true };
      }

      try {
        const [gSnap, thSnap] = await Promise.all([
          ref.child("public/currentRound/game").get(),
          ref.child("secrets/round/game/threshold").get()
        ]);
        const freshG = gSnap.val() || {};
        const now = Date.now();
        if (freshG.step !== "PLAY" || now < Number(freshG.turnDeadline || 0) - 300) {
          if (freshG.step === "PLAY") await lockRef.set("PLAY");
          return { ok: false, reason: "NOT_EXPIRED" };
        }

        const parts = Array.isArray(freshG.participants) ? freshG.participants : [];
        const hIdx = Number(freshG.holderIndex || 0);
        const holderUid = parts[hIdx];
        const pseudo = (pub.players[holderUid] && pub.players[holderUid].pseudo) || "Joueur";
        const doneThisTurn = Number(freshG.pumpsThisTurn || 0);
        const nextIdx = (hIdx + 1) % parts.length;

        if (doneThisTurn >= 1) {
          await ref.child("public/currentRound/game").update({
            holderIndex: nextIdx,
            pumpsThisTurn: 0,
            lockState: "PLAY",
            turnDeadline: now + 10000,
            lastAction: { type: "TIMEOUT_PASS", by: pseudo, uid: holderUid, count: doneThisTurn, at: now }
          });
          return { ok: true, passed: true };
        }

        const newPumps = Number(freshG.pumps || 0) + 1;
        const threshold = Number(thSnap.val() || 10);
        if (newPumps >= threshold) {
          await ref.child("public/currentRound/game").update({
            step: "EXPLODED",
            pumps: newPumps,
            pumpsThisTurn: 1,
            stage: 4,
            exploded: true,
            explodedUid: holderUid,
            lockState: "EXPLODED",
            turnDeadline: null,
            explodeDeadline: now + 3200,
            lastAction: { type: "EXPLODE", by: pseudo, uid: holderUid, count: 1, at: now }
          });
          return { ok: true, exploded: true };
        }

        const ratio = newPumps / threshold;
        const stage = ratio >= 0.72 ? 3 : ratio >= 0.38 ? 2 : 1;
        await ref.child("public/currentRound/game").update({
          pumps: newPumps,
          pumpsThisTurn: 0,
          holderIndex: nextIdx,
          stage,
          lockState: "PLAY",
          turnDeadline: now + 10000,
          lastAction: { type: "TIMEOUT_PUMP", by: pseudo, uid: holderUid, count: 1, at: now }
        });
        return { ok: true, exploded: false, passed: true };
      } catch (err) {
        await lockRef.set("PLAY").catch(() => {});
        throw err;
      }
    }

    if (type === "FINISH_EXPLOSION" && g.step === "EXPLODED" && (uid === pub.hostUid || uid === cr.activeUid)) {
      return await finishBombExplosion(roomId);
    }
  }

  return { ok: true };
});

// --- 6. TRANSITIONS & TIMEOUTS (APPELÉ PAR L'HÔTE) ---

exports.advancePhase = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Auth requise.");
  const { roomId } = req.data || {};
  const room = await loadRoom(roomId);
  const pub = room.public;

  if (pub.hostUid !== req.auth.uid) {
    throw new HttpsError("permission-denied", "Réservé à l'Hôte.");
  }

  // Sécurité : seul le joueur actif peut quitter l'écran RULES (via startRound)
  if (pub.phase === "RULES") {
    return { ok: false, reason: "ACTIVE_PLAYER_ONLY" };
  }

  if (pub.phase === "BETTING" && pub.currentRound) {
    const updates = buildGameTimerUpdates(pub.currentRound, "PLAYING", Date.now());
    await getRoomRef(roomId).update(updates);
    return { ok: true, phase: "PLAYING" };
  }

  if (pub.phase === "PLAYING" && pub.currentRound) {
    const gid = pub.currentRound.gameId;
    if (gid === 1) return await finishVerite(roomId);
    if (gid === 2) return await finishPotes(roomId);
    if (gid === 10 || gid === 11) return await finishMimeOrPictionary(roomId);
    if (gid === 12) return await finishQuiz(roomId);
    if (gid === 13) {
      const g = pub.currentRound.game || {};
      if (g.step === "SELECT_OPPONENT") return await lockPfcOpponent(roomId, null);
      if (g.step === "REVEAL") return await advancePfcSubRound(roomId);
      const [p1, p2] = g.duelists || [];
      const sc = g.scores || {};
      const s1 = Number(sc[p1] || 0), s2 = Number(sc[p2] || 0);
      if (p1 && p2 && s1 !== s2) {
        const winner = s1 > s2 ? p1 : p2;
        const winName = (pub.players[winner] && pub.players[winner].pseudo) || "Joueur";
        return await concludeRound(roomId, { [winner]: 2 }, winner, `${winName} remporte le duel (${Math.max(s1, s2)}-${Math.min(s1, s2)}) !`);
      }
      return await concludeRound(roomId, {}, "DRAW", "Duel interrompu — égalité !");
    }
    if (gid === 4) return await finishReflex(roomId, false, "Temps écoulé !");
    if (gid === 5) {
      if (pub.currentRound.game && pub.currentRound.game.step === "REVEAL") {
        return await finishMemoryReveal(roomId);
      }
      return await finishSolo(roomId, false, "Temps écoulé !");
    }
    if (gid === 15) {
      if (pub.currentRound.game && pub.currentRound.game.step === "EXPLODED") {
        return await finishBombExplosion(roomId);
      }
      return await concludeRound(roomId, {}, "TIMEOUT", "Temps écoulé !");
    }
    if ([3, 6, 7, 8, 9].includes(gid)) return await finishSolo(roomId, false, "Temps écoulé !");
    return await concludeRound(roomId, {}, "TIMEOUT", "Temps écoulé !");
  }

  if (pub.phase === "ROUND_RESULT") {
    if (pub.testMode) {
      await getRoomRef(roomId).update({
        "public/phase": "LOBBY",
        "public/testMode": false,
        "public/currentRound": null,
        "public/updatedAt": Date.now()
      });
      return { ok: true, phase: "LOBBY" };
    }
    if (pub.wheelQueue && pub.wheelQueue.length > 0) {
      return await spinNextWheelInternal(roomId);
    }
    return await checkVictoryAndNextTurn(roomId);
  }

  if (pub.phase === "WHEELS") {
    if (pub.testMode) {
      await getRoomRef(roomId).update({
        "public/phase": "LOBBY",
        "public/testMode": false,
        "public/activeWheel": null,
        "public/wheelQueue": null,
        "public/updatedAt": Date.now()
      });
      return { ok: true, phase: "LOBBY" };
    }
    if (pub.wheelQueue && pub.wheelQueue.length > 0) {
      return await spinNextWheelInternal(roomId);
    }
    return await checkVictoryAndNextTurn(roomId);
  }

  return { ok: true };
});

// --- RÉSOLUTIONS DE SCORES, BOUCLIER, DOUBLE MISE, PARIS ---

async function lockPfcOpponent(roomId, requestedTargetUid) {
  const ref = getRoomRef(roomId);
  const stepRef = ref.child("public/currentRound/game/step");
  const tx = await stepRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "SELECT_OPPONENT") return;
    return "LOCKING_OPPONENT";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "LOCKING_OPPONENT") {
    return { ok: true, alreadySelected: true };
  }

  try {
    const room = await loadRoom(roomId);
    const pub = room.public;
    const cr = pub.currentRound;
    if (!cr || cr.gameId !== 13 || pub.phase !== "PLAYING") {
      return { ok: true, alreadyChanged: true };
    }

    const playerIds = getOrderedPlayerIds(pub);
    const others = playerIds.filter(u => u !== cr.activeUid);
    if (others.length === 0) {
      await stepRef.set("SELECT_OPPONENT").catch(() => {});
      return { ok: false, reason: "NO_OPPONENT" };
    }

    const targetUid = requestedTargetUid && others.includes(requestedTargetUid)
      ? requestedTargetUid
      : randItem(others);

    const roles = {};
    roles[cr.activeUid] = "active";
    roles[targetUid] = "duelist";
    const bettors = others.filter(u => u !== targetUid);
    bettors.forEach(u => { roles[u] = "bettor"; });

    const meta = MINIGAMES[13];
    const canBet = Boolean(meta && meta.betting && bettors.length > 0);
    const now = Date.now();

    const updates = {
      "public/currentRound/roles": roles,
      "public/currentRound/bettingOpen": canBet,
      "public/currentRound/betDeadline": canBet ? now + 5000 : null,
      "public/currentRound/betsCount": 0,
      "public/currentRound/game/step": "PLAY",
      "public/currentRound/game/duelists": [cr.activeUid, targetUid],
      "public/currentRound/game/scores": { [cr.activeUid]: 0, [targetUid]: 0 },
      "public/currentRound/game/playedUids": {},
      "public/currentRound/game/lastMoves": null,
      "public/currentRound/game/lastWinner": null,
      "public/currentRound/game/isMatchOver": false,
      "public/currentRound/game/lockState": "PLAY",
      "public/currentRound/game/selectDeadline": null,
      "public/currentRound/game/moveDeadline": canBet ? null : now + 15000,
      "public/currentRound/game/revealDeadline": null,
      "public/phase": canBet ? "BETTING" : "PLAYING",
      "public/updatedAt": now,
      "secrets/round/bets": {},
      "secrets/round/game/moves": null
    };

    await ref.update(updates);
    return {
      ok: true,
      targetUid,
      phase: canBet ? "BETTING" : "PLAYING",
      duelists: [cr.activeUid, targetUid]
    };
  } catch (err) {
    await stepRef.set("SELECT_OPPONENT").catch(() => {});
    throw err;
  }
}

async function resolvePfcSubRound(roomId, forceAuto) {
  const ref = getRoomRef(roomId);
  const lockRef = ref.child("public/currentRound/game/lockState");
  const tx = await lockRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "PLAY") return;
    return "RESOLVING";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "RESOLVING") {
    return { ok: true, alreadyResolving: true };
  }

  try {
    const room = await loadRoom(roomId);
    const pub = room.public;
    const cr = pub.currentRound;
    if (!cr || cr.gameId !== 13 || pub.phase !== "PLAYING") {
      return { ok: true, alreadyFinished: true };
    }

    const g = cr.game || {};
    const [p1, p2] = g.duelists || [];
    if (!p1 || !p2) {
      await lockRef.set("PLAY").catch(() => {});
      return { ok: false };
    }

    const secMoves = (room.secrets && room.secrets.round && room.secrets.round.game && room.secrets.round.game.moves) || {};
    let m1 = secMoves[p1];
    let m2 = secMoves[p2];

    const choices = ["rock", "paper", "scissors"];
    if (forceAuto) {
      if (!choices.includes(m1)) m1 = randItem(choices);
      if (!choices.includes(m2)) m2 = randItem(choices);
    } else if (!choices.includes(m1) || !choices.includes(m2)) {
      await lockRef.set("PLAY").catch(() => {});
      return { ok: true, waiting: true };
    }

    const scores = { ...(g.scores || {}) };
    scores[p1] = Number(scores[p1] || 0);
    scores[p2] = Number(scores[p2] || 0);
    let lastWinner = "DRAW";
    if (m1 !== m2) {
      const p1Wins =
        (m1 === "rock" && m2 === "scissors") ||
        (m1 === "paper" && m2 === "rock") ||
        (m1 === "scissors" && m2 === "paper");
      if (p1Wins) {
        scores[p1] += 1;
        lastWinner = p1;
      } else {
        scores[p2] += 1;
        lastWinner = p2;
      }
    }

    const sub = Number(g.subRound || 1);
    const maxSub = Number(g.maxSubRounds || 5);
    const isMatchOver = scores[p1] >= 2 || scores[p2] >= 2 || sub >= maxSub;
    const now = Date.now();

    await ref.child("secrets/round/game/moves").remove();
    await ref.child("public/currentRound/game").update({
      step: "REVEAL",
      lastMoves: { [p1]: m1, [p2]: m2 },
      lastWinner,
      scores,
      playedUids: {},
      isMatchOver,
      lockState: "REVEALED",
      moveDeadline: null,
      revealDeadline: now + 3200
    });

    return { ok: true, step: "REVEAL", lastWinner, scores, isMatchOver };
  } catch (err) {
    await lockRef.set("PLAY").catch(() => {});
    throw err;
  }
}

async function advancePfcSubRound(roomId) {
  const ref = getRoomRef(roomId);
  const stepRef = ref.child("public/currentRound/game/step");
  const tx = await stepRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "REVEAL") return;
    return "ADVANCING";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "ADVANCING") {
    return { ok: true, alreadyAdvancing: true };
  }

  try {
    const room = await loadRoom(roomId);
    const pub = room.public;
    const cr = pub.currentRound;
    if (!cr || cr.gameId !== 13 || pub.phase !== "PLAYING") {
      return { ok: true, alreadyFinished: true };
    }

    const g = cr.game || {};
    const [p1, p2] = g.duelists || [];
    const scores = g.scores || {};
    const s1 = Number(scores[p1] || 0);
    const s2 = Number(scores[p2] || 0);
    const sub = Number(g.subRound || 1);

    if (g.isMatchOver || s1 >= 2 || s2 >= 2 || sub >= Number(g.maxSubRounds || 5)) {
      if (s1 === s2) {
        return await concludeRound(roomId, {}, "DRAW", `Égalité (${s1}-${s2}) après ${sub} manches ! Paris annulés.`);
      }
      const winner = s1 > s2 ? p1 : p2;
      const winName = (pub.players[winner] && pub.players[winner].pseudo) || "Joueur";
      return await concludeRound(roomId, { [winner]: 2 }, winner, `${winName} remporte le duel (${Math.max(s1, s2)}-${Math.min(s1, s2)}) !`);
    }

    await ref.child("public/currentRound/game").update({
      step: "PLAY",
      subRound: sub + 1,
      playedUids: {},
      lastMoves: null,
      lastWinner: null,
      isMatchOver: false,
      lockState: "PLAY",
      moveDeadline: Date.now() + 15000,
      revealDeadline: null
    });
    return { ok: true, step: "PLAY", subRound: sub + 1 };
  } catch (err) {
    await stepRef.set("REVEAL").catch(() => {});
    throw err;
  }
}

async function handleQuizWrongAttempt(roomId, uid, text, byTimeout) {
  const ref = getRoomRef(roomId);
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  if (!cr || cr.gameId !== 12 || pub.phase !== "PLAYING") return { ok: true };

  const g = cr.game || {};
  const allIds = getOrderedPlayerIds(pub);
  const buzzed = { ...(g.buzzedUids || {}), [uid]: true };
  const remaining = allIds.filter(u => !buzzed[u]);
  const pseudo = (pub.players[uid] && pub.players[uid].pseudo) || "Joueur";

  if (remaining.length === 0) {
    return await revealQuizQuestion(roomId, {
      correct: false,
      winnerUid: null,
      byTimeout: Boolean(byTimeout),
      pointsAdded: 0,
      message: byTimeout
        ? `${pseudo} a dépassé le temps. Personne n'a trouvé !`
        : `Mauvaise réponse de ${pseudo}. Personne n'a trouvé !`
    });
  }

  const now = Date.now();
  await ref.child("public/currentRound/game").update({
    buzzerOpen: true,
    lockState: "OPEN",
    lockedBy: null,
    hasError: true,
    answerDeadline: null,
    questionDeadline: now + 15000,
    wrongInfo: { pseudo, text: byTimeout ? "" : text, byTimeout: Boolean(byTimeout), at: now }
  });
  return { ok: true, correct: false, reopened: true };
}

async function revealQuizQuestion(roomId, info) {
  const ref = getRoomRef(roomId);
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  if (!cr || cr.gameId !== 12 || pub.phase !== "PLAYING") return { ok: true };

  const g = cr.game || {};
  const gSec = (room.secrets && room.secrets.round && room.secrets.round.game) || {};
  const idx = Number(g.questionIndex || 0);
  const total = Number(g.totalQuestions || 1);
  const questions = Array.isArray(gSec.questions) ? gSec.questions : [];
  const currentQ = questions[idx] || { q: g.question || "", a: [""] };
  const expectedAnswer = Array.isArray(currentQ.a) ? currentQ.a[0] : String(currentQ.a || "");
  const winnerPseudo = info.winnerUid && pub.players[info.winnerUid] ? pub.players[info.winnerUid].pseudo : null;
  const now = Date.now();

  await ref.child("public/currentRound/game").update({
    step: "REVEAL",
    buzzerOpen: false,
    lockState: "REVEALED",
    lockedBy: null,
    questionDeadline: null,
    answerDeadline: null,
    revealDeadline: now + 4000,
    lastReveal: {
      correct: Boolean(info.correct),
      winnerUid: info.winnerUid || null,
      winnerPseudo,
      expectedAnswer,
      pointsAdded: Number(info.pointsAdded || 0),
      byTimeout: Boolean(info.byTimeout),
      message: info.message || "",
      isLastQuestion: idx + 1 >= total
    }
  });

  return { ok: true, step: "REVEAL", correct: Boolean(info.correct), winnerUid: info.winnerUid || null };
}

async function finishQuiz(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  if (!cr || cr.gameId !== 12 || pub.phase !== "PLAYING") {
    return { ok: true, alreadyFinished: true };
  }

  const playerIds = getOrderedPlayerIds(pub);
  const qScores = (cr.game && cr.game.quizScores) || {};
  const vals = playerIds.map(u => Number(qScores[u] || 0));
  const uniqueCount = new Set(vals).size;
  const minScore = Math.min(...vals);
  const is2P = playerIds.length === 2;
  const roleScores = {};

  if (uniqueCount > 1) {
    for (const u of playerIds) {
      const s = Number(qScores[u] || 0);
      const rank = 1 + vals.filter(v => v > s).length;
      const isActive = u === cr.activeUid;

      if (is2P) {
        if (rank === 1) roleScores[u] = isActive ? 3 : 2;
        else roleScores[u] = isActive ? -1 : 0;
      } else if (rank === 1 && s > 0) {
        roleScores[u] = isActive ? 3 : 2;
      } else if (rank === 2 && s > 0) {
        roleScores[u] = isActive ? 2 : 1;
      } else if (s === minScore) {
        roleScores[u] = isActive ? -1 : 0;
      } else {
        roleScores[u] = 0;
      }
    }
  }

  const ranking = playerIds
    .slice()
    .sort((a, b) => Number(qScores[b] || 0) - Number(qScores[a] || 0))
    .map(u => `${pub.players[u].pseudo} (${Number(qScores[u] || 0)} pt${Number(qScores[u] || 0) > 1 ? "s" : ""})`)
    .join(" · ");

  const outcome = uniqueCount <= 1 ? "DRAW" : "DONE";
  const summary = uniqueCount <= 1
    ? `Égalité générale ! ${ranking}`
    : `Classement : ${ranking}`;

  return await concludeRound(roomId, roleScores, outcome, summary);
}

async function finishVerite(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const gSec = (room.secrets && room.secrets.round && room.secrets.round.game) || {};
  const votes = gSec.votes || {};
  const scores = {};

  if (cr.is2P) {
    if (!gSec.activeTruth) return await concludeRound(roomId, {}, "CANCEL", "Manche annulée (pas de choix).");
    const oppUid = getOrderedPlayerIds(pub).find(u => u !== cr.activeUid);
    if (votes[oppUid] === gSec.activeTruth) {
      scores[oppUid] = 2;
      return await concludeRound(roomId, scores, "CAUGHT", "Bluff démasqué !");
    }
    scores[cr.activeUid] = 2;
    return await concludeRound(roomId, scores, "BLUFFED", "Bluff réussi !");
  }

  const vals = Object.values(votes);
  const sincere = vals.filter(v => v === "SINCERE").length;
  const bluff = vals.filter(v => v === "BLUFF").length;
  if (sincere > bluff) {
    scores[cr.activeUid] = 2;
    Object.keys(votes).forEach(u => { if (votes[u] === "SINCERE") scores[u] = 1; });
  } else if (bluff > sincere) {
    Object.keys(votes).forEach(u => { if (votes[u] === "BLUFF") scores[u] = 1; });
  } else {
    scores[cr.activeUid] = 1;
  }
  return await concludeRound(roomId, scores, "DONE", `Sincère: ${sincere} · Bluff: ${bluff}`);
}

async function finishPotes(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const gSec = (room.secrets && room.secrets.round && room.secrets.round.game) || {};
  const sol = gSec.solution;
  const guesses = gSec.guesses || {};
  const scores = {};
  const correctUids = Object.keys(guesses).filter(u => guesses[u] === sol);

  if (cr.is2P) {
    if (correctUids.length === 1) {
      scores[cr.activeUid] = 2;
      scores[correctUids[0]] = 1;
    }
  } else {
    const totalOthers = getOrderedPlayerIds(pub).length - 1;
    if (correctUids.length > totalOthers / 2) scores[cr.activeUid] = 2;
    correctUids.forEach(u => { scores[u] = 1; });
  }
  return await concludeRound(roomId, scores, "DONE", `${correctUids.length} bonne(s) réponse(s) !`);
}

async function finishMimeOrPictionary(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const gSec = (room.secrets && room.secrets.round && room.secrets.round.game) || {};
  const foundOrder = gSec.foundOrder || [];
  const scores = {};
  const guessersCount = getOrderedPlayerIds(pub).length - 1;

  if (cr.is2P) {
    if (foundOrder.length === 1) {
      scores[cr.activeUid] = 2;
      scores[foundOrder[0]] = 2;
    }
  } else {
    if (foundOrder.length > guessersCount / 2) scores[cr.activeUid] = 2;
    foundOrder.forEach((u, idx) => { scores[u] = idx === 0 ? 2 : 1; });
  }
  return await concludeRound(roomId, scores, "DONE", `Le mot était : ${gSec.word}`);
}

async function finishMemoryReveal(roomId) {
  const ref = getRoomRef(roomId);
  const stepRef = ref.child("public/currentRound/game/step");
  const tx = await stepRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "REVEAL") return;
    return "FINISHING";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "FINISHING") {
    return { ok: true, alreadyFinishing: true };
  }

  try {
    const room = await loadRoom(roomId);
    if (!room.public || room.public.phase !== "PLAYING" || !room.public.currentRound) {
      return { ok: true, alreadyFinished: true };
    }
    const gSec = (room.secrets && room.secrets.round && room.secrets.round.game) || {};
    const ok = Boolean(gSec.pendingSuccess);
    const summary = gSec.pendingSummary || (ok ? "Mémoire d'éléphant !" : "Raté !");
    return await finishSolo(roomId, ok, summary);
  } catch (err) {
    await stepRef.set("REVEAL").catch(() => {});
    throw err;
  }
}

async function finishSolo(roomId, success, summary) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const scores = {};

  if (success) {
    scores[cr.activeUid] = 2;
  } else if (cr.is2P && [3, 6, 7, 8, 9].includes(cr.gameId)) {
    const opp = getOrderedPlayerIds(pub).find(u => u !== cr.activeUid);
    if (opp) scores[opp] = 1;
  }
  return await concludeRound(roomId, scores, success ? "SUCCESS" : "FAIL", summary);
}

async function finishReflex(roomId, success, summary) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const scores = {};

  if (success) {
    scores[cr.activeUid] = 2;
  } else {
    scores[cr.activeUid] = -1;
    const trapperUid = Object.keys(cr.roles || {}).find(u => cr.roles[u] === "trapper");
    if (trapperUid) scores[trapperUid] = 1;
  }
  return await concludeRound(roomId, scores, success ? "SUCCESS" : "FAIL", summary);
}

async function finishBombExplosion(roomId) {
  const ref = getRoomRef(roomId);
  const stepRef = ref.child("public/currentRound/game/step");
  const tx = await stepRef.transaction((cur) => {
    if (cur === null) return null;
    if (cur !== "EXPLODED") return;
    return "FINISHING";
  }, undefined, false);

  if (!tx.committed || tx.snapshot.val() !== "FINISHING") {
    return { ok: true, alreadyFinishing: true };
  }

  try {
    const room = await loadRoom(roomId);
    const pub = room.public;
    const cr = pub && pub.currentRound;
    if (!cr || cr.gameId !== 15 || pub.phase !== "PLAYING") {
      return { ok: true, alreadyFinished: true };
    }

    const g = cr.game || {};
    const parts = Array.isArray(g.participants) ? g.participants : [];
    const victimUid = g.explodedUid || parts[g.holderIndex || 0];
    const victimPseudo = (pub.players[victimUid] && pub.players[victimUid].pseudo) || "Joueur";

    const scores = {};
    for (const p of parts) {
      if (p === victimUid) {
        scores[p] = (p === cr.activeUid) ? -2 : 0;
      } else {
        scores[p] = (p === cr.activeUid) ? 2 : 1;
      }
    }
    return await concludeRound(
      roomId,
      scores,
      victimUid,
      `BOUM ! La bombe explose sur ${victimPseudo} après ${g.pumps || 0} pompage${(g.pumps || 0) > 1 ? "s" : ""} !`
    );
  } catch (err) {
    await stepRef.set("EXPLODED").catch(() => {});
    throw err;
  }
}

async function concludeRound(roomId, roleScores, outcome, summary) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const cr = pub.currentRound;
  const bets = (room.secrets && room.secrets.round && room.secrets.round.bets) || {};
  const playerIds = getOrderedPlayerIds(pub);

  const deltas = {};
  const bonusEvents = [];
  const updates = {};
  const wheelQueue = [];

  for (const uid of playerIds) {
    const p = { ...pub.players[uid] };
    let delta = roleScores[uid] || 0;

    // Double Mise : +1 uniquement sur un gain positif de rôle
    if (delta > 0 && p.doubleMise) {
      delta += 1;
      p.doubleMise = false;
      bonusEvents.push({
        uid,
        pseudo: p.pseudo,
        type: "double",
        action: "used",
        text: `${p.pseudo} utilise Double Mise (+1 échelon bonus → +${delta})`
      });
    }

    // Résolution des paris (distincts du rôle, annulés si DRAW)
    if (cr.roles[uid] === "bettor") {
      if (p.brake) {
        p.brake = false;
        bonusEvents.push({
          uid,
          pseudo: p.pseudo,
          type: "brake",
          action: "used",
          text: `Coup de frein de ${p.pseudo} consommé (pari bloqué cette manche)`
        });
      } else if (bets[uid] && outcome !== "DRAW") {
        const wonBet = bets[uid] === outcome;
        if (wonBet && delta === 0) delta = 1;
        else if (!wonBet && delta === 0) delta = -1;
      }
    }

    // Bouclier : absorbe tout recul négatif effectivement applicable
    if (delta < 0 && p.pos > 0 && p.shield) {
      const blocked = delta;
      delta = 0;
      p.shield = false;
      bonusEvents.push({
        uid,
        pseudo: p.pseudo,
        type: "shield",
        action: "used",
        text: `Bouclier de ${p.pseudo} brisé ! (${blocked} absorbé)`
      });
    }

    const oldPos = p.pos;
    p.pos = clamp(p.pos + delta, 0, 20);
    deltas[uid] = p.pos - oldPos;

    updates[`public/players/${uid}`] = p;

    if (!pub.testMode && p.pos !== oldPos) {
      const specialType = LADDERS[p.color].special[p.pos];
      if (specialType) {
        wheelQueue.push({ uid, type: specialType, posAtQueue: p.pos, isRebound: false });
      }
    }
  }

  const activeIdx = playerIds.indexOf(cr.activeUid);
  wheelQueue.sort((a, b) => {
    const da = (playerIds.indexOf(a.uid) - activeIdx + playerIds.length) % playerIds.length;
    const db = (playerIds.indexOf(b.uid) - activeIdx + playerIds.length) % playerIds.length;
    return da - db;
  });

  updates["public/phase"] = "ROUND_RESULT";
  updates["public/currentRound/result"] = { outcome, summary, deltas, bonusEvents };
  updates["public/wheelQueue"] = wheelQueue;
  updates["public/updatedAt"] = Date.now();

  await getRoomRef(roomId).update(updates);
  return { ok: true, phase: "ROUND_RESULT", deltas, summary, bonusEvents };
}

// --- 7. MINI-ROUES SPÉCIALES & REBONDS ---

async function spinNextWheelInternal(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const queue = [...(pub.wheelQueue || [])];
  if (queue.length === 0) return await checkVictoryAndNextTurn(roomId);

  const entry = queue.shift();
  const p = pub.players[entry.uid];

  if (!entry.test && p.pos !== entry.posAtQueue) {
    await getRoomRef(roomId).child("public/wheelQueue").set(queue);
    return await spinNextWheelInternal(roomId);
  }

  const lastEffect = (pub.wheelHistory && pub.wheelHistory[entry.type]) || null;
  let pool = WHEELS[entry.type].filter(e => {
    if (entry.type === "bonus" && e.id === "shield" && p.shield) return false;
    if (entry.type === "bonus" && e.id === "double" && p.doubleMise) return false;
    return true;
  });
  const noRepeat = pool.filter(e => e.id !== lastEffect);
  if (noRepeat.length > 0) pool = noRepeat;
  const chosen = randItem(pool);

  const updates = {
    "public/phase": "WHEELS",
    [`public/wheelHistory/${entry.type}`]: chosen.id,
    "public/wheelQueue": queue,
    "public/updatedAt": Date.now()
  };

  let detail = chosen.desc;
  const bonusEvents = [];
  const playerIds = getOrderedPlayerIds(pub);

  if (chosen.id === "boost") {
    const newPos = clamp(p.pos + 1);
    updates[`public/players/${p.uid}/pos`] = newPos;
    checkRebound(entry, p.color, newPos, queue);
  } else if (chosen.id === "double") {
    updates[`public/players/${p.uid}/doubleMise`] = true;
  } else if (chosen.id === "shield") {
    updates[`public/players/${p.uid}/shield`] = true;
  } else if (chosen.id === "slip") {
    if (p.pos > 0 && p.shield) {
      updates[`public/players/${p.uid}/shield`] = false;
      detail = `Bouclier de ${p.pseudo} brisé ! Glissade (-2) bloquée.`;
      bonusEvents.push({
        uid: p.uid,
        pseudo: p.pseudo,
        type: "shield",
        action: "used",
        text: `Bouclier de ${p.pseudo} brisé ! Glissade (-2) bloquée`
      });
    } else {
      const newPos = clamp(p.pos - 2);
      updates[`public/players/${p.uid}/pos`] = newPos;
      checkRebound(entry, p.color, newPos, queue);
    }
  } else if (chosen.id === "brake") {
    if (p.shield) {
      updates[`public/players/${p.uid}/shield`] = false;
      detail = `Bouclier de ${p.pseudo} brisé ! Coup de frein annulé.`;
      bonusEvents.push({
        uid: p.uid,
        pseudo: p.pseudo,
        type: "shield",
        action: "used",
        text: `Bouclier de ${p.pseudo} brisé ! Coup de frein annulé`
      });
    } else {
      updates[`public/players/${p.uid}/brake`] = true;
    }
  } else if (chosen.id === "poison") {
    let shieldBlocked = false;
    if (p.pos > 0 && p.shield) {
      shieldBlocked = true;
      updates[`public/players/${p.uid}/shield`] = false;
      bonusEvents.push({
        uid: p.uid,
        pseudo: p.pseudo,
        type: "shield",
        action: "used",
        text: `Bouclier de ${p.pseudo} brisé ! Poison (-1) bloqué`
      });
    } else {
      updates[`public/players/${p.uid}/pos`] = clamp(p.pos - 1);
    }
    const others = playerIds.filter(u => u !== p.uid).map(u => pub.players[u]);
    const minPos = Math.min(...others.map(o => o.pos));
    const beneficiary = randItem(others.filter(o => o.pos === minPos));
    updates[`public/players/${beneficiary.uid}/pos`] = clamp(beneficiary.pos + 1);
    detail = shieldBlocked
      ? `Bouclier brisé (-1 bloqué pour ${p.pseudo}), +1 pour ${beneficiary.pseudo} !`
      : `-1 pour ${p.pseudo}, +1 pour ${beneficiary.pseudo} !`;
  } else if (chosen.id === "swap") {
    const targetUid = randItem(playerIds.filter(u => u !== p.uid));
    const tPos = pub.players[targetUid].pos;
    updates[`public/players/${p.uid}/pos`] = tPos;
    updates[`public/players/${targetUid}/pos`] = p.pos;
    detail = `${p.pseudo} échange sa place avec ${pub.players[targetUid].pseudo} !`;
  } else if (chosen.id === "elevator") {
    for (const u of playerIds) {
      const np = clamp(pub.players[u].pos + 1);
      updates[`public/players/${u}/pos`] = np;
      if (u === p.uid) checkRebound(entry, p.color, np, queue);
    }
  } else if (chosen.id === "quake") {
    const shieldedNames = [];
    for (const u of playerIds) {
      if (u === p.uid) continue;
      const op = pub.players[u];
      if (op.pos > 0 && op.shield) {
        updates[`public/players/${u}/shield`] = false;
        shieldedNames.push(op.pseudo);
        bonusEvents.push({
          uid: op.uid,
          pseudo: op.pseudo,
          type: "shield",
          action: "used",
          text: `Bouclier de ${op.pseudo} brisé ! Séisme (-1) bloqué`
        });
      } else {
        updates[`public/players/${u}/pos`] = clamp(op.pos - 1);
      }
    }
    if (shieldedNames.length > 0) {
      detail = `${chosen.desc} (${shieldedNames.join(", ")} protégé${shieldedNames.length > 1 ? "s" : ""} par Bouclier !)`;
    }
  } else if (chosen.id === "pickpocket") {
    const others = playerIds.filter(u => u !== p.uid).map(u => pub.players[u]);
    const maxPos = Math.max(...others.map(o => o.pos));
    const newPos = clamp(p.pos + 1);
    updates[`public/players/${p.uid}/pos`] = newPos;
    if (p.pos <= maxPos) {
      const target = randItem(others.filter(o => o.pos === maxPos));
      if (target.pos > 0 && target.shield) {
        updates[`public/players/${target.uid}/shield`] = false;
        detail = `${p.pseudo} avance de +1 et brise le Bouclier de ${target.pseudo} !`;
        bonusEvents.push({
          uid: target.uid,
          pseudo: target.pseudo,
          type: "shield",
          action: "used",
          text: `Bouclier de ${target.pseudo} brisé ! Vol (-1) bloqué`
        });
      } else {
        updates[`public/players/${target.uid}/pos`] = clamp(target.pos - 1);
        detail = `${p.pseudo} vole 1 échelon à ${target.pseudo} !`;
      }
    }
  } else if (chosen.id === "coinflip") {
    const win = Math.random() < 0.5;
    if (win) {
      const np = clamp(p.pos + 2);
      updates[`public/players/${p.uid}/pos`] = np;
      detail = "PILE ! +2 échelons !";
      checkRebound(entry, p.color, np, queue);
    } else if (p.pos > 0 && p.shield) {
      updates[`public/players/${p.uid}/shield`] = false;
      detail = `FACE ! Mais le Bouclier de ${p.pseudo} absorbe le -2 !`;
      bonusEvents.push({
        uid: p.uid,
        pseudo: p.pseudo,
        type: "shield",
        action: "used",
        text: `Bouclier de ${p.pseudo} brisé ! Face (-2) bloquée`
      });
    } else {
      const np = clamp(p.pos - 2);
      updates[`public/players/${p.uid}/pos`] = np;
      detail = "FACE ! -2 échelons !";
      checkRebound(entry, p.color, np, queue);
    }
  } else if (chosen.id === "bonusturn") {
    const bq = [...(pub.bonusTurnQueue || []), p.uid];
    updates["public/bonusTurnQueue"] = bq;
  }

  updates["public/wheelQueue"] = queue;
  updates["public/activeWheel"] = {
    uid: p.uid,
    pseudo: p.pseudo,
    type: entry.type,
    effect: chosen,
    detail,
    bonusEvents
  };

  await getRoomRef(roomId).update(updates);
  return { ok: true, phase: "WHEELS", effect: chosen, bonusEvents };
}

function checkRebound(entry, color, newPos, queue) {
  if (entry.isRebound || entry.test) return;
  const spec = LADDERS[color].special[newPos];
  if (spec) {
    queue.unshift({ uid: entry.uid, type: spec, posAtQueue: newPos, isRebound: true });
  }
}

// --- 8. VICTOIRE & TOUR SUIVANT (INCLUANT BONUS TURN FIFO) ---

async function checkVictoryAndNextTurn(roomId) {
  const room = await loadRoom(roomId);
  const pub = room.public;
  const playerIds = getOrderedPlayerIds(pub);

  const winners = playerIds.filter(u => pub.players[u].pos >= 20);
  if (winners.length > 0) {
    await getRoomRef(roomId).update({
      "public/phase": "VICTORY",
      "public/winners": winners,
      "public/activeWheel": null,
      "public/updatedAt": Date.now()
    });
    return { ok: true, phase: "VICTORY", winners };
  }

  let nextTurnIndex = (pub.turnIndex || 0) + 1;
  let bonusQueue = [...(pub.bonusTurnQueue || [])];
  let nextActiveUid;
  let triggeredBonusTurn = false;

  if (nextTurnIndex >= playerIds.length) {
    if (bonusQueue.length > 0) {
      nextActiveUid = bonusQueue.shift();
      nextTurnIndex = playerIds.length;
      triggeredBonusTurn = true;
    } else {
      nextTurnIndex = 0;
      nextActiveUid = playerIds[0];
    }
  } else {
    nextActiveUid = playerIds[nextTurnIndex];
  }

  const bag = (room.secrets && room.secrets.gameBag) || Object.keys(MINIGAMES).map(Number);
  const { choices, nextBag } = drawTwoGames(bag);
  const nextRoundNumber = (pub.roundNumber || 0) + 1;

  const bonusPseudo = (pub.players[nextActiveUid] && pub.players[nextActiveUid].pseudo) || "Joueur";
  const nextRound = {
    roundId: `r${nextRoundNumber}_${Date.now()}`,
    activeUid: nextActiveUid,
    choices,
    isBonusTurn: triggeredBonusTurn,
    bonusTurnNotice: triggeredBonusTurn ? `⚡ Tour Bonus de ${bonusPseudo} !` : null,
    bonusEvents: triggeredBonusTurn ? [{
      uid: nextActiveUid,
      pseudo: bonusPseudo,
      type: "bonusturn",
      action: "used",
      text: `${bonusPseudo} utilise son Tour Bonus !`
    }] : [],
    deadline: Date.now() + 10000
  };

  await getRoomRef(roomId).update({
    "public/phase": "CHOOSE_GAME",
    "public/turnIndex": nextTurnIndex,
    "public/bonusTurnQueue": bonusQueue,
    "public/roundNumber": nextRoundNumber,
    "public/activeWheel": null,
    "public/currentRound": nextRound,
    "secrets/gameBag": nextBag,
    "public/updatedAt": Date.now()
  });

  return { ok: true, phase: "CHOOSE_GAME", nextActiveUid, isBonusTurn: triggeredBonusTurn };
}
