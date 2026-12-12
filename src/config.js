window.Shinigami = window.Shinigami || {};

window.Shinigami.CONFIG = {
  TILE_SIZE: 76,
  ROOM_COLS: 7, // 外周壁(2) + 内側の地面パネル 5x5
  ROOM_ROWS: 7,
  CANVAS_W: 532,
  CANVAS_H: 532,
  GRID_W: 3,
  GRID_H: 3,
  DOOR_COL: 3,
  DOOR_ROW: 3,

  TRANSITION_DURATION: 0.26,

  REAPER_SPEED: 225,
  REAPER_DASH_SPEED: 390,
  REAPER_DASH_DURATION: 0.3,
  REAPER_DASH_COOLDOWN: 2.2,
  REAPER_RADIUS: 18,
  REAPER_MAX_HP: 3,
  REAPER_INVULN_TIME: 1.6,
  GRID_SNAP_SPEED: 240,
  MOVE_TURN_DELAY: 0.12,

  SLASH_RANGE: 98,
  SLASH_DURATION: 0.22,
  SLASH_COOLDOWN: 0.45,
  AMBUSH_STUN_DURATION: 9.0,

  MAX_TRAP_AMMO: 6,
  START_TRAP_AMMO: 5,
  TRAP_REGEN_INTERVAL: 14,
  MAX_TRAPS_PER_ROOM: 5,

  SOUL_ABSORB_TIME: 2.0,
  SOUL_ABSORB_RANGE: 96,
  NEXT_SPY_DELAY: 1.8,

  INTEL_LOSS_LIMIT: 5,

  TILES: {
    FLOOR: 0,
    WALL: 1,
    DOOR: 2,
    FURNITURE: 3,
    INTEL: 4,
    SUPPLY: 5,
    GATE: 6,
    ENTRANCE: 7,
  },

  TRAP_TYPES: {
    FLOOR: {
      id: "floor",
      name: "霊鎖トラバサミ",
      stunDuration: 9.5,
      color: "#b47cff",
      detectableByDisarm: true,
    },
    DOOR: {
      id: "door",
      name: "呪い爆弾",
      stunDuration: 12.0,
      color: "#ff6b6b",
      detectableByDisarm: false,
    },
    FURNITURE: {
      id: "furniture",
      name: "びっくり死神箱",
      stunDuration: 11.0,
      color: "#f7c948",
      detectableByDisarm: false,
    },
  },
};
