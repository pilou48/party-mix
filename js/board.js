/* =========================================================
   PARTY MIX v2.0 — Plateau (Échelles & Pions), Roue & Cases
   ========================================================= */

window.PartyBoard = (() => {
  const cfg = window.PartyConfig;

  function getTileInfo(index, colorKey = "red") {
    const colorCfg = cfg.colors[colorKey] || cfg.colors.red;
    let type = "normal";
    if (colorCfg.bonus && colorCfg.bonus.includes(index)) type = "bonus";
    else if (colorCfg.event && colorCfg.event.includes(index)) type = "event";
    else if (colorCfg.trap && colorCfg.trap.includes(index)) type = "trap";

    return { index, type };
  }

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
    containerEl.style.overflow = "hidden";
    containerEl.style.boxSizing = "border-box";

    const maxPos = cfg.board.maxPos || 20;
    const minPct = cfg.board.bottomOffsetPercent ?? 4;
    const maxPct = cfg.board.topOffsetPercent ?? 92;

    (players || []).forEach((p) => {
      const colorKey = p.colorKey || "red";
      const tile = Math.max(0, Math.min(maxPos, p.tile ?? 0));
      const bottomPct = minPct + (tile / maxPos) * (maxPct - minPct);

      const lane = document.createElement("div");
      lane.className = "ladder-lane" + (p.isActive ? " active-lane" : "");
      lane.style.position = "relative";
      lane.style.height = "84%";
      lane.style.width = "clamp(55px, 9vw, 120px)";
      lane.style.display = "flex";
      lane.style.flexDirection = "column";
      lane.style.alignItems = "center";
      lane.style.justifyContent = "flex-end";

      // Nom du joueur au-dessus de l'échelle
      const label = document.createElement("div");
      label.textContent = p.name;
      label.style.position = "absolute";
      label.style.top = "-4vh";
      label.style.padding = "3px 10px";
      label.style.borderRadius = "12px";
      label.style.background = p.isActive ? (p.color || "#ef4444") : "rgba(15, 23, 42, 0.75)";
      label.style.color = "#fff";
      label.style.fontWeight = "bold";
      label.style.fontSize = "clamp(0.75rem, 1.5vw, 1.1rem)";
      label.style.whiteSpace = "nowrap";
      label.style.boxShadow = p.isActive ? "0 0 12px rgba(255,255,255,0.8)" : "none";
      lane.appendChild(label);

      // Image de l'échelle
      const ladderImg = document.createElement("img");
      ladderImg.src = cfg.assets.ladder(colorKey);
      ladderImg.alt = `Échelle ${colorKey}`;
      ladderImg.style.height = "100%";
      ladderImg.style.width = "auto";
      ladderImg.style.maxWidth = "100%";
      ladderImg.style.objectFit = "contain";
      ladderImg.style.filter = p.isActive ? "drop-shadow(0 0 10px rgba(255,255,255,0.7))" : "none";
      lane.appendChild(ladderImg);

      // Image du pion
      const pionImg = document.createElement("img");
      pionImg.src = cfg.assets.pion(colorKey);
      pionImg.alt = p.name;
      pionImg.style.position = "absolute";
      pionImg.style.bottom = `${bottomPct}%`;
      pionImg.style.left = "50%";
      pionImg.style.transform = "translateX(-50%)";
      pionImg.style.height = "clamp(32px, 7vh, 72px)";
      pionImg.style.width = "auto";
      pionImg.style.transition = "bottom 0.35s ease-out";
      pionImg.style.zIndex = "5";
      pionImg.style.filter = "drop-shadow(0 4px 6px rgba(0,0,0,0.45))";
      lane.appendChild(pionImg);

      containerEl.appendChild(lane);
    });
  }

  async function animateMove(startTile, steps, onStep) {
    const maxPos = cfg.board.maxPos || 20;
    let current = startTile;
    for (let i = 0; i < steps; i++) {
      if (current >= maxPos) break;
      current++;
      if (onStep) await onStep(current);
      if (window.PartyAudio && window.PartyAudio.step) window.PartyAudio.step();
      await new Promise((r) => setTimeout(r, 320));
    }
    return current;
  }

  function resolveSpecialTile(type, players, activePlayerId) {
    const effects = {};
    if (type === "bonus") {
      effects[activePlayerId] = 2;
      return {
        title: "⭐ Case Bonus !",
        description: "Le joueur actif gagne +2 points !",
        effects
      };
    }
    if (type === "trap") {
      effects[activePlayerId] = -2;
      return {
        title: "⚠️ Case Piège !",
        description: "Le joueur actif perd 2 points !",
        effects
      };
    }
    if (type === "event") {
      (players || []).forEach((p) => {
        effects[p.id] = 1;
      });
      return {
        title: "❓ Événement !",
        description: "Tout le monde gagne +1 point !",
        effects
      };
    }
    return { title: "", description: "", effects };
  }

  return {
    getTileInfo,
    renderBoard,
    animateMove,
    resolveSpecialTile
  };
})();
