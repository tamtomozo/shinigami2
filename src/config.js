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

  REAPER_SPEED: 196,
  REAPER_AI_SPEED: 153,
  REAPER_AI_TRAP_COOLDOWN: 6.4,
  REAPER_DASH_SPEED: 318,
  REAPER_DASH_DURATION: 0.28,
  REAPER_DASH_COOLDOWN: 3.0,
  REAPER_RADIUS: 18,
  REAPER_MAX_HP: 3,
  REAPER_INVULN_TIME: 1.9,
  GRID_SNAP_SPEED: 240,
  MOVE_TURN_DELAY: 0.12,

  SPY_PLAYER_SPEED_MULT: 1.15,
  SPY_DASH_SPEED_MULT: 1.75,
  SPY_DASH_DURATION: 0.24,
  SPY_DASH_COOLDOWN: 2.6,
  SPY_HOLY_WATER_WINDUP: 0.38,
  SPY_HOLY_WATER_RANGE: 160,
  SPY_HOLY_WATER_COOLDOWN: 2.7,
  SPY_GOLD_DETECT_RANGE: 115,
  SPY_DISARM_RANGE: 92,
  SPY_DISARM_TIME: 1.1,

  SLASH_RANGE: 94,
  SLASH_DURATION: 0.22,
  SLASH_COOLDOWN: 0.5,
  AMBUSH_STUN_DURATION: 5.1,

  MAX_TRAP_AMMO: 4,
  START_TRAP_AMMO: 3,
  TRAP_REGEN_INTERVAL: 17,
  SUPPLY_COOLDOWN: 22,
  MAX_TRAPS_PER_ROOM: 3,

  SOUL_ABSORB_TIME: 2.4,
  SOUL_ABSORB_RANGE: 94,
  NEXT_SPY_DELAY: 1.4,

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
      stunDuration: 5.2,
      color: "#b47cff",
      detectableByDisarm: true,
    },
    FURNITURE: {
      id: "furniture",
      name: "びっくり死神箱",
      stunDuration: 6.0,
      color: "#f7c948",
      detectableByDisarm: false,
    },
  },
};
