window.Shinigami = window.Shinigami || {};

window.Shinigami.Map = (function () {
  const C = window.Shinigami.CONFIG;
  const T = C.TILES;

  // 3x3 洋館の各部屋定義（外周壁を含めて7x7、内側の地面パネルはちょうど5x5）
  const ROOM_DEFS = [
    [
      {
        name: "書斎",
        floorColor: "#1d1b2c",
        floorAlt: "#242138",
        wallColor: "#353152",
        accent: "#7b68ee",
        layout: [
          "WWWWWWW",
          "WI...FW",
          "W.....W",
          "W.....D",
          "W.....W",
          "WS...IW",
          "WWWDWWW",
        ],
      },
      {
        name: "応接間",
        floorColor: "#241926",
        floorAlt: "#2d1f30",
        wallColor: "#48304c",
        accent: "#e06c9f",
        layout: [
          "WWWWWWW",
          "W.I.I.W",
          "W.....W",
          "D..F..D",
          "W.....W",
          "WS...FW",
          "WWWDWWW",
        ],
      },
      {
        name: "金庫室",
        floorColor: "#182229",
        floorAlt: "#1f2c35",
        wallColor: "#314854",
        accent: "#f7c948",
        layout: [
          "WWWWWWW",
          "WI...IW",
          "W.....W",
          "D..F..W",
          "W.....W",
          "W....SW",
          "WWWDWWW",
        ],
      },
    ],
    [
      {
        name: "食堂",
        floorColor: "#241e19",
        floorAlt: "#2e2620",
        wallColor: "#4b3c31",
        accent: "#d98b48",
        layout: [
          "WWWDWWW",
          "WI...FW",
          "W.....W",
          "W..F..D",
          "W.....W",
          "WF...IW",
          "WWWDWWW",
        ],
      },
      {
        name: "大広間",
        floorColor: "#181d2b",
        floorAlt: "#20273b",
        wallColor: "#323b59",
        accent: "#5ce1e6",
        layout: [
          "WWWDWWW",
          "WS...FW",
          "W.....W",
          "D..G..D",
          "W.....W",
          "WF...SW",
          "WWWDWWW",
        ],
      },
      {
        name: "実験室",
        floorColor: "#162421",
        floorAlt: "#1d302c",
        wallColor: "#2b4a42",
        accent: "#4be3ac",
        layout: [
          "WWWDWWW",
          "WF...IW",
          "W.....W",
          "D..F..W",
          "W.....W",
          "WI...SW",
          "WWWDWWW",
        ],
      },
    ],
    [
      {
        name: "倉庫",
        floorColor: "#211d1c",
        floorAlt: "#2b2524",
        wallColor: "#443a38",
        accent: "#c89f74",
        layout: [
          "WWWDWWW",
          "WS...IW",
          "W.....W",
          "W..F..D",
          "W.....W",
          "WF...SW",
          "WWWWWWW",
        ],
      },
      {
        name: "玄関ホール",
        floorColor: "#221a20",
        floorAlt: "#2c222a",
        wallColor: "#473542",
        accent: "#ff6b81",
        layout: [
          "WWWDWWW",
          "WF...FW",
          "W.....W",
          "D.....D",
          "W.....W",
          "W..E..W",
          "WWWWWWW",
        ],
      },
      {
        name: "図書室",
        floorColor: "#1b1d2b",
        floorAlt: "#232638",
        wallColor: "#383d5c",
        accent: "#9b87ff",
        layout: [
          "WWWDWWW",
          "WI...IW",
          "W.....W",
          "D..F..W",
          "W.....W",
          "WS...FW",
          "WWWWWWW",
        ],
      },
    ],
  ];

  function charToTile(ch) {
    switch (ch) {
      case "W": return T.WALL;
      case "D": return T.DOOR;
      case "F": return T.FURNITURE;
      case "I": return T.INTEL;
      case "S": return T.SUPPLY;
      case "G": return T.GATE;
      case "E": return T.ENTRANCE;
      default: return T.FLOOR;
    }
  }

  function createWorld() {
    const rooms = [];
    let intelId = 1;
    let supplyId = 1;

    for (let ry = 0; ry < C.GRID_H; ry++) {
      rooms[ry] = [];
      for (let rx = 0; rx < C.GRID_W; rx++) {
        const def = ROOM_DEFS[ry][rx];
        const tiles = [];
        const intels = [];
        const supplies = [];
        const doors = [];

        for (let r = 0; r < C.ROOM_ROWS; r++) {
          tiles[r] = [];
          for (let c = 0; c < C.ROOM_COLS; c++) {
            const tile = charToTile(def.layout[r][c]);
            tiles[r][c] = tile;

            if (tile === T.INTEL) {
              intels.push({
                id: intelId++,
                rx,
                ry,
                col: c,
                row: r,
                x: (c + 0.5) * C.TILE_SIZE,
                y: (r + 0.5) * C.TILE_SIZE,
                stolen: false,
                stealProgress: 0,
              });
            } else if (tile === T.SUPPLY) {
              supplies.push({
                id: supplyId++,
                rx,
                ry,
                col: c,
                row: r,
                x: (c + 0.5) * C.TILE_SIZE,
                y: (r + 0.5) * C.TILE_SIZE,
                cooldown: 0,
              });
            } else if (tile === T.DOOR) {
              let dir = "north";
              if (r === 0) dir = "north";
              else if (r === C.ROOM_ROWS - 1) dir = "south";
              else if (c === 0) dir = "west";
              else if (c === C.ROOM_COLS - 1) dir = "east";
              doors.push({
                dir,
                col: c,
                row: r,
                x: (c + 0.5) * C.TILE_SIZE,
                y: (r + 0.5) * C.TILE_SIZE,
              });
            }
          }
        }

        rooms[ry][rx] = {
          rx,
          ry,
          name: def.name,
          floorColor: def.floorColor,
          floorAlt: def.floorAlt,
          wallColor: def.wallColor,
          accent: def.accent,
          tiles,
          intels,
          supplies,
          doors,
          lastAlertTime: -10,
          lastAlertKind: null,
        };
      }
    }

    return rooms;
  }

  function isSolidTile(tile) {
    return (
      tile === T.WALL ||
      tile === T.FURNITURE ||
      tile === T.INTEL ||
      tile === T.SUPPLY
    );
  }

  function getRoom(rooms, rx, ry) {
    if (ry < 0 || ry >= C.GRID_H || rx < 0 || rx >= C.GRID_W) return null;
    return rooms[ry][rx];
  }

  function collidesAt(room, x, y, radius, allowThroughFurniture) {
    const left = Math.floor((x - radius) / C.TILE_SIZE);
    const right = Math.floor((x + radius) / C.TILE_SIZE);
    const top = Math.floor((y - radius) / C.TILE_SIZE);
    const bottom = Math.floor((y + radius) / C.TILE_SIZE);

    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        if (r < 0 || r >= C.ROOM_ROWS || c < 0 || c >= C.ROOM_COLS) {
          continue;
        }
        const tile = room.tiles[r][c];
        if (allowThroughFurniture) {
          if (tile === T.WALL) return true;
        } else {
          if (isSolidTile(tile)) return true;
        }
      }
    }
    return false;
  }

  function moveWithCollision(room, entity, dx, dy, allowThroughFurniture) {
    const r = entity.radius;
    let nx = entity.x + dx;
    let ny = entity.y;
    if (!collidesAt(room, nx, ny, r, allowThroughFurniture)) {
      entity.x = nx;
    }
    nx = entity.x;
    ny = entity.y + dy;
    if (!collidesAt(room, nx, ny, r, allowThroughFurniture)) {
      entity.y = ny;
    }
  }

  function getNeighbors(rx, ry) {
    const list = [];
    if (ry > 0) list.push({ rx, ry: ry - 1, dir: "north" });
    if (ry < C.GRID_H - 1) list.push({ rx, ry: ry + 1, dir: "south" });
    if (rx > 0) list.push({ rx: rx - 1, ry, dir: "west" });
    if (rx < C.GRID_W - 1) list.push({ rx: rx + 1, ry, dir: "east" });
    return list;
  }

  function oppositeDir(dir) {
    if (dir === "north") return "south";
    if (dir === "south") return "north";
    if (dir === "west") return "east";
    return "west";
  }

  // ドアから入った直後は、入口に隣接する内側マスの中央にピッタリ着地
  function doorSpawnPos(dir) {
    const ts = C.TILE_SIZE;
    if (dir === "north") return { x: (C.DOOR_COL + 0.5) * ts, y: 1.5 * ts };
    if (dir === "south") return { x: (C.DOOR_COL + 0.5) * ts, y: (C.ROOM_ROWS - 1.5) * ts };
    if (dir === "west") return { x: 1.5 * ts, y: (C.DOOR_ROW + 0.5) * ts };
    return { x: (C.ROOM_COLS - 1.5) * ts, y: (C.DOOR_ROW + 0.5) * ts };
  }

  return {
    createWorld,
    isSolidTile,
    getRoom,
    collidesAt,
    moveWithCollision,
    getNeighbors,
    oppositeDir,
    doorSpawnPos,
  };
})();
