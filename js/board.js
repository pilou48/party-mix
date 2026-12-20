/* =========================================================
   PARTY MIX v2.0 — Plateau, Pions, Roue & Cases Spéciales
   ========================================================= */

window.PartyBoard = (() => {
  const cfg = window.PartyConfig;

  function getTileInfo(index) {
    const tiles = cfg.board.tiles || [];
    const safeIdx = Math.max(0, Math.min(tiles.length - 1, index));
    return tiles[safeIdx] || { index: safeIdx, type: "normal", x: 50, y: 50 };
  }

  function renderBoard(containerEl, players, options = {}) {
    if (!containerEl) return;
    const { showCalibration = false } = options;

    containerEl.innerHTML = "";
    containerEl.classList.add("board-stage");

    // Image du plateau
    const img = document.createElement("img");
    img.src = cfg.assets.boardImage;
    img.alt = "Plateau Party Mix";
    img.className = "board-image";
    containerEl.appendChild(img);

    // Calque optionnel de calibrage (numéros de cases)
    if (showCalibration) {
      (cfg.board.tiles || []).forEach((tile) => {
        const dot = document.createElement("div");
        dot.className = `tile-debug-dot tile-${tile.type}`;
        dot.style.left = `${tile.x}%`;
        dot.style.top = `${tile.y}%`;
        dot.textContent = tile.index;
        containerEl.appendChild(dot);
      });
    }

    // Regrouper les joueurs par case pour éviter qu'ils se superposent
    const byTile = {};
    (players || []).forEach((p) => {
      const idx = p.tile ?? 0;
      if (!byTile[idx]) byTile[idx] = [];
      byTile[idx].push(p);
    });

    const offsets = [
      { dx: -1.8, dy: -1.8 },
      { dx: 1.8, dy: -1.8 },
      { dx: -1.8, dy: 1.8 },
      { dx: 1.8, dy: 1.8 },
      { dx: 0, dy: -2.6 },
      { dx: 0, dy: 2.6 },
      { dx: -2.6, dy: 0 },
      { dx: 2.6, dy: 0 }
    ];

    Object.keys(byTile).forEach((tileIdxStr) => {
      const tile = getTileInfo(Number(tileIdxStr));
      const group = byTile[tileIdxStr];

      group.forEach((p, i) => {
        const off = group.length === 1 ? { dx: 0, dy: 0 } : offsets[i % offsets.length];
        const pawn = document.createElement("div");
        pawn.className = "board-pawn" + (p.isActive ? " active-pawn" : "");
        pawn.style.left = `${tile.x + off.dx}%`;
        pawn.style.top = `${tile.y + off.dy}%`;
        pawn.style.backgroundColor = p.colorHex || p.color || "#ff4d6d";
        pawn.title = p.name;

        const label = document.createElement("span");
        label.className = "pawn-initial";
        label.textContent = (p.name || "?").slice(0, 2).toUpperCase();
        pawn.appendChild(label);

        containerEl.appendChild(pawn);
      });
    });
  }

  async function animateMove(startTile, steps, onStep) {
    const maxTile = (cfg.board.tiles || []).length - 1;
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
        title: "Case normale",
        description: "Rien de spécial ici.",
        effects: {}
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
