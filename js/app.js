/* =========================================================
   PARTY MIX v2.0 — Orchestrateur Principal (TV Hôte & Mobile)
   ========================================================= */

(() => {
  const cfg = window.PartyConfig;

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
    return Object.values(playersObj).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  /* =========================================================
     ACCUEIL & SÉLECTEUR DE COULEUR
     ========================================================= */
  const btnCreateRoom = document.getElementById("btn-create-room");
  const formJoin = document.getElementById("form-join");
  const inputRoomCode = document.getElementById("input-room-code");
  const inputPlayerName = document.getElementById("input-player-name");
  const inputPlayerColor = document.getElementById("input-player-color");
  const colorPickerEl = document.getElementById("color-picker");

  // Générer les 10 pastilles de couleur d'échelle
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
  if (urlRoom && inputRoomCode) {
    inputRoomCode.value = urlRoom.toUpperCase();
  }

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
     MODE HÔTE (TV / TABLETTE)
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

    if (btnHostReplay) {
      btnHostReplay.onclick = () => window.location.reload();
    }

    roomRef.on("value", (snap) => {
      const state = snap.val();
      if (!state) return;
      currentRoomState = state;

      const players = getPlayersArray(state.players);
      const activePlayer = players[state.turnIndex % Math.max(1, players.length)];

      // Bandeau supérieur
      const bannerEl = document.getElementById("host-phase-banner");
      if (bannerEl) bannerEl.textContent = state.lastMessage || "";

      // Lobby vs Partie
      const lobbyEl = document.getElementById("host-lobby");
      const gameEl = document.getElementById("host-game");
      const stageEl = document.getElementById("host-stage");
      const gameoverEl = document.getElementById("host-gameover");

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
              </li>
            `
            )
            .join("");
        }

        if (btnHostStart) btnHostStart.disabled = players.length < 2;
      } else {
        if (lobbyEl) lobbyEl.classList.add("hidden");
        if (gameEl) gameEl.classList.remove("hidden");
      }

      // Affichage du plateau (échelles + pions)
      const boardLadders = document.getElementById("board-ladders");
      if (boardLadders && window.PartyBoard && state.status !== "lobby") {
        const playersWithActive = players.map((p) => ({
          ...p,
          isActive: activePlayer && p.id === activePlayer.id
        }));
        window.PartyBoard.renderBoard(boardLadders, playersWithActive);
      }

      // Scène mini-jeu
      if (stageEl) {
        if (state.status === "minigame") stageEl.classList.remove("hidden");
        else stageEl.classList.add("hidden");
      }

      // Fin de partie
      if (gameoverEl) {
        if (state.status === "finished") {
          gameoverEl.classList.remove("hidden");
          const rankingEl = document.getElementById("gameover-ranking");
          if (rankingEl) {
            const sorted = [...players].sort((a, b) => (b.tile ?? 0) - (a.tile ?? 0));
            rankingEl.innerHTML = sorted
              .map((p) => `<li><strong>${p.name}</strong> — Échelon ${p.tile ?? 0}/20 (${p.score ?? 0} pts)</li>`)
              .join("");
          }
        } else {
          gameoverEl.classList.add("hidden");
        }
      }
    });

    // Écoute du lancer de dé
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
    try {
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
          if (p) updates[`players/${pid}/score`] = Math.max(0, (p.score ?? 0) + delta);
        });
        updates.lastMessage = `${res.title} : ${res.description}`;
        await roomRef.update(updates);
        await new Promise((r) => setTimeout(r, 2000));
      }

      // Victoire si sommet atteint
      const maxTile = cfg.board.maxPos || 20;
      if (finalTile >= maxTile) {
        await roomRef.update({
          status: "finished",
          lastMessage: `🏆 ${activePlayer.name} atteint le sommet ! Fin de la partie !`
        });
        if (window.PartyAudio && window.PartyAudio.win) window.PartyAudio.win();
        return;
      }

      // Lancer le mini-jeu si le module est disponible, sinon passer au joueur suivant
      if (window.PartyMiniGames && window.PartyMiniGames.pickMiniGame) {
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
      } else {
        const nextTurn = (currentRoomState.turnIndex + 1) % players.length;
        const nextPlayer = players[nextTurn];
        await roomRef.update({
          status: "playing",
          turnIndex: nextTurn,
          turnPhase: "roll",
          lastMessage: `C'est au tour de ${nextPlayer.name} de lancer le dé !`
        });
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

    if (btnLeave) {
      btnLeave.onclick = () => window.location.reload();
    }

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
