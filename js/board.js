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
    red:       { bonus: [4, 12], event: 8,  trap: 16 },
    orange:    { bonus: [4, 11], event: 8,  trap: 15 },
    yellow:    { bonus: [4, 12], event: 8,  trap: 16 },
    olive:     { bonus: [3, 11], event: 7,  trap: 15 },
    darkgreen: { bonus: [3, 11], event: 7,  trap: 15 },
    cyan:      { bonus: [4, 12], event: 8,  trap: 16 },
    darkblue:  { bonus: [3, 11], event: 7,  trap: 15 },
    purple:    { bonus: [4, 12], event: 8,  trap: 16 },
    magenta:   { bonus: [7, 15], event: 11, trap: 3  },
    pink:      { bonus: [3, 11], event: 7,  trap: 15 }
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
      { id: "swap",              label: "Échange de places" },
      { id: "elevator",          label: "Ascenseur général (+1 pour tous)" },
      { id: "quake",             label: "Tremblement de terre (-1 pour les autres)" },
      { id: "pickpocket",        label: "Pickpocket (vol 1 échelon au leader)" },
      { id: "double_or_nothing", label: "Quitte ou double (+2 / -2)" },
      { id: "bonus_turn",        label: "Tour bonus" }
    ]
  };

  /* Historique anti-répétition (réinitialisé à chaque partie) */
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

  /* ---------- Rendu du plateau (TV) ---------- */
  function renderBoard(containerEl, players) {
    if (!containerEl) return;
    containerEl.innerHTML = "";
    containerEl.className = "board-ladders";

    // Hauteur calculée à partir du parent, indépendante du CSS
    const parent = containerEl.parentElement;
    const h = Math.max(420, (parent ? parent.clientHeight : window.innerHeight) - 40);
    containerEl.style.cssText = [
      "position:relative",
      "display:flex",
      "justify-content:space-evenly",
      "align-items:flex-end",
      "width:100%",
      `height:${h}px`,
      "min-height:420px",
      "padding:10px 20px",
      "box-sizing:border-box"
    ].join(";");

    (players || []).forEach((p) => {
      const colorKey = p.colorKey || "red";
      const colorCfg = cfg.colors[colorKey] || cfg.colors.red;
      const ladderSrc = cfg.assets.ladder(colorKey);
      const pionSrc = cfg.assets.pion(colorKey);
      const tile = Math.max(0, Math.min(MAX_POS, p.tile ?? 0));
      const pct = (tile / MAX_POS) * 100;

      const col = document.createElement("div");
      col.style.cssText = "position:relative;height:100%;width:clamp(60px,9vw,130px);";

      const lane = document.createElement("div");
      lane.style.cssText = [
        "position:absolute",
        "left:0",
        "right:0",
        "bottom:50px",
        "top:0",
        `background-image:url('${ladderSrc}')`,
        "background-size:contain",
        "background-repeat:no-repeat",
        "background-position:center bottom"
      ].join(";");

      const pion = document.createElement("img");
      pion.src = pionSrc;
      pion.alt = p.name || "";
      pion.className = "pion-img";
      pion.style.cssText = [
        "position:absolute",
        "left:50%",
        "transform:translateX(-50%)",
        "height:56px",
        "width:auto",
        "z-index:5",
        "transition:bottom 0.5s ease-out",
        `bottom:calc(50px + ${pct}% * (100% - 50px - 56px) / 100%)`
      ].join(";");

      const label = document.createElement("div");
      label.style.cssText = [
        "position:absolute",
        "left:0",
        "right:0",
        "bottom:0",
        "height:44px",
        "display:flex",
        "flex-direction:column",
        "align-items:center",
        "justify-content:center",
        "background:rgba(15,23,42,0.9)",
        "border-radius:10px",
        "color:#fff",
        "font-size:0.8rem",
        "font-weight:700",
        "text-align:center"
      ].join(";");
      label.innerHTML = `<span>${p.name || "Joueur"}</span><span style="color:#94a3b8;font-weight:500">Échelon ${tile}/${MAX_POS}</span>`;

      col.appendChild(lane);
      col.appendChild(pion);
      col.appendChild(label);
      containerEl.appendChild(col);
    });
  }

  /* ---------- Déplacement pas à pas (plafonné à MAX_POS) ---------- */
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
     Retourne { category, wheelId, title, description, positions, scores, flags, bonusTurnPlayerId, rebounds }
     state = { players:[{id,name,tile,score,shield,doubleNext,noBetNext,colorKey}], activePlayerId }
  ---------------------------------------------------------- */
  function resolveWheel(category, state) {
    const wheel = spinWheel(category);
    const players = state.players;
    const active = players.find((p) => p.id === state.activePlayerId);
    const result = {
      wheelId: wheel.id,
      title: "",
      description: wheel.label,
      positions: {},
      scores: {},
      flags: {},
      bonusTurnPlayerId: null,
      rebounds: []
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
        if (!active.shield) setPos(active.id, curPos(active.id) - 2);
        else result.flags[active.id] = { shield: false };
        break;
      case "brake":
        result.title = "⚠️ Coup de frein !";
        if (!active.shield) result.flags[active.id] = { noBetNext: true };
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

    // Joueurs ayant atterri sur une case spéciale (rebond éventuel, max 1)
    Object.keys(result.positions).forEach((pid) => {
      const p = players.find((x) => x.id === pid);
      const info = getTileInfo(result.positions[pid], p?.colorKey || "red");
      if (info.type !== "normal") result.rebounds.push({ playerId: pid, type: info.type });
    });

    return { category, ...result };
  }

  /* ---------- Résolution de la case d'arrivée (déclenche la mini-roue) ---------- */
  function resolveSpecialTile(type, players, activePlayerId) {
    if (type === "bonus") return resolveWheel("bonus", { players, activePlayerId });
    if (type === "trap")  return resolveWheel("trap",  { players, activePlayerId });
    if (type === "event") return resolveWheel("event", { players, activePlayerId });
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
