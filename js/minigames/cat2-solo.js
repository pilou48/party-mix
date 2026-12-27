/**
 * SBEUL PARTY — Catégorie 2 : Épreuves Solo Asymétriques (#3 à #9)
 */

let loopId = null;
let memTimer = null;
let memSelected = [];
let calcInput = "";
let activeRoundId = null;
let lastGustSeen = 0;

function stopLoops() {
  if (loopId) { cancelAnimationFrame(loopId); loopId = null; }
  if (memTimer) { clearTimeout(memTimer); memTimer = null; }
}

// ==========================================
// RENDU TV (HÔTE)
// ==========================================
export function renderTv(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const active = state.pub.players[cr.activeUid];

  if (cr.roundId !== activeRoundId) {
    stopLoops();
    activeRoundId = cr.roundId;
  }

  // #3 FLAPPY CLIMB
  if (cr.gameId === 3) {
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-flappy-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#3 · FLAPPY CLIMB</div>
          <h1 style="font-family:var(--font-title);margin:10px 0;">${active?.pseudo} est en plein vol !</h1>
          <p style="font-size:1.2rem;">Objectif : franchir <strong>10 obstacles</strong> sans crash.</p>
          ${g.lastSabotage ? `<p style="color:var(--danger);margin-top:12px;">😈 Sabotage visuel envoyé par ${g.lastSabotage.by} !</p>` : ""}
        </div>
      </div>`;
    return;
  }

  // #4 RÉFLEXE ÉCLAIR
  if (cr.gameId === 4) {
    const isOrange = g.signal === "ORANGE" && (Date.now() - (g.lastFakeAt || 0) < 350);
    const sprite = g.signal === "GO" ? "reflex-go.png" : isOrange ? "reflex-fake.png" : "reflex-idle.png";
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#4 · RÉFLEXE ÉCLAIR</div>
          <h2 style="font-family:var(--font-title);margin:8px 0;">${active?.pseudo} : appuie UNIQUEMENT AU VERT !</h2>
          <img src="assets/minigames/${sprite}" style="width:220px;margin:14px auto;display:block;" />
          <p style="color:var(--text-muted);">Attention aux faux flashs orange du Piégeur…</p>
        </div>
      </div>`;
    return;
  }

  // #5 MÉMOIRE 9 CARTES
  if (cr.gameId === 5) {
    const showCards = g.step === "MEMORIZE" && Array.isArray(g.cards);
    if (showCards && !memTimer) {
      memTimer = setTimeout(() => {
        callFn("submitAction", { roomId: state.roomId, type: "HIDE_CARDS" }).catch(() => {});
      }, 12000);
    }
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#5 · MÉMOIRE 9 CARTES</div>
          <h2 style="font-family:var(--font-title);margin:6px 0;">
            ${showCards ? `🧠 ${active?.pseudo}, mémorise la grille (12 s) !` : `🎯 Retrouve les 2 cartes cibles sur ton téléphone !`}
          </h2>
          ${!showCards && g.targets ? `
            <div style="display:flex;justify-content:center;gap:16px;margin:10px 0;">
              ${g.targets.map(n => `<img src="assets/minigames/card-0${n}.png" style="width:72px;border-radius:10px;border:3px solid var(--accent);" />`).join("")}
            </div>` : ""}
          <div class="grid-3x3">
            ${Array.from({ length: 9 }, (_, i) => {
              const src = showCards ? `assets/minigames/card-0${g.cards[i]}.png` : `assets/minigames/card-back.png`;
              return `<div class="mem-card"><img src="${src}" /></div>`;
            }).join("")}
          </div>
        </div>
      </div>`;
    return;
  }

  // #6 CHRONO AVEUGLE
  if (cr.gameId === 6) {
    const isJammed = Date.now() - (g.lastJamAt || 0) < 1200;
    if (isJammed) audio.playSfx("jam");
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#6 · LE CHRONO AVEUGLE</div>
          <h2 style="font-family:var(--font-title);margin:8px 0;">${active?.pseudo} : stoppe à 10.00 s !</h2>
          <div id="tv-blind-chrono" class="timer-pill" style="font-size:4.2rem;margin:20px 0;">0.00 s</div>
          ${isJammed ? `<p style="color:var(--danger);font-weight:800;">⚡ BROUILLAGE PAR ${g.lastJammer} : ${g.fakeTime} s !!</p>` : `<p style="color:var(--text-muted);">Le chrono disparaît après 3.00 s…</p>`}
        </div>
      </div>`;

    const el = document.getElementById("tv-blind-chrono");
    const startedAt = g.startedAt || Date.now();
    const tick = () => {
      if (!document.getElementById("tv-blind-chrono")) return;
      const elapsed = (Date.now() - startedAt) / 1000;
      if (elapsed >= 15) {
        callFn("advancePhase", { roomId: state.roomId }).catch(() => {});
        return;
      }
      el.textContent = elapsed <= 3.0 ? `${elapsed.toFixed(2)} s` : "??.?? s";
      loopId = requestAnimationFrame(tick);
    };
    loopId = requestAnimationFrame(tick);
    return;
  }

  // #7 PIÈGE DES COULEURS (STROOP)
  if (cr.gameId === 7) {
    const item = g.items?.[g.index || 0];
    const blurred = Date.now() < (g.waveUntil || 0);
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#7 · PIÈGE DES COULEURS (${(g.index || 0) + 1}/5)</div>
          <p style="margin-top:6px;">${active?.pseudo} : donne la <strong>COULEUR DE L'ENCRE</strong> !</p>
          <div class="stroop-word ${blurred ? "wave-blur" : ""}" style="color:${item?.inkHex || "#fff"};">
            ${item?.word || ""}
          </div>
        </div>
      </div>`;
    return;
  }

  // #8 CALCUL EXPRESS
  if (cr.gameId === 8) {
    const op = g.ops?.[g.index || 0];
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-arcade-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#8 · CALCUL EXPRESS (${(g.index || 0) + 1}/5)</div>
          <h1 style="font-family:var(--font-title);font-size:4rem;margin:20px 0;color:var(--accent);">${op?.expr || ""} = ?</h1>
          <p style="color:var(--text-muted);">15 secondes max · 1 erreur = fin de l'essai !</p>
        </div>
      </div>`;
    return;
  }

  // #9 LE FUNAMBULE
  if (cr.gameId === 9) {
    container.innerHTML = `
      <div class="arena-tv" style="background-image:url('assets/minigames/bg-funambule-tv.webp');">
        <div class="arena-panel">
          <div style="color:var(--accent-2);font-weight:700;">#9 · LE FUNAMBULE</div>
          <h1 style="font-family:var(--font-title);margin:10px 0;">${active?.pseudo} tient l'équilibre (12 s) !</h1>
          <p style="font-size:1.15rem;">Rafales restantes aux saboteurs : <strong>${g.gustsLeft ?? 4}</strong></p>
        </div>
      </div>`;
  }
}

// ==========================================
// RENDU MOBILE (CONTRÔLEUR)
// ==========================================
export function renderMobile(container, state, { callFn, audio }) {
  const cr = state.pub.currentRound;
  const g = cr.game || {};
  const isActive = state.uid === cr.activeUid;
  const role = cr.roles[state.uid];

  if (cr.roundId !== activeRoundId) {
    stopLoops();
    activeRoundId = cr.roundId;
    memSelected = [];
    calcInput = "";
    lastGustSeen = 0;
  }

  // --- #3 FLAPPY CLIMB ---
  if (cr.gameId === 3) {
    if (!isActive) {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);">😈 Sabotage visuel !</h2>
          <p style="color:var(--text-muted);margin:8px 0 16px;">Déconcentre ${state.pub.players[cr.activeUid]?.pseudo} !</p>
          <button id="btn-flappy-sab" class="btn btn-danger">🧻 Lancer du PQ !</button>
        </div>`;
      document.getElementById("btn-flappy-sab").addEventListener("click", () => {
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "SABOTAGE" });
      });
      return;
    }

    // Joueur actif : mini-jeu canvas 60fps
    if (document.getElementById("flappy-canvas")) return; // Ne pas recréer le canvas en cours de jeu
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <strong>Flappy Climb</strong>
          <strong id="flappy-score" style="color:var(--accent);">0 / 10</strong>
        </div>
        <canvas id="flappy-canvas" class="game-canvas" width="320" height="400"></canvas>
        <p style="color:var(--text-muted);font-size:0.85rem;margin-top:8px;">Tape sur l'écran pour voler !</p>
      </div>`;

    const canvas = document.getElementById("flappy-canvas");
    const ctx = canvas.getContext("2d");
    const H = canvas.height, W = canvas.width;
    let y = H * 0.45, vy = 0, passed = 0, ended = false;
    const gravity = 1.6 * H;
    const flap = -0.55 * H;
    let pipes = [];
    let spawnTimer = 0;
    let lastTime = performance.now();

    const doFlap = (e) => { e.preventDefault(); vy = flap; audio.playSfx("click"); };
    canvas.addEventListener("pointerdown", doFlap);

    const step = (now) => {
      if (ended || !document.getElementById("flappy-canvas")) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      vy += gravity * dt;
      y += vy * dt;
      spawnTimer += dt;
      if (spawnTimer >= 1.6) {
        spawnTimer = 0;
        const gap = H * 0.30;
        const topH = 40 + Math.random() * (H - gap - 80);
        pipes.push({ x: W, topH, gap, scored: false });
      }

      ctx.fillStyle = "#16213e";
      ctx.fillRect(0, 0, W, H);

      // Obstacles
      ctx.fillStyle = "#f7fafc";
      for (const p of pipes) {
        p.x -= 130 * dt;
        ctx.fillRect(p.x, 0, 44, p.topH);
        ctx.fillRect(p.x, p.topH + p.gap, 44, H - (p.topH + p.gap));

        if (!p.scored && p.x + 44 < 70) {
          p.scored = true;
          passed++;
          const sEl = document.getElementById("flappy-score");
          if (sEl) sEl.textContent = `${passed} / 10`;
          if (passed >= 10) {
            ended = true;
            audio.playSfx("win");
            callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success: true } });
            return;
          }
        }
        // Collision
        if (70 + 14 > p.x && 70 - 14 < p.x + 44 && (y - 14 < p.topH || y + 14 > p.topH + p.gap)) {
          ended = true;
          audio.playSfx("fail");
          callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success: false } });
          return;
        }
      }

      // Pion joueur
      ctx.fillStyle = "#ff9f1c";
      ctx.beginPath();
      ctx.arc(70, y, 14, 0, Math.PI * 2);
      ctx.fill();

      if (y < 0 || y > H) {
        ended = true;
        audio.playSfx("fail");
        callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success: false } });
        return;
      }
      loopId = requestAnimationFrame(step);
    };
    loopId = requestAnimationFrame(step);
    return;
  }

  // --- #4 RÉFLEXE ÉCLAIR ---
  if (cr.gameId === 4) {
    if (isActive) {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);">Appuie dès que la TV est VERTE !</h2>
          <button id="btn-reflex-buzz" class="btn btn-success big-buzzer">⚡ BUZZ</button>
        </div>`;
      document.getElementById("btn-reflex-buzz").addEventListener("pointerdown", () => {
        audio.playSfx("buzz");
        callFn("submitAction", { roomId: state.roomId, type: "BUZZ" });
      });
    } else if (role === "trapper") {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);color:var(--accent);">😈 Tu es le Piégeur !</h2>
          <p style="color:var(--text-muted);margin:8px 0;">Envoie des faux flashs orange (cooldown 1 s) !</p>
          <button id="btn-reflex-trap" class="btn btn-danger big-buzzer">🟠 FAUX FLASH</button>
        </div>`;
      document.getElementById("btn-reflex-trap").addEventListener("pointerdown", () => {
        audio.playSfx("flash");
        callFn("submitAction", { roomId: state.roomId, type: "FAKE_FLASH" });
      });
    } else {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">👀 Regarde le duel de nerfs sur la TV !</div>`;
    }
    return;
  }

  // --- #5 MÉMOIRE 9 CARTES ---
  if (cr.gameId === 5) {
    if (!isActive) {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">🧠 Regarde ${state.pub.players[cr.activeUid]?.pseudo} tester sa mémoire sur la TV !</div>`;
      return;
    }
    if (g.step === "MEMORIZE") {
      container.innerHTML = `<div class="mobile-shell card" style="text-align:center;">👀 Regarde bien la grille sur la TV (12 s) !</div>`;
      return;
    }
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <h2 style="font-family:var(--font-title);color:var(--accent);">Sélectionne les 2 cartes cibles</h2>
        <div class="grid-3x3">
          ${Array.from({ length: 9 }, (_, i) => `
            <div class="mem-card ${memSelected.includes(i) ? "selected" : ""}" data-idx="${i}">
              <img src="assets/minigames/card-back.png" />
            </div>`).join("")}
        </div>
        <button id="btn-mem-val" class="btn btn-success" style="width:100%;" ${memSelected.length !== 2 ? "disabled" : ""}>✅ Valider</button>
      </div>`;
    container.querySelectorAll(".mem-card").forEach(el => el.addEventListener("click", () => {
      const idx = Number(el.dataset.idx);
      if (memSelected.includes(idx)) memSelected = memSelected.filter(x => x !== idx);
      else if (memSelected.length < 2) memSelected.push(idx);
      renderMobile(container, state, { callFn, audio });
    }));
    document.getElementById("btn-mem-val")?.addEventListener("click", () => {
      audio.playSfx("click");
      callFn("submitAction", { roomId: state.roomId, type: "SUBMIT_MEMORY", payload: { indices: memSelected } });
    });
    return;
  }

  // --- #6 CHRONO AVEUGLE ---
  if (cr.gameId === 6) {
    if (isActive) {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);">Stoppe le chrono à 10.00 s !</h2>
          <button id="btn-chrono-stop" class="btn btn-danger big-buzzer">🛑 STOP</button>
        </div>`;
      document.getElementById("btn-chrono-stop").addEventListener("pointerdown", () => {
        audio.playSfx("buzz");
        callFn("submitAction", { roomId: state.roomId, type: "STOP" });
      });
    } else {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);color:var(--accent);">⚡ Brouille le chrono !</h2>
          <button id="btn-chrono-jam" class="btn btn-cyan big-buzzer">📡 BROUILLER</button>
        </div>`;
      document.getElementById("btn-chrono-jam").addEventListener("pointerdown", () => {
        audio.playSfx("jam");
        callFn("submitAction", { roomId: state.roomId, type: "JAM" });
      });
    }
    return;
  }

  // --- #7 PIÈGE DES COULEURS (STROOP) ---
  if (cr.gameId === 7) {
    if (isActive) {
      const btns = [
        { k: "red", label: "ROUGE", bg: "#e53e3e" },
        { k: "blue", label: "BLEU", bg: "#3182ce" },
        { k: "green", label: "VERT", bg: "#38a169" },
        { k: "yellow", label: "JAUNE", bg: "#ecc94b" }
      ];
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);">Couleur de l'ENCRE (${(g.index || 0) + 1}/5)</h2>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px;">
            ${btns.map(b => `<button class="btn stroop-btn" data-col="${b.k}" style="background:${b.bg};color:#fff;padding:22px;">${b.label}</button>`).join("")}
          </div>
        </div>`;
      container.querySelectorAll(".stroop-btn").forEach(b => b.addEventListener("pointerdown", () => {
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { color: b.dataset.col } });
      }));
    } else {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);color:var(--accent);">🌈 Vague de brouillage !</h2>
          <button id="btn-stroop-wave" class="btn btn-danger big-buzzer">🌊 BROUILLER</button>
        </div>`;
      document.getElementById("btn-stroop-wave").addEventListener("click", () => {
        audio.playSfx("flash");
        callFn("submitAction", { roomId: state.roomId, type: "WAVE" });
      });
    }
    return;
  }

  // --- #8 CALCUL EXPRESS ---
  if (cr.gameId === 8) {
    if (!isActive) {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);color:var(--accent);">🔀 Mélange son pavé !</h2>
          <button id="btn-calc-shuffle" class="btn btn-danger big-buzzer">🔀 MÉLANGER</button>
        </div>`;
      document.getElementById("btn-calc-shuffle").addEventListener("click", () => {
        audio.playSfx("click");
        callFn("submitAction", { roomId: state.roomId, type: "SHUFFLE" });
      });
      return;
    }

    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort((a, b) => Math.sin(a * (g.shuffleSeed || 1)) - Math.sin(b * (g.shuffleSeed || 1)));
    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <div style="font-size:1.6rem;font-family:var(--font-title);color:var(--accent);">${g.ops?.[g.index || 0]?.expr} = <span id="calc-disp">${calcInput || "_"}</span></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0;">
          ${digits.map(d => `<button class="btn btn-ghost calc-key" data-d="${d}" style="font-size:1.4rem;">${d}</button>`).join("")}
          <button id="calc-clr" class="btn btn-danger">⌫</button>
          <button id="calc-ok" class="btn btn-success">OK</button>
        </div>
      </div>`;
    container.querySelectorAll(".calc-key").forEach(b => b.addEventListener("pointerdown", () => {
      if (calcInput.length < 3) calcInput += b.dataset.d;
      document.getElementById("calc-disp").textContent = calcInput;
    }));
    document.getElementById("calc-clr").addEventListener("pointerdown", () => {
      calcInput = "";
      document.getElementById("calc-disp").textContent = "_";
    });
    document.getElementById("calc-ok").addEventListener("pointerdown", () => {
      const val = calcInput;
      calcInput = "";
      audio.playSfx("click");
      callFn("submitAction", { roomId: state.roomId, type: "ANSWER", payload: { value: Number(val) } });
    });
    return;
  }

  // --- #9 LE FUNAMBULE ---
  if (cr.gameId === 9) {
    if (!isActive) {
      container.innerHTML = `
        <div class="mobile-shell card" style="text-align:center;">
          <h2 style="font-family:var(--font-title);color:var(--accent);">💨 Envoie des rafales ! (${g.gustsLeft ?? 4} restantes)</h2>
          <div style="display:flex;gap:12px;justify-content:center;margin-top:16px;">
            <button class="btn btn-cyan gust-btn" data-dir="-1" ${(g.gustsLeft ?? 0) <= 0 ? "disabled" : ""}>⬅️ Vent Gauche</button>
            <button class="btn btn-cyan gust-btn" data-dir="1" ${(g.gustsLeft ?? 0) <= 0 ? "disabled" : ""}>Vent Droite ➡️</button>
          </div>
        </div>`;
      container.querySelectorAll(".gust-btn").forEach(b => b.addEventListener("click", () => {
        audio.playSfx("flash");
        callFn("submitAction", { roomId: state.roomId, type: "GUST", payload: { dir: Number(b.dataset.dir) } });
      }));
      return;
    }

    // Joueur actif : simulation physique d'équilibre (12 s, chute > 30°)
    if (g.lastGust && g.lastGust.at > lastGustSeen) {
      lastGustSeen = g.lastGust.at;
      window.__funambuleGust = (window.__funambuleGust || 0) + (g.lastGust.dir * 8);
    }
    if (document.getElementById("funambule-bar")) return;

    container.innerHTML = `
      <div class="mobile-shell card" style="text-align:center;">
        <div id="fun-time" class="timer-pill">12.0 s</div>
        <div style="height:140px;display:flex;align-items:center;justify-content:center;">
          <div id="funambule-bar" style="width:180px;height:14px;background:var(--accent);border-radius:8px;transition:transform 0.05s;"></div>
        </div>
        <div style="display:flex;gap:16px;justify-content:center;">
          <button id="fun-left" class="btn btn-cyan" style="flex:1;padding:24px;">⬅️ -4°</button>
          <button id="fun-right" class="btn btn-cyan" style="flex:1;padding:24px;">+4° ➡️</button>
        </div>
      </div>`;

    let angle = (Math.random() < 0.5 ? -3 : 3);
    let timeLeft = 12.0;
    let ended = false;
    let lastT = performance.now();
    window.__funambuleGust = 0;

    document.getElementById("fun-left").addEventListener("pointerdown", () => { angle -= 4; });
    document.getElementById("fun-right").addEventListener("pointerdown", () => { angle += 4; });

    const step = (now) => {
      if (ended || !document.getElementById("funambule-bar")) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      timeLeft -= dt;

      // Dérive naturelle + rafale éventuelle
      const drift = (angle >= 0 ? 1 : -1) * (6 + Math.abs(angle) * 0.45) * dt;
      angle += drift;
      if (window.__funambuleGust) {
        const chunk = window.__funambuleGust * dt * 2;
        angle += chunk;
        window.__funambuleGust -= chunk;
      }

      document.getElementById("funambule-bar").style.transform = `rotate(${angle}deg)`;
      document.getElementById("fun-time").textContent = `${Math.max(0, timeLeft).toFixed(1)} s`;

      if (Math.abs(angle) > 30) {
        ended = true;
        audio.playSfx("fail");
        callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success: false } });
        return;
      }
      if (timeLeft <= 0) {
        ended = true;
        audio.playSfx("win");
        callFn("submitAction", { roomId: state.roomId, type: "FINISH", payload: { success: true } });
        return;
      }
      loopId = requestAnimationFrame(step);
    };
    loopId = requestAnimationFrame(step);
  }
}
