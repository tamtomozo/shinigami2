window.Shinigami = window.Shinigami || {};

(function () {
  const C = window.Shinigami.CONFIG;
  const MapUtil = window.Shinigami.Map;
  const Traps = window.Shinigami.Traps;
  const Entities = window.Shinigami.Entities;
  const Renderer = window.Shinigami.Renderer;
  const Audio = window.Shinigami.Audio;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const spyCanvas = document.getElementById("spy-canvas");
  const spyCtx = spyCanvas.getContext("2d");
  const introOverlayEl = document.getElementById("intro-overlay");
  const introMapCanvas = document.getElementById("intro-map-canvas");
  const introMapCtx = introMapCanvas.getContext("2d");
  const introSpiesCanvas = document.getElementById("intro-spies-canvas");
  const introSpiesCtx = introSpiesCanvas.getContext("2d");
  const introBarFillEl = document.getElementById("intro-bar-fill");
  const minimapCanvas = document.getElementById("minimap-canvas");
  const minimapCtx = minimapCanvas.getContext("2d");

  const roomNameEl = document.getElementById("room-name");
  const sameRoomBadgeEl = document.getElementById("same-room-badge");
  const spyRoomNameEl = document.getElementById("spy-room-name");
  const spyStateBadgeEl = document.getElementById("spy-state-badge");
  const alertBarEl = document.getElementById("alert-bar");
  const soulSlotsEl = document.getElementById("soul-slots");
  const escapeStatusEl = document.getElementById("escape-status");
  const hpDisplayEl = document.getElementById("hp-display");
  const trapAmmoEl = document.getElementById("trap-ammo");
  const intelStolenEl = document.getElementById("intel-stolen");
  const timerDisplayEl = document.getElementById("timer-display");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayDescEl = document.getElementById("overlay-desc");
  const btnStart = document.getElementById("btn-start");
  const btnRestart = document.getElementById("btn-restart");
  const btnMute = document.getElementById("btn-mute");
  const roleInputs = Array.from(document.querySelectorAll('input[name="player-side"]'));
  const roleControlsHintEl = document.getElementById("role-controls-hint");
  const reaperScreenEl = document.querySelector(".screen-reaper");
  const spyScreenEl = document.querySelector(".screen-spy");

  const ROLE_HINTS = {
    reaper: "WASD/矢印: 移動 ・ Space: 魂吸収/奇襲/罠 ・ F/左クリック: 鎌(盗み中のみ) ・ Shift: 霊体ステップ",
    spy: "WASD/矢印: 移動 ・ Space: 機密奪取(中断不可)/罠解除 ・ F/右画面クリック: 聖水 ・ Shift: 回避ステップ",
  };

  const keys = {};
  let selectedSide = "reaper";
  let state = null;
  let lastTime = 0;

  function applySelectedSideUI(side) {
    selectedSide = side === "spy" ? "spy" : "reaper";
    roleInputs.forEach((input) => {
      input.checked = input.value === selectedSide;
    });
    if (roleControlsHintEl) {
      roleControlsHintEl.textContent = ROLE_HINTS[selectedSide];
    }
    btnStart.classList.toggle("spy-mode", selectedSide === "spy");
    introBarFillEl.classList.toggle("spy-mode", selectedSide === "spy");
    if (reaperScreenEl) reaperScreenEl.classList.toggle("is-player", selectedSide === "reaper");
    if (spyScreenEl) spyScreenEl.classList.toggle("is-player", selectedSide === "spy");
  }

  function createGameState(playerSide) {
    const side = playerSide === "spy" ? "spy" : "reaper";
    const rooms = MapUtil.createWorld();
    const reaper = Entities.createReaper();
    const spies = Entities.createSpies(side);

    const s = {
      mode: "title", // title | intro | playing | won | lost
      playerSide: side,
      elapsed: 0,
      introDuration: 3.0,
      introTimer: 0,
      rooms,
      reaper,
      spies,
      traps: [],
      particles: [],
      floatTexts: [],
      intelStolen: 0,
      allSoulsCaptured: false,
      transition: null,
      spyTransition: null,
      shakeTimer: 0,
      stats: {
        trapsPlaced: 0,
        trapsHit: 0,
        ambushHits: 0,
      },
      setAlert(msg, kind) {
        alertBarEl.textContent = msg;
        alertBarEl.className = "alert-bar" + (kind ? " " + kind : "");
      },
      spawnBurst(rx, ry, x, y, color, count) {
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 140;
          s.particles.push({
            rx,
            ry,
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: 2.5 + Math.random() * 3.5,
            color,
            life: 0.35 + Math.random() * 0.35,
            maxLife: 0.7,
          });
        }
      },
      spawnSoulParticle(rx, ry, sx, sy, tx, ty) {
        const dx = tx - sx;
        const dy = ty - sy;
        const d = Math.hypot(dx, dy) || 1;
        s.particles.push({
          rx,
          ry,
          x: sx + (Math.random() - 0.5) * 14,
          y: sy - 20 + (Math.random() - 0.5) * 14,
          vx: (dx / d) * 165,
          vy: (dy / d) * 165,
          size: 4,
          color: "#7ef9ff",
          life: 0.36,
          maxLife: 0.36,
        });
      },
      addFloatText(rx, ry, x, y, text, color) {
        s.floatTexts.push({
          rx,
          ry,
          x,
          y,
          vy: -32,
          text,
          color: color || "#ffffff",
          life: 1.05,
          maxLife: 1.05,
        });
      },
      startRoomTransition(dir) {
        if (s.transition) return;
        const fromRx = s.reaper.rx;
        const fromRy = s.reaper.ry;
        let toRx = fromRx;
        let toRy = fromRy;
        if (dir === "north") toRy -= 1;
        if (dir === "south") toRy += 1;
        if (dir === "west") toRx -= 1;
        if (dir === "east") toRx += 1;

        if (!MapUtil.getRoom(s.rooms, toRx, toRy)) return;

        s.reaper.rx = toRx;
        s.reaper.ry = toRy;
        const enterDir = MapUtil.oppositeDir(dir);
        const pos = MapUtil.doorSpawnPos(enterDir);
        s.reaper.x = pos.x;
        s.reaper.y = pos.y;
        s.reaper.stepTarget = null;
        s.reaper.absorbingSpyId = null;
        s.reaper.absorbProgress = 0;

        s.transition = {
          dir,
          fromRx,
          fromRy,
          toRx,
          toRy,
          elapsed: 0,
        };
        if (s.playerSide !== "spy") {
          Audio.playRoomSlide();
        }
      },
      startSpyTransition(dir, fromRx, fromRy, toRx, toRy) {
        s.spyTransition = {
          dir,
          fromRx,
          fromRy,
          toRx,
          toRy,
          elapsed: 0,
        };
      },
      finishGame(winner, reason) {
        if (s.mode !== "playing") return;
        const playerWon = winner === s.playerSide;
        s.mode = playerWon ? "won" : "lost";
        if (playerWon) Audio.playVictory();
        else Audio.playDefeat();

        const mins = String(Math.floor(s.elapsed / 60)).padStart(2, "0");
        const secs = String(Math.floor(s.elapsed % 60)).padStart(2, "0");
        const captured = s.spies.filter((sp) => sp.state === "captured").length;
        const sideLabel = s.playerSide === "spy" ? "🕵️ スパイサイド" : "🏮 死神サイド";

        overlayTitleEl.textContent = playerWon ? "MISSION COMPLETE!!" : "MISSION FAILED...";
        overlayTitleEl.style.color = playerWon ? "#5ce1e6" : "#ff5c77";
        overlayDescEl.innerHTML =
          reason +
          `<br /><br /><strong>陣営:</strong> ${sideLabel} &nbsp;|&nbsp; <strong>タイム:</strong> ${mins}:${secs}<br /><strong>捕獲魂:</strong> ${captured}/${s.spies.length} &nbsp;|&nbsp; <strong>機密奪取:</strong> ${s.intelStolen}/${C.INTEL_LOSS_LIMIT} &nbsp;|&nbsp; <strong>罠命中:</strong> ${s.stats.trapsHit}回`;
        btnStart.textContent = "もう一度プレイ";
        overlayEl.classList.remove("hidden");
      },
    };

    return s;
  }

  function startNewGame(autoPlay) {
    state = createGameState(selectedSide);
    applySelectedSideUI(selectedSide);
    if (autoPlay) {
      // まず3秒間のブリーフィング画面（文字なしの全体マップ＋スパイ3人ビジュアル）を出してから開始
      state.mode = "intro";
      state.introTimer = state.introDuration;
      overlayEl.classList.add("hidden");
      Renderer.renderIntroMap(introMapCtx, state);
      Renderer.renderIntroSpies(introSpiesCtx, state);
      introBarFillEl.style.width = "100%";
      introOverlayEl.classList.remove("hidden");
      Audio.playRoomSlide();
    } else {
      introOverlayEl.classList.add("hidden");
    }
    updateHud();
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }
  }

  function updateHud() {
    const room = MapUtil.getRoom(state.rooms, state.reaper.rx, state.reaper.ry);
    roomNameEl.textContent = `${room.name} (${room.rx + 1}-${room.ry + 1})`;

    const activeSpy = state.spies.find((s) => s.state !== "waiting" && s.state !== "captured");
    if (activeSpy) {
      const spyRoom = MapUtil.getRoom(state.rooms, activeSpy.rx, activeSpy.ry);
      spyRoomNameEl.textContent = `${activeSpy.name} / ${spyRoom.name} (${spyRoom.rx + 1}-${spyRoom.ry + 1})`;
      const sameRoom = activeSpy.rx === state.reaper.rx && activeSpy.ry === state.reaper.ry;
      sameRoomBadgeEl.classList.toggle("hidden", !sameRoom);

      let badgeText = "潜入中";
      let badgeCls = "spy-state-badge";
      if (activeSpy.state === "stunned") {
        badgeText = `⚡ 気絶 (${Math.ceil(activeSpy.stunTimer)}s)`;
        badgeCls += " stunned";
      } else if (activeSpy.state === "combat") {
        badgeText = "⚡ 聖水警戒!";
        badgeCls += " combat";
      } else if (activeSpy.state === "investigating") {
        badgeText = "🔓 無防備(盗み中!)";
        badgeCls += " investigating";
      } else if (activeSpy.state === "disarming") {
        badgeText = "🔧 罠解除中";
        badgeCls += " investigating";
      }
      spyStateBadgeEl.textContent = badgeText;
      spyStateBadgeEl.className = badgeCls;
    } else if (state.allSoulsCaptured) {
      sameRoomBadgeEl.classList.add("hidden");
      spyRoomNameEl.textContent = "大広間 (2-2) 冥界ゲート";
      spyStateBadgeEl.textContent = "全員捕獲!";
      spyStateBadgeEl.className = "spy-state-badge stunned";
    } else {
      sameRoomBadgeEl.classList.add("hidden");
      const nextSpy = state.spies.find((s) => s.state === "waiting");
      spyRoomNameEl.textContent = nextSpy ? `${nextSpy.name} / 玄関ホール (2-3)` : "玄関ホール (2-3)";
      spyStateBadgeEl.textContent = "接近中";
      spyStateBadgeEl.className = "spy-state-badge";
    }

    // 魂スロット
    soulSlotsEl.innerHTML = state.spies
      .map((s) => {
        const cls = s.state === "captured" ? "captured" : s.state === "stunned" ? "stunned" : "";
        const icon = s.state === "captured" ? "🏮" : s.state === "stunned" ? "💫" : "🕵️";
        const label =
          s.state === "captured"
            ? "捕獲済"
            : s.state === "stunned"
            ? "気絶中!"
            : s.state === "waiting"
            ? s.enterAt === null
              ? "待機中"
              : "接近中"
            : "潜入中";
        return `<div class="soul-slot ${cls}"><span class="slot-icon">${icon}</span><div>${s.name.replace("AGENT ", "")}</div><small>${label}</small></div>`;
      })
      .join("");

    if (state.allSoulsCaptured) {
      escapeStatusEl.textContent = "✨ 大広間の冥界ゲートで [Space] 脱出！";
      escapeStatusEl.className = "status-pill ready";
    } else {
      const captured = state.spies.filter((s) => s.state === "captured").length;
      escapeStatusEl.textContent = `魂回収: ${captured} / ${state.spies.length}`;
      escapeStatusEl.className = "status-pill";
    }

    const hearts = "♥".repeat(Math.max(0, state.reaper.hp)) + "♡".repeat(Math.max(0, C.REAPER_MAX_HP - state.reaper.hp));
    hpDisplayEl.textContent = hearts;
    hpDisplayEl.style.color = state.reaper.hp <= 1 ? "#ff5c77" : "#ff8da1";

    trapAmmoEl.textContent = `${state.reaper.trapAmmo} / ${C.MAX_TRAP_AMMO}`;
    intelStolenEl.textContent = `${state.intelStolen} / ${C.INTEL_LOSS_LIMIT}`;

    const mins = String(Math.floor(state.elapsed / 60)).padStart(2, "0");
    const secs = String(Math.floor(state.elapsed % 60)).padStart(2, "0");
    timerDisplayEl.textContent = `${mins}:${secs}`;
  }

  function tick(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (state && state.mode === "intro") {
      state.introTimer = Math.max(0, state.introTimer - dt);
      introBarFillEl.style.width = `${(state.introTimer / state.introDuration) * 100}%`;
      if (state.introTimer <= 0) {
        state.mode = "playing";
        introOverlayEl.classList.add("hidden");
        Audio.playPlaceTrap();
        if (state.playerSide === "spy") {
          state.setAlert("🕵️ 屋敷へ潜入開始！死神と罠を避けて機密を5つ奪取しよう！", "good");
        } else {
          state.setAlert("屋敷にスパイが迫っている！ちょい押しで向きを変え、[Space] で罠を仕掛けよう！", "good");
        }
      }
    } else if (state && state.mode === "playing") {
      state.elapsed += dt;
      if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);

      if (state.transition) {
        state.transition.elapsed += dt;
        if (state.transition.elapsed >= C.TRANSITION_DURATION) {
          state.transition = null;
        }
      } else {
        Entities.updateReaper(state, dt, keys);
      }

      if (state.spyTransition) {
        state.spyTransition.elapsed += dt;
        if (state.spyTransition.elapsed >= C.TRANSITION_DURATION) {
          state.spyTransition = null;
        }
      }

      // スパイたちは別室でも常にリアルタイム行動（スパイ選択時はプレイヤー操作）
      Entities.updateSpies(state, dt, keys);
      updateParticles(dt);
      updateHud();
    }

    if (state) {
      Renderer.renderMain(ctx, state);
      Renderer.renderSpyView(spyCtx, state);
      Renderer.renderMinimap(minimapCtx, state);
    }

    requestAnimationFrame(tick);
  }

  // キーボードイベント
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    const wasDown = !!keys[e.code];
    keys[e.code] = true;

    if (!state || state.mode !== "playing") {
      if (state && state.mode === "intro") return;
      if (!wasDown) {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          applySelectedSideUI("reaper");
          if (state) state.playerSide = "reaper";
          return;
        }
        if (e.code === "ArrowRight" || e.code === "KeyD") {
          applySelectedSideUI("spy");
          if (state) state.playerSide = "spy";
          return;
        }
        if (e.code === "Enter" || e.code === "Space") {
          startNewGame(true);
        }
      }
      return;
    }

    if (!wasDown) {
      if (state.playerSide === "spy") {
        if (e.code === "KeyF" || e.code === "KeyZ" || e.code === "KeyK") {
          Entities.triggerSpyHolyWater(state);
        } else if (e.code === "Space") {
          const action = Entities.getSpySpacePriorityAction(state);
          if (action === "holywater") {
            Entities.triggerSpyHolyWater(state);
          }
          // "investigate" と "disarm" は長押し処理として updatePlayerSpy 側で実行
        } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
          Entities.triggerSpyDash(state);
        }
      } else {
        if (e.code === "KeyE" || e.code === "KeyX" || e.code === "KeyJ") {
          Traps.placeTrap(state);
        } else if (e.code === "KeyF" || e.code === "KeyZ" || e.code === "KeyK") {
          Entities.triggerSlash(state);
        } else if (e.code === "Space") {
          // スパイへのアクション（魂吸収・無防備奇襲）および脱出を優先し、該当がなければ罠を設置
          const action = Entities.getSpacePriorityAction(state);
          if (action === "ambush") {
            Entities.triggerSlash(state);
          } else if (action === "trap") {
            Traps.placeTrap(state);
          }
          // "absorb" と "escape" は長押し／押下中処理として updateReaper 側で実行
        } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
          Entities.triggerDash(state);
        }
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0 && state && state.mode === "playing" && state.playerSide === "reaper") {
      Entities.triggerSlash(state);
    }
  });

  spyCanvas.addEventListener("mousedown", (e) => {
    if (e.button === 0 && state && state.mode === "playing" && state.playerSide === "spy") {
      Entities.triggerSpyHolyWater(state);
    }
  });

  roleInputs.forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) {
        applySelectedSideUI(input.value);
        if (state && state.mode !== "playing" && state.mode !== "intro") {
          state.playerSide = selectedSide;
        }
      }
    });
  });

  btnStart.addEventListener("click", () => startNewGame(true));
  btnRestart.addEventListener("click", () => startNewGame(true));
  btnMute.addEventListener("click", () => {
    const next = !Audio.isMuted();
    Audio.setMuted(next);
    btnMute.textContent = next ? "🔇 音: OFF" : "🔊 音: ON";
  });

  applySelectedSideUI("reaper");
  startNewGame(false);
  requestAnimationFrame(tick);
})();
