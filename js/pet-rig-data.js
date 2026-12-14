// FILE: js/pet-rig-data.js
// 純資料與數學模組（零 DOM 依賴，支援 Node 單元測試與瀏覽器 ES Module）

export const PALETTE = Object.freeze({
  cream: "#FFF9F0",
  creamShade: "#F2E4D2",
  orange: "#EA9452",
  orangeShade: "#D47B3A",
  dark: "#4D3A30",
  outline: "#3A2820",
  pink: "#F4A2B4",
  eyeDark: "#2C1E17",
  eyeHighlight: "#FFFFFF",
});

export const POSE_NAMES = Object.freeze([
  "idle_sit",
  "walk",
  "sprint",
  "crouch_wiggle",
  "jump_up",
  "fall_down",
  "land_squash",
  "stretch",
  "pounce_bat",
  "groom_lick",
  "eat",
  "drink",
  "doze_nod",
  "sleep_curl",
  "catnip_roll",
  "plush_kick",
  "petted_purr",
  "drag_dangle",
  "glass_walk",
  "glass_tap",
  "glass_walk_back",
]);

function makeLeg(angle = 0, lift = 0, extend = 0) {
  return { angle, lift, extend };
}

export const DEFAULT_POSE = Object.freeze({
  mode: "side",
  bodyOffsetX: 0,
  bodyOffsetY: 0,
  bodyAngle: 0,
  bodyScaleX: 1,
  bodyScaleY: 1,
  spineArch: 0,
  headX: 18,
  headY: -18,
  headAngle: 0,
  earLAngle: 0,
  earRAngle: 0,
  eyeState: "open",
  mouthState: "smile",
  blush: 0,
  legs: {
    fl: makeLeg(0, 0, 0),
    fr: makeLeg(0, 0, 0),
    bl: makeLeg(0, 0, 0),
    br: makeLeg(0, 0, 0),
  },
  tailBaseAngle: -0.45,
  tailCurl: 0.55,
  tailPuff: 1.0,
  tailWagSpeed: 3.2,
  tailWagAmp: 0.22,
  purrAmp: 0,
  pawWave: 0,
});

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function finiteOr(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function lerp(a, b, t) {
  const x = finiteOr(a, 0);
  const y = finiteOr(b, 0);
  const k = clamp(finiteOr(t, 0), 0, 1);
  return x + (y - x) * k;
}

function cloneLeg(leg) {
  return {
    angle: finiteOr(leg?.angle, 0),
    lift: finiteOr(leg?.lift, 0),
    extend: finiteOr(leg?.extend, 0),
  };
}

function clonePose(p) {
  const src = p || DEFAULT_POSE;
  return {
    mode: src.mode || "side",
    bodyOffsetX: finiteOr(src.bodyOffsetX, 0),
    bodyOffsetY: finiteOr(src.bodyOffsetY, 0),
    bodyAngle: finiteOr(src.bodyAngle, 0),
    bodyScaleX: finiteOr(src.bodyScaleX, 1),
    bodyScaleY: finiteOr(src.bodyScaleY, 1),
    spineArch: finiteOr(src.spineArch, 0),
    headX: finiteOr(src.headX, 18),
    headY: finiteOr(src.headY, -18),
    headAngle: finiteOr(src.headAngle, 0),
    earLAngle: finiteOr(src.earLAngle, 0),
    earRAngle: finiteOr(src.earRAngle, 0),
    eyeState: src.eyeState || "open",
    mouthState: src.mouthState || "smile",
    blush: clamp(finiteOr(src.blush, 0), 0, 1),
    legs: {
      fl: cloneLeg(src.legs?.fl),
      fr: cloneLeg(src.legs?.fr),
      bl: cloneLeg(src.legs?.bl),
      br: cloneLeg(src.legs?.br),
    },
    tailBaseAngle: finiteOr(src.tailBaseAngle, -0.45),
    tailCurl: finiteOr(src.tailCurl, 0.55),
    tailPuff: clamp(finiteOr(src.tailPuff, 1), 0.5, 1.6),
    tailWagSpeed: finiteOr(src.tailWagSpeed, 3.2),
    tailWagAmp: finiteOr(src.tailWagAmp, 0.22),
    purrAmp: clamp(finiteOr(src.purrAmp, 0), 0, 1),
    pawWave: finiteOr(src.pawWave, 0),
  };
}

export function lerpPose(a, b, t) {
  const k = clamp(finiteOr(t, 0), 0, 1);
  const pa = clonePose(a);
  const pb = clonePose(b);
  const mode = k < 0.5 ? pa.mode : pb.mode;
  const eyeState = k < 0.5 ? pa.eyeState : pb.eyeState;
  const mouthState = k < 0.5 ? pa.mouthState : pb.mouthState;

  return {
    mode,
    bodyOffsetX: lerp(pa.bodyOffsetX, pb.bodyOffsetX, k),
    bodyOffsetY: lerp(pa.bodyOffsetY, pb.bodyOffsetY, k),
    bodyAngle: lerp(pa.bodyAngle, pb.bodyAngle, k),
    bodyScaleX: lerp(pa.bodyScaleX, pb.bodyScaleX, k),
    bodyScaleY: lerp(pa.bodyScaleY, pb.bodyScaleY, k),
    spineArch: lerp(pa.spineArch, pb.spineArch, k),
    headX: lerp(pa.headX, pb.headX, k),
    headY: lerp(pa.headY, pb.headY, k),
    headAngle: lerp(pa.headAngle, pb.headAngle, k),
    earLAngle: lerp(pa.earLAngle, pb.earLAngle, k),
    earRAngle: lerp(pa.earRAngle, pb.earRAngle, k),
    eyeState,
    mouthState,
    blush: clamp(lerp(pa.blush, pb.blush, k), 0, 1),
    legs: {
      fl: {
        angle: lerp(pa.legs.fl.angle, pb.legs.fl.angle, k),
        lift: lerp(pa.legs.fl.lift, pb.legs.fl.lift, k),
        extend: lerp(pa.legs.fl.extend, pb.legs.fl.extend, k),
      },
      fr: {
        angle: lerp(pa.legs.fr.angle, pb.legs.fr.angle, k),
        lift: lerp(pa.legs.fr.lift, pb.legs.fr.lift, k),
        extend: lerp(pa.legs.fr.extend, pb.legs.fr.extend, k),
      },
      bl: {
        angle: lerp(pa.legs.bl.angle, pb.legs.bl.angle, k),
        lift: lerp(pa.legs.bl.lift, pb.legs.bl.lift, k),
        extend: lerp(pa.legs.bl.extend, pb.legs.bl.extend, k),
      },
      br: {
        angle: lerp(pa.legs.br.angle, pb.legs.br.angle, k),
        lift: lerp(pa.legs.br.lift, pb.legs.br.lift, k),
        extend: lerp(pa.legs.br.extend, pb.legs.br.extend, k),
      },
    },
    tailBaseAngle: lerp(pa.tailBaseAngle, pb.tailBaseAngle, k),
    tailCurl: lerp(pa.tailCurl, pb.tailCurl, k),
    tailPuff: clamp(lerp(pa.tailPuff, pb.tailPuff, k), 0.5, 1.6),
    tailWagSpeed: lerp(pa.tailWagSpeed, pb.tailWagSpeed, k),
    tailWagAmp: lerp(pa.tailWagAmp, pb.tailWagAmp, k),
    purrAmp: clamp(lerp(pa.purrAmp, pb.purrAmp, k), 0, 1),
    pawWave: lerp(pa.pawWave, pb.pawWave, k),
  };
}

export function evaluatePose(poseName, time = 0, params = {}) {
  const t = finiteOr(time, 0);
  const p = params && typeof params === "object" ? params : {};
  const speedScale = clamp(finiteOr(p.speed, 1), 0.2, 3.0);
  const energy = clamp(finiteOr(p.energy, 0.5), 0, 1);

  const pose = clonePose(DEFAULT_POSE);
  const name = POSE_NAMES.includes(poseName) ? poseName : "idle_sit";

  switch (name) {
    case "idle_sit": {
      const breathe = Math.sin(t * 2.4);
      pose.mode = "side";
      pose.bodyOffsetY = breathe * 1.2;
      pose.bodyScaleX = 1 - breathe * 0.012;
      pose.bodyScaleY = 1 + breathe * 0.015;
      pose.spineArch = 0.25 + breathe * 0.04;
      pose.headX = 15;
      pose.headY = -22 + breathe * 1.4;
      pose.headAngle = Math.sin(t * 1.3) * 0.05;
      pose.earLAngle = Math.sin(t * 2.1) * 0.05;
      pose.earRAngle = Math.cos(t * 1.9) * 0.05;
      pose.eyeState = "open";
      pose.mouthState = "smile";
      pose.blush = 0.15;
      pose.legs.fl = makeLeg(-0.1, 0, 0.1);
      pose.legs.fr = makeLeg(0.08, 0, 0.1);
      pose.legs.bl = makeLeg(0.45, 0, -0.25);
      pose.legs.br = makeLeg(0.5, 0, -0.25);
      pose.tailBaseAngle = -0.35;
      pose.tailCurl = 0.72;
      pose.tailPuff = 1.05;
      pose.tailWagSpeed = 3.0;
      pose.tailWagAmp = 0.24;
      break;
    }

    case "walk": {
      const ph = t * 7.5 * speedScale;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      pose.mode = "side";
      pose.bodyOffsetY = -Math.abs(c) * 3.2;
      pose.bodyAngle = s * 0.04;
      pose.spineArch = s * 0.12;
      pose.headX = 19;
      pose.headY = -17 - Math.abs(c) * 2.0;
      pose.headAngle = -s * 0.05;
      pose.earLAngle = c * 0.08;
      pose.earRAngle = -c * 0.08;
      pose.eyeState = "open";
      pose.mouthState = "smile";
      pose.blush = 0.2;
      pose.legs.fl = makeLeg(s * 0.55, Math.max(0, c) * 0.65, s * 0.2);
      pose.legs.fr = makeLeg(-s * 0.55, Math.max(0, -c) * 0.65, -s * 0.2);
      pose.legs.bl = makeLeg(-s * 0.55, Math.max(0, -c) * 0.6, -s * 0.2);
      pose.legs.br = makeLeg(s * 0.55, Math.max(0, c) * 0.6, s * 0.2);
      pose.tailBaseAngle = -0.5;
      pose.tailCurl = 0.45;
      pose.tailPuff = 1.05;
      pose.tailWagSpeed = 6.5;
      pose.tailWagAmp = 0.3;
      break;
    }

    case "sprint": {
      const ph = t * 14.0 * speedScale;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      pose.mode = "side";
      pose.bodyOffsetX = s * 2.5;
      pose.bodyOffsetY = -Math.abs(s) * 5.2;
      pose.bodyAngle = 0.12 + s * 0.08;
      pose.bodyScaleX = 1.05 + Math.abs(s) * 0.04;
      pose.bodyScaleY = 0.95 - Math.abs(s) * 0.04;
      pose.spineArch = -c * 0.32;
      pose.headX = 22;
      pose.headY = -16 + c * 2.5;
      pose.headAngle = -0.1;
      pose.earLAngle = -0.25 + c * 0.12;
      pose.earRAngle = -0.25 - c * 0.12;
      pose.eyeState = "focus";
      pose.mouthState = "open";
      pose.blush = 0.35;
      pose.legs.fl = makeLeg(s * 0.85, Math.max(0, c) * 0.9, s * 0.4);
      pose.legs.fr = makeLeg(s * 0.75 + 0.35, Math.max(0, -c) * 0.85, s * 0.35);
      pose.legs.bl = makeLeg(-s * 0.85, Math.max(0, -c) * 0.9, -s * 0.4);
      pose.legs.br = makeLeg(-s * 0.75 - 0.35, Math.max(0, c) * 0.85, -s * 0.35);
      pose.tailBaseAngle = -0.25;
      pose.tailCurl = 0.25;
      pose.tailPuff = 1.15;
      pose.tailWagSpeed = 11.0;
      pose.tailWagAmp = 0.36;
      break;
    }

    case "crouch_wiggle": {
      const wiggle = Math.sin(t * 22);
      const creep = Math.sin(t * 4);
      pose.mode = "side";
      pose.bodyOffsetX = wiggle * 2.4 + creep * 1.5;
      pose.bodyOffsetY = 9.5 + Math.abs(wiggle) * 1.1;
      pose.bodyAngle = 0.05;
      pose.bodyScaleX = 1.08;
      pose.bodyScaleY = 0.84;
      pose.spineArch = -0.18;
      pose.headX = 21;
      pose.headY = -9 + wiggle * 1.2;
      pose.headAngle = -0.06 + wiggle * 0.04;
      pose.earLAngle = 0.12;
      pose.earRAngle = 0.12;
      pose.eyeState = "focus";
      pose.mouthState = "flat";
      pose.blush = 0.25;
      pose.legs.fl = makeLeg(-0.45, 0.15, 0.25);
      pose.legs.fr = makeLeg(-0.35, 0.15, 0.25);
      pose.legs.bl = makeLeg(0.55, 0.1, 0.3);
      pose.legs.br = makeLeg(0.65, 0.1, 0.3);
      pose.tailBaseAngle = -0.2 + wiggle * 0.15;
      pose.tailCurl = 0.35;
      pose.tailPuff = 1.18;
      pose.tailWagSpeed = 16.0;
      pose.tailWagAmp = 0.22;
      break;
    }

    case "jump_up": {
      const lift = Math.sin(clamp(t * 3.5, 0, Math.PI));
      pose.mode = "side";
      pose.bodyOffsetY = -8 - lift * 6;
      pose.bodyAngle = -0.35;
      pose.bodyScaleX = 0.92;
      pose.bodyScaleY = 1.12;
      pose.spineArch = 0.28;
      pose.headX = 18;
      pose.headY = -22;
      pose.headAngle = 0.22;
      pose.earLAngle = -0.18;
      pose.earRAngle = -0.18;
      pose.eyeState = "wide";
      pose.mouthState = "o";
      pose.blush = 0.3;
      pose.legs.fl = makeLeg(-0.85, 0.85, 0.75);
      pose.legs.fr = makeLeg(-0.7, 0.8, 0.65);
      pose.legs.bl = makeLeg(0.75, 0.8, 0.75);
      pose.legs.br = makeLeg(0.85, 0.85, 0.8);
      pose.tailBaseAngle = -0.65;
      pose.tailCurl = 0.2;
      pose.tailPuff = 1.2;
      pose.tailWagSpeed = 8.0;
      pose.tailWagAmp = 0.25;
      pose.pawWave = 0.5;
      break;
    }

    case "fall_down": {
      const flutter = Math.sin(t * 16);
      pose.mode = "side";
      pose.bodyOffsetY = 2 + flutter * 2;
      pose.bodyAngle = 0.28 + flutter * 0.05;
      pose.bodyScaleX = 0.94;
      pose.bodyScaleY = 1.08;
      pose.spineArch = -0.15;
      pose.headX = 20;
      pose.headY = -17;
      pose.headAngle = -0.22;
      pose.earLAngle = -0.32;
      pose.earRAngle = -0.32;
      pose.eyeState = "wide";
      pose.mouthState = "o";
      pose.blush = 0.4;
      pose.legs.fl = makeLeg(-0.95 + flutter * 0.2, 0.9, 0.85);
      pose.legs.fr = makeLeg(-0.85 - flutter * 0.2, 0.9, 0.8);
      pose.legs.bl = makeLeg(0.65 - flutter * 0.15, 0.75, 0.7);
      pose.legs.br = makeLeg(0.75 + flutter * 0.15, 0.75, 0.7);
      pose.tailBaseAngle = -0.8;
      pose.tailCurl = 0.15;
      pose.tailPuff = 1.3;
      pose.tailWagSpeed = 14.0;
      pose.tailWagAmp = 0.35;
      pose.pawWave = 0.8;
      break;
    }

    case "land_squash": {
      const pulse = Math.exp(-t * 6) * Math.cos(t * 10);
      pose.mode = "side";
      pose.bodyOffsetY = 8.5 - pulse * 2;
      pose.bodyAngle = 0.04;
      pose.bodyScaleX = 1.2 + pulse * 0.06;
      pose.bodyScaleY = 0.76 - pulse * 0.06;
      pose.spineArch = 0.1;
      pose.headX = 20;
      pose.headY = -11;
      pose.headAngle = -0.12;
      pose.earLAngle = -0.15;
      pose.earRAngle = -0.15;
      pose.eyeState = "squint";
      pose.mouthState = "flat";
      pose.blush = 0.35;
      pose.legs.fl = makeLeg(-0.35, 0.1, 0.35);
      pose.legs.fr = makeLeg(-0.25, 0.1, 0.35);
      pose.legs.bl = makeLeg(0.45, 0.1, 0.35);
      pose.legs.br = makeLeg(0.55, 0.1, 0.35);
      pose.tailBaseAngle = -0.35;
      pose.tailCurl = 0.5;
      pose.tailPuff = 1.15;
      break;
    }

    case "stretch": {
      const s = Math.sin(clamp(t * 2.2, 0, Math.PI));
      pose.mode = "side";
      pose.bodyOffsetX = s * 3;
      pose.bodyOffsetY = 5.5 - s * 2;
      pose.bodyAngle = -0.06 * s;
      pose.bodyScaleX = 1.08 + s * 0.06;
      pose.bodyScaleY = 0.9 - s * 0.05;
      pose.spineArch = -0.42 * s;
      pose.headX = 26 + s * 4;
      pose.headY = -9 - s * 2;
      pose.headAngle = 0.15 * s;
      pose.earLAngle = 0.08;
      pose.earRAngle = 0.08;
      pose.eyeState = "happy";
      pose.mouthState = "open";
      pose.blush = 0.25;
      pose.legs.fl = makeLeg(-0.95 * s, 0.2 * s, 0.95 * s);
      pose.legs.fr = makeLeg(-0.88 * s, 0.2 * s, 0.88 * s);
      pose.legs.bl = makeLeg(0.35, 0, 0.2);
      pose.legs.br = makeLeg(0.42, 0, 0.2);
      pose.tailBaseAngle = -0.55;
      pose.tailCurl = 0.3;
      pose.tailPuff = 1.1;
      break;
    }

    case "pounce_bat": {
      const bat = Math.sin(t * 11);
      pose.mode = "side";
      pose.bodyOffsetY = 3.5;
      pose.bodyAngle = 0.08;
      pose.spineArch = 0.15;
      pose.headX = 20;
      pose.headY = -15 + bat * 1.5;
      pose.headAngle = -0.08 + bat * 0.06;
      pose.earLAngle = 0.1;
      pose.earRAngle = -0.06;
      pose.eyeState = "focus";
      pose.mouthState = "smile";
      pose.blush = 0.3;
      pose.legs.fl = makeLeg(-0.9 - bat * 0.55, 0.85, 0.75);
      pose.legs.fr = makeLeg(-0.35 + bat * 0.2, 0.25, 0.25);
      pose.legs.bl = makeLeg(0.35, 0, 0.15);
      pose.legs.br = makeLeg(0.42, 0, 0.15);
      pose.tailBaseAngle = -0.45;
      pose.tailCurl = 0.6;
      pose.tailPuff = 1.15;
      pose.tailWagSpeed = 9.0;
      pose.tailWagAmp = 0.35;
      pose.pawWave = 0.5 + bat * 0.5;
      break;
    }

    case "groom_lick": {
      const lick = Math.sin(t * 8.5);
      pose.mode = "side";
      pose.bodyOffsetY = 2.0;
      pose.spineArch = 0.22;
      pose.headX = 16;
      pose.headY = -14 + lick * 2.2;
      pose.headAngle = 0.24 + lick * 0.12;
      pose.earLAngle = -0.14;
      pose.earRAngle = -0.14;
      pose.eyeState = "happy";
      pose.mouthState = lick > 0.1 ? "lick" : "smile";
      pose.blush = 0.25;
      pose.legs.fl = makeLeg(-0.55, 0.45, 0.25);
      pose.legs.fr = makeLeg(0.05, 0, 0.1);
      pose.legs.bl = makeLeg(0.45, 0, -0.2);
      pose.legs.br = makeLeg(0.5, 0, -0.2);
      pose.tailBaseAngle = -0.35;
      pose.tailCurl = 0.75;
      pose.tailPuff = 1.05;
      pose.pawWave = 0.35;
      break;
    }

    case "eat": {
      const chew = Math.sin(t * 9.0);
      pose.mode = "side";
      pose.bodyOffsetY = 5.5;
      pose.bodyAngle = 0.08;
      pose.spineArch = -0.1;
      pose.headX = 23;
      pose.headY = -4 + Math.abs(chew) * 2.0;
      pose.headAngle = 0.34 + chew * 0.06;
      pose.earLAngle = -0.12;
      pose.earRAngle = -0.12;
      pose.eyeState = "happy";
      pose.mouthState = chew > 0.2 ? "open" : "smile";
      pose.blush = 0.3;
      pose.legs.fl = makeLeg(-0.25, 0, 0.2);
      pose.legs.fr = makeLeg(-0.15, 0, 0.2);
      pose.legs.bl = makeLeg(0.3, 0, 0.1);
      pose.legs.br = makeLeg(0.35, 0, 0.1);
      pose.tailBaseAngle = -0.4;
      pose.tailCurl = 0.65;
      pose.tailPuff = 1.0;
      pose.tailWagSpeed = 5.0;
      pose.tailWagAmp = 0.18;
      break;
    }

    case "drink": {
      const lap = Math.sin(t * 8.0);
      pose.mode = "side";
      pose.bodyOffsetY = 6.0;
      pose.bodyAngle = 0.1;
      pose.headX = 24;
      pose.headY = -2 + lap * 1.5;
      pose.headAngle = 0.38 + lap * 0.05;
      pose.earLAngle = -0.1;
      pose.earRAngle = -0.1;
      pose.eyeState = "open";
      pose.mouthState = lap > 0 ? "lick" : "o";
      pose.blush = 0.2;
      pose.legs.fl = makeLeg(-0.25, 0, 0.2);
      pose.legs.fr = makeLeg(-0.15, 0, 0.2);
      pose.legs.bl = makeLeg(0.3, 0, 0.1);
      pose.legs.br = makeLeg(0.35, 0, 0.1);
      pose.tailBaseAngle = -0.45;
      pose.tailCurl = 0.6;
      pose.tailPuff = 1.0;
      break;
    }

    case "doze_nod": {
      const nod = Math.sin(t * 1.8);
      pose.mode = "side";
      pose.bodyOffsetY = 3.5 + Math.sin(t * 1.8) * 0.8;
      pose.bodyScaleX = 1.05;
      pose.bodyScaleY = 0.94;
      pose.spineArch = 0.2;
      pose.headX = 14 + nod * 2.5;
      pose.headY = -15 + Math.max(0, nod) * 4.5;
      pose.headAngle = 0.12 + Math.max(0, nod) * 0.25;
      pose.earLAngle = -0.15;
      pose.earRAngle = -0.15;
      pose.eyeState = nod > 0.25 ? "sleep" : "squint";
      pose.mouthState = "smile";
      pose.blush = 0.3;
      pose.legs.fl = makeLeg(-0.1, 0, 0.1);
      pose.legs.fr = makeLeg(0.08, 0, 0.1);
      pose.legs.bl = makeLeg(0.45, 0, -0.2);
      pose.legs.br = makeLeg(0.5, 0, -0.2);
      pose.tailBaseAngle = -0.2;
      pose.tailCurl = 0.85;
      pose.tailPuff = 1.05;
      pose.purrAmp = 0.45;
      break;
    }

    case "sleep_curl": {
      const breathe = Math.sin(t * 2.0);
      pose.mode = "curl";
      pose.bodyOffsetY = 9.0 + breathe * 0.8;
      pose.bodyScaleX = 1.06 + breathe * 0.015;
      pose.bodyScaleY = 0.92 - breathe * 0.015;
      pose.spineArch = 0.35;
      pose.headX = 12;
      pose.headY = -7 + breathe * 1.0;
      pose.headAngle = 0.15;
      pose.earLAngle = -0.18;
      pose.earRAngle = -0.18;
      pose.eyeState = "sleep";
      pose.mouthState = "smile";
      pose.blush = 0.35;
      pose.legs.fl = makeLeg(-0.4, 0.2, 0.1);
      pose.legs.fr = makeLeg(-0.3, 0.2, 0.1);
      pose.legs.bl = makeLeg(0.5, 0.2, -0.1);
      pose.legs.br = makeLeg(0.6, 0.2, -0.1);
      pose.tailBaseAngle = 0.35;
      pose.tailCurl = 0.95;
      pose.tailPuff = 1.12;
      pose.purrAmp = 0.65;
      break;
    }

    case "catnip_roll": {
      const wriggle = Math.sin(t * 7.5);
      pose.mode = "curl";
      pose.bodyOffsetY = 7.5 + wriggle * 2.0;
      pose.bodyAngle = 0.22 + wriggle * 0.12;
      pose.bodyScaleX = 1.08;
      pose.bodyScaleY = 0.9;
      pose.headX = 15;
      pose.headY = -10 + wriggle * 2.0;
      pose.headAngle = -0.18 + wriggle * 0.2;
      pose.earLAngle = 0.15 * wriggle;
      pose.earRAngle = -0.15 * wriggle;
      pose.eyeState = wriggle > 0 ? "happy" : "squint";
      pose.mouthState = wriggle > 0.3 ? "open" : "lick";
      pose.blush = 0.65;
      pose.legs.fl = makeLeg(-0.8 + wriggle * 0.4, 0.7, 0.5);
      pose.legs.fr = makeLeg(-0.6 - wriggle * 0.4, 0.7, 0.5);
      pose.legs.bl = makeLeg(0.7 + wriggle * 0.35, 0.65, 0.45);
      pose.legs.br = makeLeg(0.8 - wriggle * 0.35, 0.65, 0.45);
      pose.tailBaseAngle = -0.4;
      pose.tailCurl = 0.5;
      pose.tailPuff = 1.25;
      pose.tailWagSpeed = 12.0;
      pose.tailWagAmp = 0.4;
      break;
    }

    case "plush_kick": {
      const kick = Math.sin(t * 15);
      pose.mode = "curl";
      pose.bodyOffsetY = 7.0;
      pose.bodyAngle = -0.14;
      pose.bodyScaleX = 1.05;
      pose.bodyScaleY = 0.94;
      pose.headX = 16;
      pose.headY = -12 + kick * 1.5;
      pose.headAngle = -0.1;
      pose.earLAngle = -0.2;
      pose.earRAngle = -0.2;
      pose.eyeState = "focus";
      pose.mouthState = "open";
      pose.blush = 0.4;
      pose.legs.fl = makeLeg(-0.75, 0.65, 0.5);
      pose.legs.fr = makeLeg(-0.65, 0.65, 0.5);
      pose.legs.bl = makeLeg(0.55 + kick * 0.65, 0.8, 0.85);
      pose.legs.br = makeLeg(0.55 - kick * 0.65, 0.8, 0.85);
      pose.tailBaseAngle = -0.3;
      pose.tailCurl = 0.4;
      pose.tailPuff = 1.2;
      pose.pawWave = kick;
      break;
    }

    case "petted_purr": {
      const purr = Math.sin(t * 5.0);
      pose.mode = "side";
      pose.bodyOffsetY = 1.5 - Math.max(0, purr) * 2.5;
      pose.bodyScaleX = 1.04;
      pose.bodyScaleY = 0.97;
      pose.spineArch = 0.32 + Math.max(0, purr) * 0.14;
      pose.headX = 17;
      pose.headY = -19 - Math.max(0, purr) * 2.5;
      pose.headAngle = -0.12 + purr * 0.08;
      pose.earLAngle = -0.18;
      pose.earRAngle = -0.18;
      pose.eyeState = "happy";
      pose.mouthState = "smile";
      pose.blush = 0.75;
      pose.legs.fl = makeLeg(-0.1, 0, 0.1);
      pose.legs.fr = makeLeg(0.08, 0, 0.1);
      pose.legs.bl = makeLeg(0.45, 0, -0.2);
      pose.legs.br = makeLeg(0.5, 0, -0.2);
      pose.tailBaseAngle = -0.75;
      pose.tailCurl = 0.45;
      pose.tailPuff = 1.15;
      pose.tailWagSpeed = 5.5;
      pose.tailWagAmp = 0.26;
      pose.purrAmp = 0.95;
      break;
    }

    case "drag_dangle": {
      const swing = Math.sin(t * 4.5);
      pose.mode = "front";
      pose.bodyOffsetY = -4.0;
      pose.bodyAngle = swing * 0.14;
      pose.bodyScaleX = 0.93;
      pose.bodyScaleY = 1.1;
      pose.headX = 0;
      pose.headY = -20;
      pose.headAngle = -swing * 0.16;
      pose.earLAngle = -0.22;
      pose.earRAngle = -0.22;
      pose.eyeState = "wide";
      pose.mouthState = "o";
      pose.blush = 0.45;
      pose.legs.fl = makeLeg(-0.2 + swing * 0.15, 0.7, 0.75);
      pose.legs.fr = makeLeg(0.2 - swing * 0.15, 0.7, 0.75);
      pose.legs.bl = makeLeg(-0.15 - swing * 0.25, 0.65, 0.7);
      pose.legs.br = makeLeg(0.15 + swing * 0.25, 0.65, 0.7);
      pose.tailBaseAngle = 0.35 + swing * 0.25;
      pose.tailCurl = 0.25;
      pose.tailPuff = 1.25;
      pose.pawWave = swing;
      break;
    }

    case "glass_walk": {
      const ph = t * 7.0 * speedScale;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      pose.mode = "front";
      pose.bodyOffsetX = s * 3.0;
      pose.bodyOffsetY = -Math.abs(c) * 2.5;
      pose.bodyAngle = s * 0.05;
      pose.headX = s * 1.5;
      pose.headY = -19 - Math.abs(c) * 1.5;
      pose.headAngle = -s * 0.06;
      pose.earLAngle = c * 0.08;
      pose.earRAngle = -c * 0.08;
      pose.eyeState = "open";
      pose.mouthState = "smile";
      pose.blush = 0.35;
      pose.legs.fl = makeLeg(-0.25 + s * 0.25, Math.max(0, c) * 0.6, 0.2);
      pose.legs.fr = makeLeg(0.25 - s * 0.25, Math.max(0, -c) * 0.6, 0.2);
      pose.legs.bl = makeLeg(-0.2 - s * 0.2, Math.max(0, -c) * 0.4, 0.1);
      pose.legs.br = makeLeg(0.2 + s * 0.2, Math.max(0, c) * 0.4, 0.1);
      pose.tailBaseAngle = -0.4;
      pose.tailCurl = 0.5;
      pose.tailPuff = 1.1;
      pose.tailWagSpeed = 6.0;
      pose.tailWagAmp = 0.25;
      break;
    }

    case "glass_tap": {
      const tap = Math.sin(t * 10.0);
      pose.mode = "front";
      pose.bodyOffsetY = 1.0 + Math.abs(tap) * 1.5;
      pose.bodyScaleX = 1.05;
      pose.bodyScaleY = 0.96;
      pose.headX = 0;
      pose.headY = -18 + tap * 1.2;
      pose.headAngle = tap * 0.08;
      pose.earLAngle = 0.08;
      pose.earRAngle = 0.08;
      pose.eyeState = "focus";
      pose.mouthState = "o";
      pose.blush = 0.5;
      pose.legs.fl = makeLeg(-0.45 + tap * 0.45, 0.85, 0.65);
      pose.legs.fr = makeLeg(0.45 - tap * 0.45, 0.85, 0.65);
      pose.legs.bl = makeLeg(-0.25, 0, 0.1);
      pose.legs.br = makeLeg(0.25, 0, 0.1);
      pose.tailBaseAngle = -0.55;
      pose.tailCurl = 0.5;
      pose.tailPuff = 1.15;
      pose.pawWave = tap;
      break;
    }

    case "glass_walk_back": {
      const ph = t * 7.2 * speedScale;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      pose.mode = "back";
      pose.bodyOffsetX = s * 2.8;
      pose.bodyOffsetY = -Math.abs(c) * 2.8;
      pose.bodyAngle = -s * 0.05;
      pose.headX = -s * 1.5;
      pose.headY = -19 - Math.abs(c) * 1.5;
      pose.headAngle = s * 0.05;
      pose.earLAngle = -c * 0.08;
      pose.earRAngle = c * 0.08;
      pose.eyeState = "open";
      pose.mouthState = "smile";
      pose.blush = 0.2;
      pose.legs.fl = makeLeg(-0.22 + s * 0.22, Math.max(0, c) * 0.5, 0.15);
      pose.legs.fr = makeLeg(0.22 - s * 0.22, Math.max(0, -c) * 0.5, 0.15);
      pose.legs.bl = makeLeg(-0.22 - s * 0.25, Math.max(0, -c) * 0.6, 0.2);
      pose.legs.br = makeLeg(0.22 + s * 0.25, Math.max(0, c) * 0.6, 0.2);
      pose.tailBaseAngle = -0.65 + s * 0.22;
      pose.tailCurl = 0.62;
      pose.tailPuff = 1.25;
      pose.tailWagSpeed = 7.5;
      pose.tailWagAmp = 0.38;
      break;
    }
  }

  // 能量微調尾擺幅度
  pose.tailWagAmp = clamp(pose.tailWagAmp * (0.75 + energy * 0.5), 0.05, 0.65);
  return clonePose(pose);
}

export function createTailChain(segments = 5) {
  const count = Math.max(2, Math.min(16, Math.floor(finiteOr(segments, 5))));
  const segLen = 9.5;
  const nodes = [];
  for (let i = 0; i <= count; i++) {
    nodes.push({
      x: -i * segLen,
      y: -i * 2.2,
      oldX: -i * segLen,
      oldY: -i * 2.2,
      vx: 0,
      vy: 0,
    });
  }
  return {
    segments: count,
    segLen,
    nodes,
    phase: 0,
  };
}

export function stepTailChain(chain, anchorX, anchorY, facing, pose, velX, velY, dt) {
  if (!chain || !Array.isArray(chain.nodes) || chain.nodes.length < 2) {
    return createTailChain(5);
  }

  const stepDt = clamp(finiteOr(dt, 1 / 60), 0.001, 0.05);
  const ax = clamp(finiteOr(anchorX, 0), -10000, 10000);
  const ay = clamp(finiteOr(anchorY, 0), -10000, 10000);
  const dir = finiteOr(facing, 1) >= 0 ? 1 : -1;
  const vxIn = clamp(finiteOr(velX, 0), -2000, 2000);
  const vyIn = clamp(finiteOr(velY, 0), -2000, 2000);

  const wagSpeed = clamp(finiteOr(pose?.tailWagSpeed, 3.5), 0.5, 25);
  const wagAmp = clamp(finiteOr(pose?.tailWagAmp, 0.25), 0.02, 0.8);
  const baseAngle = clamp(finiteOr(pose?.tailBaseAngle, -0.45), -2.5, 2.5);
  const curl = clamp(finiteOr(pose?.tailCurl, 0.55), -1.2, 1.5);
  const segLen = clamp(finiteOr(chain.segLen, 9.5), 4, 24);

  chain.phase = finiteOr(chain.phase, 0) + wagSpeed * stepDt;
  if (chain.phase > 1e6) chain.phase %= Math.PI * 2;

  const nodes = chain.nodes;
  nodes[0].x = ax;
  nodes[0].y = ay;
  nodes[0].oldX = ax;
  nodes[0].oldY = ay;
  nodes[0].vx = 0;
  nodes[0].vy = 0;

  const damping = Math.exp(-9.5 * stepDt);
  const springK = 28.0;

  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const prev = nodes[i - 1];
    const frac = i / (nodes.length - 1);

    // 目標角度：往後方/上方延伸，加上 curl 捲曲與水流般相位波浪
    const wave = Math.sin(chain.phase - i * 0.72) * wagAmp * (0.35 + frac * 0.9);
    const targetAngle =
      Math.PI +
      baseAngle * 0.75 +
      curl * frac * 0.85 +
      wave;

    // 依 facing 鏡像水平分量
    const localCos = Math.cos(targetAngle);
    const localSin = Math.sin(targetAngle);
    const desiredX = prev.x + localCos * segLen * dir;
    const desiredY = prev.y + localSin * segLen;

    // 身體速度慣性（反向拖曳感）
    const inertiaX = -vxIn * 0.012 * frac;
    const inertiaY = -vyIn * 0.012 * frac - 12 * stepDt;

    n.vx = (finiteOr(n.vx, 0) + ((desiredX - n.x) * springK + inertiaX) * stepDt) * damping;
    n.vy = (finiteOr(n.vy, 0) + ((desiredY - n.y) * springK + inertiaY) * stepDt) * damping;

    // 限制單步速度，避免數值爆炸
    const maxSpeed = 320;
    const spd = Math.hypot(n.vx, n.vy);
    if (spd > maxSpeed) {
      n.vx = (n.vx / spd) * maxSpeed;
      n.vy = (n.vy / spd) * maxSpeed;
    }

    n.oldX = n.x;
    n.oldY = n.y;
    n.x = clamp(n.x + n.vx * stepDt, ax - 300, ax + 300);
    n.y = clamp(n.y + n.vy * stepDt, ay - 300, ay + 300);
  }

  // 距離約束迭代，確保每段長度嚴格受限
  for (let iter = 0; iter < 3; iter++) {
    nodes[0].x = ax;
    nodes[0].y = ay;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (!Number.isFinite(dist) || dist < 1e-5) {
        dx = -dir * segLen;
        dy = 0;
        dist = segLen;
      }
      const diff = (dist - segLen) / dist;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.25;
        a.y += dy * diff * 0.25;
        b.x -= dx * diff * 0.75;
        b.y -= dy * diff * 0.75;
      }
      b.x = clamp(b.x, ax - 300, ax + 300);
      b.y = clamp(b.y, ay - 300, ay + 300);
    }
  }

  return chain;
}
