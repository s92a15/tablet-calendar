// FILE: js/pet-rig-renderer.js
// 60-120fps 扁平繪本風 2D 向量骨骼三花幼貓渲染器（零外部依賴，iPad Retina 優化）

import {
  PALETTE,
  DEFAULT_POSE,
  evaluatePose,
  lerpPose,
  createTailChain,
  stepTailChain,
} from "./pet-rig-data.js";
import { drawPropLayer, drawParticles } from "./pet-props.js";

const OUTLINE = PALETTE.outline;

function setStroke(ctx, width = 3.0) {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

function drawShadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.dark;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(8, rx), Math.max(3, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTail(ctx, chain, pose, facing, mode) {
  if (!chain || !Array.isArray(chain.nodes) || chain.nodes.length < 2) return;
  const puff = pose.tailPuff || 1.0;
  const nodes = chain.nodes;

  ctx.save();

  // 逐段繪製蓬鬆三花大尾巴（根部奶油/橘，中段橘，尾尖黑/橘斑塊）
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const b = nodes[i];
    const t = i / (nodes.length - 1);
    const widthA = (11.5 - t * 3.5) * puff;
    const widthB = (10.5 - t * 4.5) * puff;

    let fill = PALETTE.cream;
    if (i === 1) fill = PALETTE.cream;
    else if (i === 2 || i === 3) fill = PALETTE.orange;
    else fill = facing >= 0 ? PALETTE.dark : PALETTE.orangeShade;

    if (mode === "back") {
      fill = i % 2 === 0 ? PALETTE.orange : PALETTE.dark;
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.beginPath();
    ctx.moveTo(a.x + nx * widthA, a.y + ny * widthA);
    ctx.quadraticCurveTo(
      (a.x + b.x) * 0.5 + nx * ((widthA + widthB) * 0.58),
      (a.y + b.y) * 0.5 + ny * ((widthA + widthB) * 0.58),
      b.x + nx * widthB,
      b.y + ny * widthB
    );
    ctx.arc(b.x, b.y, widthB, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.quadraticCurveTo(
      (a.x + b.x) * 0.5 - nx * ((widthA + widthB) * 0.58),
      (a.y + b.y) * 0.5 - ny * ((widthA + widthB) * 0.58),
      a.x - nx * widthA,
      a.y - ny * widthA
    );
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    setStroke(ctx, 2.8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLeg(ctx, hipX, hipY, legState, isBackLeg, mode) {
  const ang = legState?.angle || 0;
  const lift = legState?.lift || 0;
  const extend = legState?.extend || 0;

  // 曼赤肯短腿比例
  const legLen = 13.5 + extend * 5.0;
  const footX = hipX + Math.sin(ang) * legLen;
  const footY = hipY + Math.cos(ang) * legLen - lift * 7.5;

  ctx.save();

  // 腿部填色（白襪/奶油＋三花斑點）
  const legFill = isBackLeg ? PALETTE.creamShade : PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(
    (hipX + footX) * 0.5 + Math.cos(ang) * 2,
    (hipY + footY) * 0.5,
    footX,
    footY
  );
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 10.5;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.strokeStyle = legFill;
  ctx.lineWidth = 6.2;
  ctx.stroke();

  // 粉紅肉球（玻璃貼臉 glass_tap 或抬起時清晰可見）
  if (mode === "front" || lift > 0.25) {
    ctx.fillStyle = PALETTE.pink;
    ctx.beginPath();
    ctx.ellipse(footX, footY + 1.5, 4.4, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    setStroke(ctx, 1.8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBody(ctx, pose, mode) {
  const rx = mode === "curl" ? 27 : 25;
  const ry = mode === "curl" ? 17 : 16.5;
  const archY = -pose.spineArch * 5.5;

  ctx.save();

  // 身體主輪廓
  ctx.beginPath();
  ctx.ellipse(0, archY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.cream;
  ctx.fill();

  // 裁切至身體內部繪製三花斑塊，確保不破圖
  ctx.save();
  ctx.clip();

  if (mode === "back") {
    // 背面三花斑塊
    ctx.fillStyle = PALETTE.orange;
    ctx.beginPath();
    ctx.ellipse(-11, archY - 4, 13, 12, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.dark;
    ctx.beginPath();
    ctx.ellipse(11, archY + 2, 12, 11, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 側面 / 正面 / 蜷縮三花斑塊
    ctx.fillStyle = PALETTE.orange;
    ctx.beginPath();
    ctx.ellipse(-7, archY - 6, 13, 11, -0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.orangeShade;
    ctx.beginPath();
    ctx.ellipse(3, archY + 7, 10, 8, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.dark;
    ctx.beginPath();
    ctx.ellipse(-14, archY + 3, 9.5, 9, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 腹部柔和陰影
  ctx.fillStyle = PALETTE.creamShade;
  ctx.beginPath();
  ctx.ellipse(2, archY + ry * 0.65, rx * 0.75, ry * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // 身體外框描邊
  ctx.beginPath();
  ctx.ellipse(0, archY, rx, ry, 0, 0, Math.PI * 2);
  setStroke(ctx, 3.0);
  ctx.stroke();

  ctx.restore();
}

function drawEar(ctx, x, y, angle, fillMain, innerFill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // 圓潤貓耳外廓
  ctx.beginPath();
  ctx.moveTo(-8.5, 4);
  ctx.quadraticCurveTo(-9, -11, 0, -14.5);
  ctx.quadraticCurveTo(9, -11, 8.5, 4);
  ctx.closePath();
  ctx.fillStyle = fillMain;
  ctx.fill();
  setStroke(ctx, 2.8);
  ctx.stroke();

  // 內耳粉紅
  ctx.beginPath();
  ctx.moveTo(-4.5, 2.5);
  ctx.quadraticCurveTo(-4.5, -6.5, 0, -9);
  ctx.quadraticCurveTo(4.5, -6.5, 4.5, 2.5);
  ctx.closePath();
  ctx.fillStyle = innerFill;
  ctx.fill();

  ctx.restore();
}

function drawEye(ctx, ex, ey, eyeState, lookDx, lookDy, isLeft) {
  ctx.save();
  ctx.translate(ex, ey);

  switch (eyeState) {
    case "sleep": {
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0.15, Math.PI - 0.15);
      setStroke(ctx, 2.5);
      ctx.stroke();
      break;
    }
    case "happy": {
      ctx.beginPath();
      ctx.arc(0, 1.5, 5.5, Math.PI + 0.2, Math.PI * 2 - 0.2);
      setStroke(ctx, 2.6);
      ctx.stroke();
      break;
    }
    case "squint": {
      ctx.beginPath();
      ctx.moveTo(-5.2, -1);
      ctx.lineTo(5.2, 0.5);
      ctx.moveTo(-5.2, 2.5);
      ctx.lineTo(5.2, 1.5);
      setStroke(ctx, 2.4);
      ctx.stroke();
      break;
    }
    case "wide":
    case "focus":
    case "open":
    default: {
      const r = eyeState === "wide" ? 7.4 : 6.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.fill();
      setStroke(ctx, 2.0);
      ctx.stroke();

      // 瞳孔隨 lookTarget 微幅追蹤
      const px = Math.max(-2.2, Math.min(2.2, lookDx * 2.2));
      const py = Math.max(-2.2, Math.min(2.2, lookDy * 2.2));
      ctx.fillStyle = PALETTE.eyeHighlight;
      ctx.beginPath();
      ctx.arc(px - 2.0, py - 2.2, eyeState === "wide" ? 2.6 : 2.2, 0, Math.PI * 2);
      ctx.arc(px + 1.8, py + 1.5, 1.15, 0, Math.PI * 2);
      ctx.fill();

      if (eyeState === "focus") {
        // 專注眼神微收
        ctx.fillStyle = PALETTE.cream;
        ctx.beginPath();
        ctx.rect(-r - 1, -r - 1, (r + 1) * 2, r * 0.42);
        ctx.fill();
      }
      break;
    }
  }

  void isLeft;
  ctx.restore();
}

function drawMouthAndNose(ctx, mouthState, blush) {
  // 小粉紅鼻頭
  ctx.fillStyle = PALETTE.pink;
  ctx.beginPath();
  ctx.ellipse(0, 2.2, 3.2, 2.1, 0, 0, Math.PI * 2);
  ctx.fill();
  setStroke(ctx, 1.6);
  ctx.stroke();

  // 腮紅
  if (blush > 0.05) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.75, blush * 0.7);
    ctx.fillStyle = PALETTE.pink;
    ctx.beginPath();
    ctx.ellipse(-11.5, 4.5, 5.2, 3.1, 0, 0, Math.PI * 2);
    ctx.ellipse(11.5, 4.5, 5.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 嘴巴
  ctx.save();
  ctx.translate(0, 4.5);
  switch (mouthState) {
    case "open": {
      ctx.fillStyle = PALETTE.pink;
      ctx.beginPath();
      ctx.ellipse(0, 2.8, 4.2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      setStroke(ctx, 2.0);
      ctx.stroke();
      break;
    }
    case "lick": {
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(0, 2.5, 4, 0);
      setStroke(ctx, 2.0);
      ctx.stroke();

      ctx.fillStyle = PALETTE.pink;
      ctx.beginPath();
      ctx.ellipse(1.5, 4.5, 3.0, 4.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
      setStroke(ctx, 1.8);
      ctx.stroke();
      break;
    }
    case "o": {
      ctx.fillStyle = PALETTE.pink;
      ctx.beginPath();
      ctx.arc(0, 2.5, 3.0, 0, Math.PI * 2);
      ctx.fill();
      setStroke(ctx, 2.0);
      ctx.stroke();
      break;
    }
    case "flat": {
      ctx.beginPath();
      ctx.moveTo(-4.5, 1.5);
      ctx.lineTo(4.5, 1.5);
      setStroke(ctx, 2.0);
      ctx.stroke();
      break;
    }
    case "smile":
    default: {
      ctx.beginPath();
      ctx.arc(-2.6, 0.5, 2.6, 0.1, Math.PI - 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(2.6, 0.5, 2.6, 0.1, Math.PI - 0.1);
      setStroke(ctx, 2.0);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function drawHead(ctx, pose, mode, lookDx, lookDy, blinkActive) {
  const hx = pose.headX || 0;
  const hy = pose.headY || -18;
  const hAng = pose.headAngle || 0;
  const rx = 20.5;
  const ry = 17.5;

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(hAng);

  // 左橘耳（earL）與右黑耳（earR）— 經典三花配色
  if (mode === "back") {
    drawEar(ctx, 11, -12, pose.earRAngle || 0, PALETTE.dark, PALETTE.pink);
    drawEar(ctx, -11, -12, pose.earLAngle || 0, PALETTE.orange, PALETTE.pink);

    // 背面頭部與三花斑塊
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.cream;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.orange;
    ctx.beginPath();
    ctx.ellipse(-8, -4, 12, 11, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.dark;
    ctx.beginPath();
    ctx.ellipse(9, 2, 11, 10, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    setStroke(ctx, 3.0);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // side / front / curl 視角：先畫後方耳朵
  drawEar(ctx, -10.5, -12.5, pose.earLAngle || 0, PALETTE.orange, PALETTE.pink);
  drawEar(ctx, 10.5, -12.5, pose.earRAngle || 0, PALETTE.dark, PALETTE.pink);

  // 頭部底色
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.cream;
  ctx.fill();

  // 裁切頭部三花斑塊（左額橘斑、右頂黑斑，不破圖）
  ctx.save();
  ctx.clip();

  ctx.fillStyle = PALETTE.orange;
  ctx.beginPath();
  ctx.ellipse(-11, -9, 12, 10, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.dark;
  ctx.beginPath();
  ctx.ellipse(12, -10, 11, 9.5, 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // 頭部外框
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  setStroke(ctx, 3.0);
  ctx.stroke();

  // 五官位置（側視微偏前）
  const faceShiftX = mode === "side" ? 4.5 : 0;
  const eyeSpacing = mode === "side" ? 7.2 : 8.5;
  const effectiveEye =
    blinkActive && (pose.eyeState === "open" || pose.eyeState === "focus")
      ? "blink"
      : pose.eyeState;

  ctx.save();
  ctx.translate(faceShiftX, -1.5);

  if (effectiveEye === "blink") {
    ctx.beginPath();
    ctx.moveTo(-eyeSpacing - 4.5, 0);
    ctx.lineTo(-eyeSpacing + 4.5, 0);
    ctx.moveTo(eyeSpacing - 4.5, 0);
    ctx.lineTo(eyeSpacing + 4.5, 0);
    setStroke(ctx, 2.4);
    ctx.stroke();
  } else {
    drawEye(ctx, -eyeSpacing, 0, effectiveEye, lookDx, lookDy, true);
    drawEye(ctx, eyeSpacing, 0, effectiveEye, lookDx, lookDy, false);
  }

  drawMouthAndNose(ctx, pose.mouthState, pose.blush || 0);

  // 鬍鬚（扁平細線）
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, 3);
  ctx.lineTo(-22, 1.5);
  ctx.moveTo(-14, 6.5);
  ctx.lineTo(-22, 8);
  ctx.moveTo(14, 3);
  ctx.lineTo(22, 1.5);
  ctx.moveTo(14, 6.5);
  ctx.lineTo(22, 8);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

export function createPetRigRenderer(canvasEl) {
  if (!canvasEl || typeof canvasEl.getContext !== "function") {
    throw new Error("createPetRigRenderer requires a valid HTMLCanvasElement");
  }

  const ctx = canvasEl.getContext("2d");
  let cssWidth = canvasEl.clientWidth || 600;
  let cssHeight = canvasEl.clientHeight || 400;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let elapsed = 0;
  let currentPose = { ...DEFAULT_POSE, legs: { ...DEFAULT_POSE.legs } };
  let tailChain = createTailChain(5);

  // 每 3-6 秒自動眨眼狀態
  let blinkTimer = 3.8;
  let blinkRemaining = 0;

  function resize(w, h) {
    cssWidth = Math.max(1, Number.isFinite(w) ? w : canvasEl.clientWidth || 600);
    cssHeight = Math.max(1, Number.isFinite(h) ? h : canvasEl.clientHeight || 400);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvasEl.width = Math.round(cssWidth * dpr);
    canvasEl.height = Math.round(cssHeight * dpr);
    canvasEl.style.width = `${cssWidth}px`;
    canvasEl.style.height = `${cssHeight}px`;
  }

  // 初始化尺寸
  resize(cssWidth, cssHeight);

  function computeCatAnchor(body, pose) {
    const scale = Number.isFinite(body?.scale) ? body.scale : 1;
    const bx = Number.isFinite(body?.x) ? body.x : cssWidth * 0.5;
    const by = Number.isFinite(body?.y) ? body.y : cssHeight * 0.65;
    return {
      x: bx + (pose.bodyOffsetX || 0) * scale,
      y: by + (pose.bodyOffsetY || 0) * scale,
      scale,
    };
  }

  function render(state = {}, dt = 1 / 60) {
    const stepDt = Math.max(0.001, Math.min(0.05, Number.isFinite(dt) ? dt : 1 / 60));
    elapsed += stepDt;

    // 自動眨眼計時（每 3-6 秒眨一次，每次約 0.14s）
    if (blinkRemaining > 0) {
      blinkRemaining -= stepDt;
    } else {
      blinkTimer -= stepDt;
      if (blinkTimer <= 0) {
        blinkRemaining = 0.14;
        const pseudoRand = (Math.sin(elapsed * 19.7) + 1) * 0.5;
        blinkTimer = 3.0 + pseudoRand * 3.0;
      }
    }

    const body = state.body || {};
    const facing = (body.facing ?? state.facing ?? 1) >= 0 ? 1 : -1;
    const velX = Number.isFinite(body.vx) ? body.vx : 0;
    const velY = Number.isFinite(body.vy) ? body.vy : 0;

    const targetPose = evaluatePose(
      state.pose || "idle_sit",
      elapsed,
      state.poseParams || {}
    );

    // 0.18s 平滑融合（tau ~ 0.08s 對應 0.18s 內完成約 90% 過渡）
    const blendAlpha = 1 - Math.exp(-12 * stepDt);
    currentPose = lerpPose(currentPose, targetPose, blendAlpha);

    const anchor = computeCatAnchor(body, currentPose);
    const mode = currentPose.mode || "side";

    // 計算瞳孔與頭部微幅追蹤 lookTarget
    let lookDx = 0;
    let lookDy = 0;
    const lookTarget = state.lookTarget;
    if (lookTarget && Number.isFinite(lookTarget.x) && Number.isFinite(lookTarget.y)) {
      const headWorldX = anchor.x + (currentPose.headX || 0) * facing * anchor.scale;
      const headWorldY = anchor.y + (currentPose.headY || -18) * anchor.scale;
      const dx = lookTarget.x - headWorldX;
      const dy = lookTarget.y - headWorldY;
      const dist = Math.hypot(dx, dy) || 1;
      lookDx = Math.max(-1, Math.min(1, (dx / dist) * Math.min(1, dist / 120))) * facing;
      lookDy = Math.max(-1, Math.min(1, (dy / dist) * Math.min(1, dist / 120)));
    }

    // 尾巴錨點與物理步進（在貓咪局部座標系計算後轉換或直接於世界座標步進）
    const tailAnchorX = anchor.x - 22 * facing * anchor.scale;
    const tailAnchorY = anchor.y - 4 * anchor.scale;
    stepTailChain(
      tailChain,
      tailAnchorX,
      tailAnchorY,
      facing,
      currentPose,
      velX,
      velY,
      stepDt
    );

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    // 1. 腳底接觸陰影
    const groundY = Number.isFinite(state.groundY) ? state.groundY : anchor.y + 24 * anchor.scale;
    const heightAboveGround = Math.max(0, groundY - (anchor.y + 22 * anchor.scale));
    const shadowScale = Math.max(0.35, 1 - heightAboveGround / 180);
    drawShadow(
      ctx,
      anchor.x,
      groundY,
      34 * anchor.scale * shadowScale,
      7.5 * anchor.scale * shadowScale,
      0.22 * shadowScale
    );

    // 2. 道具 behind 層（如滾輪背框、紙箱內部）
    const props = Array.isArray(state.props) ? state.props : [];
    for (const prop of props) {
      drawPropLayer(ctx, prop, "behind", elapsed);
    }

    // 3. 蓬鬆三花大尾巴（背面視角時尾巴在身體前側搖晃）
    if (mode === "back") {
      drawBody(ctx, currentPose, mode);
      drawTail(ctx, tailChain, currentPose, facing, mode);
    } else {
      drawTail(ctx, tailChain, currentPose, facing, mode);
    }

    // 4. 貓咪身體與四肢
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(
      facing * anchor.scale * (currentPose.bodyScaleX || 1),
      anchor.scale * (currentPose.bodyScaleY || 1)
    );
    ctx.rotate((currentPose.bodyAngle || 0) * facing);

    // 後腿
    drawLeg(ctx, -12, 10, currentPose.legs?.bl, true, mode);
    drawLeg(ctx, -7, 11, currentPose.legs?.br, true, mode);

    if (mode !== "back") {
      drawBody(ctx, currentPose, mode);
    }

    // 前腿
    drawLeg(ctx, 10, 10, currentPose.legs?.fl, false, mode);
    drawLeg(ctx, 14, 11, currentPose.legs?.fr, false, mode);

    // 頭部（鏡像 X 偏移以配合 facing）
    ctx.save();
    if (facing < 0 && mode === "side") {
      // 側視左右翻轉時保持 headX 朝向 facing 方向
    }
    drawHead(
      ctx,
      currentPose,
      mode,
      lookDx,
      lookDy,
      blinkRemaining > 0
    );
    ctx.restore();

    ctx.restore();

    // 5. 道具 front 層（如紙箱前壁、滾輪底座、毛線球、逗貓棒、碗、盆栽）
    for (const prop of props) {
      drawPropLayer(ctx, prop, "front", elapsed);
    }

    // 6. 粒子效果
    if (Array.isArray(state.particles) && state.particles.length > 0) {
      drawParticles(ctx, state.particles);
    }

    ctx.restore();
  }

  function getHitBox(body = {}) {
    const scale = Number.isFinite(body.scale) ? body.scale : 1;
    const x = Number.isFinite(body.x) ? body.x : cssWidth * 0.5;
    const y = Number.isFinite(body.y) ? body.y : cssHeight * 0.65;
    const width = 64 * scale;
    const height = 56 * scale;
    return {
      x: x - width * 0.5,
      y: y - height * 0.65,
      width,
      height,
      centerX: x,
      centerY: y - height * 0.15,
    };
  }

  return {
    resize,
    render,
    getHitBox,
  };
}
