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
    };
  }

  function createSpies() {
    const entryX = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
    const entryY = (C.ROOM_ROWS - 1.5) * C.TILE_SIZE;
    return [
      {
        id: 1,
        name: "AGENT RED",
        role: "工作員",
        color: "#ff5c77",
        hatColor: "#8c1d35",
        speed: 120,
        stealTime: 5.0,
        canDisarmFloor: false,
        enterAt: 1.2, // 1人目から順に1体ずつ潜入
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
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
        animPhase: 0,
        thinkTimer: 0,
      },
      {
        id: 2,
        name: "AGENT BLUE",
        role: "俊足スカウト",
        color: "#4aa3ff",
        hatColor: "#1d4e8c",
        speed: 152,
        stealTime: 5.8,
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
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
        animPhase: 1.5,
        thinkTimer: 0,
      },
      {
        id: 3,
        name: "AGENT GOLD",
        role: "解錠師",
        color: "#f7c948",
        hatColor: "#8f6b12",
        speed: 108,
        stealTime: 4.0,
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
        targetIntel: null,
        investigateTimer: 0,
        disarmTarget: null,
        disarmTimer: 0,
        attackWindup: 0,
        attackCooldown: 0,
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

    // 同じ部屋に未盗難の機密があれば狙う
    const availableIntels = room.intels.filter((i) => !i.stolen);
    if (availableIntels.length > 0 && Math.random() < 0.85) {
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

  function updateReaper(state, dt, keys) {
    const r = state.reaper;
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);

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
        state.addFloatText(r.rx, r.ry, r.x, r.y - 22, "⚙️ パーツ+1", "#9bf7ff");
      }
    } else {
      r.trapRegenTimer = C.TRAP_REGEN_INTERVAL;
    }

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
          state.setAlert(
            "🏮 全員の魂をランタンに収めた！大広間(中央)の冥界ゲートから脱出せよ！",
            "good"
          );
        } else {
          // 次のスパイの潜入を予約（1体ずつ登場）
          const nextSpy = state.spies.find((s) => s.state === "waiting" && s.enterAt === null);
          if (nextSpy) {
            nextSpy.enterAt = state.elapsed + C.NEXT_SPY_DELAY;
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
          } else {
            state.setAlert(
              "🏮 " + stunnedSpy.name + " の魂を捕獲！（" + capturedCount + "/" + state.spies.length + "）",
              "good"
            );
          }
        }
      }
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
        state.finishGame(true, "全員の魂をランタンに収め、冥界へ帰還した！");
        return;
      }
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
            sup.cooldown = 18;
            Audio.playSupply();
            state.spawnBurst(r.rx, r.ry, sup.x, sup.y, "#f7c948", 12);
            state.addFloatText(r.rx, r.ry, sup.x, sup.y - 20, "罠パーツ +" + gain, "#f7c948");
          }
        }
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
    return spy.state === "investigating" || spy.state === "disarming";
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

    const vulnNear = state.spies.some(
      (s) =>
        isSpyVulnerable(s) &&
        s.rx === r.rx &&
        s.ry === r.ry &&
        dist(r.x, r.y, s.x, s.y) <= C.SLASH_RANGE + s.radius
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
    const sameRoomSpies = state.spies.filter(
      (s) => s.rx === r.rx && s.ry === r.ry && s.state !== "waiting" && s.state !== "captured"
    );

    // 射程内に無防備なスパイがいればそちらへ自動で向きを合わせる
    const vulnNear = sameRoomSpies.find(
      (s) => isSpyVulnerable(s) && dist(r.x, r.y, s.x, s.y) <= C.SLASH_RANGE + 14
    );
    if (vulnNear) {
      const dx = vulnNear.x - r.x;
      const dy = vulnNear.y - r.y;
      const d = Math.hypot(dx, dy) || 1;
      r.dirX = dx / d;
      r.dirY = dy / d;
    }

    r.slashAngle = Math.atan2(r.dirY, r.dirX);
    r.slashTimer = C.SLASH_DURATION;
    r.slashCooldown = C.SLASH_COOLDOWN;
    Audio.playSlash();

    let hitSomething = false;
    for (const spy of sameRoomSpies) {
      if (spy.state === "stunned") continue;
      const dx = spy.x - r.x;
      const dy = spy.y - r.y;
      const d = Math.hypot(dx, dy);
      if (d > C.SLASH_RANGE + spy.radius) continue;

      // 密着または前方160度以内かつ壁越しでない
      const dot = d > 1 ? (dx / d) * Math.cos(r.slashAngle) + (dy / d) * Math.sin(r.slashAngle) : 1;
      if (d > 48 && dot < -0.15) continue;
      if (!hasLineOfSight(room, r.x, r.y, spy.x, spy.y)) continue;

      hitSomething = true;

      if (isSpyVulnerable(spy)) {
        // 無防備なスパイへの奇襲成功！
        if (spy.targetIntel) {
          spy.targetIntel.stealProgress = 0;
        }
        spy.state = "stunned";
        spy.stunTimer = C.AMBUSH_STUN_DURATION;
        spy.stunMax = C.AMBUSH_STUN_DURATION;
        spy.targetIntel = null;
        spy.disarmTarget = null;
        spy.path = [];
        spy.attackWindup = 0;

        state.stats.ambushHits = (state.stats.ambushHits || 0) + 1;
        room.lastAlertTime = state.elapsed;
        room.lastAlertKind = "trap";
        state.shakeTimer = 0.25;

        Audio.playBackstab();
        state.spawnBurst(spy.rx, spy.ry, spy.x, spy.y, "#5ce1e6", 24);
        state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 28, "奇襲成功!!", "#5ce1e6");
        state.setAlert(
          "⚔️ 奇襲成功！無防備な " + spy.name + " を一撃で気絶させた！[Space長押し] で魂を吸い取れ！",
          "hot"
        );
      } else {
        // 警戒中のスパイは正面攻撃をガードして反撃体勢へ
        Audio.playGuard();
        state.spawnBurst(spy.rx, spy.ry, spy.x, spy.y, "#ffe066", 12);
        state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 26, "ガードされた!", "#ffe066");
        spy.state = "combat";
        spy.attackWindup = 0.48;
        spy.attackCooldown = 0;
        state.setAlert(
          "⚠️ 警戒中のスパイには鎌が防がれる！罠にはめるか、盗んでいる無防備なスキを狙おう！",
          "danger"
        );
      }
    }

    return hitSomething;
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
    state.setAlert("💥 " + spy.name + " の聖水フラッシュを受けた！真正面は危険、罠にはめよう！", "danger");

    if (r.hp <= 0) {
      state.finishGame(false, "スパイの聖水反撃で霊力が尽きてしまった…");
    }
  }

  function updateSpies(state, dt) {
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
          state.setAlert("🕵️ " + spy.name + "（" + spy.role + "）が玄関ホールから潜入した！", "");
          assignSpyGoal(state, spy);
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
          state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 22, "復活!", "#ff9f43");
          assignSpyGoal(state, spy);
        }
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
          state.setAlert("⚠️ " + spy.name + " が床罠を見破って解除した！ドア罠や家具罠が有効！", "danger");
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
        if (dToReaper < 195 && hasLineOfSight(room, spy.x, spy.y, r.x, r.y)) {
          if (spy.state !== "combat") {
            spy.state = "combat";
            spy.attackWindup = 0.62;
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
          if (d < 155 && hasLineOfSight(room, spy.x, spy.y, r.x, r.y)) {
            damageReaper(state, spy);
          }
          spy.attackCooldown = 2.4;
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
            state.finishGame(false, "スパイたちに屋敷の機密を5つ盗まれてしまった…");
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
        // 機密に到達していたら調査開始
        if (spy.targetIntel && !spy.targetIntel.stolen) {
          if (dist(spy.x, spy.y, spy.targetIntel.x, spy.targetIntel.y) < C.TILE_SIZE * 1.45) {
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

          // 出る側のドア罠チェック
          if (Traps.checkDoorTrap(state, spy, oldRx, oldRy, exitDir)) {
            continue;
          }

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

          // 入った側のドア罠チェック
          if (Traps.checkDoorTrap(state, spy, spy.rx, spy.ry, enterDir)) {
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
    updateReaper,
    updateSpies,
    triggerDash,
    triggerSlash,
    isSpyVulnerable,
    getSpacePriorityAction,
  };
})();
