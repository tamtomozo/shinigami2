window.Shinigami = window.Shinigami || {};

window.Shinigami.Traps = (function () {
  const C = window.Shinigami.CONFIG;
  const T = C.TILES;
  const MapUtil = window.Shinigami.Map;
  const Audio = window.Shinigami.Audio;

  let nextTrapId = 1;

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function getFacingCardinal(dirX, dirY) {
    if (Math.abs(dirX) >= Math.abs(dirY)) {
      return { dx: dirX >= 0 ? 1 : -1, dy: 0 };
    }
    return { dx: 0, dy: dirY >= 0 ? 1 : -1 };
  }

  function findPlacementTarget(state) {
    const r = state.reaper;
    const room = MapUtil.getRoom(state.rooms, r.rx, r.ry);
    const roomTraps = state.traps.filter((t) => t.rx === r.rx && t.ry === r.ry && t.armed);

    const curCol = Math.max(0, Math.min(C.ROOM_COLS - 1, Math.floor(r.x / C.TILE_SIZE)));
    const curRow = Math.max(0, Math.min(C.ROOM_ROWS - 1, Math.floor(r.y / C.TILE_SIZE)));
    const face = getFacingCardinal(r.dirX, r.dirY);
    const frontCol = curCol + face.dx;
    const frontRow = curRow + face.dy;

    // 1. 向いている目の前がドア／未盗難機密箱ならそこに設置（上に入れないマスのため）
    if (frontCol >= 0 && frontCol < C.ROOM_COLS && frontRow >= 0 && frontRow < C.ROOM_ROWS) {
      const frontTile = room.tiles[frontRow][frontCol];

      if (frontTile === T.DOOR) {
        const door = room.doors.find((d) => d.col === frontCol && d.row === frontRow);
        if (door) {
          const exists = roomTraps.some((t) => t.type === "door" && t.doorDir === door.dir);
          return {
            type: "door",
            label: C.TRAP_TYPES.DOOR.name,
            x: door.x,
            y: door.y,
            col: frontCol,
            row: frontRow,
            doorDir: door.dir,
            valid: !exists && roomTraps.length < C.MAX_TRAPS_PER_ROOM,
            reason: exists ? "設置済み" : roomTraps.length >= C.MAX_TRAPS_PER_ROOM ? "この部屋の罠上限" : null,
          };
        }
      }

      if (frontTile === T.INTEL) {
        const intel = room.intels.find((i) => i.col === frontCol && i.row === frontRow);
        if (intel && !intel.stolen) {
          const exists = roomTraps.some((t) => t.type === "furniture" && t.intelId === intel.id);
          return {
            type: "furniture",
            label: C.TRAP_TYPES.FURNITURE.name,
            x: intel.x,
            y: intel.y,
            col: frontCol,
            row: frontRow,
            intelId: intel.id,
            valid: !exists && roomTraps.length < C.MAX_TRAPS_PER_ROOM,
            reason: exists ? "設置済み" : roomTraps.length >= C.MAX_TRAPS_PER_ROOM ? "この部屋の罠上限" : null,
          };
        }
      }
    }

    // 2. それ以外は「今自分がいるマス（足元）」に床罠を設置
    const curTile = room.tiles[curRow][curCol];
    if (curTile === T.FLOOR || curTile === T.ENTRANCE) {
      const exists = roomTraps.some((t) => t.type === "floor" && t.col === curCol && t.row === curRow);
      return {
        type: "floor",
        label: C.TRAP_TYPES.FLOOR.name,
        x: (curCol + 0.5) * C.TILE_SIZE,
        y: (curRow + 0.5) * C.TILE_SIZE,
        col: curCol,
        row: curRow,
        valid: !exists && roomTraps.length < C.MAX_TRAPS_PER_ROOM,
        reason: exists ? "設置済み" : roomTraps.length >= C.MAX_TRAPS_PER_ROOM ? "この部屋の罠上限" : null,
      };
    }

    return null;
  }

  function placeTrap(state) {
    const r = state.reaper;
    if (r.stunTimer > 0) return false;
    if (r.trapAmmo <= 0) {
      state.setAlert("⚙️ 罠パーツが足りない！部屋の📦補給箱で補充しよう", "danger");
      return false;
    }
    const target = findPlacementTarget(state);
    if (!target) {
      state.setAlert("ここには罠を仕掛けられない", "");
      return false;
    }
    if (!target.valid) {
      state.setAlert("罠を置けない: " + (target.reason || ""), "");
      return false;
    }

    const trap = {
      id: nextTrapId++,
      type: target.type,
      rx: r.rx,
      ry: r.ry,
      x: target.x,
      y: target.y,
      col: target.col,
      row: target.row,
      doorDir: target.doorDir || null,
      intelId: target.intelId || null,
      armed: true,
      placedAt: state.elapsed,
    };

    state.traps.push(trap);
    r.trapAmmo -= 1;
    state.stats.trapsPlaced += 1;
    Audio.playPlaceTrap();
    state.spawnBurst(trap.rx, trap.ry, trap.x, trap.y, "#b47cff", 10);
    state.addFloatText(trap.rx, trap.ry, trap.x, trap.y - 16, target.label + " 設置!", "#d5b8ff");
    state.setAlert("仕掛けた: " + target.label + "（残りパーツ " + r.trapAmmo + "）", "good");
    return true;
  }

  function triggerTrap(state, trap, spy) {
    if (!trap.armed) return;
    trap.armed = false;

    const spec =
      trap.type === "door"
        ? C.TRAP_TYPES.DOOR
        : trap.type === "furniture"
        ? C.TRAP_TYPES.FURNITURE
        : C.TRAP_TYPES.FLOOR;

    spy.state = "stunned";
    spy.stunTimer = spec.stunDuration;
    spy.stunMax = spec.stunDuration;
    spy.targetIntel = null;
    spy.path = [];
    spy.attackWindup = 0;

    state.stats.trapsHit += 1;

    const room = MapUtil.getRoom(state.rooms, spy.rx, spy.ry);
    room.lastAlertTime = state.elapsed;
    room.lastAlertKind = "trap";

    const sameRoom = spy.rx === state.reaper.rx && spy.ry === state.reaper.ry;
    if (sameRoom) {
      state.shakeTimer = 0.28;
    }

    Audio.playTrapHit(trap.type);

    const boomColor = trap.type === "door" ? "#ff6b6b" : trap.type === "furniture" ? "#f7c948" : "#c792ff";
    const word = trap.type === "door" ? "BOOM!!" : trap.type === "furniture" ? "SURPRISE!!" : "SNAPPED!!";
    state.spawnBurst(spy.rx, spy.ry, spy.x, spy.y, boomColor, 22);
    state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 26, word, boomColor);

    const locText = sameRoom ? "目の前で" : "【" + room.name + "】で";
    state.setAlert(
      "⚡ 罠命中！" + locText + " " + spy.name + " が「" + spec.name + "」で気絶！急いで魂を吸い取れ！",
      "hot"
    );
  }

  function checkDoorTrap(state, spy, rx, ry, dir) {
    const trap = state.traps.find(
      (t) => t.armed && t.type === "door" && t.rx === rx && t.ry === ry && t.doorDir === dir
    );
    if (trap) {
      triggerTrap(state, trap, spy);
      return true;
    }
    return false;
  }

  function checkFurnitureTrap(state, spy, intel) {
    const trap = state.traps.find(
      (t) => t.armed && t.type === "furniture" && t.intelId === intel.id
    );
    if (trap) {
      triggerTrap(state, trap, spy);
      return true;
    }
    return false;
  }

  function checkFloorTraps(state, spy) {
    const traps = state.traps.filter(
      (t) => t.armed && t.type === "floor" && t.rx === spy.rx && t.ry === spy.ry
    );
    for (const trap of traps) {
      const d = dist(spy.x, spy.y, trap.x, trap.y);
      // 慎重な解錠師(GOLD)は近くで気づいて解除を試みることがある
      if (
        spy.canDisarmFloor &&
        !trap.checkedByGold &&
        d < 78 &&
        d > 34 &&
        spy.state === "roaming"
      ) {
        trap.checkedByGold = true;
        if (Math.random() < 0.55) {
          spy.state = "disarming";
          spy.disarmTarget = trap;
          spy.disarmTimer = 1.4;
          state.addFloatText(spy.rx, spy.ry, spy.x, spy.y - 26, "罠発見…解除中", "#ffd966");
          return true;
        }
      }
      if (d < 34) {
        triggerTrap(state, trap, spy);
        return true;
      }
    }
    return false;
  }

  return {
    findPlacementTarget,
    placeTrap,
    triggerTrap,
    checkDoorTrap,
    checkFurnitureTrap,
    checkFloorTraps,
  };
})();
