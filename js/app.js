/* =========================================================
   PARTY MIX v2.0 — Orchestrateur Principal (TV Hôte & Mobile)
   Lot 1 : cases spéciales réelles, barème, victoire ex æquo
   ========================================================= */

(() => {
  const cfg = window.PartyConfig;
  const MAX_POS = (cfg.board && cfg.board.maxPos) || 20;

  if (!firebase.apps.length) {
    firebase.initializeApp(cfg.firebase);
  }
  const db = firebase.database();

  const screens = {
    home: document.getElementById("screen-home"),
    host: document.getElementById("screen-host"),
    player: document.getElementById("screen-player")
  };

  let role = null;
  let roomCode = null;
  let roomRef = null;
  let playerId = null;
  let currentRoomState = null;

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      if (!el) return;
      if (key === name) el.classList.remove("hidden");
      else el.classList.add("hidden");
    });
  }

  function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function getPlayersArray(playersObj) {
    if (!playersObj) return [];
    return Object.values(playersObj)
      .filter((p) => p && p.id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  const clamp = (v) => Math.max(0, Math.min(MAX_POS, v));

  /* =========================================================
     ACCUEIL & SÉLECTEUR DE COULEUR
     ========================================================= */
  const btnCreateRoom = document.getElementById("btn-create-room");
  const formJoin = document.getElementById("form-join");
  const inputRoomCode = document.getElementById("input-room-code");
  const inputPlayerName = document.getElementById("input-player-name");
  const inputPlayerColor = document.getElementById("input-player-color");
  const colorPickerEl = document.getElementById("color-picker");

  if (colorPickerEl && cfg.colors) {
    const colorKeys = Object.keys(cfg.colors);
    colorPickerEl.innerHTML = "";
    colorKeys.forEach((key, idx) => {
      const c = cfg.colors[key];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch" + (idx === 0 ? " selected" : "");
      btn.style.backgroundColor = c.hex;
      btn.style.width = "36px";
      btn.style.height = "36px";
      btn.style.borderRadius = "50%";
      btn.style.border = idx === 0 ? "3px solid #fff" : "2px solid transparent";
      btn.style.cursor = "pointer";
      btn.title = c.label;
      btn.dataset.color = key;
      btn.onclick = () => {
        colorPickerEl.querySelectorAll(".color-swatch").forEach((b) => {
          b.classList.remove("selected");
          b.style.border = "2px solid transparent";
        });
        btn.classList.add("selected");
        btn.style.border = "3px solid #fff";
        if (inputPlayerColor) inputPlayerColor.value = key;
      };
      colorPickerEl.appendChild(btn);
    });
    if (inputPlayerColor) inputPlayerColor.value = colorKeys[0];
  }

  const urlParams = new URLSearchParams(window.location.search);
  const urlRoom = urlParams.get("room");
  if (urlRoom && inputRoomCode) inputRoomCode.value = urlRoom.toUpperCase();

  if (btnCreateRoom) {
    btnCreateRoom.onclick = () => {
      if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
      startAsHost();
    };
  }

  if (formJoin) {
    formJoin.onsubmit = (e) => {
      e.preventDefault();
      if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
      const code = (inputRoomCode?.value || "").trim().toUpperCase();
      const name = (inputPlayerName?.value || "").trim() || "Joueur";
      const chosenColor = inputPlayerColor?.value || "red";
      if (code.length < 4) {
        alert("Entre un code de salle valide (4 caractères).");
        return;
      }
      joinAsPlayer(code, name, chosenColor);
    };
  }

  /* =========================================================
     MODE HÔTE (TV)
     ========================================================= */
  function startAsHost() {
    role = "host";
    roomCode = generateRoomCode();
    roomRef = db.ref(`party_rooms/${roomCode}`);

    const initialState = {
      code: roomCode,
      status: "lobby",
      turnIndex: 0,
      turnPhase: "roll",
      playedMinigames: [],
      lastMessage: "En attente des joueurs...",
      createdAt: Date.now()
    };

    roomRef.set(initialState).then(() => {
      showScreen("host");
      renderHostLobbyQR();
      listenHostRoom();
    });
  }

  function renderHostLobbyQR() {
    const codeEl = document.getElementById("host-room-code");
    const bigCodeEl = document.getElementById("host-lobby-code");
    if (codeEl) codeEl.textContent = roomCode;
    if (bigCodeEl) bigCodeEl.textContent = roomCode;

    const qrBox = document.getElementById("host-qrcode");
    if (qrBox && window.QRCode) {
      qrBox.innerHTML = "";
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      new QRCode(qrBox, { text: joinUrl, width: 180, height: 180 });
    }
  }

  function listenHostRoom() {
    const btnHostStart = document.getElementById("btn-host-start");
    const btnHostEnd = document.getElementById("btn-host-end");
    const btnHostReplay = document.getElementById("btn-host-replay");

    if (btnHostStart) {
      btnHostStart.onclick = () => {
        if (!currentRoomState) return;
        const players = getPlayersArray(currentRoomState.players);
        if (players.length < 2) {
          alert("Il faut au moins 2 joueurs !");
          return;
        }
        if (window.PartyAudio && window.PartyAudio.start) window.PartyAudio.start();
        if (window.PartyBoard && window.PartyBoard.resetHistory) window.PartyBoard.resetHistory();
        roomRef.update({
          status: "playing",
          turnIndex: 0,
          turnPhase: "roll",
          lastMessage: `C'est au tour de ${players[0].name} de lancer le dé !`
        });
      };
    }

    if (btnHostEnd) {
      btnHostEnd.onclick = () => {
        if (confirm("Terminer la partie ?")) {
          roomRef.update({ status: "finished", lastMessage: "Partie terminée." });
        }
      };
    }

    if (btnHostReplay) btnHostReplay.onclick = () => window.location.reload();

    roomRef.on("value", (snap) => {
      const state = snap.val();
      if (!state) return;
      currentRoomState = state;
      renderHost(state);
    });

    roomRef.child("turnAction").on("value", async (snap) => {
      const action = snap.val();
      if (!action || !currentRoomState) return;
      if (action.type === "roll" && currentRoomState.turnPhase === "roll") {
        await roomRef.child("turnAction").remove();
        handleHostRoll();
      }
    });
  }

  function renderHost(state) {
    const players = getPlayersArray(state.players);
    const activePlayer = players[state.turnIndex % Math.max(1, players.length)];

    const bannerEl = document.getElementById("host-phase-banner");
    if (bannerEl) bannerEl.textContent = state.lastMessage || "";

    const lobbyEl = document.getElementById("host-lobby");
    const gameEl = document.getElementById("host-game");
    const stageEl = document.getElementById("host-stage");
    const gameoverEl = document.getElementById("host-gameover");
    const btnHostStart = document.getElementById("btn-host-start");

    if (state.status === "lobby") {
      if (lobbyEl) lobbyEl.classList.remove("hidden");
      if (gameEl) gameEl.classList.add("hidden");

      const countEl = document.getElementById("host-player-count");
      if (countEl) countEl.textContent = players.length;

      const listEl = document.getElementById("host-lobby-players");
      if (listEl) {
        listEl.innerHTML = players
          .map(
            (p) => `
            <li class="lobby-player-item" style="border-left: 6px solid ${p.color || "#ef4444"}">
              <strong>${p.name}</strong> (${cfg.colors[p.colorKey]?.label || p.colorKey})
            </li>`
          )
          .join("");
      }
      if (btnHostStart) btnHostStart.disabled = players.length < 2;
    } else {
      if (lobbyEl) lobbyEl.classList.add("hidden");
      if (gameEl) gameEl.classList.remove("hidden");
    }

    const boardLadders = document.getElementById("board-ladders");
    if (boardLadders && window.PartyBoard && state.status !== "lobby") {
      const playersWithActive = players.map((p) => ({
        ...p,
        isActive: activePlayer && p.id === activePlayer.id
      }));
      window.PartyBoard.renderBoard(boardLadders, playersWithActive);
    }

    if (stageEl) {
      if (state.status === "minigame") stageEl.classList.remove("hidden");
      else stageEl.classList.add("hidden");
    }

    if (gameoverEl) {
      if (state.status === "finished") {
        gameoverEl.classList.remove("hidden");
        const rankingEl = document.getElementById("gameover-ranking");
        if (rankingEl) {
          const sorted = [...players].sort((a, b) => (b.tile ?? 0) - (a.tile ?? 0));
          rankingEl.innerHTML = sorted
            .map((p) => `<li><strong>${p.name}</strong> — Échelon ${p.tile ?? 0}/${MAX_POS} (${p.score ?? 0} pts)</li>`)
            .join("");
        }
      } else {
        gameoverEl.classList.add("hidden");
      }
    }
  }

  /* =========================================================
     TOUR DE JEU (phases du cahier des charges)
     ========================================================= */
  async function handleHostRoll() {
    try {
      const state = currentRoomState;
      const players = getPlayersArray(state.players);
      const activePlayer = players[state.turnIndex % players.length];
      if (!activePlayer) return;

      // 1. Lancer de dé
      const dice = Math.floor(Math.random() * 6) + 1;
      await roomRef.update({
        turnPhase: "moving",
        lastMessage: `🎲 ${activePlayer.name} a fait un ${dice} !`
      });

      // 2. Déplacement animé case par case
      const startTile = activePlayer.tile ?? 0;
      const finalTile = await window.PartyBoard.animateMove(startTile, dice, async (tileIdx) => {
        await roomRef.child(`players/${activePlayer.id}/tile`).set(tileIdx);
      });

      // 3. Résolution de la case d'arrivée (mini-roue si spéciale)
      const positions = {};
      players.forEach((p) => (positions[p.id] = p.tile ?? 0));
      positions[activePlayer.id] = finalTile;

      const scores = {};
      players.forEach((p) => (scores[p.id] = p.score ?? 0));
      const flags = {};
      players.forEach((p) => {
        flags[p.id] = { shield: !!p.shield, doubleNext: !!p.doubleNext, noBetNext: !!p.noBetNext };
      });

      const updates = {};
      const tileInfo = window.PartyBoard.getTileInfo(finalTile, activePlayer.colorKey || "red");
      let wheelResult = null;
      if (tileInfo.type !== "normal") {
        wheelResult = window.PartyBoard.resolveSpecialTile(tileInfo.type, players, activePlayer.id);
        if (wheelResult) {
          Object.entries(wheelResult.positions || {}).forEach(([pid, pos]) => (positions[pid] = clamp(pos)));
          Object.entries(wheelResult.scores || {}).forEach(([pid, s]) => (scores[pid] = s));
          Object.entries(wheelResult.flags || {}).forEach(([pid, f]) => (flags[pid] = { ...flags[pid], ...f }));
          updates.lastMessage = `${wheelResult.title} : ${wheelResult.description}`;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }

      // Rebond : une seule fois par joueur et par manche (positions déjà à jour)
      const rebounded = new Set();
      if (wheelResult && wheelResult.rebounds) {
        for (const r of wheelResult.rebounds) {
          if (rebounded.has(r.playerId)) continue;
          rebounded.add(r.playerId);
          const owner = players.find((p) => p.id === r.playerId);
          const pinfo = window.PartyBoard.getTileInfo(positions[r.playerId], owner?.colorKey || "red");
          if (pinfo.type !== "normal") {
            const sub = window.PartyBoard.resolveSpecialTile(pinfo.type, players, activePlayer.id);
            if (sub) {
              Object.entries(sub.positions || {}).forEach(([pid, pos]) => (positions[pid] = clamp(pos)));
              Object.entries(sub.scores || {}).forEach(([pid, s]) => (scores[pid] = s));
            }
          }
        }
      }

      // 4. Écriture de l'état plateau (positions, points, drapeaux)
      players.forEach((p) => {
        updates[`players/${p.id}/tile`] = clamp(positions[p.id]);
        updates[`players/${p.id}/score`] = Math.max(0, scores[p.id] ?? p.score ?? 0);
        updates[`players/${p.id}/shield`] = !!flags[p.id].shield;
        updates[`players/${p.id}/doubleNext`] = !!flags[p.id].doubleNext;
        updates[`players/${p.id}/noBetNext`] = !!flags[p.id].noBetNext;
      });
      await roomRef.update(updates);

      // 5. Victoire (ex æquo si plusieurs atteignent MAX_POS)
      const winners = players.filter((p) => clamp(positions[p.id]) >= MAX_POS);
      if (winners.length > 0) {
        const names = winners.map((w) => w.name).join(" et ");
        await roomRef.update({
          status: "finished",
          lastMessage: winners.length > 1 ? `🏆 Victoire partagée : ${names} !` : `🏆 ${names} atteint le sommet !`
        });
        if (window.PartyAudio && window.PartyAudio.win) window.PartyAudio.win();
        return;
      }

      // 6. Mini-jeu (si module disponible), sinon tour suivant
      if (window.PartyMiniGames && window.PartyMiniGames.pickMiniGame) {
        const played = state.playedMinigames || [];
        const { selected } = window.PartyMiniGames.pickMiniGame(played);

        await roomRef.update({
          status: "minigame",
          turnPhase: "minigame",
          playedMinigames: [...played, selected.id],
          lastMessage: `🎮 Mini-jeu : ${selected.name} !`
        });

        const freshPlayers = getPlayersArray(currentRoomState.players);
        window.PartyMiniGames.startHostMiniGame(
          selected,
          { roomRef, players: freshPlayers, activePlayerId: activePlayer.id },
          {
            onFinish: async (scoresDelta, summaryText) => {
              await applyMinigameResults(freshPlayers, scoresDelta, summaryText);
            }
          }
        );
      } else {
        await goToNextTurn(players, null);
      }
    } catch (err) {
      console.error("Erreur pendant le tour :", err);
      const players = getPlayersArray(currentRoomState.players);
      const nextTurn = (currentRoomState.turnIndex + 1) % Math.max(1, players.length);
      await roomRef.update({
        status: "playing",
        turnIndex: nextTurn,
        turnPhase: "roll",
        lastMessage: `Tour suivant : ${players[nextTurn]?.name || "..."}`
      });
    }
  }

  /* ---------- Barème : +2 / +1 / 0 / -1 avec principe de non-cumul ---------- */
  async function applyMinigameResults(players, scoresDelta, summaryText) {
    const updates = {};
    players.forEach((p) => {
      let delta = scoresDelta[p.id] || 0;

      // Pari raté (-1) : annulé si Bouclier, consommé
      if (delta === -1 && p.shield) {
        delta = 0;
        updates[`players/${p.id}/shield`] = false;
      }
      // Double Mise : +1 bonus si gain positif, puis consommé
      if (delta > 0 && p.doubleNext) {
        delta += 1;
        updates[`players/${p.id}/doubleNext`] = false;
      }

      const newTile = clamp((p.tile ?? 0) + delta);
      updates[`players/${p.id}/tile`] = newTile;
      updates[`players/${p.id}/score`] = (p.score ?? 0) + Math.max(0, delta);
    });

    // Victoire ex æquo après mini-jeu
    const winners = players.filter((p) => updates[`players/${p.id}/tile`] >= MAX_POS);
    if (winners.length > 0) {
      const names = winners.map((w) => w.name).join(" et ");
      await roomRef.update({
        ...updates,
        status: "finished",
        lastMessage: winners.length > 1 ? `🏆 Victoire partagée : ${names} !` : `🏆 ${names} atteint le sommet !`
      });
      if (window.PartyAudio && window.PartyAudio.win) window.PartyAudio.win();
      return;
    }

    await goToNextTurn(players, summaryText, updates);
  }

  async function goToNextTurn(players, summaryText = null, extraUpdates = {}) {
    const current = currentRoomState;
    const nextTurn = (current.turnIndex + 1) % players.length;
    const nextPlayer = players[nextTurn];
    const prefix = summaryText ? `${summaryText} — ` : "";
    await roomRef.update({
      ...extraUpdates,
      status: "playing",
      turnIndex: nextTurn,
      turnPhase: "roll",
      lastMessage: `${prefix}Tour de ${nextPlayer.name} !`
    });
  }

  /* =========================================================
     MODE JOUEUR (TÉLÉPHONE)
     ========================================================= */
  function joinAsPlayer(code, name, chosenColor) {
    role = "player";
    roomCode = code;
    roomRef = db.ref(`party_rooms/${roomCode}`);

    roomRef.once("value").then((snap) => {
      if (!snap.exists()) {
        alert("Salle introuvable ! Vérifie le code.");
        return;
      }

      const state = snap.val();
      const existingPlayers = getPlayersArray(state.players);
      const colorKey = cfg.colors[chosenColor] ? chosenColor : "red";
      const colorHex = cfg.colors[colorKey].hex;

      const newPlayerRef = roomRef.child("players").push();
      playerId = newPlayerRef.key;

      newPlayerRef
        .set({
          id: playerId,
          name,
          colorKey,
          color: colorHex,
          tile: 0,
          score: 0,
          shield: false,
          doubleNext: false,
          noBetNext: false,
          order: existingPlayers.length
        })
        .then(() => {
          showScreen("player");
          listenPlayerRoom();
        });
    });
  }

  function listenPlayerRoom() {
    const dotEl = document.getElementById("player-color-dot");
    const nameEl = document.getElementById("player-name-display");
    const posEl = document.getElementById("player-pos-display");
    const ctrlEl = document.getElementById("player-controller");
    const btnLeave = document.getElementById("btn-player-leave");

    if (btnLeave) btnLeave.onclick = () => window.location.reload();

    roomRef.on("value", (snap) => {
      const state = snap.val();
      if (!state) return;
      currentRoomState = state;

      const players = getPlayersArray(state.players);
      const me = state.players?.[playerId];
      const activePlayer = players[state.turnIndex % Math.max(1, players.length)];
      const isMyTurn = activePlayer && activePlayer.id === playerId;

      if (me) {
        if (dotEl) dotEl.style.backgroundColor = me.color || "#ef4444";
        if (nameEl) nameEl.textContent = me.name;
        if (posEl) posEl.textContent = me.tile ?? 0;
      }

      if (!ctrlEl) return;

      if (state.status === "lobby") {
        ctrlEl.innerHTML = `<div class="controller-placeholder"><p>En attente du lancement sur la TV...</p></div>`;
        return;
      }

      if (state.status === "minigame" && state.minigame && window.PartyMiniGames) {
        const mgDef = window.PartyMiniGames.getMiniGameById(state.minigame.id);
        window.PartyMiniGames.renderPlayerMiniGame(mgDef, state.minigame, {
          roomRef,
          playerId
        });
        return;
      }

      if (state.status === "finished") {
        ctrlEl.innerHTML = `<div class="controller-placeholder"><h3>🏆 Partie terminée ! Regarde la TV.</h3></div>`;
        return;
      }

      if (isMyTurn && state.turnPhase === "roll") {
        ctrlEl.innerHTML = `
          <div class="controller-placeholder">
            <button id="btn-roll-dice" class="btn btn-primary btn-lg" style="font-size:1.4rem; padding:20px 32px;">
              🎲 LANCER LE DÉ
            </button>
          </div>
        `;
        document.getElementById("btn-roll-dice").onclick = () => {
          if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
          roomRef.child("turnAction").set({
            type: "roll",
            playerId,
            at: Date.now()
          });
          ctrlEl.innerHTML = `<div class="controller-placeholder"><p>Lancer en cours...</p></div>`;
        };
      } else {
        ctrlEl.innerHTML = `<div class="controller-placeholder"><p>Tour de <b>${activePlayer ? activePlayer.name : "..."}</b>...</p></div>`;
      }
    });
  }
})();
