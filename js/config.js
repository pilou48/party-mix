/* =========================================================
   PARTY MIX v2.0 — Configuration globale, Firebase & Plateau
   ========================================================= */

window.PartyConfig = {
  // Configuration Firebase Realtime Database (game-shot-5e9cf)
  firebase: {
    apiKey: "AIzaSyCj3jWrSpvUs1M3V-WAmGpE84_FTZpr49Q",
    authDomain: "game-shot-5e9cf.firebaseapp.com",
    databaseURL: "https://game-shot-5e9cf-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "game-shot-5e9cf",
    storageBucket: "game-shot-5e9cf.firebasestorage.app",
    messagingSenderId: "717107411669",
    appId: "1:717107411669:web:1eefdcbf051dc457be005c",
    measurementId: "G-2W458YPDBB"
  },

  // Chemins des assets PNG (encodés pour GitHub Pages)
  assets: {
    background: "./Party%20game%20assets/Background.png",
    ladder: (color) => `./Party%20game%20assets/Ladder-${color}.png`,
    pion: (color) => `./Party%20game%20assets/Pion-${color}.png`
  },

  // 10 couleurs disponibles & positions exactes des cases spéciales (échelons 1 à 20)
  colors: {
    red:       { label: "Rouge",      hex: "#ef4444", bonus: [4, 12], event: [8],  trap: [16] },
    orange:    { label: "Orange",     hex: "#f97316", bonus: [4, 11], event: [8],  trap: [15] },
    yellow:    { label: "Jaune",      hex: "#eab308", bonus: [4, 12], event: [8],  trap: [16] },
    olive:     { label: "Olive",      hex: "#84cc16", bonus: [3, 11], event: [7],  trap: [15] },
    darkgreen: { label: "Vert foncé", hex: "#15803d", bonus: [3, 11], event: [7],  trap: [15] },
    cyan:      { label: "Cyan",       hex: "#06b6d4", bonus: [4, 12], event: [8],  trap: [16] },
    darkblue:  { label: "Bleu foncé", hex: "#1d4ed8", bonus: [3, 11], event: [7],  trap: [15] },
    purple:    { label: "Violet",     hex: "#9333ea", bonus: [4, 12], event: [8],  trap: [16] },
    magenta:   { label: "Magenta",    hex: "#d946ef", bonus: [7, 15], event: [11], trap: [3]  },
    pink:      { label: "Rose",       hex: "#ec4899", bonus: [3, 11], event: [7],  trap: [15] }
  },

  // Constantes du plateau & chronos (en ms)
  board: {
    minPos: 0,
    maxPos: 20,
    maxRebounds: 1,
    // Calibrage vertical des pions sur les PNG (en % depuis le bas du conteneur)
    bottomOffsetPercent: 4,
    topOffsetPercent: 92
  },

  timings: {
    bettingWindowMs: 5000,
    resultsDisplayMs: 4500,
    wheelSpinMs: 2800,
    targetSelectMs: 10000,
    pictionarySyncMs: 250 // Envoi groupé des tracés toutes les 250 ms
  },

  // Catalogue des 15 mini-jeux
  minigames: [
    { id: 1,  name: "Vérité du Groupe",          cat: "Social",    bet: false },
    { id: 2,  name: "Tu Connais tes Potes ?",    cat: "Social",    bet: false },
    { id: 3,  name: "Flappy Climb",              cat: "Solo",      bet: true  },
    { id: 4,  name: "Réflexe Éclair",            cat: "Solo",      bet: true  },
    { id: 5,  name: "Mémoire 9 Cartes",          cat: "Solo",      bet: true  },
    { id: 6,  name: "Le Chrono Aveugle",         cat: "Solo",      bet: true  },
    { id: 7,  name: "Piège des Couleurs",        cat: "Solo",      bet: true  },
    { id: 8,  name: "Calcul Express",            cat: "Solo",      bet: true  },
    { id: 9,  name: "Le Funambule",              cat: "Solo",      bet: true  },
    { id: 10, name: "Le Mime — Animaux",         cat: "Collectif", bet: false },
    { id: 11, name: "Pictionary — Objets",       cat: "Collectif", bet: false },
    { id: 12, name: "Quiz Buzzer Culture Gén.",  cat: "Collectif", bet: false },
    { id: 13, name: "Pierre-Feuille-Ciseaux",    cat: "Duel",      bet: true  },
    { id: 14, name: "Clavier Fou",               cat: "Duel",      bet: true  },
    { id: 15, name: "La Bombe",                  cat: "Survie",    bet: true  }
  ],

  storageKey: "partymix_session_v2"
};
