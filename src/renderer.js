window.Shinigami = window.Shinigami || {};

window.Shinigami.Renderer = (function () {
  const C = window.Shinigami.CONFIG;
  const T = C.TILES;
  const MapUtil = window.Shinigami.Map;
  const Traps = window.Shinigami.Traps;
  const CHAR_SCALE = 2.0;
  const CHAR_OFFSET_Y = -3;

  function drawRoomLayer(ctx, state, room, offsetX, offsetY, options) {
    const opts = options || {};
    const showPreview = !!opts.showPreview;
    const allowReaper = opts.allowReaper !== false;
    const focusSpyId = opts.focusSpyId || null;
    const ts = C.TILE_SIZE;
    ctx.save();
    ctx.translate(offsetX, offsetY);

    // タイル描画
    for (let r = 0; r < C.ROOM_ROWS; r++) {
      for (let c = 0; c < C.ROOM_COLS; c++) {
        const x = c * ts;
        const y = r * ts;
        const tile = room.tiles[r][c];

        // ベース床（5x5地面パネルと中央マークがくっきり見えるデザイン）
        ctx.fillStyle = (r + c) % 2 === 0 ? room.floorColor : room.floorAlt;
        ctx.fillRect(x, y, ts, ts);
        if (tile !== T.WALL && tile !== T.DOOR) {
          ctx.strokeStyle = "rgba(255,255,255,0.08)";
          ctx.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
          if (tile === T.FLOOR) {
            ctx.fillStyle = "rgba(255,255,255,0.06)";
            ctx.beginPath();
            ctx.arc(x + ts / 2, y + ts / 2, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (tile === T.WALL) {
          ctx.fillStyle = room.wallColor;
          ctx.fillRect(x, y, ts, ts);
          ctx.fillStyle = "rgba(255,255,255,0.08)";
          ctx.fillRect(x, y, ts, 6);
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.fillRect(x, y + ts - 6, ts, 6);
          ctx.strokeStyle = "rgba(0,0,0,0.28)";
          ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);
        } else if (tile === T.DOOR) {
          ctx.fillStyle = "#2b211c";
          ctx.fillRect(x, y, ts, ts);
          ctx.fillStyle = "#5c4230";
          if (r === 0 || r === C.ROOM_ROWS - 1) {
            ctx.fillRect(x + 4, y, 6, ts);
            ctx.fillRect(x + ts - 10, y, 6, ts);
          } else {
            ctx.fillRect(x, y + 4, ts, 6);
            ctx.fillRect(x, y + ts - 10, ts, 6);
          }
          // 矢印ガイド
          ctx.fillStyle = "rgba(255,255,255,0.18)";
          ctx.beginPath();
          ctx.arc(x + ts / 2, y + ts / 2, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile === T.FURNITURE) {
          // 机・本棚・柱
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.fillRect(x + 5, y + 8, ts - 8, ts - 6);
          ctx.fillStyle = "#4b3832";
          ctx.fillRect(x + 4, y + 4, ts - 8, ts - 10);
          ctx.fillStyle = "#6c5045";
          ctx.fillRect(x + 6, y + 6, ts - 12, ts - 18);
          ctx.strokeStyle = "#291e1a";
          ctx.strokeRect(x + 4.5, y + 4.5, ts - 9, ts - 11);
        } else if (tile === T.GATE) {
          drawGateTile(ctx, x, y, ts, state);
        } else if (tile === T.ENTRANCE) {
          ctx.fillStyle = "#5c2635";
          ctx.fillRect(x + 4, y + 8, ts - 8, ts - 14);
          ctx.strokeStyle = "#d99b52";
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 6, y + 10, ts - 12, ts - 18);
          ctx.lineWidth = 1;
          ctx.fillStyle = "#f2d6a7";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("ENTRY", x + ts / 2, y + ts / 2 + 4);
        }
      }
    }

    // 機密キャビネット
    for (const intel of room.intels) {
      drawIntelCabinet(ctx, intel, state.elapsed);
    }

    // 罠パーツ補給箱
    for (const sup of room.supplies) {
      drawSupplyBox(ctx, sup);
    }

    // 罠描画（スパイプレイ時は原則不可視。AGENT GOLDのみ近距離の床罠を検知可能）
    const roomTraps = state.traps.filter((t) => t.rx === room.rx && t.ry === room.ry && t.armed);
    const activeSpy = getActiveSpy(state);
    for (const trap of roomTraps) {
      if (state.playerSide === "spy") {
        if (
          trap.type === "floor" &&
          activeSpy &&
          activeSpy.canDisarmFloor &&
          activeSpy.rx === room.rx &&
          activeSpy.ry === room.ry
        ) {
          const d = Math.hypot(activeSpy.x - trap.x, activeSpy.y - trap.y);
          if (d <= C.SPY_GOLD_DETECT_RANGE) {
            ctx.save();
            ctx.globalAlpha = 0.6 + 0.3 * Math.sin(state.elapsed * 8);
            drawTrap(ctx, trap, state.elapsed);
            ctx.restore();
            if (d <= C.SPY_DISARM_RANGE && activeSpy.state !== "stunned") {
              ctx.save();
              ctx.font = "bold 11px sans-serif";
              ctx.textAlign = "center";
              ctx.fillStyle = "#ffe066";
              ctx.fillText("[Space長押し] 罠解除", trap.x, trap.y - 20);
              ctx.restore();
            }
            if (activeSpy.state === "disarming" && activeSpy.disarmTarget === trap) {
              const ratio = 1 - Math.max(0, activeSpy.disarmTimer / C.SPY_DISARM_TIME);
              ctx.fillStyle = "rgba(0,0,0,0.75)";
              ctx.fillRect(trap.x - 20, trap.y + 18, 40, 5);
              ctx.fillStyle = "#ffd966";
              ctx.fillRect(trap.x - 19, trap.y + 19, 38 * ratio, 3);
            }
          }
        }
        continue;
      }
      drawTrap(ctx, trap, state.elapsed);
    }

    // スパイ操作中、盗める機密キャビネットに操作プロンプトを表示
    if (
      state.playerSide === "spy" &&
      activeSpy &&
      activeSpy.rx === room.rx &&
      activeSpy.ry === room.ry &&
      activeSpy.state !== "stunned" &&
      activeSpy.state !== "combat" &&
      window.Shinigami.Entities &&
      window.Shinigami.Entities.findNearestIntelForSpy
    ) {
      const nearIntel = window.Shinigami.Entities.findNearestIntelForSpy(room, activeSpy);
      if (nearIntel && !nearIntel.stolen) {
        ctx.save();
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffe89e";
        const label =
          activeSpy.state === "investigating" && activeSpy.targetIntel === nearIntel
            ? "🔓 奪取中… (中断不可)"
            : "[Space] 機密を盗む";
        ctx.fillText(label, nearIntel.x, nearIntel.y - C.TILE_SIZE * 0.5 - 10);
        ctx.restore();
      }
    }

    // キャラクター描画（マスからはみ出るサイズのため、奥→手前のY座標順で描画）
    const roomSpies = state.spies.filter(
      (s) => s.rx === room.rx && s.ry === room.ry && s.state !== "waiting"
    );
    const drawList = roomSpies.map((spy) => ({
      y: spy.y,
      kind: "spy",
      spy,
    }));
    if (allowReaper && state.reaper.rx === room.rx && state.reaper.ry === room.ry) {
      drawList.push({
        y: state.reaper.y,
        kind: "reaper",
      });
    }
    drawList.sort((a, b) => a.y - b.y);

    for (const item of drawList) {
      if (item.kind === "spy") {
        const spy = item.spy;
        if (focusSpyId && spy.id === focusSpyId && spy.state !== "captured") {
          // スパイ監視カメラのターゲット枠
          ctx.save();
          ctx.strokeStyle = spy.state === "stunned" ? "rgba(247, 201, 72, 0.85)" : "rgba(255, 92, 119, 0.65)";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(spy.x, spy.y - 2, 38, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        drawSpy(ctx, spy, state);
      } else {
        drawReaper(ctx, state);
      }
    }

    // パーティクル
    for (const p of state.particles) {
      if (p.rx !== room.rx || p.ry !== room.ry) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 浮き文字
    for (const ft of state.floatTexts) {
      if (ft.rx !== room.rx || ft.ry !== room.ry) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#000000";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawGateTile(ctx, x, y, ts, state) {
    const cx = x + ts / 2;
    const cy = y + ts / 2;
    const active = state.allSoulsCaptured;
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * (active ? 6 : 2));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.elapsed * (active ? 1.8 : 0.4));

    ctx.strokeStyle = active ? "#5ce1e6" : "rgba(155, 107, 255, 0.45)";
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, active ? 22 + pulse * 3 : 18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * 16;
      const py = Math.sin(a) * 16;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    if (active) {
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
      grad.addColorStop(0, "rgba(92, 225, 230, 0.48)");
      grad.addColorStop(1, "rgba(92, 225, 230, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#b5fbff";
      ctx.fillText("[Space] 冥界へ脱出!", cx, y - 6);
    }
  }

  function drawIntelCabinet(ctx, intel, elapsed) {
    const ts = C.TILE_SIZE;
    const x = intel.col * ts;
    const y = intel.row * ts;

    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(x + 6, y + 8, ts - 10, ts - 6);

    if (intel.stolen) {
      ctx.fillStyle = "#2b2f3c";
      ctx.fillRect(x + 5, y + 6, ts - 10, ts - 12);
      ctx.fillStyle = "#141720";
      ctx.fillRect(x + 10, y + 12, ts - 20, ts - 22);
      ctx.fillStyle = "#7a85a1";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EMPTY", x + ts / 2, y + ts / 2 + 4);
      return;
    }

    ctx.fillStyle = "#3f4d6b";
    ctx.fillRect(x + 5, y + 5, ts - 10, ts - 10);
    ctx.fillStyle = "#5c6f96";
    ctx.fillRect(x + 8, y + 8, ts - 16, ts - 18);

    // 金のファイルマーク
    const glow = 0.65 + 0.35 * Math.sin(elapsed * 4 + intel.id);
    ctx.fillStyle = `rgba(247, 201, 72, ${glow})`;
    ctx.fillRect(x + ts * 0.28, y + ts * 0.28, ts * 0.44, ts * 0.32);
    ctx.fillStyle = "#2b220a";
    ctx.fillRect(x + ts * 0.44, y + ts * 0.4, ts * 0.12, ts * 0.08);

    if (intel.stealProgress > 0) {
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(x + 4, y - 8, ts - 8, 6);
      ctx.fillStyle = "#ff5c77";
      ctx.fillRect(x + 5, y - 7, (ts - 10) * intel.stealProgress, 4);
    }
  }

  function drawSupplyBox(ctx, sup) {
    const ts = C.TILE_SIZE;
    const x = sup.col * ts;
    const y = sup.row * ts;
    const ready = sup.cooldown <= 0;

    ctx.fillStyle = ready ? "#5a4626" : "#2c2824";
    ctx.fillRect(x + 8, y + 8, ts - 16, ts - 16);
    ctx.strokeStyle = ready ? "#f7c948" : "#61584f";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, y + 8, ts - 16, ts - 16);
    ctx.lineWidth = 1;

    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = ready ? "#ffe484" : "#706a63";
    ctx.fillText("⚙", x + ts / 2, y + ts / 2 + 5);

    if (!ready) {
      const ratio = 1 - sup.cooldown / C.SUPPLY_COOLDOWN;
      ctx.fillStyle = "rgba(247,201,72,0.5)";
      ctx.fillRect(x + 8, y + ts - 6, (ts - 16) * ratio, 3);
    }
  }

  function drawTrap(ctx, trap, elapsed) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5 + trap.id);
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.type === "floor") {
      // 霊鎖トラバサミ
      ctx.strokeStyle = "#b47cff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(180, 124, 255, ${0.22 + pulse * 0.18})`;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      // ギザ歯
      ctx.strokeStyle = "#ead9ff";
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-3, 3);
      ctx.lineTo(3, -3);
      ctx.lineTo(8, 4);
      ctx.stroke();
    } else if (trap.type === "furniture") {
      // びっくり死神箱（機密箱の上の呪符マーク）
      ctx.strokeStyle = "#f7c948";
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.fillStyle = `rgba(247, 201, 72, ${0.25 + pulse * 0.25})`;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff1a8";
      ctx.fillText("☠", 0, 4);
    }

    ctx.restore();
  }

  function drawTrapPreview(ctx, preview, elapsed) {
    const dashOffset = (elapsed * 24) % 12;
    const half = C.TILE_SIZE * 0.42;
    ctx.save();
    ctx.translate(preview.x, preview.y);
    ctx.strokeStyle = preview.valid ? "rgba(92, 225, 230, 0.85)" : "rgba(255, 92, 119, 0.7)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -dashOffset;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.setLineDash([]);

    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = preview.valid ? "#b5fbff" : "#ff9fb0";
    const text = preview.valid ? "[Space] " + preview.label : preview.reason || "設置不可";
    ctx.fillText(text, 0, -half - 6);
    ctx.restore();
  }

  function drawSpy(ctx, spy, state) {
    ctx.save();
    ctx.translate(spy.x, spy.y);

    // 捕獲済みの抜け殻
    if (spy.state === "captured") {
      ctx.save();
      ctx.scale(CHAR_SCALE, CHAR_SCALE);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = "#3a4052";
      ctx.beginPath();
      ctx.ellipse(0, 4, 15, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // 落ちた帽子
      ctx.fillStyle = spy.hatColor;
      ctx.beginPath();
      ctx.ellipse(8, -2, 9, 4, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 聖水フラッシュ警戒コーン
    if (spy.state === "combat") {
      const ang = Math.atan2(spy.dirY, spy.dirX);
      ctx.save();
      ctx.rotate(ang);
      const maxWindup = state.playerSide === "spy" ? C.SPY_HOLY_WATER_WINDUP : 0.78;
      const ratio = 1 - Math.max(0, spy.attackWindup / maxWindup);
      ctx.fillStyle = `rgba(255, 235, 130, ${0.18 + ratio * 0.35})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, state.playerSide === "spy" ? C.SPY_HOLY_WATER_RANGE : 132, -0.42, 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (spy.state === "stunned") {
      // 影＆ひっくり返り本体（拡大描画）
      ctx.save();
      ctx.translate(0, CHAR_OFFSET_Y * 0.5);
      ctx.scale(CHAR_SCALE, CHAR_SCALE);
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(Math.PI * 0.46);
      ctx.fillStyle = spy.color;
      ctx.beginPath();
      ctx.roundRect(-10, -12, 20, 24, 6);
      ctx.fill();
      ctx.fillStyle = "#ffe0bd";
      ctx.beginPath();
      ctx.arc(0, -10, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // 頭上に回る星
      for (let i = 0; i < 3; i++) {
        const a = state.elapsed * 5 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 25;
        const sy = -30 + Math.sin(a) * 8;
        ctx.fillStyle = "#ffe066";
        ctx.font = "13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("★", sx, sy);
      }

      // 浮き上がる青い魂（人魂）
      const floatY = -42 - Math.sin(state.elapsed * 5) * 4;
      const grad = ctx.createRadialGradient(0, floatY, 2, 0, floatY, 19);
      grad.addColorStop(0, "rgba(180, 252, 255, 0.95)");
      grad.addColorStop(0.5, "rgba(92, 225, 230, 0.7)");
      grad.addColorStop(1, "rgba(92, 225, 230, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, floatY, 19, 0, Math.PI * 2);
      ctx.fill();

      // 残り気絶時間バー
      const ratio = Math.max(0, spy.stunTimer / spy.stunMax);
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(-22, 30, 44, 5);
      ctx.fillStyle = "#f7c948";
      ctx.fillRect(-21, 31, 42 * ratio, 3);

      // 死神が近ければ魂吸収プロンプト（死神プレイ時のみ）
      const r = state.reaper;
      if (
        state.playerSide !== "spy" &&
        r.rx === spy.rx &&
        r.ry === spy.ry &&
        Math.hypot(r.x - spy.x, r.y - spy.y) <= C.SOUL_ABSORB_RANGE
      ) {
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#9bf7ff";
        ctx.fillText("[Space長押し] 魂を吸う", 0, -62);
      }

      ctx.restore();
      return;
    }

    // 通常歩行スパイ（トレンチコート＋フェドーラ帽を拡大描画）
    const bob = Math.sin(spy.animPhase) * 2;
    ctx.save();
    ctx.translate(0, CHAR_OFFSET_Y);
    ctx.scale(CHAR_SCALE, CHAR_SCALE);

    // 影
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = spy.color;
    ctx.beginPath();
    ctx.roundRect(-10, -4 + bob, 20, 18, 5);
    ctx.fill();

    // 顔
    ctx.fillStyle = "#ffe0bd";
    ctx.beginPath();
    ctx.arc(0, -8 + bob, 8, 0, Math.PI * 2);
    ctx.fill();

    // サングラス
    ctx.fillStyle = "#11131a";
    ctx.fillRect(-6, -10 + bob, 12, 4);

    // つば広スパイ帽
    ctx.fillStyle = spy.hatColor;
    ctx.beginPath();
    ctx.ellipse(0, -14 + bob, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-7, -21 + bob, 14, 8);
    ctx.restore();

    // 状態ラベル
    if (spy.state === "investigating") {
      const blink = 0.6 + 0.4 * Math.sin(state.elapsed * 10);
      ctx.save();
      ctx.strokeStyle = `rgba(92, 225, 230, ${blink})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -2, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const r = state.reaper;
      const inAmbushRange =
        state.playerSide !== "spy" &&
        r.rx === spy.rx &&
        r.ry === spy.ry &&
        Math.hypot(r.x - spy.x, r.y - spy.y) <= C.SLASH_RANGE + spy.radius;

      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      if (inAmbushRange) {
        ctx.fillStyle = "#8cf8ff";
        ctx.fillText("⚔️ [Space] 奇襲!", 0, -52);
      } else {
        ctx.fillStyle = "#ffb86c";
        ctx.fillText("🔓 無防備 (盗み中!)", 0, -50);
      }
    } else if (spy.state === "disarming") {
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd966";
      ctx.fillText("🔧 罠解除中…", 0, -50);
    } else if (spy.state === "combat") {
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ff5c77";
      ctx.fillText("⚡ 聖水!", 0, -50);
    }

    // スパイプレイヤー操作時の向きインジケーター＆クールダウンバー
    if (state.playerSide === "spy" && spy.state !== "stunned" && spy.state !== "captured") {
      const fx = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? (spy.dirX >= 0 ? 1 : -1) : 0;
      const fy = Math.abs(spy.dirX) >= Math.abs(spy.dirY) ? 0 : (spy.dirY >= 0 ? 1 : -1);
      const fAng = Math.atan2(fy, fx);
      ctx.save();
      ctx.rotate(fAng);
      ctx.fillStyle = "rgba(255, 224, 102, 0.88)";
      ctx.beginPath();
      ctx.moveTo(38, 0);
      ctx.lineTo(30, -5);
      ctx.lineTo(30, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (spy.dashCooldown > 0) {
        const ratio = 1 - spy.dashCooldown / C.SPY_DASH_COOLDOWN;
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(-18, 30, 36, 3.5);
        ctx.fillStyle = "#ff8ea2";
        ctx.fillRect(-18, 30, 36 * ratio, 3.5);
      }
      if (spy.attackCooldown > 0) {
        const ratio = 1 - spy.attackCooldown / C.SPY_HOLY_WATER_COOLDOWN;
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(-18, 35, 36, 3.5);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(-18, 35, 36 * ratio, 3.5);
      }
    }

    ctx.restore();
  }

  function drawReaper(ctx, state) {
    const r = state.reaper;
    const capturedCount = state.spies.filter((s) => s.state === "captured").length;
    const lanternSide = r.dirX >= 0 ? 12 : -12;

    // 魂吸収ビーム
    if (r.absorbingSpyId) {
      const target = state.spies.find((s) => s.id === r.absorbingSpyId);
      if (target) {
        ctx.save();
        ctx.strokeStyle = "rgba(92, 225, 230, 0.85)";
        ctx.lineWidth = 4 + Math.sin(state.elapsed * 20) * 1.5;
        ctx.beginPath();
        ctx.moveTo(target.x, target.y - 38);
        ctx.quadraticCurveTo(
          (target.x + r.x) / 2,
          (target.y + r.y) / 2 - 48,
          r.x + lanternSide * CHAR_SCALE,
          r.y + CHAR_OFFSET_Y
        );
        ctx.stroke();

        // 円形吸収ゲージ
        ctx.beginPath();
        ctx.strokeStyle = "rgba(0,0,0,0.6)";
        ctx.lineWidth = 6;
        ctx.arc(target.x, target.y - 42, 24, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = "#5ce1e6";
        ctx.lineWidth = 4;
        ctx.arc(target.x, target.y - 42, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.absorbProgress);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(r.x, r.y);

    // 死神の鎌スラッシュ弧エフェクト
    if (r.slashTimer > 0) {
      const ratio = r.slashTimer / C.SLASH_DURATION;
      const sweep = 1.25;
      const startA = r.slashAngle - sweep * (1 - ratio * 0.4);
      const endA = r.slashAngle + sweep * (0.4 + (1 - ratio) * 0.6);

      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.strokeStyle = "#b47cff";
      ctx.lineWidth = 16 * ratio + 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, C.SLASH_RANGE * 0.72, startA, endA);
      ctx.stroke();

      ctx.strokeStyle = "#8cf8ff";
      ctx.lineWidth = 7 * ratio + 2;
      ctx.beginPath();
      ctx.arc(0, 0, C.SLASH_RANGE * 0.76, startA, endA);
      ctx.stroke();
      ctx.restore();
    }

    // ランタンの光彩（魂が増えるほど大きく輝く）
    const glowRadius = 68 + capturedCount * 22;
    const lanternWorldX = lanternSide * CHAR_SCALE;
    const lanternWorldY = CHAR_OFFSET_Y;
    const grad = ctx.createRadialGradient(lanternWorldX, lanternWorldY, 6, lanternWorldX, lanternWorldY, glowRadius);
    const lanternAlpha = 0.22 + capturedCount * 0.08;
    grad.addColorStop(0, `rgba(92, 225, 230, ${lanternAlpha})`);
    grad.addColorStop(0.55, `rgba(110, 140, 255, ${lanternAlpha * 0.45})`);
    grad.addColorStop(1, "rgba(92, 225, 230, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lanternWorldX, lanternWorldY, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // 無敵点滅 or ダッシュ半透明
    if (r.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    } else if (r.dashTimer > 0) {
      ctx.globalAlpha = 0.6;
    }

    const floatY = Math.sin(state.elapsed * 5 + r.animPhase * 0.3) * 2.5;

    // 死神本体を拡大描画
    ctx.save();
    ctx.translate(0, CHAR_OFFSET_Y);
    ctx.scale(CHAR_SCALE, CHAR_SCALE);

    // 影
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(0, 13, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // ローブ本体
    ctx.fillStyle = "#191c2e";
    ctx.beginPath();
    ctx.moveTo(-12, 11 + floatY);
    ctx.quadraticCurveTo(-11, -6 + floatY, 0, -16 + floatY);
    ctx.quadraticCurveTo(11, -6 + floatY, 12, 11 + floatY);
    ctx.lineTo(6, 8 + floatY);
    ctx.lineTo(0, 12 + floatY);
    ctx.lineTo(-6, 8 + floatY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#6c79b5";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // フード内の光る目
    ctx.fillStyle = "#08090f";
    ctx.beginPath();
    ctx.arc(0, -6 + floatY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.stunTimer > 0 ? "#ff5c77" : "#5ce1e6";
    ctx.fillRect(-4 + r.dirX * 1.5, -8 + floatY + r.dirY * 1, 2.5, 2.5);
    ctx.fillRect(1.5 + r.dirX * 1.5, -8 + floatY + r.dirY * 1, 2.5, 2.5);

    // ランタン本体
    ctx.fillStyle = "#2b324a";
    ctx.fillRect(lanternSide - 4, -6 + floatY, 8, 11);
    ctx.fillStyle = capturedCount > 0 ? "#7cf7ff" : "#ffd875";
    ctx.fillRect(lanternSide - 2.5, -4 + floatY, 5, 7);
    ctx.restore();

    // 向いている方向の小さなインジケーター
    const fx = Math.abs(r.dirX) >= Math.abs(r.dirY) ? (r.dirX >= 0 ? 1 : -1) : 0;
    const fy = Math.abs(r.dirX) >= Math.abs(r.dirY) ? 0 : (r.dirY >= 0 ? 1 : -1);
    const fAng = Math.atan2(fy, fx);
    ctx.save();
    ctx.rotate(fAng);
    ctx.fillStyle = "rgba(92, 225, 230, 0.82)";
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(30, -5);
    ctx.lineTo(30, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // ダッシュクールダウン小バー
    if (r.dashCooldown > 0) {
      const ratio = 1 - r.dashCooldown / C.REAPER_DASH_COOLDOWN;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(-18, 32, 36, 3.5);
      ctx.fillStyle = "#5ce1e6";
      ctx.fillRect(-18, 32, 36 * ratio, 3.5);
    }

    ctx.restore();
  }

  function renderMain(ctx, state) {
    ctx.save();
    ctx.clearRect(0, 0, C.CANVAS_W, C.CANVAS_H);

    // 画面シェイク（死神操作時）
    if (state.shakeTimer > 0 && state.playerSide !== "spy") {
      const mag = 6 * (state.shakeTimer / 0.3);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    if (state.transition) {
      const tr = state.transition;
      const t = Math.min(1, tr.elapsed / C.TRANSITION_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      const fromRoom = MapUtil.getRoom(state.rooms, tr.fromRx, tr.fromRy);
      const toRoom = MapUtil.getRoom(state.rooms, tr.toRx, tr.toRy);

      let dx = 0;
      let dy = 0;
      if (tr.dir === "east") dx = -C.CANVAS_W;
      if (tr.dir === "west") dx = C.CANVAS_W;
      if (tr.dir === "south") dy = -C.CANVAS_H;
      if (tr.dir === "north") dy = C.CANVAS_H;

      drawRoomLayer(ctx, state, fromRoom, dx * ease, dy * ease, {
        allowReaper: false,
        showPreview: false,
      });
      drawRoomLayer(ctx, state, toRoom, dx * ease - dx, dy * ease - dy, {
        allowReaper: true,
        showPreview: false,
      });
    } else {
      const curRoom = MapUtil.getRoom(state.rooms, state.reaper.rx, state.reaper.ry);
      drawRoomLayer(ctx, state, curRoom, 0, 0, {
        allowReaper: true,
        showPreview: true,
      });
    }

    // 周囲の軽いビネット演出
    const vig = ctx.createRadialGradient(
      C.CANVAS_W / 2,
      C.CANVAS_H / 2,
      C.CANVAS_H * 0.38,
      C.CANVAS_W / 2,
      C.CANVAS_H / 2,
      C.CANVAS_W * 0.65
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4,6,14,0.38)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, C.CANVAS_W, C.CANVAS_H);

    // 別室で気絶中のスパイがいる場合、方向ガイドを画面端に表示（死神プレイ時）
    if (!state.transition && state.mode === "playing" && state.playerSide !== "spy") {
      const r = state.reaper;
      const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 9);
      for (const spy of state.spies) {
        if (spy.state !== "stunned" || (spy.rx === r.rx && spy.ry === r.ry)) continue;
        const dRx = spy.rx - r.rx;
        const dRy = spy.ry - r.ry;
        let gx = C.CANVAS_W / 2;
        let gy = 26;
        let arrow = "▲";
        if (Math.abs(dRx) >= Math.abs(dRy)) {
          gy = (C.DOOR_ROW + 0.5) * C.TILE_SIZE;
          gx = dRx > 0 ? C.CANVAS_W - 76 : 76;
          arrow = dRx > 0 ? "▶" : "◀";
        } else {
          gx = (C.DOOR_COL + 0.5) * C.TILE_SIZE;
          gy = dRy > 0 ? C.CANVAS_H - 22 : 26;
          arrow = dRy > 0 ? "▼" : "▲";
        }
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(247, 201, 72, 0.92)";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${arrow} ⚡罠命中 (${Math.ceil(spy.stunTimer)}s)`, gx, gy);
        ctx.restore();
      }
    }

    drawScreenHudChip(
      ctx,
      state.playerSide === "reaper" ? "🏮 死神 [YOU]" : "🏮 死神 [CPU]",
      MapUtil.getRoom(state.rooms, state.reaper.rx, state.reaper.ry).name,
      `♥${Math.max(0, state.reaper.hp)}  ⚙${state.reaper.trapAmmo}`,
      state.playerSide === "reaper" ? "#5ce1e6" : "#8e9abf"
    );

    ctx.restore();
  }

  function drawScreenHudChip(ctx, leftTag, roomName, rightStat, accentColor) {
    ctx.save();
    ctx.fillStyle = "rgba(8, 10, 18, 0.72)";
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.roundRect(10, 10, 200, 26, 7);
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = accentColor;
    ctx.fillText(leftTag, 18, 27);

    ctx.fillStyle = "#e8ecff";
    ctx.textAlign = "right";
    ctx.fillText(roomName, 202, 27);

    ctx.beginPath();
    ctx.roundRect(C.CANVAS_W - 122, 10, 112, 26, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe89e";
    ctx.fillText(rightStat, C.CANVAS_W - 66, 27);
    ctx.restore();
  }

  function getActiveSpy(state) {
    return (
      state.spies.find((s) => s.state !== "waiting" && s.state !== "captured") ||
      null
    );
  }

  function renderSpyView(ctx, state) {
    ctx.save();
    ctx.clearRect(0, 0, C.CANVAS_W, C.CANVAS_H);

    if (state.shakeTimer > 0 && state.playerSide === "spy") {
      const mag = 6 * (state.shakeTimer / 0.3);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    const activeSpy = getActiveSpy(state);

    if (state.spyTransition) {
      const tr = state.spyTransition;
      const t = Math.min(1, tr.elapsed / C.TRANSITION_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      const fromRoom = MapUtil.getRoom(state.rooms, tr.fromRx, tr.fromRy);
      const toRoom = MapUtil.getRoom(state.rooms, tr.toRx, tr.toRy);

      let dx = 0;
      let dy = 0;
      if (tr.dir === "east") dx = -C.CANVAS_W;
      if (tr.dir === "west") dx = C.CANVAS_W;
      if (tr.dir === "south") dy = -C.CANVAS_H;
      if (tr.dir === "north") dy = C.CANVAS_H;

      drawRoomLayer(ctx, state, fromRoom, dx * ease, dy * ease, {
        allowReaper: true,
        showPreview: false,
      });
      drawRoomLayer(ctx, state, toRoom, dx * ease - dx, dy * ease - dy, {
        allowReaper: true,
        showPreview: false,
        focusSpyId: activeSpy ? activeSpy.id : null,
      });
    } else if (activeSpy) {
      const spyRoom = MapUtil.getRoom(state.rooms, activeSpy.rx, activeSpy.ry);
      drawRoomLayer(ctx, state, spyRoom, 0, 0, {
        allowReaper: true,
        showPreview: false,
        focusSpyId: activeSpy.id,
      });
    } else if (state.allSoulsCaptured) {
      // 全員捕獲後は大広間の冥界ゲートを表示
      const gateRoom = MapUtil.getRoom(state.rooms, 1, 1);
      drawRoomLayer(ctx, state, gateRoom, 0, 0, {
        allowReaper: true,
        showPreview: false,
      });
      ctx.fillStyle = "rgba(8, 12, 24, 0.45)";
      ctx.fillRect(0, 0, C.CANVAS_W, C.CANVAS_H);
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#8cf8ff";
      ctx.fillText("🏮 全スパイの魂を捕獲完了！", C.CANVAS_W / 2, C.CANVAS_H / 2 - 48);
      ctx.font = "bold 14px sans-serif";
      ctx.fillStyle = "#d9fbff";
      ctx.fillText("大広間（中央）の冥界ゲートへ帰還せよ", C.CANVAS_W / 2, C.CANVAS_H / 2 - 22);
    } else {
      // 次のスパイ待機中は玄関ホールを監視表示
      const entryRoom = MapUtil.getRoom(state.rooms, 1, 2);
      drawRoomLayer(ctx, state, entryRoom, 0, 0, {
        allowReaper: true,
        showPreview: false,
      });
      const nextSpy = state.spies.find((s) => s.state === "waiting");
      ctx.fillStyle = "rgba(10, 12, 22, 0.38)";
      ctx.fillRect(0, 0, C.CANVAS_W, C.CANVAS_H);
      if (nextSpy) {
        ctx.font = "bold 18px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffe082";
        ctx.fillText(`🕵️ ${nextSpy.name}（${nextSpy.role}）`, C.CANVAS_W / 2, C.CANVAS_H / 2 - 14);
        ctx.font = "bold 13px sans-serif";
        ctx.fillStyle = "#e8ecff";
        ctx.fillText("まもなく玄関ホールから潜入…", C.CANVAS_W / 2, C.CANVAS_H / 2 + 12);
      }
    }

    const spyRoomObj = activeSpy
      ? MapUtil.getRoom(state.rooms, activeSpy.rx, activeSpy.ry)
      : MapUtil.getRoom(state.rooms, 1, 2);
    const spyLabel = activeSpy ? activeSpy.name.replace("AGENT ", "") : "待機";
    const aliveCount = state.spies.filter((s) => s.state !== "captured").length;
    drawScreenHudChip(
      ctx,
      state.playerSide === "spy" ? `🕵️ ${spyLabel} [YOU]` : `🕵️ ${spyLabel} [CPU]`,
      spyRoomObj ? spyRoomObj.name : "",
      `📁${state.intelStolen}/${C.INTEL_LOSS_LIMIT}  🕵️${aliveCount}`,
      state.playerSide === "spy" ? "#ff5c77" : "#8e9abf"
    );

    ctx.restore();
  }

  function renderIntroMap(ctx, state) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = 16;
    const gap = 12;
    const cellW = (w - pad * 2 - gap * 2) / 3;
    const cellH = (h - pad * 2 - gap * 2) / 3;

    // 通路コネクタ
    ctx.strokeStyle = "#485482";
    ctx.lineWidth = 6;
    for (let ry = 0; ry < 3; ry++) {
      for (let rx = 0; rx < 3; rx++) {
        const cx = pad + rx * (cellW + gap) + cellW / 2;
        const cy = pad + ry * (cellH + gap) + cellH / 2;
        if (rx < 2) {
          ctx.beginPath();
          ctx.moveTo(cx + cellW / 2, cy);
          ctx.lineTo(cx + cellW / 2 + gap, cy);
          ctx.stroke();
        }
        if (ry < 2) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + cellH / 2);
          ctx.lineTo(cx, cy + cellH / 2 + gap);
          ctx.stroke();
        }
      }
    }

    for (let ry = 0; ry < 3; ry++) {
      for (let rx = 0; rx < 3; rx++) {
        const x = pad + rx * (cellW + gap);
        const y = pad + ry * (cellH + gap);
        const cx = x + cellW / 2;
        const cy = y + cellH / 2;
        const room = state.rooms[ry][rx];
        const isReaperStart = rx === 1 && ry === 1;
        const isSpyEntry = rx === 1 && ry === 2;

        ctx.fillStyle = isReaperStart ? "#1d2d47" : isSpyEntry ? "#361e2a" : "#171c2e";
        ctx.fillRect(x, y, cellW, cellH);

        ctx.strokeStyle = isReaperStart ? "#5ce1e6" : isSpyEntry ? "#ff5c77" : "#38436b";
        ctx.lineWidth = isReaperStart || isSpyEntry ? 2.5 : 1.5;
        ctx.strokeRect(x, y, cellW, cellH);

        // 文字を使わずアイコン図形のみで各部屋の役割を表現
        const remainIntel = room.intels.filter((i) => !i.stolen).length;
        if (isReaperStart) {
          // 脱出魔法陣リング＋死神ランタン光
          ctx.strokeStyle = "rgba(155, 135, 255, 0.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 16, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#5ce1e6";
          ctx.beginPath();
          ctx.arc(cx, cy, 7, 0, Math.PI * 2);
          ctx.fill();
        } else if (isSpyEntry) {
          // スパイ侵入口（赤の上向き矢印）
          ctx.fillStyle = "#ff5c77";
          ctx.beginPath();
          ctx.moveTo(cx, cy - 12);
          ctx.lineTo(cx + 11, cy + 4);
          ctx.lineTo(cx + 4, cy + 4);
          ctx.lineTo(cx + 4, cy + 13);
          ctx.lineTo(cx - 4, cy + 13);
          ctx.lineTo(cx - 4, cy + 4);
          ctx.lineTo(cx - 11, cy + 4);
          ctx.closePath();
          ctx.fill();
        } else if (remainIntel > 0) {
          // 機密の数を金色ブロックで表示
          const bw = 12;
          const bh = 14;
          const bgap = 6;
          const totalW = remainIntel * bw + (remainIntel - 1) * bgap;
          const startX = cx - totalW / 2;
          for (let i = 0; i < remainIntel; i++) {
            const bx = startX + i * (bw + bgap);
            ctx.fillStyle = "#f7c948";
            ctx.fillRect(bx, cy - bh / 2, bw, bh);
            ctx.fillStyle = "#2b220a";
            ctx.fillRect(bx + 3, cy - 2, bw - 6, 3);
          }
        }
      }
    }
  }

  function renderIntroSpies(ctx, state) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 3人のスパイを文字なしで横並びビジュアル描画
    const spies = state.spies || [];
    const count = spies.length || 3;
    const spacing = w / (count + 0.4);
    const startX = (w - spacing * (count - 1)) / 2;
    const centerY = h * 0.52;

    for (let i = 0; i < count; i++) {
      const spy = spies[i];
      const cx = startX + i * spacing;
      const cy = centerY;

      ctx.save();
      ctx.translate(cx, cy);

      // 足元スポットライト
      const grad = ctx.createRadialGradient(0, 26, 4, 0, 26, 34);
      grad.addColorStop(0, "rgba(255,255,255,0.14)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 26, 32, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 影
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.ellipse(0, 26, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // スパイ本体（1.5倍スケール）
      ctx.scale(1.55, 1.55);

      // トレンチコート
      ctx.fillStyle = spy.color;
      ctx.beginPath();
      ctx.roundRect(-10, -4, 20, 18, 5);
      ctx.fill();

      // 顔
      ctx.fillStyle = "#ffe0bd";
      ctx.beginPath();
      ctx.arc(0, -8, 8, 0, Math.PI * 2);
      ctx.fill();

      // サングラス
      ctx.fillStyle = "#11131a";
      ctx.fillRect(-6, -10, 12, 4);

      // つば広帽子
      ctx.fillStyle = spy.hatColor;
      ctx.beginPath();
      ctx.ellipse(0, -14, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-7, -21, 14, 8);

      ctx.restore();

      // 頭上に青い魂スロットリング（3つのターゲットを視覚的に示す）
      ctx.strokeStyle = "rgba(92, 225, 230, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 58, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(92, 225, 230, 0.25)";
      ctx.beginPath();
      ctx.arc(cx, cy - 58, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderMinimap(ctx, state) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = 12;
    const gap = 8;
    const cellW = (w - pad * 2 - gap * 2) / 3;
    const cellH = (h - pad * 2 - gap * 2) / 3;

    // 部屋間の通路コネクタ
    ctx.strokeStyle = "#3b456b";
    ctx.lineWidth = 4;
    for (let ry = 0; ry < 3; ry++) {
      for (let rx = 0; rx < 3; rx++) {
        const cx = pad + rx * (cellW + gap) + cellW / 2;
        const cy = pad + ry * (cellH + gap) + cellH / 2;
        if (rx < 2) {
          ctx.beginPath();
          ctx.moveTo(cx + cellW / 2, cy);
          ctx.lineTo(cx + cellW / 2 + gap, cy);
          ctx.stroke();
        }
        if (ry < 2) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + cellH / 2);
          ctx.lineTo(cx, cy + cellH / 2 + gap);
          ctx.stroke();
        }
      }
    }

    for (let ry = 0; ry < 3; ry++) {
      for (let rx = 0; rx < 3; rx++) {
        const x = pad + rx * (cellW + gap);
        const y = pad + ry * (cellH + gap);
        const room = state.rooms[ry][rx];
        const isCurrent = state.reaper.rx === rx && state.reaper.ry === ry;

        const stunnedHere = state.spies.some(
          (s) => s.rx === rx && s.ry === ry && s.state === "stunned"
        );
        const activeSpiesHere = state.spies.filter(
          (s) => s.rx === rx && s.ry === ry && s.state !== "waiting" && s.state !== "captured"
        );
        const trapsHere = state.traps.filter((t) => t.rx === rx && t.ry === ry && t.armed);

        // 部屋背景
        ctx.fillStyle = isCurrent ? "#23304d" : "#151929";
        ctx.fillRect(x, y, cellW, cellH);

        // 気絶スパイがいれば黄色点滅
        if (stunnedHere) {
          const flash = 0.25 + 0.3 * Math.sin(state.elapsed * 10);
          ctx.fillStyle = `rgba(247, 201, 72, ${flash})`;
          ctx.fillRect(x, y, cellW, cellH);
        } else if (state.elapsed - room.lastAlertTime < 3.5 && room.lastAlertKind === "spy") {
          const alpha = (1 - (state.elapsed - room.lastAlertTime) / 3.5) * 0.28;
          ctx.fillStyle = `rgba(255, 92, 119, ${alpha})`;
          ctx.fillRect(x, y, cellW, cellH);
        }

        // 枠線
        ctx.strokeStyle = isCurrent
          ? "#5ce1e6"
          : stunnedHere
          ? "#f7c948"
          : rx === 1 && ry === 1 && state.allSoulsCaptured
          ? "#5ce1e6"
          : "#303957";
        ctx.lineWidth = isCurrent || stunnedHere ? 2.5 : 1.2;
        ctx.strokeRect(x, y, cellW, cellH);

        // 部屋名
        ctx.font = "10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = isCurrent ? "#d9fbff" : "#8e9abf";
        ctx.fillText(room.name, x + cellW / 2, y + 14);

        // 残り機密ドット
        const remainIntel = room.intels.filter((i) => !i.stolen).length;
        if (remainIntel > 0) {
          ctx.fillStyle = "#f7c948";
          ctx.font = "9px sans-serif";
          ctx.fillText("📁" + remainIntel, x + cellW - 14, y + cellH - 6);
        } else if (rx === 1 && ry === 1) {
          ctx.fillStyle = state.allSoulsCaptured ? "#5ce1e6" : "#8066cc";
          ctx.font = "9px sans-serif";
          ctx.fillText("GATE", x + cellW / 2, y + cellH - 6);
        }

        // 罠ドット
        for (let i = 0; i < trapsHere.length; i++) {
          ctx.fillStyle = "#b47cff";
          ctx.beginPath();
          ctx.arc(x + 10 + i * 8, y + cellH - 10, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        // 死神マーカー
        if (isCurrent) {
          ctx.fillStyle = "#5ce1e6";
          ctx.beginPath();
          ctx.arc(x + cellW / 2, y + cellH / 2 + 2, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // スパイ反応（同室または気絶または最近の物音）
        if (stunnedHere) {
          ctx.fillStyle = "#ffe066";
          ctx.font = "bold 12px sans-serif";
          ctx.fillText("⚡!", x + cellW / 2, y + cellH / 2 + 6);
        } else if (activeSpiesHere.length > 0 && (isCurrent || state.elapsed - room.lastAlertTime < 4.5)) {
          ctx.fillStyle = "#ff5c77";
          ctx.beginPath();
          ctx.arc(x + cellW / 2 + (isCurrent ? 12 : 0), y + cellH / 2 + 2, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  return {
    renderMain,
    renderSpyView,
    renderIntroMap,
    renderIntroSpies,
    renderMinimap,
  };
})();
