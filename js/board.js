/* =========================================================
   PARTY MIX v2.0 — Plateau, cases spéciales & mini-roues
   Règles : Bonus (★) / Piège (⚠️) / Événement (?) avec
   anti-répétition, rebond max 1 par joueur et par manche.
   ========================================================= */

window.PartyBoard = (() => {
  const cfg = window.PartyConfig;
  const MAX_POS = (cfg.board && cfg.board.maxPos) || 20;

  /* ---------- Cases spéciales par couleur (cahier des charges §4) ---------- */
  const SPECIAL_TILES = {
    red:      { bonus: [4, 12], event: 8,  trap: 16 },
    orange:   { bonus: [4, 11], event: 8,  trap: 15 },
    yellow:   { bonus: [4, 12], event: 8,  trap: 16 },
    olive:    { bonus: [3, 11], event: 7,  trap: 15 },
    darkgreen:{ bonus: [3, 11], event: 7,  trap: 15 },
    cyan:     { bonus: [4, 12], event: 8,  trap: 16 },
    darkblue: { bonus: [3, 11], event: 7,  trap: 15 },
    purple:   { bonus: [4, 12], event: 8,  trap: 16 },
    magenta:  { bonus: [7, 15], event: 11, trap: 3 },
    pink:     { bonus: [3, 11], event: 7,  trap: 15 }
  };

  /* ---------- Mini-roues : contenu des effets ---------- */
  const WHEELS = {
    bonus: [
      { id: "boost",  label: "Coup de boost (+1 échelon)" },
      { id: "double", label: "Double Mise (x+1 à la prochaine manche)" },
      { id: "shield", label: "Bouclier (annule le prochain recul)" }
    ],
    trap: [
      { id: "slide",    label: "Glissade (-2 échelons)" },
      { id: "brake",    label: "Coup de frein (pas de pari 1 manche)" },
      { id: "poisoned", label: "Cadeau empoisonné (-1 pour toi, +1 pour le dernier)" }
    ],
    event: [
      { id: "swap",     label: "Échange de places" },
      { id: "elevator", label: "Ascenseur général (+1 pour tous)" },
      { id: "quake",    label: "Tremblement de terre (-1 pour les autres)" },
      { id: "pickpocket", label: "Pickpocket (vol 1 échelon au leader)" },
      { id: "double_or_nothing", label: "Quitte ou double (+2 / -2)" },
      { id: "bonus_turn", label: "Tour bonus" }
    ]
  };

  /* Historique anti-répétition (mémorisé par la TV, réinitialisé à chaque partie) */
  const wheelHistory = { bonus: null, trap: null, event: null };

  function resetHistory() {
    wheelHistory.bonus = null;
    wheelHistory.trap = null;
    wheelHistory.event = null;
  }

  /* Tirage équiprobable en excluant le dernier effet de la même catégorie */
  function spinWheel(category) {
    const list = WHEELS[category];
    const candidates = list.filter((w) => w.id !== wheelHistory[category]);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    wheelHistory[category] = pick.id;
    return pick;
  }

  /* ---------- Informations sur une case ---------- */
  function getTileInfo(index, colorKey = "red") {
    const spec = SPECIAL_TILES[colorKey] || SPECIAL_TILES.red;
    let type = "normal";
    if (spec.bonus.includes(index)) type = "bonus";
    else if (spec.event === index) type = "event";
    else if (spec.trap === index) type = "trap";
    return { index, type };
  }

  /* ---------- Rendu (conservé de la version précédente, taille adaptative) ---------- */
  function renderBoard(containerEl, players) {
    if (!containerEl) return;
    containerEl.innerHTML = "";
    containerEl.classList.add("board-stage");
    containerEl.style.position = "relative";
    containerEl.style.width = "100%";
    containerEl.style.height = "calc(100vh - 80px)";
    containerEl.style.minHeight = "420px";
    containerEl.style.backgroundImage = `url('${cfg.assets.background}')`;
    containerEl.style.backgroundSize = "cover";
    containerEl.style.backgroundPosition = "center";
    containerEl.style.borderRadius = "16px";
    containerEl.style.display = "flex";
    containerEl.style.justifyContent = "space-around";
    containerEl.style.alignItems = "flex-end";
    containerEl.style.padding = "2vh 2vw";

    (players || []).forEach((p) => {
      const colorKey = p.colorKey || "red";
      const colorCfg = cfg.colors[colorKey] || cfg.colors.red;
      const tile = p.tile ?? 0;
      const pct = (tile / MAX_POS) * 100;

      const lane = document.createElement("div");
      lane.className = "ladder-lane";
      lane.style.position = "relative";
      lane.style.height = "84%";
      lane.style.width = "clamp(40px, 7vw, 90px)";
      lane.style.backgroundImage = `url('${colorCfg.ladder}')`;
      lane.style.backgroundSize = "contain";
      lane.style.backgroundRepeat = "no-repeat";
      lane.style.backgroundPosition = "center";

      const pionImg = document.createElement("img");
      pionImg.src = colorCfg.pion;
      pionImg.alt = p.name || "";
      pionImg.className = "pion";
      pionImg.style.position = "absolute";
      pionImg.style.left = "50%";
      pionImg.style.transform = "translateX(-50%)";
      pionImg.style.bottom = `${pct}%`;
      pionImg.style.height = "clamp(28px, 5vh, 56px)";
      pionImg.style.width = "auto";
      pionImg.style.transition = "bottom 0.35s ease-out";
      pionImg.style.zIndex = "5";
      pionImg.style.filter = "drop-shadow(0 4px 6px rgba(0,0,0,0.45))";
      lane.appendChild(pionImg);

      containerEl.appendChild(lane);
    });
  }

  /* ---------- Déplacement pas à pas (plafonné à 20, plancher 0) ---------- */
  async function animateMove(startTile, steps, onStep) {
    let current = startTile;
    for (let i = 0; i < steps; i++) {
      if (current >= MAX_POS) break;
      current++;
      if (onStep) await onStep(current);
      if (window.PartyAudio && window.PartyAudio.step) window.PartyAudio.step();
      await new Promise((r) => setTimeout(r, 320));
    }
    return current;
  }

  /* ---------- Application d'un effet de mini-roue ----------
     Retourne { positions: {pid: newTile}, scores: {pid: delta}, shields, doubles, skipBets, title, description }
     `state` = { players:[{id,tile,score,shield,doubleNext,noBetNext,colorKey}], activePlayerId }
  ---------------------------------------------------------- */
  function resolveWheel(category, state) {
    const wheel = spinWheel(category);
    const players = state.players;
    const active = players.find((p) => p.id === state.activePlayerId);
    const result = {
      wheelId: wheel.id,
      title: "",
      description: wheel.label,
      positions: {},   // nouvelles positions d'échelle
      scores: {},      // deltas de points
      flags: {},       // { pid: { shield, doubleNext, noBetNext } }
      bonusTurnPlayerId: null,
      rebounds: []     // joueurs ayant atterri sur une case spéciale (rebond max 1)
    };

    const clamp = (v) => Math.max(0, Math.min(MAX_POS, v));
    const setPos = (pid, v) => (result.positions[pid] = clamp(v));
    const curPos = (pid) => (result.positions[pid] ?? players.find((p) => p.id === pid)?.tile ?? 0);

    switch (wheel.id) {
      /* ----- BONUS ----- */
      case "boost":
        result.title = "⭐ Coup de boost !";
        setPos(active.id, curPos(active.id) + 1);
        break;
      case "double":
        result.title = "⭐ Double Mise !";
        result.flags[active.id] = { doubleNext: true };
        break;
      case "shield":
        result.title = "⭐ Bouclier !";
        result.flags[active.id] = { shield: true };
        break;

      /* ----- PIÈGE ----- */
      case "slide":
        result.title = "⚠️ Glissade !";
        if (!(active.shield)) setPos(active.id, curPos(active.id) - 2);
        else result.flags[active.id] = { shield: false };
        break;
      case "brake":
        result.title = "⚠️ Coup de frein !";
        if (!(active.shield)) result.flags[active.id] = { noBetNext: true };
        else result.flags[active.id] = { shield: false };
        break;
      case "poisoned": {
        result.title = "⚠️ Cadeau empoisonné !";
        if (!active.shield) setPos(active.id, curPos(active.id) - 1);
        else result.flags[active.id] = { shield: false };
        const others = players.filter((p) => p.id !== active.id);
        const last = [...others].sort((a, b) => (a.tile ?? 0) - (b.tile ?? 0))[0];
        if (last) setPos(last.id, curPos(last.id) + 1);
        break;
      }

      /* ----- ÉVÉNEMENT ----- */
      case "swap": {
        result.title = "❓ Échange de places !";
        const others = players.filter((p) => p.id !== active.id);
        if (others.length > 0) {
          const target = others[Math.floor(Math.random() * others.length)];
          const a = curPos(active.id);
          const b = curPos(target.id);
          setPos(active.id, b);
          setPos(target.id, a);
          result.description = `${active.name} échange avec ${target.name} !`;
        }
        break;
      }
      case "elevator":
        result.title = "❓ Ascenseur général !";
        players.forEach((p) => setPos(p.id, curPos(p.id) + 1));
        break;
      case "quake":
        result.title = "❓ Tremblement de terre !";
        players.filter((p) => p.id !== active.id).forEach((p) => {
          if (p.shield) result.flags[p.id] = { shield: false };
          else setPos(p.id, curPos(p.id) - 1);
        });
        break;
      case "pickpocket": {
        result.title = "❓ Pickpocket !";
        const leader = [...players].filter((p) => p.id !== active.id)
          .sort((a, b) => (b.tile ?? 0) - (a.tile ?? 0))[0];
        if (leader && (leader.tile ?? 0) > (active.tile ?? 0)) {
          setPos(leader.id, curPos(leader.id) - 1);
          setPos(active.id, curPos(active.id) + 1);
        } else {
          setPos(active.id, curPos(active.id) + 1);
        }
        break;
      }
      case "double_or_nothing": {
        result.title = "❓ Quitte ou double !";
        const win = Math.random() < 0.5;
        result.description = win ? "Pile : +2 échelons !" : "Face : -2 échelons !";
        if (win) setPos(active.id, curPos(active.id) + 2);
        else if (!active.shield) setPos(active.id, curPos(active.id) - 2);
        else result.flags[active.id] = { shield: false };
        break;
      }
      case "bonus_turn":
        result.title = "❓ Tour bonus !";
        result.bonusTurnPlayerId = active.id;
        break;
    }

    // Mémorise les joueurs qui ont atterri sur une case spéciale (rebond éventuel)
    Object.keys(result.positions).forEach((pid) => {
      const p = players.find((x) => x.id === pid);
      const info = getTileInfo(result.positions[pid], p?.colorKey || "red");
      if (info.type !== "normal") result.rebounds.push({ playerId: pid, type: info.type });
    });

    return { category, ...result };
  }

  /* ---------- Résolution de la case d'arrivée (déclenche la mini-roue) ---------- */
  function resolveSpecialTile(type, players, activePlayerId) {
    if (type === "bonus") return { category: "bonus", ...resolveWheel("bonus", { players, activePlayerId }) };
    if (type === "trap")  return { category: "trap",  ...resolveWheel("trap",  { players, activePlayerId }) };
    if (type === "event") return { category: "event", ...resolveWheel("event", { players, activePlayerId }) };
    return null;
  }

  return {
    SPECIAL_TILES,
    WHEELS,
    getTileInfo,
    renderBoard,
    animateMove,
    resolveSpecialTile,
    resetHistory
  };
})();
