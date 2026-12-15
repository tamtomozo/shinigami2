window.Shinigami = window.Shinigami || {};

window.Shinigami.Entities = (function () {
  const C = window.Shinigami.CONFIG;
  const T = C.TILES;
  const MapUtil = window.Shinigami.Map;
  const Traps = window.Shinigami.Traps;
  const Audio = window.Shinigami.Audio;

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function createReaper() {
    return {
      rx: 1,
      ry: 1,
      x: (C.DOOR_COL + 0.5) * C.TILE_SIZE,
      y: (C.DOOR_ROW + 1.5) * C.TILE_SIZE,
      dirX: 0,
      dirY: 1,
      radius: C.REAPER_RADIUS,
      hp: C.REAPER_MAX_HP,
      invulnTimer: 0,
      stunTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      slashTimer: 0,
      slashCooldown: 0,
      slashAngle: 0,
      trapAmmo: C.START_TRAP_AMMO,
      trapRegenTimer: C.TRAP_REGEN_INTERVAL,
      absorbingSpyId: null,
      absorbProgress: 0,
      absorbSoundAccum: 0,
      animPhase: 0,
      turnWaitTimer: 0,
      isMovingHeld: false,
      stepTarget: null,
      aiPath: [],
      aiTargetRoom: null,
      aiTargetDoor: null,
      aiTrapCooldown: 2.4,
      aiThinkTimer: 0,
      aiRetreatTimer: 0,
    };
  }

  function createSpies(playerSide) {
    const entryX = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
    const entryY = (C.ROOM_ROWS - 1.5) * C.TILE_SIZE;
    const firstEnterAt = playerSide === "spy" ? 0 : 1.2;
    return [
      {
        id: 1,
        name: "AGENT RED",
        role: "工作員",
        color: "#ff5c77",
        hatColor: "#8c1d35",
        speed: 152,
        stealTime: 2.65,
        canDisarmFloor: false,
        enterAt: firstEnterAt, // 1人目から順に1体ずつ潜入
        rx: 1,
        ry: 2,
        x: entryX,
        y: entryY,
        dirX: 0,
        dirY: -1,
        radius: 18,
        state: "waiting",
        stunTimer: 0,
        stunMax: 10,
        path: [],
        targetRoom: null,
        targetDoor: null,
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
        dashTimer: 0,
        dashCooldown: 0,
        turnWaitTimer: 0,
        isMovingHeld: false,
        stepTarget: null,
        animPhase: 0,
        thinkTimer: 0,
      },
      {
        id: 2,
        name: "AGENT BLUE",
        role: "俊足スカウト",
        color: "#4aa3ff",
        hatColor: "#1d4e8c",
        speed: 182,
        stealTime: 3.0,
        canDisarmFloor: false,
        enterAt: null, // 1人目を捕獲後に潜入開始
        rx: 1,
        ry: 2,
        x: entryX,
        y: entryY,
        dirX: 0,
        dirY: -1,
        radius: 18,
        state: "waiting",
        stunTimer: 0,
        stunMax: 10,
        path: [],
        targetRoom: null,
        targetDoor: null,
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
        dashTimer: 0,
        dashCooldown: 0,
        turnWaitTimer: 0,
        isMovingHeld: false,
        stepTarget: null,
        animPhase: 1.5,
        thinkTimer: 0,
      },
      {
        id: 3,
        name: "AGENT GOLD",
        role: "解錠師",
        color: "#f7c948",
        hatColor: "#8f6b12",
        speed: 138,
        stealTime: 2.1,
        canDisarmFloor: true,
        enterAt: null, // 2人目を捕獲後に潜入開始
        rx: 1,
        ry: 2,
        x: entryX,
        y: entryY,
        dirX: 0,
        dirY: -1,
        radius: 18,
        state: "waiting",
        stunTimer: 0,
        stunMax: 10,
        path: [],
        targetRoom: null,
        targetDoor: null,
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
        dashTimer: 0,
        dashCooldown: 0,
        turnWaitTimer: 0,
        isMovingHeld: false,
        stepTarget: null,
        animPhase: 3.1,
        thinkTimer: 0,
      },
    ];
  }

  // 部屋内のグリッドBFS経路探索
  function findTilePath(room, startCol, startRow, goalCol, goalRow) {
    const cols = C.ROOM_COLS;
    const rows = C.ROOM_ROWS;
    const key = (c, r) => r * cols + c;
    const visited = new Uint8Array(cols * rows);
    const prev = new Int32Array(cols * rows).fill(-1);
    const queue = [];

    const startK = key(startCol, startRow);
    const goalK = key(goalCol, goalRow);
    visited[startK] = 1;
    queue.push(startK);

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let found = false;
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === goalK) {
        found = true;
        break;
      }
      const cc = cur % cols;
      const cr = Math.floor(cur / cols);
      for (const [dc, dr] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nk = key(nc, nr);
        if (visited[nk]) continue;
        const tile = room.tiles[nr][nc];
        if (MapUtil.isSolidTile(tile)) continue;
        visited[nk] = 1;
        prev[nk] = cur;
        queue.push(nk);
      }
    }

    if (!found) return [];
    const path = [];
    let cur = goalK;
    while (cur !== -1 && cur !== startK) {
      const cc = cur % cols;
      const cr = Math.floor(cur / cols);
      path.push({
        col: cc,
        row: cr,
        x: (cc + 0.5) * C.TILE_SIZE,
        y: (cr + 0.5) * C.TILE_SIZE,
      });
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  function findAdjacentWalkableTile(room, col, row) {
    const candidates = [
      [col, row + 1],
      [col, row - 1],
      [col + 1, row],
      [col - 1, row],
    ];
    for (const [nc, nr] of candidates) {
      if (nc >= 1 && nc < C.ROOM_COLS - 1 && nr >= 1 && nr < C.ROOM_ROWS - 1) {
        if (!MapUtil.isSolidTile(room.tiles[nr][nc])) {
          return { col: nc, row: nr };
        }
      }
    }
    return null;
  }

  function hasLineOfSight(room, x1, y1, x2, y2) {
    const steps = Math.ceil(dist(x1, y1, x2, y2) / 16);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      const c = Math.floor(x / C.TILE_SIZE);
      const r = Math.floor(y / C.TILE_SIZE);
      if (r < 0 || r >= C.ROOM_ROWS || c < 0 || c >= C.ROOM_COLS) return false;
      if (MapUtil.isSolidTile(room.tiles[r][c])) return false;
    }
    return true;
  }

  function pickRoomWithIntel(state, curRx, curRy) {
    const candidates = [];
    for (let ry = 0; ry < C.GRID_H; ry++) {
      for (let rx = 0; rx < C.GRID_W; rx++) {
        const room = state.rooms[ry][rx];
        const remaining = room.intels.filter((i) => !i.stolen).length;
        if (remaining > 0) {
          candidates.push({ rx, ry, weight: remaining + (rx === curRx && ry === curRy ? 0.5 : 1) });
        }
      }
    }
    if (candidates.length === 0) {
      return { rx: Math.floor(Math.random() * 3), ry: Math.floor(Math.random() * 3) };
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function chooseNextDoorToward(rx, ry, targetRx, targetRy) {
    const neighbors = MapUtil.getNeighbors(rx, ry);
    if (targetRx === rx && targetRy === ry) {
      return neighbors[Math.floor(Math.random() * neighbors.length)];
    }
    const scored = neighbors.map((n) => ({
      n,
      d: Math.abs(n.rx - targetRx) + Math.abs(n.ry - targetRy) + Math.random() * 0.4,
    }));
    scored.sort((a, b) => a.d - b.d);
    return scored[0].n;
  }

  function assignSpyGoal(state, spy) {
    const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
    const curCol = Math.max(1, Math.min(C.ROOM_COLS - 2, Math.floor(spy.x / C.TILE_SIZE)));
    const curRow = Math.max(1, Math.min(C.ROOM_ROWS - 2, Math.floor(spy.y / C.TILE_SIZE)));

    // 同じ部屋に未盗難の機密があれば狙う（ただし死神が同室にいるときは別室へ移動して回避）
    const reaperInRoom = state.reaper.rx === spy.rx && state.reaper.ry === spy.ry;
    const availableIntels = room.intels.filter((i) => !i.stolen);
    if (!reaperInRoom && availableIntels.length > 0 && Math.random() < 0.88) {
      const pick = availableIntels[Math.floor(Math.random() * availableIntels.length)];
      const stand = findAdjacentWalkableTile(room, pick.col, pick.row);
      if (stand) {
        const path = findTilePath(room, curCol, curRow, stand.col, stand.row);
        if (path.length > 0 || (curCol === stand.col && curRow === stand.row)) {
          spy.targetIntel = pick;
          spy.targetDoor = null;
          spy.path = path;
          return;
        }
      }
    }

    // 他の未盗難機密がある部屋を目指す
    if (!spy.targetRoom || (spy.targetRoom.rx === spy.rx && spy.targetRoom.ry === spy.ry)) {
      spy.targetRoom = pickRoomWithIntel(state, spy.rx, spy.ry);
    }
    const nextStep = chooseNextDoorToward(spy.rx, spy.ry, spy.targetRoom.rx, spy.targetRoom.ry);
    const doorObj = room.doors.find((d) => d.dir === nextStep.dir);
    if (doorObj) {
      const path = findTilePath(room, curCol, curRow, doorObj.col, doorObj.row);
      spy.targetIntel = null;
      spy.targetDoor = doorObj;
      spy.path = path;
    }
  }

  function getActiveSpy(state) {
    return (
      state.spies.find((s) => s.state !== "waiting" && s.state !== "captured") ||
      null
    );
  }

  function updateReaperCommon(state, dt) {
    const r = state.reaper;
    if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);
    if (r.dashCooldown > 0) r.dashCooldown = Math.max(0, r.dashCooldown - dt);
    if (r.dashTimer > 0) r.dashTimer = Math.max(0, r.dashTimer - dt);
    if (r.slashCooldown > 0) r.slashCooldown = Math.max(0, r.slashCooldown - dt);
    if (r.slashTimer > 0) r.slashTimer = Math.max(0, r.slashTimer - dt);

    // 罠パーツの自然回復
    if (r.trapAmmo < C.MAX_TRAP_AMMO) {
      r.trapRegenTimer -= dt;
      if (r.trapRegenTimer <= 0) {
        r.trapAmmo += 1;
        r.trapRegenTimer = C.TRAP_REGEN_INTERVAL;
        if (state.playerSide !== "spy") {
          state.addFloatText(r.rx, r.ry, r.x, r.y - 22, "⚙️ パーツ+1", "#9bf7ff");
        }
      }
    } else {
      r.trapRegenTimer = C.TRAP_REGEN_INTERVAL;
    }

    // 全部屋の補給箱クールダウン更新＆現在部屋の補充チェック
    for (let gy = 0; gy < C.GRID_H; gy++) {
      for (let gx = 0; gx < C.GRID_W; gx++) {
        for (const sup of state.rooms[gy][gx].supplies) {
          if (sup.cooldown > 0) {
            sup.cooldown = Math.max(0, sup.cooldown - dt);
          } else if (
            gx === r.rx &&
            gy === r.ry &&
            r.trapAmmo < C.MAX_TRAP_AMMO &&
            dist(r.x, r.y, sup.x, sup.y) < 82
          ) {
            const gain = Math.min(2, C.MAX_TRAP_AMMO - r.trapAmmo);
            r.trapAmmo += gain;
            sup.cooldown = C.SUPPLY_COOLDOWN;
            Audio.playSupply();
            state.spawnBurst(r.rx, r.ry, sup.x, sup.y, "#f7c948", 12);
            if (state.playerSide !== "spy") {
              state.addFloatText(r.rx, r.ry, sup.x, sup.y - 20, "罠パーツ +" + gain, "#f7c948");
            }
          }
        }
      }
    }
  }

  function absorbStunnedSpyStep(state, dt, stunnedSpy) {
    const r = state.reaper;
    if (r.absorbingSpyId !== stunnedSpy.id) {
      r.absorbingSpyId = stunnedSpy.id;
      r.absorbProgress = 0;
    }
    r.absorbProgress += dt / C.SOUL_ABSORB_TIME;
    r.absorbSoundAccum += dt;
    if (r.absorbSoundAccum >= 0.14) {
      r.absorbSoundAccum = 0;
      Audio.playAbsorbTick(r.absorbProgress);
      state.spawnSoulParticle(r.rx, r.ry, stunnedSpy.x, stunnedSpy.y, r.x, r.y);
    }

    if (r.absorbProgress >= 1) {
      stunnedSpy.state = "captured";
      r.absorbingSpyId = null;
      r.absorbProgress = 0;
      Audio.playSoulCaptured();
      state.spawnBurst(r.rx, r.ry, stunnedSpy.x, stunnedSpy.y, "#5ce1e6", 28);
      state.addFloatText(r.rx, r.ry, stunnedSpy.x, stunnedSpy.y - 24, "魂を捕獲!!", "#5ce1e6");

      const capturedCount = state.spies.filter((s) => s.state === "captured").length;
      if (capturedCount >= state.spies.length) {
        state.allSoulsCaptured = true;
        if (state.playerSide === "spy") {
          state.setAlert(
            "💀 全スパイの魂が奪われた… 死神が冥界ゲートへ向かっている！",
            "danger"
          );
        } else {
          state.setAlert(
            "🏮 全員の魂をランタンに収めた！大広間(中央)の冥界ゲートから脱出せよ！",
            "good"
          );
        }
      } else {
        // 次のスパイの潜入を予約（1体ずつ登場）
        const nextSpy = state.spies.find((s) => s.state === "waiting" && s.enterAt === null);
        if (nextSpy) {
          nextSpy.enterAt = state.elapsed + C.NEXT_SPY_DELAY;
          if (state.playerSide === "spy") {
            state.setAlert(
              "💀 " +
                stunnedSpy.name +
                " が捕獲された！まもなく後続の " +
                nextSpy.name +
                "（" +
                nextSpy.role +
                "）へ交代する！",
              "danger"
            );
          } else {
            state.setAlert(
              "🏮 " +
                stunnedSpy.name +
                " の魂を捕獲！（" +
                capturedCount +
                "/" +
                state.spies.length +
                "）まもなく次のスパイ " +
                nextSpy.name +
                " が潜入する！",
              "good"
            );
          }
        } else {
          state.setAlert(
            "🏮 " + stunnedSpy.name + " の魂を捕獲！（" + capturedCount + "/" + state.spies.length + "）",
            "good"
          );
        }
      }
    }
  }

  function tryAiPlaceTrapHere(state) {
    const r = state.reaper;
    if (r.aiTrapCooldown > 0 || r.trapAmmo <= 0) return false;
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    const curCol = Math.max(1, Math.min(C.ROOM_COLS - 2, Math.floor(r.x / C.TILE_SIZE)));
    const curRow = Math.max(1, Math.min(C.ROOM_ROWS - 2, Math.floor(r.y / C.TILE_SIZE)));

    // 1. 隣接マスに未盗難の機密キャビネットがあれば家具罠を仕掛ける
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = curCol + dc;
      const nr = curRow + dr;
      if (nc >= 0 && nc < C.ROOM_COLS && nr >= 0 && nr < C.ROOM_ROWS) {
        if (room.tiles[nr][nc] === T.INTEL) {
          const intel = room.intels.find((i) => i.col === nc && i.row === nr && !i.stolen);
          if (intel) {
            r.dirX = dc;
            r.dirY = dr;
            const target = Traps.findPlacementTarget(state);
            if (target && target.type === "furniture" && target.valid && Math.random() < 0.78) {
              if (Traps.placeTrap(state)) {
                r.aiTrapCooldown = C.REAPER_AI_TRAP_COOLDOWN + Math.random() * 2.5;
                return true;
              }
            }
          }
        }
      }
    }

    // 2. 部屋の内側通路にいるとき一定確率で床罠を仕掛ける（ドア直前への即踏み罠は避ける）
    const inCenter = curCol >= 2 && curCol <= C.ROOM_COLS - 3 && curRow >= 2 && curRow <= C.ROOM_ROWS - 3;
    if (inCenter) {
      const target = Traps.findPlacementTarget(state);
      if (target && target.type === "floor" && target.valid && Math.random() < 0.32) {
        if (Traps.placeTrap(state)) {
          r.aiTrapCooldown = C.REAPER_AI_TRAP_COOLDOWN + Math.random() * 2.5;
          return true;
        }
      }
    }

    return false;
  }

  function pickReaperAiGoal(state) {
    const r = state.reaper;
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    const curCol = Math.max(1, Math.min(C.ROOM_COLS - 2, Math.floor(r.x / C.TILE_SIZE)));
    const curRow = Math.max(1, Math.min(C.ROOM_ROWS - 2, Math.floor(r.y / C.TILE_SIZE)));

    // 1. 全員捕獲済みなら大広間のゲートへ
    if (state.allSoulsCaptured) {
      if (r.rx === 1 && r.ry === 1) {
        r.aiTargetRoom = { rx: 1, ry: 1 };
        r.aiTargetDoor = null;
        r.aiPath = findTilePath(room, curCol, curRow, C.DOOR_COL, C.DOOR_ROW);
        return;
      }
      const nextStep = chooseNextDoorToward(r.rx, r.ry, 1, 1);
      const doorObj = room.doors.find((d) => d.dir === nextStep.dir);
      if (doorObj) {
        r.aiTargetRoom = { rx: 1, ry: 1 };
        r.aiTargetDoor = doorObj;
        r.aiPath = findTilePath(room, curCol, curRow, doorObj.col, doorObj.row);
      }
      return;
    }

    // 2. 気絶中のスパイがいれば最優先で向かう
    const stunnedSpy = state.spies.find((s) => s.state === "stunned");
    if (stunnedSpy) {
      if (stunnedSpy.rx === r.rx && stunnedSpy.ry === r.ry) {
        const sc = Math.max(1, Math.min(C.ROOM_COLS - 2, Math.floor(stunnedSpy.x / C.TILE_SIZE)));
        const sr = Math.max(1, Math.min(C.ROOM_ROWS - 2, Math.floor(stunnedSpy.y / C.TILE_SIZE)));
        const stand = findAdjacentWalkableTile(room, sc, sr) || { col: sc, row: sr };
        r.aiTargetDoor = null;
        r.aiPath = findTilePath(room, curCol, curRow, stand.col, stand.row);
        return;
      }
      const nextStep = chooseNextDoorToward(r.rx, r.ry, stunnedSpy.rx, stunnedSpy.ry);
      const doorObj = room.doors.find((d) => d.dir === nextStep.dir);
      if (doorObj) {
        r.aiTargetRoom = { rx: stunnedSpy.rx, ry: stunnedSpy.ry };
        r.aiTargetDoor = doorObj;
        r.aiPath = findTilePath(room, curCol, curRow, doorObj.col, doorObj.row);
      }
      return;
    }

    // 3. 同室に活動中のスパイがいる場合
    const activeSpy = getActiveSpy(state);
    if (activeSpy && activeSpy.rx === r.rx && activeSpy.ry === r.ry) {
      const sc = Math.max(1, Math.min(C.ROOM_COLS - 2, Math.floor(activeSpy.x / C.TILE_SIZE)));
      const sr = Math.max(1, Math.min(C.ROOM_ROWS - 2, Math.floor(activeSpy.y / C.TILE_SIZE)));
      if (isSpyVulnerable(activeSpy)) {
        // 無防備なスパイへ奇襲接近
        const stand = findAdjacentWalkableTile(room, sc, sr) || { col: sc, row: sr };
        r.aiTargetDoor = null;
        r.aiPath = findTilePath(room, curCol, curRow, stand.col, stand.row);
        return;
      }
      // 警戒中・聖水構え中のスパイには距離を取りつつ隣室へ退いて罠を狙う
      const neighbors = MapUtil.getNeighbors(r.rx, r.ry);
      if (neighbors.length > 0) {
        // スパイから遠いドアを選ぶ
        const scored = neighbors
          .map((n) => {
            const dObj = room.doors.find((d) => d.dir === n.dir);
            const dFromSpy = dObj ? dist(activeSpy.x, activeSpy.y, dObj.x, dObj.y) : 0;
            return { n, dObj, score: dFromSpy + Math.random() * 40 };
          })
          .filter((x) => x.dObj);
        scored.sort((a, b) => b.score - a.score);
        if (scored[0]) {
          r.aiTargetRoom = { rx: scored[0].n.rx, ry: scored[0].n.ry };
          r.aiTargetDoor = scored[0].dObj;
          r.aiPath = findTilePath(room, curCol, curRow, scored[0].dObj.col, scored[0].dObj.row);
          return;
        }
      }
    }

    // 4. パーツ不足なら補給箱のある部屋へ向かう
    if (r.trapAmmo <= 1) {
      const readySup = room.supplies.find((sup) => sup.cooldown <= 0);
      if (readySup) {
        const stand = findAdjacentWalkableTile(room, readySup.col, readySup.row);
        if (stand) {
          r.aiTargetDoor = null;
          r.aiPath = findTilePath(room, curCol, curRow, stand.col, stand.row);
          return;
        }
      }
    }

    // 5. 同室に未盗難の機密がありパーツがあれば罠設置ポジションへ寄る
    const availableIntels = room.intels.filter((i) => !i.stolen);
    const untrappedIntel = availableIntels.find(
      (i) => !state.traps.some((t) => t.armed && t.type === "furniture" && t.intelId === i.id)
    );
    if (untrappedIntel && r.trapAmmo > 0 && r.aiTrapCooldown <= 1.2 && Math.random() < 0.65) {
      const stand = findAdjacentWalkableTile(room, untrappedIntel.col, untrappedIntel.row);
      if (stand && (stand.col !== curCol || stand.row !== curRow)) {
        const path = findTilePath(room, curCol, curRow, stand.col, stand.row);
        if (path.length > 0) {
          r.aiTargetDoor = null;
          r.aiPath = path;
          return;
        }
      }
    }

    // 6. 最近の気配がある部屋、または機密が残っている部屋へ巡回
    let targetRoom = null;
    let latestAlert = -1;
    for (let gy = 0; gy < C.GRID_H; gy++) {
      for (let gx = 0; gx < C.GRID_W; gx++) {
        if (gx === r.rx && gy === r.ry) continue;
        const rm = state.rooms[gy][gx];
        if (state.elapsed - rm.lastAlertTime < 3.2 && rm.lastAlertTime > latestAlert) {
          latestAlert = rm.lastAlertTime;
          targetRoom = { rx: gx, ry: gy };
        }
      }
    }
    if (!targetRoom) {
      targetRoom = pickRoomWithIntel(state, r.rx, r.ry);
    }
    if (targetRoom.rx === r.rx && targetRoom.ry === r.ry) {
      const neighbors = MapUtil.getNeighbors(r.rx, r.ry);
      const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
      targetRoom = { rx: pick.rx, ry: pick.ry };
    }

    const nextStep = chooseNextDoorToward(r.rx, r.ry, targetRoom.rx, targetRoom.ry);
    const doorObj = room.doors.find((d) => d.dir === nextStep.dir);
    if (doorObj) {
      r.aiTargetRoom = targetRoom;
      r.aiTargetDoor = doorObj;
      r.aiPath = findTilePath(room, curCol, curRow, doorObj.col, doorObj.row);
    }
  }

  function updateReaperAI(state, dt) {
    const r = state.reaper;
    updateReaperCommon(state, dt);

    if (r.aiTrapCooldown > 0) r.aiTrapCooldown = Math.max(0, r.aiTrapCooldown - dt);
    if (r.aiThinkTimer > 0) r.aiThinkTimer = Math.max(0, r.aiThinkTimer - dt);

    if (r.stunTimer > 0) {
      r.stunTimer = Math.max(0, r.stunTimer - dt);
      r.absorbingSpyId = null;
      r.absorbProgress = 0;
      return;
    }

    // 1. 全魂捕獲済みでゲートに到達していれば脱出！
    if (state.allSoulsCaptured && r.rx === 1 && r.ry === 1) {
      const gateX = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
      const gateY = (C.DOOR_ROW + 0.5) * C.TILE_SIZE;
      if (dist(r.x, r.y, gateX, gateY) < 62) {
        state.finishGame("reaper", "死神が全員の魂をランタンに収め、冥界へ帰還した…");
        return;
      }
    }

    // 2. 近くに気絶スパイがいれば魂吸収！
    const stunnedSpyNear = state.spies.find(
      (s) =>
        s.state === "stunned" &&
        s.rx === r.rx &&
        s.ry === r.ry &&
        dist(r.x, r.y, s.x, s.y) <= C.SOUL_ABSORB_RANGE - 6
    );
    if (stunnedSpyNear) {
      absorbStunnedSpyStep(state, dt, stunnedSpyNear);
      return;
    } else {
      r.absorbingSpyId = null;
      r.absorbProgress = Math.max(0, r.absorbProgress - dt * 1.5);
    }

    // 3. 同室にスパイがいる場合の即応判断
    const activeSpy = getActiveSpy(state);
    if (activeSpy && activeSpy.rx === r.rx && activeSpy.ry === r.ry) {
      const dToSpy = dist(r.x, r.y, activeSpy.x, activeSpy.y);
      if (isSpyVulnerable(activeSpy)) {
        if (dToSpy <= C.SLASH_RANGE + activeSpy.radius - 6 && r.slashCooldown <= 0) {
          triggerSlash(state);
          return;
        }
        // 無防備なスパイへダッシュで急接近
        if (dToSpy > C.SLASH_RANGE && r.dashCooldown <= 0) {
          triggerDash(state);
        }
      } else if (activeSpy.state === "combat" && dToSpy < 175 && r.dashCooldown <= 0) {
        // 聖水フラッシュを撃たれそうなら霊体ステップで回避を試みる
        triggerDash(state);
      }
    }

    // 気絶スパイが別室にいるならダッシュを活用
    const stunnedElsewhere = state.spies.find((s) => s.state === "stunned");
    if (stunnedElsewhere && r.dashCooldown <= 0 && (stunnedElsewhere.rx !== r.rx || stunnedElsewhere.ry !== r.ry)) {
      triggerDash(state);
    }

    // 罠設置チャンス判定（気絶スパイ急行中や脱出中・同室交戦中は控えめ）
    const inUrgentMode = state.allSoulsCaptured || !!stunnedElsewhere;
    if (!inUrgentMode && !(activeSpy && activeSpy.rx === r.rx && activeSpy.ry === r.ry && isSpyVulnerable(activeSpy))) {
      tryAiPlaceTrapHere(state);
    }

    // パス再計算タイミング
    if (!r.aiPath || r.aiPath.length === 0 || r.aiThinkTimer <= 0) {
      pickReaperAiGoal(state);
      r.aiThinkTimer = activeSpy && activeSpy.rx === r.rx && activeSpy.ry === r.ry ? 0.45 : 1.1;
    }

    // パス追従移動
    if (r.aiPath && r.aiPath.length > 0) {
      const wp = r.aiPath[0];
      const dx = wp.x - r.x;
      const dy = wp.y - r.y;
      const d = Math.hypot(dx, dy);
      const speed = r.dashTimer > 0 ? C.REAPER_DASH_SPEED : C.REAPER_AI_SPEED;

      if (r.aiTargetDoor && dist(r.x, r.y, r.aiTargetDoor.x, r.aiTargetDoor.y) < C.TILE_SIZE * 0.45) {
        const doorDir = r.aiTargetDoor.dir;
        r.aiTargetDoor = null;
        r.aiPath = [];
        state.startRoomTransition(doorDir);
        return;
      }

      if (d < 6) {
        r.x = wp.x;
        r.y = wp.y;
        r.aiPath.shift();
        if (r.aiPath.length === 0 && r.aiTargetDoor) {
          const doorDir = r.aiTargetDoor.dir;
          r.aiTargetDoor = null;
          state.startRoomTransition(doorDir);
          return;
        }
      } else {
        r.dirX = dx / d;
        r.dirY = dy / d;
        r.animPhase += dt * 9;
        r.x += (dx / d) * speed * dt;
        r.y += (dy / d) * speed * dt;
      }
    }
  }

  function updateReaper(state, dt, keys) {
    if (state.playerSide === "spy") {
      updateReaperAI(state, dt);
      return;
    }

    const r = state.reaper;
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);

    updateReaperCommon(state, dt);

    if (r.stunTimer > 0) {
      r.stunTimer = Math.max(0, r.stunTimer - dt);
      r.absorbingSpyId = null;
      r.absorbProgress = 0;
      return;
    }

    // 魂吸収チェック（Space長押し）
    const holdingAction = keys["Space"];
    const stunnedSpy = state.spies.find(
      (s) =>
        s.state === "stunned" &&
        s.rx === r.rx &&
        s.ry === r.ry &&
        dist(r.x, r.y, s.x, s.y) <= C.SOUL_ABSORB_RANGE
    );

    if (holdingAction && stunnedSpy) {
      absorbStunnedSpyStep(state, dt, stunnedSpy);
      return; // 吸収中は静止
    } else {
      r.absorbingSpyId = null;
      r.absorbProgress = Math.max(0, r.absorbProgress - dt * 1.5);
    }

    // 冥界ゲート脱出チェック
    if (state.allSoulsCaptured && r.rx === 1 && r.ry === 1) {
      const gateX = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
      const gateY = (C.DOOR_ROW + 0.5) * C.TILE_SIZE;
      if (dist(r.x, r.y, gateX, gateY) < 62 && holdingAction) {
        state.finishGame("reaper", "全員の魂をランタンに収め、冥界へ帰還した！");
        return;
      }
    }

    // 移動入力（4方向）
    const rawX = (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) - (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0);
    const rawY = (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0) - (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0);
    const hasInput = rawX !== 0 || rawY !== 0;

    let inputDir = null;
    if (hasInput) {
      if (rawX !== 0 && rawY === 0) {
        inputDir = { dx: rawX, dy: 0 };
      } else if (rawY !== 0 && rawX === 0) {
        inputDir = { dx: 0, dy: rawY };
      } else {
        // 斜め同時押し時は直前と違う新しい軸を優先して曲がりやすくする
        if (Math.abs(r.dirX) >= Math.abs(r.dirY)) {
          inputDir = { dx: 0, dy: rawY };
        } else {
          inputDir = { dx: rawX, dy: 0 };
        }
      }
    } else {
      r.turnWaitTimer = 0;
      r.isMovingHeld = false;
    }

    const speed = r.dashTimer > 0 ? C.REAPER_DASH_SPEED : C.REAPER_SPEED;
    let budget = speed * dt;

    // すでに次のマスへ移動中なら、途中でキーを離しても元のマスに戻らず次のマス中央まで移動しきる
    // 到着した瞬間にまだキーが押されていれば連続して次のマスへ滑らかに進む
    let safety = 0;
    while (safety++ < 3) {
      if (!r.stepTarget) {
        if (!hasInput) break;

        // 現在の4方向と入力方向を比較
        const curFaceDx = Math.abs(r.dirX) >= Math.abs(r.dirY) ? (r.dirX >= 0 ? 1 : -1) : 0;
        const curFaceDy = Math.abs(r.dirX) >= Math.abs(r.dirY) ? 0 : (r.dirY >= 0 ? 1 : -1);
        const isDifferentDir = curFaceDx !== inputDir.dx || curFaceDy !== inputDir.dy;

        // 向きは押した瞬間に即座に反映
        r.dirX = inputDir.dx;
        r.dirY = inputDir.dy;

        // 停止状態から「別の方向」へ向きを変えた場合のみ、0.2秒の方向転換時間を挟む
        // すでに進行方向を向いている（または連続移動中・ステップ中）なら即座に移動開始！
        if (!r.isMovingHeld && r.dashTimer <= 0) {
          if (isDifferentDir) {
            r.turnWaitTimer = C.MOVE_TURN_DELAY;
            break;
          }
          if (r.turnWaitTimer > 0) {
            r.turnWaitTimer = Math.max(0, r.turnWaitTimer - dt);
            if (r.turnWaitTimer > 0) {
              break;
            }
          }
        }
        r.isMovingHeld = true;

        // 1マス先の目標タイルを決定
        let nextTarget = tryStartStep(state, room, r, inputDir.dx, inputDir.dy);
        // 斜め入力で優先軸が塞がっていたらもう片方の軸を試す
        if (!nextTarget && rawX !== 0 && rawY !== 0) {
          const alt = inputDir.dx !== 0 ? { dx: 0, dy: rawY } : { dx: rawX, dy: 0 };
          nextTarget = tryStartStep(state, room, r, alt.dx, alt.dy);
          if (nextTarget) {
            r.dirX = alt.dx;
            r.dirY = alt.dy;
          }
        }
        if (!nextTarget) break;
        r.stepTarget = nextTarget;
      }

      // 現在の目標マス中央へ向かって移動
      const t = r.stepTarget;
      const dx = t.x - r.x;
      const dy = t.y - r.y;
      const d = Math.hypot(dx, dy);
      r.animPhase += dt * 10;

      // ドアタイルへ踏み込んだら部屋遷移
      if (t.isDoor && d <= C.TILE_SIZE * 0.35) {
        state.startRoomTransition(t.doorDir);
        return;
      }

      if (d <= budget) {
        r.x = t.x;
        r.y = t.y;
        budget -= d;
        r.stepTarget = null;
        if (t.isDoor) {
          state.startRoomTransition(t.doorDir);
          return;
        }
        // キーを離していれば次のマス中央でピタッと停止
        if (!hasInput || !r.isMovingHeld) {
          break;
        }
        // まだ押し続けている場合は余剰budgetで次のマスへシームレスに継続
        if (budget <= 0.01) break;
      } else {
        r.x += (dx / d) * budget;
        r.y += (dy / d) * budget;
        break;
      }
    }

    // ノックバック等でマス中央からズレて静止している場合のみ最寄りマス中央へ補完
    if (!r.stepTarget && !hasInput) {
      const bestCell = findNearestWalkableCell(state, room, r.x, r.y);
      if (bestCell) {
        const targetX = (bestCell.col + 0.5) * C.TILE_SIZE;
        const targetY = (bestCell.row + 0.5) * C.TILE_SIZE;
        const dx = targetX - r.x;
        const dy = targetY - r.y;
        const d = Math.hypot(dx, dy);
        if (d > 1.2) {
          const step = Math.min(d, C.GRID_SNAP_SPEED * dt);
          MapUtil.moveWithCollision(room, r, (dx / d) * step, (dy / d) * step, false);
        } else {
          r.x = targetX;
          r.y = targetY;
        }
      }
    }
  }

  function isSpyAtCell(state, rx, ry, col, row) {
    const ts = C.TILE_SIZE;
    return state.spies.some((s) => {
      if (s.state === "waiting" || s.state === "captured") return false;
      if (s.rx !== rx || s.ry !== ry) return false;
      const sc = Math.floor(s.x / ts);
      const sr = Math.floor(s.y / ts);
      return sc === col && sr === row;
    });
  }

  function tryStartStep(state, room, r, dx, dy) {
    const ts = C.TILE_SIZE;
    const curCol = Math.max(0, Math.min(C.ROOM_COLS - 1, Math.floor(r.x / ts)));
    const curRow = Math.max(0, Math.min(C.ROOM_ROWS - 1, Math.floor(r.y / ts)));
    const nc = curCol + dx;
    const nr = curRow + dy;
    if (nc < 0 || nc >= C.ROOM_COLS || nr < 0 || nr >= C.ROOM_ROWS) return null;

    // 活動中（捕獲前）のスパイがいるマスへは移動不可
    if (isSpyAtCell(state, r.rx, r.ry, nc, nr)) return null;

    const tile = room.tiles[nr][nc];
    if (tile === T.DOOR) {
      const doorDir =
        nr === 0
          ? "north"
          : nr === C.ROOM_ROWS - 1
          ? "south"
          : nc === 0
          ? "west"
          : "east";
      return {
        col: nc,
        row: nr,
        x: (nc + 0.5) * ts,
        y: (nr + 0.5) * ts,
        isDoor: true,
        doorDir,
      };
    }

    if (!MapUtil.isSolidTile(tile)) {
      return {
        col: nc,
        row: nr,
        x: (nc + 0.5) * ts,
        y: (nr + 0.5) * ts,
        isDoor: false,
      };
    }

    // 霊体ステップ中は壁以外の障害物（家具・機密箱など）の1マス先が空いていればすり抜け可能
    if (r.dashTimer > 0 && tile !== T.WALL) {
      const nc2 = curCol + dx * 2;
      const nr2 = curRow + dy * 2;
      if (nc2 >= 1 && nc2 < C.ROOM_COLS - 1 && nr2 >= 1 && nr2 < C.ROOM_ROWS - 1) {
        if (!MapUtil.isSolidTile(room.tiles[nr2][nc2]) && !isSpyAtCell(state, r.rx, r.ry, nc2, nr2)) {
          return {
            col: nc2,
            row: nr2,
            x: (nc2 + 0.5) * ts,
            y: (nr2 + 0.5) * ts,
            isDoor: false,
          };
        }
      }
    }

    return null;
  }

  function findNearestWalkableCell(state, room, x, y) {
    let best = null;
    let bestD = Infinity;
    for (let row = 1; row < C.ROOM_ROWS - 1; row++) {
      for (let col = 1; col < C.ROOM_COLS - 1; col++) {
        if (MapUtil.isSolidTile(room.tiles[row][col])) continue;
        if (isSpyAtCell(state, room.rx, room.ry, col, row)) continue;
        const cx = (col + 0.5) * C.TILE_SIZE;
        const cy = (row + 0.5) * C.TILE_SIZE;
        const d = Math.hypot(x - cx, y - cy);
        if (d < bestD) {
          bestD = d;
          best = { col, row };
        }
      }
    }
    return best;
  }

  function triggerDash(state) {
    const r = state.reaper;
    if (r.stunTimer > 0 || r.dashCooldown > 0) return;
    r.dashTimer = C.REAPER_DASH_DURATION;
    r.dashCooldown = C.REAPER_DASH_COOLDOWN;
    Audio.playDash();
    state.spawnBurst(r.rx, r.ry, r.x, r.y, "#5ce1e6", 10);
  }

  function isSpyVulnerable(spy) {
    return spy.state === "investigating";
  }

  // Spaceキーの優先アクションを判定（スパイへのアクションを最優先し、該当がなければ罠設置）
  function getSpacePriorityAction(state) {
    const r = state.reaper;
    const stunnedNear = state.spies.some(
      (s) =>
        s.state === "stunned" &&
        s.rx === r.rx &&
        s.ry === r.ry &&
        dist(r.x, r.y, s.x, s.y) <= C.SOUL_ABSORB_RANGE
    );
    if (stunnedNear) return "absorb";

    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    const vulnNear = state.spies.some(
      (s) =>
        isSpyVulnerable(s) &&
        s.rx === r.rx &&
        s.ry === r.ry &&
        dist(r.x, r.y, s.x, s.y) <= C.SLASH_RANGE + s.radius &&
        hasLineOfSight(room, r.x, r.y, s.x, s.y)
    );
    if (vulnNear) return "ambush";

    if (state.allSoulsCaptured && r.rx === 1 && r.ry === 1) {
      const gateX = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
      const gateY = (C.DOOR_ROW + 0.5) * C.TILE_SIZE;
      if (dist(r.x, r.y, gateX, gateY) < 62) return "escape";
    }

    return "trap";
  }

  function triggerSlash(state) {
    const r = state.reaper;
    if (r.stunTimer > 0 || r.slashCooldown > 0) return false;

    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    // 死神が鎌で攻撃できるのは、射程内かつ視線上で機密を盗んでいるスパイがいる間のみ
    const stealingTargets = state.spies.filter(
      (s) =>
        s.rx === r.rx &&
        s.ry === r.ry &&
        isSpyVulnerable(s) &&
        dist(r.x, r.y, s.x, s.y) <= C.SLASH_RANGE + s.radius &&
        hasLineOfSight(room, r.x, r.y, s.x, s.y)
    );

    if (stealingTargets.length === 0) {
      if (state.playerSide !== "spy") {
        state.setAlert("⚔️ 鎌で攻撃できるのは、スパイが機密を盗んでいる間だけ！", "");
      }
      return false;
    }

    // 機密を盗んでいるスパイの方向へ自動で向きを合わせて鎌を振る
    const primaryTarget = stealingTargets[0];
    const tdx = primaryTarget.x - r.x;
    const tdy = primaryTarget.y - r.y;
    const td = Math.hypot(tdx, tdy) || 1;
    r.dirX = tdx / td;
    r.dirY = tdy / td;

    r.slashAngle = Math.atan2(r.dirY, r.dirX);
    r.slashTimer = C.SLASH_DURATION;
    r.slashCooldown = C.SLASH_COOLDOWN;
    Audio.playSlash();

    for (const spy of stealingTargets) {
      // 機密を盗んでいる無防備なスパイへの奇襲成功！
      if (spy.targetIntel) {
        spy.targetIntel.stealProgress = 0;
      }
      spy.state = "stunned";
      spy.stunTimer = C.AMBUSH_STUN_DURATION;
      spy.stunMax = C.AMBUSH_STUN_DURATION;
      spy.targetIntel = null;
      spy.disarmTarget = null;
      spy.path = [];
      spy.stepTarget = null;
      spy.isMovingHeld = false;
      spy.attackWindup = 0;

      state.stats.ambushHits = (state.stats.ambushHits || 0) + 1;
      room.lastAlertTime = state.elapsed;
      room.lastAlertKind = "trap";
      state.shakeTimer = 0.25;

      Audio.playBackstab();
      state.spawnBurst(spy.rx, spy.ry, spy.x, spy.y, "#5ce1e6", 24);
      state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 28, "奇襲成功!!", "#5ce1e6");
      if (state.playerSide === "spy") {
        state.setAlert("⚔️ 機密を盗んでいるスキを死神に奇襲された！復活を待て！", "danger");
      } else {
        state.setAlert(
          "⚔️ 奇襲成功！機密を盗んでいた " + spy.name + " を一撃で気絶させた！[Space長押し] で魂を吸い取れ！",
          "hot"
        );
      }
    }

    return true;
  }

  function damageReaper(state, spy) {
    const r = state.reaper;
    if (r.invulnTimer > 0 || r.dashTimer > 0) return;
    r.hp -= 1;
    r.invulnTimer = C.REAPER_INVULN_TIME;
    r.stunTimer = 0.65;
    r.absorbingSpyId = null;
    r.absorbProgress = 0;
    r.stepTarget = null;
    r.isMovingHeld = false;
    r.turnWaitTimer = 0;

    // ノックバック
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    const dx = r.x - spy.x;
    const dy = r.y - spy.y;
    const d = Math.hypot(dx, dy) || 1;
    MapUtil.moveWithCollision(room, r, (dx / d) * 34, (dy / d) * 34, false);

    state.shakeTimer = 0.3;
    Audio.playReaperHit();
    state.spawnBurst(r.rx, r.ry, r.x, r.y, "#ffffff", 20);
    state.addFloatText(r.rx, r.ry, r.x, r.y - 24, "聖水フラッシュ!", "#ff7a90");
    if (state.playerSide === "spy") {
      state.setAlert("✨ 聖水フラッシュ命中！死神の霊力を削った！（残りHP " + Math.max(0, r.hp) + "）", "good");
    } else {
      state.setAlert("💥 " + spy.name + " の聖水フラッシュを受けた！真正面は危険、罠にはめよう！", "danger");
    }

    if (r.hp <= 0) {
      const msg =
        state.playerSide === "spy"
          ? "聖水フラッシュで死神の霊力を完全に消し去った！"
          : "スパイの聖水反撃で霊力が尽きてしまった…";
      state.finishGame("spy", msg);
    }
  }

  function isReaperAtCell(state, rx, ry, col, row) {
    const r = state.reaper;
    if (r.rx !== rx || r.ry !== ry) return false;
    const ts = C.TILE_SIZE;
    return Math.floor(r.x / ts) === col && Math.floor(r.y / ts) === row;
  }

  function findNearestIntelForSpy(room, spy) {
    const ts = C.TILE_SIZE;
    const curCol = Math.max(0, Math.min(C.ROOM_COLS - 1, Math.floor(spy.x / ts)));
    const curRow = Math.max(0, Math.min(C.ROOM_ROWS - 1, Math.floor(spy.y / ts)));
    const fx = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? (spy.dirX >= 0 ? 1 : -1) : 0;
    const fy = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? 0 : (spy.dirY >= 0 ? 1 : -1);
    const frontCol = curCol + fx;
    const frontRow = curRow + fy;

    const frontIntel = room.intels.find(
      (i) => !i.stolen && i.col === frontCol && i.row === frontRow
    );
    if (frontIntel) return frontIntel;

    let best = null;
    let bestD = Infinity;
    for (const intel of room.intels) {
      if (intel.stolen) continue;
      const d = dist(spy.x, spy.y, intel.x, intel.y);
      if (d <= ts * 1.42 && d < bestD) {
        bestD = d;
        best = intel;
      }
    }
    return best;
  }

  function findNearestDisarmableTrapForSpy(state, spy) {
    if (!spy.canDisarmFloor) return null;
    let best = null;
    let bestD = Infinity;
    for (const trap of state.traps) {
      if (!trap.armed || trap.type !== "floor" || trap.rx !== spy.rx || trap.ry !== spy.ry) {
        continue;
      }
      const d = dist(spy.x, spy.y, trap.x, trap.y);
      if (d <= C.SPY_DISARM_RANGE && d < bestD) {
        bestD = d;
        best = trap;
      }
    }
    return best;
  }

  function tryStartSpyStep(state, room, spy, dx, dy) {
    const ts = C.TILE_SIZE;
    const curCol = Math.max(0, Math.min(C.ROOM_COLS - 1, Math.floor(spy.x / ts)));
    const curRow = Math.max(0, Math.min(C.ROOM_ROWS - 1, Math.floor(spy.y / ts)));
    const nc = curCol + dx;
    const nr = curRow + dy;
    if (nc < 0 || nc >= C.ROOM_COLS || nr < 0 || nr >= C.ROOM_ROWS) return null;

    if (isReaperAtCell(state, spy.rx, spy.ry, nc, nr)) return null;

    const tile = room.tiles[nr][nc];
    if (tile === T.DOOR) {
      const doorDir =
        nr === 0
          ? "north"
          : nr === C.ROOM_ROWS - 1
          ? "south"
          : nc === 0
          ? "west"
          : "east";
      return {
        col: nc,
        row: nr,
        x: (nc + 0.5) * ts,
        y: (nr + 0.5) * ts,
        isDoor: true,
        doorDir,
      };
    }

    if (!MapUtil.isSolidTile(tile)) {
      return {
        col: nc,
        row: nr,
        x: (nc + 0.5) * ts,
        y: (nr + 0.5) * ts,
        isDoor: false,
      };
    }

    return null;
  }

  function enterSpyDoor(state, spy, exitDir) {
    const oldRx = spy.rx;
    const oldRy = spy.ry;
    spy.stepTarget = null;

    if (exitDir === "north") spy.ry -= 1;
    else if (exitDir === "south") spy.ry += 1;
    else if (exitDir === "west") spy.rx -= 1;
    else if (exitDir === "east") spy.rx += 1;

    const enterDir = MapUtil.oppositeDir(exitDir);
    const spawn = MapUtil.doorSpawnPos(enterDir);
    spy.x = spawn.x;
    spy.y = spawn.y;

    if (state.startSpyTransition) {
      state.startSpyTransition(exitDir, oldRx, oldRy, spy.rx, spy.ry);
    }
    Audio.playRoomSlide();

    const newRoom = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
    newRoom.lastAlertTime = state.elapsed;
    newRoom.lastAlertKind = "spy";

    // 入室着地マスの床罠チェック
    if (Traps.checkFloorTraps(state, spy)) {
      spy.isMovingHeld = false;
    }
  }

  function triggerSpyHolyWater(state) {
    const spy = getActiveSpy(state);
    if (!spy || spy.state === "stunned" || spy.state === "combat" || spy.state === "investigating") {
      return false;
    }
    if (spy.attackCooldown > 0) return false;

    // 罠解除中なら中断して聖水反撃（機密奪取中は中断不可）
    spy.disarmTarget = null;
    spy.stepTarget = null;

    const r = state.reaper;
    if (r.rx === spy.rx && r.ry === spy.ry) {
      const dx = r.x - spy.x;
      const dy = r.y - spy.y;
      const d = Math.hypot(dx, dy) || 1;
      spy.dirX = dx / d;
      spy.dirY = dy / d;
    }

    spy.state = "combat";
    spy.attackWindup = C.SPY_HOLY_WATER_WINDUP;
    Audio.playSpyAlert();
    state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 30, "⚡ 聖水!", "#ffe066");
    return true;
  }

  function triggerSpyDash(state) {
    const spy = getActiveSpy(state);
    if (!spy || spy.state !== "roaming" || spy.dashCooldown > 0) return false;
    spy.dashTimer = C.SPY_DASH_DURATION;
    spy.dashCooldown = C.SPY_DASH_COOLDOWN;
    Audio.playDash();
    state.spawnBurst(spy.rx, spy.ry, spy.x, spy.y, spy.color, 10);
    return true;
  }

  function getSpySpacePriorityAction(state) {
    const spy = getActiveSpy(state);
    if (!spy || spy.state === "stunned" || spy.state === "combat" || spy.state === "investigating") {
      return "none";
    }
    const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
    if (findNearestIntelForSpy(room, spy)) return "investigate";
    if (findNearestDisarmableTrapForSpy(state, spy)) return "disarm";
    const r = state.reaper;
    if (r.rx === spy.rx && r.ry === spy.ry && spy.attackCooldown <= 0) {
      return "holywater";
    }
    return "none";
  }

  function updatePlayerSpy(state, dt, spy, keys) {
    if (state.spyTransition) return;

    const r = state.reaper;
    const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);

    if (spy.dashCooldown > 0) spy.dashCooldown = Math.max(0, spy.dashCooldown - dt);
    if (spy.dashTimer > 0) spy.dashTimer = Math.max(0, spy.dashTimer - dt);

    // 聖水フラッシュ構え・発射中
    if (spy.state === "combat") {
      if (r.rx === spy.rx && r.ry === spy.ry) {
        const dx = r.x - spy.x;
        const dy = r.y - spy.y;
        const d = Math.hypot(dx, dy) || 1;
        spy.dirX = dx / d;
        spy.dirY = dy / d;
      }

      spy.attackWindup -= dt;
      if (spy.attackWindup <= 0) {
        state.spawnBurst(spy.rx, spy.ry, spy.x + spy.dirX * 30, spy.y + spy.dirY * 30, "#fff5b8", 16);
        const sameRoom = r.rx === spy.rx && r.ry === spy.ry;
        if (sameRoom) {
          const dx = r.x - spy.x;
          const dy = r.y - spy.y;
          const d = Math.hypot(dx, dy);
          const dot = d > 1 ? (dx / d) * spy.dirX + (dy / d) * spy.dirY : 1;
          if (
            d <= C.SPY_HOLY_WATER_RANGE &&
            (d < 52 || dot > 0.35) &&
            hasLineOfSight(room, spy.x, spy.y, r.x, r.y)
          ) {
            damageReaper(state, spy);
          }
        }
        spy.attackCooldown = C.SPY_HOLY_WATER_COOLDOWN;
        spy.state = "roaming";
      }
      return;
    }

    const holdingAction = !!(keys && keys["Space"]);
    const nearIntel = findNearestIntelForSpy(room, spy);
    const nearTrap = findNearestDisarmableTrapForSpy(state, spy);

    // 機密奪取の開始（Space押下で開始し、一度始めると完了または気絶まで途中キャンセル不可）
    if (spy.state !== "investigating" && holdingAction && nearIntel) {
      spy.state = "investigating";
      spy.targetIntel = nearIntel;
      spy.investigateTimer = 0;
      spy.disarmTarget = null;
      spy.stepTarget = null;
      spy.isMovingHeld = false;
      room.lastAlertTime = state.elapsed;
      room.lastAlertKind = "spy";
    }

    // 機密奪取中（途中キャンセル不可：キーを離しても自動継続し、移動・攻撃も不可）
    if (spy.state === "investigating") {
      const intel = spy.targetIntel;
      if (!intel || intel.stolen) {
        spy.targetIntel = null;
        spy.investigateTimer = 0;
        spy.state = "roaming";
        return;
      }

      spy.investigateTimer += dt;
      intel.stealProgress = Math.min(1, spy.investigateTimer / spy.stealTime);

      if (spy.investigateTimer >= 0.55) {
        if (Traps.checkFurnitureTrap(state, spy, intel)) {
          intel.stealProgress = 0;
          return;
        }
      }

      if (Math.floor(spy.investigateTimer * 2) !== Math.floor((spy.investigateTimer - dt) * 2)) {
        room.lastAlertTime = state.elapsed;
        room.lastAlertKind = "spy";
      }

      if (spy.investigateTimer >= spy.stealTime) {
        intel.stolen = true;
        intel.stealProgress = 1;
        state.intelStolen += 1;
        room.lastAlertTime = state.elapsed;
        room.lastAlertKind = "intel";
        Audio.playIntelStolen();
        state.addFloatText(spy.rx, spy.ry, intel.x, intel.y - 20, "機密奪取!", "#5ce1e6");
        state.setAlert(
          "📁 【" + room.name + "】の機密を奪取！（" + state.intelStolen + "/" + C.INTEL_LOSS_LIMIT + "）",
          "good"
        );

        if (state.intelStolen >= C.INTEL_LOSS_LIMIT) {
          state.finishGame("spy", "屋敷の機密を5つ奪取し、スパイ作戦を完遂した！");
          return;
        }

        spy.targetIntel = null;
        spy.investigateTimer = 0;
        spy.state = "roaming";
      }
      return;
    }

    // Space長押しで床罠解除（AGENT GOLD専用）
    if (holdingAction && nearTrap) {
      if (spy.state !== "disarming" || spy.disarmTarget !== nearTrap) {
        spy.state = "disarming";
        spy.disarmTarget = nearTrap;
        spy.disarmTimer = C.SPY_DISARM_TIME;
        spy.stepTarget = null;
      }
      spy.disarmTimer -= dt;
      if (spy.disarmTimer <= 0) {
        nearTrap.armed = false;
        Audio.playTrapDisarm();
        state.addFloatText(spy.rx, spy.ry, nearTrap.x, nearTrap.y - 16, "罠を解除!", "#ffd966");
        state.setAlert("🔧 床罠を解除した！", "good");
        spy.disarmTarget = null;
        spy.state = "roaming";
      }
      return;
    } else if (spy.state === "disarming") {
      spy.disarmTarget = null;
      spy.state = "roaming";
    }

    // 4方向グリッド移動（死神と同じ快適な操作感）
    const k = keys || {};
    const rawX = (k["KeyD"] || k["ArrowRight"] ? 1 : 0) - (k["KeyA"] || k["ArrowLeft"] ? 1 : 0);
    const rawY = (k["KeyS"] || k["ArrowDown"] ? 1 : 0) - (k["KeyW"] || k["ArrowUp"] ? 1 : 0);
    const hasInput = rawX !== 0 || rawY !== 0;

    let inputDir = null;
    if (hasInput) {
      if (rawX !== 0 && rawY === 0) {
        inputDir = { dx: rawX, dy: 0 };
      } else if (rawY !== 0 && rawX === 0) {
        inputDir = { dx: 0, dy: rawY };
      } else {
        if (Math.abs(spy.dirX) >= Math.abs(spy.dirY)) {
          inputDir = { dx: 0, dy: rawY };
        } else {
          inputDir = { dx: rawX, dy: 0 };
        }
      }
    } else {
      spy.turnWaitTimer = 0;
      spy.isMovingHeld = false;
    }

    const baseSpeed = spy.speed * C.SPY_PLAYER_SPEED_MULT;
    const speed = spy.dashTimer > 0 ? baseSpeed * C.SPY_DASH_SPEED_MULT : baseSpeed;
    let budget = speed * dt;

    let safety = 0;
    while (safety++ < 3) {
      if (!spy.stepTarget) {
        if (!hasInput) break;

        const curFaceDx = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? (spy.dirX >= 0 ? 1 : -1) : 0;
        const curFaceDy = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? 0 : (spy.dirY >= 0 ? 1 : -1);
        const isDifferentDir = curFaceDx !== inputDir.dx || curFaceDy !== inputDir.dy;

        spy.dirX = inputDir.dx;
        spy.dirY = inputDir.dy;

        if (!spy.isMovingHeld && spy.dashTimer <= 0) {
          if (isDifferentDir) {
            spy.turnWaitTimer = C.MOVE_TURN_DELAY;
            break;
          }
          if (spy.turnWaitTimer > 0) {
            spy.turnWaitTimer = Math.max(0, spy.turnWaitTimer - dt);
            if (spy.turnWaitTimer > 0) {
              break;
            }
          }
        }
        spy.isMovingHeld = true;

        let nextTarget = tryStartSpyStep(state, room, spy, inputDir.dx, inputDir.dy);
        if (!nextTarget && rawX !== 0 && rawY !== 0) {
          const alt = inputDir.dx !== 0 ? { dx: 0, dy: rawY } : { dx: rawX, dy: 0 };
          nextTarget = tryStartSpyStep(state, room, spy, alt.dx, alt.dy);
          if (nextTarget) {
            spy.dirX = alt.dx;
            spy.dirY = alt.dy;
          }
        }
        if (!nextTarget) break;
        spy.stepTarget = nextTarget;
      }

      const t = spy.stepTarget;
      const dx = t.x - spy.x;
      const dy = t.y - spy.y;
      const d = Math.hypot(dx, dy);
      spy.animPhase += dt * 10;

      if (t.isDoor && d <= C.TILE_SIZE * 0.35) {
        enterSpyDoor(state, spy, t.doorDir);
        return;
      }

      if (d <= budget) {
        spy.x = t.x;
        spy.y = t.y;
        budget -= d;
        spy.stepTarget = null;
        if (t.isDoor) {
          enterSpyDoor(state, spy, t.doorDir);
          return;
        }
        if (Traps.checkFloorTraps(state, spy)) {
          return;
        }
        if (!hasInput || !spy.isMovingHeld) {
          break;
        }
        if (budget <= 0.01) break;
      } else {
        spy.x += (dx / d) * budget;
        spy.y += (dy / d) * budget;
        if (Traps.checkFloorTraps(state, spy)) {
          spy.stepTarget = null;
          return;
        }
        break;
      }
    }
  }

  function updateSpies(state, dt, keys) {
    const r = state.reaper;

    for (const spy of state.spies) {
      if (spy.state === "captured") continue;

      if (spy.attackCooldown > 0) {
        spy.attackCooldown = Math.max(0, spy.attackCooldown - dt);
      }

      // 侵入待機（1体ずつ順番に潜入）
      if (spy.state === "waiting") {
        if (spy.enterAt !== null && state.elapsed >= spy.enterAt) {
          spy.state = "roaming";
          const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
          room.lastAlertTime = state.elapsed;
          room.lastAlertKind = "spy";
          if (state.playerSide === "spy") {
            state.setAlert(
              "🕵️ " + spy.name + "（" + spy.role + "）で潜入開始！機密を5つ奪取せよ！",
              "good"
            );
          } else {
            state.setAlert("🕵️ " + spy.name + "（" + spy.role + "）が玄関ホールから潜入した！", "");
            assignSpyGoal(state, spy);
          }
        }
        continue;
      }

      // 気絶中
      if (spy.state === "stunned") {
        const beingAbsorbed = r.absorbingSpyId === spy.id;
        if (!beingAbsorbed) {
          spy.stunTimer -= dt;
        }
        if (spy.stunTimer <= 0) {
          spy.state = "roaming";
          spy.stunTimer = 0;
          spy.stepTarget = null;
          spy.isMovingHeld = false;
          state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 22, "復活!", "#ff9f43");
          if (state.playerSide !== "spy") {
            assignSpyGoal(state, spy);
          }
        }
        continue;
      }

      // プレイヤーがスパイ陣営なら手動操作
      if (state.playerSide === "spy") {
        updatePlayerSpy(state, dt, spy, keys);
        continue;
      }

      const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);

      // 罠解除中（GOLD専用）
      if (spy.state === "disarming") {
        spy.disarmTimer -= dt;
        if (!spy.disarmTarget || !spy.disarmTarget.armed) {
          spy.state = "roaming";
          continue;
        }
        if (spy.disarmTimer <= 0) {
          spy.disarmTarget.armed = false;
          Audio.playTrapDisarm();
          state.addFloatText(spy.rx, spy.ry, spy.disarmTarget.x, spy.disarmTarget.y - 16, "罠解除された!", "#ffd966");
          state.setAlert("⚠️ " + spy.name + " が床罠を見破って解除した！機密箱の家具罠が有効！", "danger");
          spy.disarmTarget = null;
          spy.state = "roaming";
        }
        continue;
      }

      // 同じ部屋で死神を発見したら聖水フラッシュ構え
      // （機密調査中・罠解除中は作業に夢中で無防備！気づかない）
      const sameRoom = spy.rx === r.rx && spy.ry === r.ry;
      if (
        sameRoom &&
        !isSpyVulnerable(spy) &&
        spy.attackCooldown <= 0 &&
        r.dashTimer <= 0
      ) {
        const dToReaper = dist(spy.x, spy.y, r.x, r.y);
        if (dToReaper < 168 && hasLineOfSight(room, spy.x, spy.y, r.x, r.y)) {
          if (spy.state !== "combat") {
            spy.state = "combat";
            spy.attackWindup = 0.78;
            Audio.playSpyAlert();
            state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 30, "!! 発見", "#ff6b81");
          }
        }
      }

      if (spy.state === "combat") {
        const dx = r.x - spy.x;
        const dy = r.y - spy.y;
        const d = Math.hypot(dx, dy) || 1;
        spy.dirX = dx / d;
        spy.dirY = dy / d;

        if (!sameRoom || d > 250) {
          spy.state = "roaming";
          spy.attackWindup = 0;
          assignSpyGoal(state, spy);
          continue;
        }

        spy.attackWindup -= dt;
        if (spy.attackWindup <= 0) {
          // 聖水フラッシュ発射
          state.spawnBurst(spy.rx, spy.ry, spy.x + spy.dirX * 30, spy.y + spy.dirY * 30, "#fff5b8", 16);
          if (d < 132 && hasLineOfSight(room, spy.x, spy.y, r.x, r.y)) {
            damageReaper(state, spy);
          }
          spy.attackCooldown = 3.2;
          spy.state = "roaming";
          assignSpyGoal(state, spy);
        }
        continue;
      }

      // 機密調査中
      if (spy.state === "investigating") {
        const intel = spy.targetIntel;
        if (!intel || intel.stolen) {
          spy.state = "roaming";
          assignSpyGoal(state, spy);
          continue;
        }
        spy.investigateTimer += dt;
        intel.stealProgress = Math.min(1, spy.investigateTimer / spy.stealTime);

        // 調査開始から0.55秒で家具罠チェック！
        if (spy.investigateTimer >= 0.55) {
          if (Traps.checkFurnitureTrap(state, spy, intel)) {
            intel.stealProgress = 0;
            continue;
          }
        }

        // ミニマップ上に気配を定期通知
        if (Math.floor(spy.investigateTimer * 2) !== Math.floor((spy.investigateTimer - dt) * 2)) {
          room.lastAlertTime = state.elapsed;
          room.lastAlertKind = "spy";
        }

        if (spy.investigateTimer >= spy.stealTime) {
          intel.stolen = true;
          intel.stealProgress = 1;
          state.intelStolen += 1;
          room.lastAlertTime = state.elapsed;
          room.lastAlertKind = "intel";
          Audio.playIntelStolen();
          state.addFloatText(spy.rx, spy.ry, intel.x, intel.y - 20, "機密盗難!", "#ff5c77");
          state.setAlert(
            "🚨 【" + room.name + "】で " + spy.name + " に機密を盗まれた！（" + state.intelStolen + "/" + C.INTEL_LOSS_LIMIT + "）",
            "danger"
          );

          if (state.intelStolen >= C.INTEL_LOSS_LIMIT) {
            state.finishGame("spy", "スパイたちに屋敷の機密を5つ盗まれてしまった…");
            return;
          }

          spy.targetIntel = null;
          spy.state = "roaming";
          assignSpyGoal(state, spy);
        }
        continue;
      }

      // 巡回・移動中 (roaming)
      if (!spy.path || spy.path.length === 0) {
        // 機密に到達していたら調査開始（死神が目の前の同室にいるときは開始せず退避）
        if (spy.targetIntel && !spy.targetIntel.stolen) {
          if (dist(spy.x, spy.y, spy.targetIntel.x, spy.targetIntel.y) < C.TILE_SIZE * 1.45) {
            if (sameRoom) {
              spy.targetIntel = null;
              assignSpyGoal(state, spy);
              continue;
            }
            spy.state = "investigating";
            spy.investigateTimer = 0;
            room.lastAlertTime = state.elapsed;
            room.lastAlertKind = "spy";
            continue;
          }
        }

        // ドアに到達していたら隣室へ移動
        if (spy.targetDoor && dist(spy.x, spy.y, spy.targetDoor.x, spy.targetDoor.y) < C.TILE_SIZE * 0.9) {
          const exitDir = spy.targetDoor.dir;
          const oldRx = spy.rx;
          const oldRy = spy.ry;

          // 隣室へ移動
          if (exitDir === "north") spy.ry -= 1;
          else if (exitDir === "south") spy.ry += 1;
          else if (exitDir === "west") spy.rx -= 1;
          else if (exitDir === "east") spy.rx += 1;

          const enterDir = MapUtil.oppositeDir(exitDir);
          const spawn = MapUtil.doorSpawnPos(enterDir);
          spy.x = spawn.x;
          spy.y = spawn.y;
          spy.targetDoor = null;

          if (state.startSpyTransition) {
            state.startSpyTransition(exitDir, oldRx, oldRy, spy.rx, spy.ry);
          }

          const newRoom = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
          newRoom.lastAlertTime = state.elapsed;
          newRoom.lastAlertKind = "spy";

          // 入室着地マスの床罠チェック
          if (Traps.checkFloorTraps(state, spy)) {
            continue;
          }

          assignSpyGoal(state, spy);
          continue;
        }

        assignSpyGoal(state, spy);
        continue;
      }

      // パスの次のノードへ進む
      const wp = spy.path[0];
      const dx = wp.x - spy.x;
      const dy = wp.y - spy.y;
      const d = Math.hypot(dx, dy);

      if (d < 6) {
        spy.x = wp.x;
        spy.y = wp.y;
        spy.path.shift();
      } else {
        const vx = (dx / d) * spy.speed;
        const vy = (dy / d) * spy.speed;
        spy.dirX = dx / d;
        spy.dirY = dy / d;
        spy.animPhase += dt * 9;
        spy.x += vx * dt;
        spy.y += vy * dt;
      }

      // 床罠チェック
      Traps.checkFloorTraps(state, spy);
    }
  }

  return {
    createReaper,
    createSpies,
    getActiveSpy,
    updateReaper,
    updateSpies,
    triggerDash,
    triggerSlash,
    triggerSpyDash,
    triggerSpyHolyWater,
    isSpyVulnerable,
    getSpacePriorityAction,
    getSpySpacePriorityAction,
    findNearestIntelForSpy,
    findNearestDisarmableTrapForSpy,
  };
})();
