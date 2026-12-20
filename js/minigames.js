/* =========================================================
   PARTY MIX v2.0 — Moteur des 15 Mini-Jeux (Hôte & Joueur)
   ========================================================= */

window.PartyMiniGames = (() => {
  const cfg = window.PARTY_CONFIG;
  const data = window.PARTY_DATA;

  let activeTimer = null;
  let activeInterval = null;

  function clearTimers() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    if (activeInterval) {
      clearInterval(activeInterval);
      activeInterval = null;
    }
  }

  function getMiniGameById(id) {
    return (cfg.minigames || []).find((m) => m.id === id) || cfg.minigames[0];
  }

  // Tirage de 3 mini-jeux non encore joués (ou reset si épuisés)
  // Règle confirmée : pas de choix, on joue automatiquement le dernier de la pioche
  function pickMiniGame(playedIds = []) {
    let pool = (cfg.minigames || []).filter((m) => !playedIds.includes(m.id));
    if (pool.length < 3) {
      pool = [...(cfg.minigames || [])];
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const drawn = shuffled.slice(0, 3);
    const selected = drawn[drawn.length - 1];
    return { drawn, selected };
  }

  /* =========================================================
     CÔTÉ HÔTE (TV)
     ========================================================= */
  function startHostMiniGame(miniGame, state, callbacks) {
    clearTimers();
    const { roomRef, players, activePlayerId } = state;
    const { onFinish } = callbacks;

    const hostBox = document.getElementById("host-minigame-area");
    if (!hostBox) return;

    const scores = {};
    players.forEach((p) => (scores[p.id] = 0));

    const durationSec = miniGame.duration || 15;
    let timeLeft = durationSec;

    // État initial spécifique selon le mini-jeu
    const mgState = {
      id: miniGame.id,
      startedAt: Date.now(),
      duration: durationSec,
      status: "playing",
      data: {}
    };

    if (miniGame.id === "bomb") {
      // Une seule explosion entre 6s et 12s
      mgState.data.holderId = activePlayerId;
      mgState.data.explodeAt = Date.now() + (6000 + Math.floor(Math.random() * 6000));
      mgState.data.exploded = false;
    } else if (miniGame.id === "quiz") {
      const qs = data.quizQuestions || [];
      mgState.data.question = qs[Math.floor(Math.random() * qs.length)];
      mgState.data.winnerId = null;
    } else if (miniGame.id === "reflex") {
      mgState.data.goAt = Date.now() + (2000 + Math.floor(Math.random() * 4000));
      mgState.data.winnerId = null;
    } else if (miniGame.id === "roulette") {
      mgState.data.target = Math.floor(Math.random() * 4);
    } else if (miniGame.id === "memory") {
      const seq = Array.from({ length: 4 }, () => Math.floor(Math.random() * 4));
      mgState.data.sequence = seq;
    }

    roomRef.child("minigame").set(mgState);

    function renderHostUI(extraHtml = "") {
      hostBox.innerHTML = `
        <div class="mg-header">
          <h2>${miniGame.icon || "🎮"} ${miniGame.name}</h2>
          <div class="mg-timer">⏱️ <span id="mg-time-left">${timeLeft}</span>s</div>
        </div>
        <p class="mg-desc">${miniGame.description || ""}</p>
        <div class="mg-stage">${extraHtml}</div>
      `;
    }

    renderHostUI(`<div class="mg-waiting">Les joueurs jouent sur leurs téléphones...</div>`);

    // Écoute des actions joueurs
    const actionsRef = roomRef.child("minigameActions");
    actionsRef.remove();

    const playerResults = {};

    const onActionAdded = actionsRef.on("child_added", (snap) => {
      const action = snap.val();
      if (!action || !action.playerId) return;
      const pid = action.playerId;

      if (miniGame.id === "bomb") {
        if (action.type === "pass" && mgState.data.holderId === pid && !mgState.data.exploded) {
          const others = players.filter((p) => p.id !== pid);
          if (others.length > 0) {
            const next = others[Math.floor(Math.random() * others.length)];
            mgState.data.holderId = next.id;
            roomRef.child("minigame/data/holderId").set(next.id);
            if (window.PartyAudio) window.PartyAudio.click();
            renderHostUI(`<div class="mg-highlight">💣 La bombe est chez <b>${next.name}</b> !</div>`);
          }
        }
      } else if (miniGame.id === "quiz") {
        if (!mgState.data.winnerId && action.type === "answer") {
          const correct = action.value === mgState.data.question.answer;
          if (correct) {
            mgState.data.winnerId = pid;
            scores[pid] = 3;
            finishGame(`🏆 <b>${getPlayerName(players, pid)}</b> a trouvé la bonne réponse !`);
          } else {
            scores[pid] = -1;
          }
        }
      } else if (miniGame.id === "reflex") {
        if (!mgState.data.winnerId && action.type === "tap") {
          if (Date.now() >= mgState.data.goAt) {
            mgState.data.winnerId = pid;
            scores[pid] = 3;
            finishGame(`⚡ <b>${getPlayerName(players, pid)}</b> a été le plus rapide !`);
          } else {
            scores[pid] = -1;
          }
        }
      } else {
        // Mini-jeux basés sur un score ou une valeur envoyée par le joueur
        playerResults[pid] = action.value ?? 1;
      }
    });

    // Boucle de mise à jour (250ms)
    activeInterval = setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - mgState.startedAt) / 1000);
      timeLeft = Math.max(0, durationSec - elapsed);

      const timerEl = document.getElementById("mg-time-left");
      if (timerEl) timerEl.textContent = timeLeft;

      // Gestion spécifique Bombe
      if (miniGame.id === "bomb" && !mgState.data.exploded && now >= mgState.data.explodeAt) {
        mgState.data.exploded = true;
        const loserId = mgState.data.holderId;
        if (window.PartyAudio) window.PartyAudio.trap();

        // Règle confirmée :
        // - Joueur actif : +2 s'il survit, -2 s'il explose
        // - Joueur qui explose : -2, les autres : 0
        players.forEach((p) => {
          if (p.id === loserId) {
            scores[p.id] = -2;
          } else if (p.id === activePlayerId) {
            scores[p.id] = 2;
          } else {
            scores[p.id] = 0;
          }
        });

        finishGame(`💥 BOUM ! La bombe a explosé sur <b>${getPlayerName(players, loserId)}</b> !`);
        return;
      }

      if (miniGame.id === "reflex" && now >= mgState.data.goAt && !mgState.data.goShown) {
        mgState.data.goShown = true;
        roomRef.child("minigame/data/go").set(true);
        renderHostUI(`<div class="mg-go">🟢 MAINTENANT !</div>`);
      }

      if (timeLeft <= 0) {
        // Calcul des scores par défaut si non déjà attribués
        if (miniGame.id !== "bomb" && miniGame.id !== "quiz" && miniGame.id !== "reflex") {
          const entries = Object.entries(playerResults);
          if (entries.length > 0) {
            entries.sort((a, b) => b[1] - a[1]);
            const bestVal = entries[0][1];
            entries.forEach(([pid, val]) => {
              scores[pid] = val === bestVal ? 2 : 0;
            });
          }
        }
        finishGame("⏱️ Temps écoulé !");
      }
    }, 250);

    function finishGame(summaryText) {
      clearTimers();
      actionsRef.off("child_added", onActionAdded);
      roomRef.child("minigame/status").set("finished");
      renderHostUI(`<div class="mg-finish">${summaryText}</div>`);

      setTimeout(() => {
        if (typeof onFinish === "function") {
          onFinish(scores, summaryText);
        }
      }, 2200);
    }
  }

  /* =========================================================
     CÔTÉ JOUEUR (MOBILE)
     ========================================================= */
  function renderPlayerMiniGame(miniGame, mgState, state) {
    const { roomRef, playerId } = state;
    const box = document.getElementById("player-minigame-area");
    if (!box) return;

    const sendAction = (type, value = 1) => {
      if (window.PartyAudio) window.PartyAudio.click();
      roomRef.child("minigameActions").push({
        playerId,
        type,
        value,
        at: Date.now()
      });
    };

    if (mgState.status === "finished") {
      box.innerHTML = `<div class="mg-player-done">✅ Mini-jeu terminé ! Regarde la TV.</div>`;
      return;
    }

    // Interfaces spécifiques par mini-jeu
    if (miniGame.id === "bomb") {
      const hasBomb = mgState.data?.holderId === playerId;
      box.innerHTML = hasBomb
        ? `<div class="mg-bomb-alert">💣 TU AS LA BOMBE !</div>
           <button id="btn-pass-bomb" class="btn-primary btn-huge">PASSER LA BOMBE !</button>`
        : `<div class="mg-safe">😌 Tu n'as pas la bombe... pour l'instant.</div>`;
      const btn = document.getElementById("btn-pass-bomb");
      if (btn) btn.onclick = () => sendAction("pass");
      return;
    }

    if (miniGame.id === "quiz") {
      const q = mgState.data?.question;
      if (!q) return;
      box.innerHTML = `
        <p class="mg-quiz-q">${q.q}</p>
        <div class="mg-quiz-choices">
          ${q.choices
            .map((c, idx) => `<button class="btn-choice" data-idx="${idx}">${c}</button>`)
            .join("")}
        </div>
      `;
      box.querySelectorAll(".btn-choice").forEach((btn) => {
        btn.onclick = () => {
          sendAction("answer", Number(btn.dataset.idx));
          box.innerHTML = `<div class="mg-player-done">Réponse envoyée !</div>`;
        };
      });
      return;
    }

    if (miniGame.id === "reflex") {
      const isGo = Boolean(mgState.data?.go);
      box.innerHTML = `
        <button id="btn-reflex" class="btn-huge ${isGo ? "btn-go" : "btn-wait"}">
          ${isGo ? "🟢 TAPEZ MAINTENANT !" : "🔴 ATTENDEZ LE VERT..."}
        </button>
      `;
      document.getElementById("btn-reflex").onclick = () => {
        sendAction("tap", 1);
        box.innerHTML = `<div class="mg-player-done">⚡ Tapé !</div>`;
      };
      return;
    }

    // Interface générique réactive pour les autres mini-jeux (tap, spam, choix, timing)
    let count = 0;
    box.innerHTML = `
      <h3>${miniGame.icon || "🎮"} ${miniGame.name}</h3>
      <p>${miniGame.description || ""}</p>
      <div class="mg-counter">Score : <span id="mg-local-score">0</span></div>
      <button id="btn-mg-action" class="btn-primary btn-huge">TAPER !</button>
    `;
    document.getElementById("btn-mg-action").onclick = () => {
      count += 1;
      const el = document.getElementById("mg-local-score");
      if (el) el.textContent = count;
      sendAction("score", count);
    };
  }

  function getPlayerName(players, id) {
    const p = (players || []).find((x) => x.id === id);
    return p ? p.name : "Joueur";
  }

  return {
    getMiniGameById,
    pickMiniGame,
    startHostMiniGame,
    renderPlayerMiniGame,
    clearTimers
  };
})();
