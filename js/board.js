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
    containerEl.style.minHeight = "480px";
    containerEl.style.backgroundImage = `url('${cfg.assets.background}')`;
    containerEl.style.backgroundSize = "cover";
    containerEl.style.backgroundPosition = "center";
    containerEl.style.borderRadius = "16px";
    containerEl.style.display = "flex";
    containerEl.style.justifyContent = "space-around";
    containerEl.style.alignItems = "flex-end";
    containerEl.style.padding = "20px 10px";
    containerEl.style.overflow = "hidden";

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
      lane.style.height = "440px";
      lane.style.width = "90px";
      lane.style.display = "flex";
      lane.style.flexDirection = "column";
      lane.style.alignItems = "center";
      lane.style.justifyContent = "flex-end";

      // Image de l'échelle
      const ladderImg = document.createElement("img");
      ladderImg.src = cfg.assets.ladder(colorKey);
      ladderImg.alt = `Échelle ${colorKey}`;
      ladderImg.style.height = "100%";
      ladderImg.style.width = "auto";
      ladderImg.style.objectFit = "contain";
      lane.appendChild(ladderImg);

      // Image du pion
      const pionImg = document.createElement("img");
      pionImg.src = cfg.assets.pion(colorKey);
      pionImg.alt = p.name;
      pionImg.style.position = "absolute";
      pionImg.style.left = "50%";
      pionImg.style.bottom = `${bottomPct}%`;
      pionImg.style.transform = "translateX(-50%)";
      pionImg.style.width = p.isActive ? "54px" : "44px";
      pionImg.style.transition = "bottom 0.3s ease, width 0.2s ease";
      pionImg.style.filter = p.isActive ? "drop-shadow(0 0 10px #fff)" : "none";
      lane.appendChild(pionImg);

      // Nom du joueur sous l'échelle
      const label = document.createElement("div");
      label.textContent = `${p.name} (${tile}/${maxPos})`;
      label.style.position = "absolute";
      label.style.bottom = "-2px";
      label.style.background = "rgba(0,0,0,0.75)";
      label.style.color = "#fff";
      label.style.padding = "2px 8px";
      label.style.borderRadius = "8px";
      label.style.fontSize = "12px";
      label.style.fontWeight = "bold";
      label.style.whiteSpace = "nowrap";
      lane.appendChild(label);

      containerEl.appendChild(lane);
    });
  }

  async function animateMove(startTile, steps, onStep) {
    const maxTile = cfg.board.maxPos || 20;
    let current = startTile;

    for (let i = 0; i < steps; i++) {
      if (current >= maxTile) break;
      current += 1;
      if (window.PartyAudio && window.PartyAudio.step) window.PartyAudio.step();
      if (typeof onStep === "function") {
        await onStep(current, i + 1, steps);
      }
      await new Promise((r) => setTimeout(r, 320));
    }
    return current;
  }

  async function spinWheel(wheelEl, totalSegments, targetIndex, durationMs = 2200) {
    if (!wheelEl) return targetIndex;
    const segAngle = 360 / totalSegments;
    const extraTurns = 4 * 360;
    const finalAngle = extraTurns + (360 - targetIndex * segAngle - segAngle / 2);

    wheelEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.15, 0.85, 0.25, 1)`;
    wheelEl.style.transform = `rotate(${finalAngle}deg)`;

    const tickInterval = setInterval(() => {
      if (window.PartyAudio && window.PartyAudio.wheelTick) window.PartyAudio.wheelTick();
    }, 180);

    await new Promise((r) => setTimeout(r, durationMs));
    clearInterval(tickInterval);

    return targetIndex;
  }

  function resolveSpecialTile(tileType, players, activePlayerId) {
    const list = window.PARTY_DATA?.specialTiles?.[tileType];
    if (!list || !list.length) {
      return {
        type: tileType,
        title: tileType === "bonus" ? "Case Bonus !" : tileType === "trap" ? "Case Piège !" : "Événement !",
        description: tileType === "bonus" ? "+2 points !" : tileType === "trap" ? "-2 points !" : "+1 point pour tous !",
        effects: { [activePlayerId]: tileType === "bonus" ? 2 : tileType === "trap" ? -2 : 1 }
      };
    }

    const picked = list[Math.floor(Math.random() * list.length)];
    const effects = {};

    if (tileType === "bonus") {
      if (window.PartyAudio && window.PartyAudio.bonus) window.PartyAudio.bonus();
      effects[activePlayerId] = picked.points ?? 2;
    } else if (tileType === "trap") {
      if (window.PartyAudio && window.PartyAudio.trap) window.PartyAudio.trap();
      effects[activePlayerId] = picked.points ?? -2;
    } else if (tileType === "event") {
      if (window.PartyAudio && window.PartyAudio.event) window.PartyAudio.event();
      if (picked.target === "all") {
        players.forEach((p) => {
          effects[p.id] = picked.points ?? 1;
        });
      } else if (picked.target === "others") {
        players.forEach((p) => {
          if (p.id !== activePlayerId) effects[p.id] = picked.points ?? -1;
        });
      } else {
        effects[activePlayerId] = picked.points ?? 1;
      }
    }

    return {
      type: tileType,
      title: picked.title || "Effet spécial",
      description: picked.description || "",
      effects
    };
  }

  return {
    getTileInfo,
    renderBoard,
    animateMove,
    spinWheel,
    resolveSpecialTile
  };
})();
