/* =========================================================
   PARTY MIX v2.0 — Orchestrateur Principal (TV Hôte & Mobile)
   ========================================================= */

(() => {
  const cfg = window.PartyConfig;

  // Initialisation Firebase
  if (!firebase.apps.length) {
    firebase.initializeApp(cfg.firebase);
  }
  const db = firebase.database();

  // Éléments DOM principaux
  const screens = {
    home: document.getElementById("screen-home"),
    host: document.getElementById("screen-host"),
    player: document.getElementById("screen-player")
  };

  let role = null; // "host" | "player"
  let roomCode = null;
  let roomRef = null;
  let playerId = null;
  let currentRoomState = null;

  function showScreen(name) {
    Object.values(screens).forEach((el) => el && el.classList.remove("active"));
    if (screens[name]) screens[name].classList.add("active");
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
    return Object.values(playersObj).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  /* =========================================================
     ACCUEIL & NAVIGATION
     ========================================================= */
  const btnCreateRoom = document.getElementById("btn-create-room");
  const btnJoinRoom = document.getElementById("btn-join-room");
  const inputRoomCode = document.getElementById("input-room-code");
  const inputPlayerName = document.getElementById("input-player-name");

  const urlParams = new URLSearchParams(window.location.search);
  const urlRoom = urlParams.get("room");
  if (urlRoom && inputRoomCode) {
    inputRoomCode.value = urlRoom.toUpperCase();
  }

  if (btnCreateRoom) {
    btnCreateRoom.onclick = () => {
      if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
      startAsHost();
    };
  }

  if (btnJoinRoom) {
    btnJoinRoom.onclick = () => {
      if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
      const code = (inputRoomCode?.value || "").trim().toUpperCase();
      const name = (inputPlayerName?.value || "").trim() || "Joueur";
      if (code.length < 4) {
        alert("Entre un code de salle valide (4 caractères).");
        return;
      }
      joinAsPlayer(code, name);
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
    if (codeEl) codeEl.textContent = roomCode;

    const qrBox = document.getElementById("host-qrcode");
    if (qrBox && window.QRCode) {
      qrBox.innerHTML = "";
      const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      new QRCode(qrBox, {
        text: joinUrl,
        width: 180,
        height: 180
      });
    }
  }

  function listenHostRoom() {
    const btnStartGame = document.getElementById("btn-start-game");
    if (btnStartGame) {
      btnStartGame.onclick = () => {
        if (!currentRoomState) return;
        const players = getPlayersArray(currentRoomState.players);
        if (players.length < 2) {
          alert("Il faut au moins 2 joueurs pour lancer la partie !");
          return;
        }
        if (window.PartyAudio && window.PartyAudio.start) window.PartyAudio.start();
        roomRef.update({
          status: "playing",
          turnIndex: 0,
          turnPhase: "roll",
          lastMessage: `C'est au tour de ${players[0].name} de lancer le dé !`
        });
      };
    }

    roomRef.on("value", (snap) => {
      const state = snap.val();
      if (!state) return;
      currentRoomState = state;

      const players = getPlayersArray(state.players);
      const activePlayer = players[state.turnIndex % Math.max(1, players.length)];

      // Mise à jour liste des joueurs / scores
      const scoreboardEl = document.getElementById("host-scoreboard");
      if (scoreboardEl) {
        scoreboardEl.innerHTML = players
          .map((p) => {
            const isActive = activePlayer && p.id === activePlayer.id && state.status === "playing";
            return `
              <div class="score-card ${isActive ? "active-turn" : ""}" style="border-left: 6px solid ${p.color || "#ef4444"}">
                <span class="score-name">${p.name}</span>
                <span class="score-pts">${p.score ?? 0} pts</span>
              </div>
            `;
          })
          .join("");
      }

      const msgEl = document.getElementById("host-status-msg");
      if (msgEl) msgEl.textContent = state.lastMessage || "";

      // Affichage du plateau TV (échelles & pions)
      const boardContainer = document.getElementById("host-board");
      if (boardContainer && window.PartyBoard) {
        const playersWithActive = players.map((p) => ({
          ...p,
          isActive: activePlayer && p.id === activePlayer.id
        }));
        window.PartyBoard.renderBoard(boardContainer, playersWithActive);
      }

      const lobbyPanel = document.getElementById("host-lobby-panel");
      const mgArea = document.getElementById("host-minigame-area");
      if (lobbyPanel) lobbyPanel.style.display = state.status === "lobby" ? "block" : "none";
      if (mgArea) mgArea.style.display = state.status === "minigame" ? "block" : "none";
    });

    // Écoute des actions de tour (lancer de dé)
    roomRef.child("turnAction").on("value", async (snap) => {
      const action = snap.val();
      if (!action || !currentRoomState) return;
      if (action.type === "roll" && currentRoomState.turnPhase === "roll") {
        await roomRef.child("turnAction").remove();
        handleHostRoll();
      }
    });
  }

  async function handleHostRoll() {
    const players = getPlayersArray(currentRoomState.players);
    const activePlayer = players[currentRoomState.turnIndex % players.length];
    if (!activePlayer) return;

    const dice = Math.floor(Math.random() * 6) + 1;
    await roomRef.update({
      turnPhase: "moving",
      lastMessage: `🎲 ${activePlayer.name} a fait un ${dice} !`
    });

    const startTile = activePlayer.tile ?? 0;
    const finalTile = await window.PartyBoard.animateMove(startTile, dice, async (tileIdx) => {
      await roomRef.child(`players/${activePlayer.id}/tile`).set(tileIdx);
    });

    const tileInfo = window.PartyBoard.getTileInfo(finalTile, activePlayer.colorKey || "red");

    // Case spéciale éventuelle
    if (tileInfo.type === "bonus" || tileInfo.type === "trap" || tileInfo.type === "event") {
      const res = window.PartyBoard.resolveSpecialTile(tileInfo.type, players, activePlayer.id);
      const updates = {};
      Object.entries(res.effects).forEach(([pid, delta]) => {
        const p = currentRoomState.players[pid];
        if (p) {
          updates[`players/${pid}/score`] = Math.max(0, (p.score ?? 0) + delta);
        }
      });
      updates.lastMessage = `${res.title} : ${res.description}`;
      await roomRef.update(updates);
      await new Promise((r) => setTimeout(r, 2000));
    }

    // Fin de plateau atteinte ?
    const maxTile = cfg.board.maxPos || 20;
    if (finalTile >= maxTile) {
      await roomRef.update({
        status: "finished",
        lastMessage: `🏆 ${activePlayer.name} atteint le sommet ! Fin de la partie !`
      });
      if (window.PartyAudio && window.PartyAudio.win) window.PartyAudio.win();
      return;
    }

    // Lancement du mini-jeu
    const played = currentRoomState.playedMinigames || [];
    const { selected } = window.PartyMiniGames.pickMiniGame(played);

    await roomRef.update({
      status: "minigame",
      turnPhase: "minigame",
      playedMinigames: [...played, selected.id],
      lastMessage: `🎮 Mini-jeu : ${selected.name} !`
    });

    window.PartyMiniGames.startHostMiniGame(
      selected,
      { roomRef, players, activePlayerId: activePlayer.id },
      {
        onFinish: async (scoresDelta, summaryText) => {
          const updates = {};
          players.forEach((p) => {
            const delta = scoresDelta[p.id] || 0;
            updates[`players/${p.id}/score`] = Math.max(0, (p.score ?? 0) + delta);
          });

          const nextTurn = (currentRoomState.turnIndex + 1) % players.length;
          const nextPlayer = players[nextTurn];
          updates.status = "playing";
          updates.turnIndex = nextTurn;
          updates.turnPhase = "roll";
          updates.lastMessage = `${summaryText} — Tour de ${nextPlayer.name} !`;

          await roomRef.update(updates);
        }
      }
    );
  }

  /* =========================================================
     MODE JOUEUR (MOBILE)
     ========================================================= */
  function joinAsPlayer(code, name) {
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
      const colorKeys = Object.keys(cfg.colors);
      const colorKey = colorKeys[existingPlayers.length % colorKeys.length];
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
          order: existingPlayers.length
        })
        .then(() => {
          showScreen("player");
          listenPlayerRoom();
        });
    });
  }

  function listenPlayerRoom() {
    const infoEl = document.getElementById("player-info");
    const controlsEl = document.getElementById("player-controls");
    const mgBox = document.getElementById("player-minigame-area");

    roomRef.on("value", (snap) => {
      const state = snap.val();
      if (!state) return;
      currentRoomState = state;

      const players = getPlayersArray(state.players);
      const me = state.players?.[playerId];
      const activePlayer = players[state.turnIndex % Math.max(1, players.length)];
      const isMyTurn = activePlayer && activePlayer.id === playerId;

      if (infoEl && me) {
        infoEl.innerHTML = `
          <div class="player-badge" style="background:${me.color || "#ef4444"}">${me.name}</div>
          <div class="player-score">Score : <b>${me.score ?? 0}</b> pts | Échelon : <b>${me.tile ?? 0}</b>/20</div>
        `;
      }

      if (state.status === "lobby") {
        if (controlsEl) controlsEl.innerHTML = `<p>En attente du lancement sur la TV...</p>`;
        if (mgBox) mgBox.innerHTML = "";
        return;
      }

      if (state.status === "minigame" && state.minigame) {
        if (controlsEl) controlsEl.innerHTML = "";
        const mgDef = window.PartyMiniGames.getMiniGameById(state.minigame.id);
        window.PartyMiniGames.renderPlayerMiniGame(mgDef, state.minigame, {
          roomRef,
          playerId
        });
        return;
      }

      if (mgBox) mgBox.innerHTML = "";

      if (state.status === "finished") {
        if (controlsEl) controlsEl.innerHTML = `<h3>🏆 Partie terminée ! Regarde la TV.</h3>`;
        return;
      }

      if (controlsEl) {
        if (isMyTurn && state.turnPhase === "roll") {
          controlsEl.innerHTML = `<button id="btn-roll-dice" class="btn-primary btn-huge">🎲 LANCER LE DÉ</button>`;
          document.getElementById("btn-roll-dice").onclick = () => {
            if (window.PartyAudio && window.PartyAudio.click) window.PartyAudio.click();
            roomRef.child("turnAction").set({
              type: "roll",
              playerId,
              at: Date.now()
            });
            controlsEl.innerHTML = `<p>Lancer en cours...</p>`;
          };
        } else {
          controlsEl.innerHTML = `<p>Tour de <b>${activePlayer ? activePlayer.name : "..."}</b>...</p>`;
        }
      }
    });
  }
})();
