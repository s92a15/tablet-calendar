// FILE: js/pet-props.js
// 扁平繪本風道具與粒子繪製模組（#3A2820 描邊 + 柔和填色）

import { PALETTE } from "./pet-rig-data.js";

const OUTLINE = PALETTE.outline;

function setFlatStyle(ctx, fillStyle, lineWidth = 2.6) {
  ctx.fillStyle = fillStyle;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

function drawYarnBall(ctx, prop, time) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const r = prop.radius || 16;
  const rot = prop.rotation || 0;
  const coral = prop.color || "#F06A6A";
  const coralShade = "#D44D4D";

  ctx.save();
  ctx.translate(x, y);

  // 飄動線尾
  const tailWave = Math.sin(time * 5.5 + (prop.seed || 0)) * 5;
  ctx.beginPath();
  ctx.moveTo(r * 0.8, r * 0.35);
  ctx.quadraticCurveTo(r * 1.7, r * 0.9 + tailWave * 0.5, r * 2.3, r * 0.45 + tailWave);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.6;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = coral;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 毛線球本體
  ctx.save();
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  setFlatStyle(ctx, coral, 2.8);
  ctx.fill();
  ctx.stroke();

  // 裁切毛線纏繞弧線
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
  ctx.clip();

  setFlatStyle(ctx, coralShade, 2.2);
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.25, r * 0.95, -0.4, 1.4);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(r * 0.25, r * 0.3, r * 0.9, 1.8, 3.8);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -r * 0.55, r * 0.85, 0.3, 2.5);
  ctx.stroke();

  // 高光小點
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.35, -r * 0.42, r * 0.24, r * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function drawPlushFish(ctx, prop, time) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const scale = prop.scale || 1;
  const wobble = Math.sin(time * 4 + (prop.seed || 0)) * 0.06;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((prop.rotation || 0) + wobble);
  ctx.scale(scale, scale);

  // 尾鰭
  setFlatStyle(ctx, PALETTE.orange, 2.6);
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-25, -10);
  ctx.lineTo(-22, 0);
  ctx.lineTo(-25, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 魚身布偶
  setFlatStyle(ctx, "#7EC8C8", 2.8);
  ctx.beginPath();
  ctx.ellipse(2, 0, 18, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 背鰭與腹鰭
  setFlatStyle(ctx, PALETTE.cream, 2.4);
  ctx.beginPath();
  ctx.moveTo(-2, -10.5);
  ctx.quadraticCurveTo(4, -18, 9, -10.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 縫線裝飾
  ctx.save();
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 2;
  ctx.setLineDash([3.5, 3]);
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(-10, 7);
  ctx.moveTo(12, -6);
  ctx.lineTo(12, 6);
  ctx.stroke();
  ctx.restore();

  // 鈕扣眼
  setFlatStyle(ctx, PALETTE.eyeDark, 2);
  ctx.beginPath();
  ctx.arc(11, -2, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawFeatherWand(ctx, prop, time) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const sway = Math.sin(time * 4.8 + (prop.seed || 0));
  const rodAngle = prop.rodAngle ?? -0.65;

  const rodLen = prop.rodLen || 42;
  const tipX = x + Math.cos(rodAngle) * rodLen;
  const tipY = y + Math.sin(rodAngle) * rodLen;

  const stringLen = prop.stringLen || 28;
  const endX = tipX + stringLen * 0.45 + sway * 14;
  const endY = tipY + stringLen * 0.85 + Math.cos(time * 3.6) * 5;

  // 記錄羽毛尖端供貓咪瞳孔追蹤
  prop.tipX = endX;
  prop.tipY = endY;

  ctx.save();

  // 細繩
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.quadraticCurveTo(tipX + sway * 7, tipY + stringLen * 0.45, endX, endY);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 羽毛
  ctx.save();
  ctx.translate(endX, endY);
  ctx.rotate(0.45 + sway * 0.35);

  setFlatStyle(ctx, PALETTE.pink, 2.5);
  ctx.beginPath();
  ctx.ellipse(0, 7, 6.5, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(0, 18);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 木桿
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6.2;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = "#C9935B";
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.restore();
}

function drawCatWheel(ctx, prop, layer) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const r = prop.radius || 54;
  const rot = prop.rotation || 0;

  ctx.save();
  ctx.translate(x, y);

  if (layer === "behind") {
    // 滾輪背框
    setFlatStyle(ctx, "#D9A773", 3.2);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    setFlatStyle(ctx, "rgba(255, 249, 240, 0.25)", 2.2);
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
    ctx.stroke();

    // 旋轉輻條
    ctx.save();
    ctx.rotate(rot);
    const spokes = 8;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
      ctx.strokeStyle = "#B6824E";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();

    // 中心軸心
    setFlatStyle(ctx, PALETTE.dark, 2.6);
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (layer === "front") {
    // 底座支架（讓貓咪在滾輪「裡面」奔跑）
    setFlatStyle(ctx, "#C9935B", 3);
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-28, r + 10);
    ctx.moveTo(16, 4);
    ctx.lineTo(28, r + 10);
    ctx.stroke();

    // 底座橫 bar
    setFlatStyle(ctx, "#B6824E", 3);
    ctx.beginPath();
    ctx.roundRect(-38, r + 6, 76, 9, 4.5);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawCardboardBox(ctx, prop, layer) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const w = prop.width || 76;
  const h = prop.height || 52;

  ctx.save();
  ctx.translate(x, y);

  if (layer === "behind") {
    // 紙箱深色內部
    setFlatStyle(ctx, "#8C6239", 2.8);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 6);
    ctx.fill();
    ctx.stroke();

    // 後折蓋
    setFlatStyle(ctx, "#C69463", 2.6);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(-w / 2 - 8, -h / 2 - 12);
    ctx.lineTo(w / 2 + 8, -h / 2 - 12);
    ctx.lineTo(w / 2, -h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (layer === "front") {
    // 紙箱前壁
    setFlatStyle(ctx, "#D8A876", 2.8);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h * 0.12, w, h * 0.62, 6);
    ctx.fill();
    ctx.stroke();

    // 膠帶封口線
    ctx.beginPath();
    ctx.moveTo(-w * 0.35, -h * 0.12);
    ctx.lineTo(-w * 0.35, h * 0.5);
    ctx.moveTo(w * 0.35, -h * 0.12);
    ctx.lineTo(w * 0.35, h * 0.5);
    ctx.strokeStyle = "#E8C79B";
    ctx.lineWidth = 3;
    ctx.stroke();

    // 前折蓋
    setFlatStyle(ctx, "#E3B887", 2.6);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.12);
    ctx.lineTo(-w / 2 - 6, -h * 0.28);
    ctx.lineTo(w / 2 + 6, -h * 0.28);
    ctx.lineTo(w / 2, -h * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawCatnipPot(ctx, prop, time) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const sway = Math.sin(time * 3.2 + (prop.seed || 0)) * 0.08;

  ctx.save();
  ctx.translate(x, y);

  // 搖曳薄荷葉
  const leaves = [
    { ox: -9, oy: -12, ang: -0.45 + sway, s: 0.9 },
    { ox: 0, oy: -16, ang: sway * 1.2, s: 1.05 },
    { ox: 9, oy: -12, ang: 0.45 + sway, s: 0.9 },
  ];
  for (const lf of leaves) {
    ctx.save();
    ctx.translate(lf.ox, lf.oy);
    ctx.rotate(lf.ang);
    ctx.scale(lf.s, lf.s);
    setFlatStyle(ctx, "#66B87A", 2.4);
    ctx.beginPath();
    ctx.ellipse(0, -7, 5.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 陶盆本體
  setFlatStyle(ctx, "#D97A54", 2.8);
  ctx.beginPath();
  ctx.moveTo(-16, -8);
  ctx.lineTo(16, -8);
  ctx.lineTo(12, 12);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 陶盆盆緣
  setFlatStyle(ctx, "#E58B65", 2.6);
  ctx.beginPath();
  ctx.roundRect(-18.5, -11, 37, 6, 3);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawBowl(ctx, prop, time, isWater) {
  const x = prop.x || 0;
  const y = prop.y || 0;
  const w = prop.width || 44;
  const h = prop.height || 18;

  ctx.save();
  ctx.translate(x, y);

  // 陶瓷碗身
  setFlatStyle(ctx, PALETTE.cream, 2.8);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h * 0.35);
  ctx.lineTo(w / 2, -h * 0.35);
  ctx.quadraticCurveTo(w * 0.42, h * 0.65, 0, h * 0.65);
  ctx.quadraticCurveTo(-w * 0.42, h * 0.65, -w / 2, -h * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isWater) {
    // 水面與水波紋
    setFlatStyle(ctx, "#8ECAE6", 2.2);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.35, w * 0.44, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const ripple = Math.sin(time * 5) * 4;
    ctx.beginPath();
    ctx.arc(ripple, -h * 0.35, 5 + Math.abs(Math.sin(time * 3)) * 3, 0.2, Math.PI - 0.2);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    // 飼料山
    setFlatStyle(ctx, PALETTE.orangeShade, 2.2);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.35, w * 0.42, 5.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 飼料顆粒
    const pellets = [
      [-8, -h * 0.42],
      [-2, -h * 0.52],
      [5, -h * 0.45],
      [9, -h * 0.38],
      [-5, -h * 0.34],
    ];
    for (const [px, py] of pellets) {
      setFlatStyle(ctx, PALETTE.dark, 1.8);
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawPropLayer(ctx, prop, layer, time = 0) {
  if (!ctx || !prop || !prop.type) return;
  const lyr = layer === "behind" ? "behind" : "front";

  switch (prop.type) {
    case "yarn_ball":
      if (lyr === "front") drawYarnBall(ctx, prop, time);
      break;
    case "plush_fish":
      if (lyr === "front") drawPlushFish(ctx, prop, time);
      break;
    case "feather_wand":
      if (lyr === "front") drawFeatherWand(ctx, prop, time);
      break;
    case "cat_wheel":
      drawCatWheel(ctx, prop, lyr);
      break;
    case "cardboard_box":
      drawCardboardBox(ctx, prop, lyr);
      break;
    case "catnip_pot":
      if (lyr === "front") drawCatnipPot(ctx, prop, time);
      break;
    case "food_bowl":
      if (lyr === "front") drawBowl(ctx, prop, time, false);
      break;
    case "water_bowl":
      if (lyr === "front") drawBowl(ctx, prop, time, true);
      break;
  }
}

function drawHeart(ctx, size) {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.6, -size * 0.15, -size * 0.5, -size * 0.75, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.5, -size * 0.75, size * 0.6, -size * 0.15, 0, size * 0.35);
  ctx.closePath();
}

function drawSparkle(ctx, size) {
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(0, 0, size, 0);
  ctx.quadraticCurveTo(0, 0, 0, size);
  ctx.quadraticCurveTo(0, 0, -size, 0);
  ctx.quadraticCurveTo(0, 0, 0, -size);
  ctx.closePath();
}

function drawPawprint(ctx, size) {
  // 主掌墊
  ctx.beginPath();
  ctx.ellipse(0, size * 0.2, size * 0.45, size * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 三顆肉球趾
  const toes = [
    [-size * 0.42, -size * 0.25],
    [0, -size * 0.42],
    [size * 0.42, -size * 0.25],
  ];
  for (const [tx, ty] of toes) {
    ctx.beginPath();
    ctx.arc(tx, ty, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawParticles(ctx, particles) {
  if (!ctx || !Array.isArray(particles)) return;

  for (const pt of particles) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    const alpha = pt.alpha !== undefined ? Math.max(0, Math.min(1, pt.alpha)) : 1;
    if (alpha <= 0.01) continue;

    const size = pt.size || 12;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    if (pt.rotation) ctx.rotate(pt.rotation);

    switch (pt.type) {
      case "heart": {
        setFlatStyle(ctx, PALETTE.pink, 2.2);
        drawHeart(ctx, size);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case "sparkle": {
        setFlatStyle(ctx, "#FFD166", 2.0);
        drawSparkle(ctx, size);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case "zzz": {
        ctx.font = `700 ${Math.round(size)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.2;
        ctx.strokeText("Z", 0, 0);
        ctx.fillStyle = "#8ECAE6";
        ctx.fillText("Z", 0, 0);
        break;
      }
      case "note": {
        ctx.font = `700 ${Math.round(size * 1.15)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3.0;
        ctx.strokeText("♪", 0, 0);
        ctx.fillStyle = PALETTE.orange;
        ctx.fillText("♪", 0, 0);
        break;
      }
      case "alert": {
        // ! 氣泡
        setFlatStyle(ctx, PALETTE.cream, 2.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.72, size * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#E63946";
        ctx.beginPath();
        ctx.roundRect(-2.2, -size * 0.45, 4.4, size * 0.52, 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, size * 0.32, 2.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "pawprint": {
        // 玻璃肉球印
        ctx.save();
        ctx.globalAlpha = alpha * 0.78;
        setFlatStyle(ctx, PALETTE.pink, 2.2);
        drawPawprint(ctx, size);
        ctx.restore();
        break;
      }
    }

    ctx.restore();
  }
}
