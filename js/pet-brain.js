// FILE: js/pet-brain.js

/**
 * 預設生理驅動力數值（範圍 0..1）
 */
export const DEFAULT_DRIVES = Object.freeze({
  energy: 0.8,
  hunger: 0.25,
  thirst: 0.25,
  playfulness: 0.65,
  groomNeed: 0.2,
});

/**
 * 16 個多步驟連鎖劇本定義
 * 每個劇本包含：id, category, prop, baseWeight, cooldownTurns, steps（每步含 name, pose, durationRange）
 */
export const CHAIN_DEFS = Object.freeze([
  {
    id: 'roam_explore',
    category: 'explore',
    prop: null,
    baseWeight: 1.2,
    cooldownTurns: 2,
    steps: [
      { name: 'sniff_air', pose: 'alert_sniff', durationRange: [1.2, 2.2] },
      { name: 'stalk_step', pose: 'crouch_walk', durationRange: [2.0, 3.5] },
      { name: 'perimeter_glance', pose: 'head_tilt', durationRange: [1.0, 1.8] },
    ],
  },
  {
    id: 'clock_watcher',
    category: 'schedule',
    prop: 'desk_clock',
    baseWeight: 1.0,
    cooldownTurns: 3,
    steps: [
      { name: 'spot_time', pose: 'sit_stare', durationRange: [1.2, 2.0] },
      { name: 'tail_tick', pose: 'tail_swish', durationRange: [1.5, 2.5] },
      { name: 'ear_perk', pose: 'ear_twitch', durationRange: [0.8, 1.5] },
    ],
  },
  {
    id: 'event_nudger',
    category: 'schedule',
    prop: 'calendar_pin',
    baseWeight: 1.1,
    cooldownTurns: 2,
    steps: [
      { name: 'approach_target', pose: 'crouch_walk', durationRange: [1.0, 1.8] },
      { name: 'paw_tap', pose: 'paw_poke', durationRange: [0.9, 1.6] },
      { name: 'chirp_check', pose: 'chirp_look', durationRange: [1.0, 1.8] },
    ],
  },
  {
    id: 'yarn_chase',
    category: 'play',
    prop: 'yarn_ball',
    baseWeight: 1.15,
    cooldownTurns: 2,
    steps: [
      { name: 'wiggle_aim', pose: 'butt_wiggle', durationRange: [1.0, 1.8] },
      { name: 'sprint_pounce', pose: 'leap_pounce', durationRange: [1.2, 2.2] },
      { name: 'bat_roll', pose: 'side_bat', durationRange: [1.2, 2.0] },
    ],
  },
  {
    id: 'yarn_ledge_drop',
    category: 'play',
    prop: 'yarn_ball',
    baseWeight: 0.9,
    cooldownTurns: 3,
    steps: [
      { name: 'push_to_edge', pose: 'paw_push', durationRange: [1.2, 2.0] },
      { name: 'peer_down', pose: 'ledge_peek', durationRange: [1.0, 1.8] },
      { name: 'drop_follow', pose: 'tail_swish', durationRange: [1.0, 1.6] },
    ],
  },
  {
    id: 'plush_cuddle_kick',
    category: 'play',
    prop: 'plush_mouse',
    baseWeight: 1.05,
    cooldownTurns: 2,
    steps: [
      { name: 'hug_grab', pose: 'belly_hug', durationRange: [1.0, 1.6] },
      { name: 'bunny_kick', pose: 'hind_kick', durationRange: [1.4, 2.4] },
      { name: 'cheek_rub', pose: 'nuzzle_rub', durationRange: [1.0, 1.8] },
    ],
  },
  {
    id: 'feather_hunt',
    category: 'play',
    prop: 'feather_wand',
    baseWeight: 1.1,
    cooldownTurns: 2,
    steps: [
      { name: 'lock_gaze', pose: 'pupil_dilate', durationRange: [1.0, 1.6] },
      { name: 'high_jump', pose: 'midair_swat', durationRange: [1.0, 1.8] },
      { name: 'trophy_hold', pose: 'mouth_carry', durationRange: [1.2, 2.0] },
    ],
  },
  {
    id: 'wheel_sprint',
    category: 'play',
    prop: 'exercise_wheel',
    baseWeight: 0.95,
    cooldownTurns: 3,
    steps: [
      { name: 'hop_in', pose: 'wheel_ready', durationRange: [0.8, 1.4] },
      { name: 'full_gallop', pose: 'wheel_run', durationRange: [2.5, 4.5] },
      { name: 'coast_pant', pose: 'wheel_coast', durationRange: [1.2, 2.0] },
    ],
  },
  {
    id: 'box_fits_sits',
    category: 'rest',
    prop: 'cardboard_box',
    baseWeight: 1.0,
    cooldownTurns: 2,
    steps: [
      { name: 'squeeze_test', pose: 'box_enter', durationRange: [1.0, 1.8] },
      { name: 'tuck_paws', pose: 'loaf_tuck', durationRange: [1.5, 2.8] },
      { name: 'smug_blink', pose: 'slow_blink', durationRange: [1.2, 2.2] },
    ],
  },
  {
    id: 'catnip_bliss',
    category: 'special',
    prop: 'catnip_leaf',
    baseWeight: 0.75,
    cooldownTurns: 4,
    steps: [
      { name: 'deep_inhale', pose: 'sniff_high', durationRange: [1.2, 2.0] },
      { name: 'roll_wiggle', pose: 'back_roll', durationRange: [1.8, 3.0] },
      { name: 'zoomie_purr', pose: 'purr_trance', durationRange: [1.5, 2.5] },
    ],
  },
  {
    id: 'snack_time',
    category: 'needs',
    prop: 'food_bowl',
    baseWeight: 1.0,
    cooldownTurns: 2,
    steps: [
      { name: 'trots_to_bowl', pose: 'happy_trot', durationRange: [1.0, 1.8] },
      { name: 'crunch_chew', pose: 'eat_munch', durationRange: [2.0, 3.5] },
      { name: 'lip_lick', pose: 'lick_whiskers', durationRange: [0.8, 1.5] },
    ],
  },
  {
    id: 'water_break',
    category: 'needs',
    prop: 'water_bowl',
    baseWeight: 1.0,
    cooldownTurns: 2,
    steps: [
      { name: 'inspect_ripple', pose: 'paw_dip', durationRange: [0.8, 1.5] },
      { name: 'lap_water', pose: 'drink_lap', durationRange: [1.8, 3.0] },
      { name: 'shake_head', pose: 'head_shake', durationRange: [0.7, 1.2] },
    ],
  },
  {
    id: 'power_nap',
    category: 'rest',
    prop: 'sun_cushion',
    baseWeight: 1.05,
    cooldownTurns: 2,
    steps: [
      { name: 'circle_settle', pose: 'turn_circle', durationRange: [1.2, 2.0] },
      { name: 'curl_up', pose: 'curl_sleep', durationRange: [3.0, 5.0] },
      { name: 'dream_twitch', pose: 'sleep_twitch', durationRange: [1.5, 2.5] },
    ],
  },
  {
    id: 'groom_break',
    category: 'care',
    prop: null,
    baseWeight: 0.95,
    cooldownTurns: 2,
    steps: [
      { name: 'lick_paw', pose: 'paw_lick', durationRange: [1.0, 1.8] },
      { name: 'wipe_ear', pose: 'face_wash', durationRange: [1.4, 2.4] },
      { name: 'smooth_fur', pose: 'back_lick', durationRange: [1.2, 2.0] },
    ],
  },
  {
    id: 'fourth_wall_tap',
    category: 'meta',
    prop: 'glass_screen',
    baseWeight: 0.85,
    cooldownTurns: 3,
    steps: [
      { name: 'press_glass', pose: 'paw_on_glass', durationRange: [1.0, 1.8] },
      { name: 'scratch_glass', pose: 'glass_scratch', durationRange: [1.2, 2.0] },
      { name: 'stare_viewer', pose: 'direct_gaze', durationRange: [1.2, 2.2] },
    ],
  },
  {
    id: 'stare_into_void',
    category: 'ambient',
    prop: null,
    baseWeight: 0.8,
    cooldownTurns: 3,
    steps: [
      { name: 'freeze_gaze', pose: 'void_stare', durationRange: [1.8, 3.2] },
      { name: 'slow_sway', pose: 'subtle_sway', durationRange: [1.4, 2.4] },
      { name: 'blink_reset', pose: 'blink_snap', durationRange: [0.8, 1.4] },
    ],
  },
]);

const VIGOROUS_PLAY_ACTIVITIES = new Set([
  'wheel_sprint',
  'yarn_chase',
  'feather_hunt',
]);

const SLEEP_ACTIVITIES = new Set([
  'sleep',
  'power_nap',
]);

const MESSY_OR_HANDLED_ACTIVITIES = new Set([
  'snack_time',
  'water_break',
  'catnip_bliss',
  'picked_up',
  'put_down',
]);

function clamp01(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * 依活動與時間步長（dt）更新生理數值 drives（0..1）
 * @param {object} drives
 * @param {string} activity
 * @param {number} dt
 * @returns {object} 更新後的 drives 副本
 */
export function stepDrives(drives = {}, activity = 'idle', dt = 1) {
  const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const next = {
    energy: clamp01(drives.energy ?? DEFAULT_DRIVES.energy),
    hunger: clamp01(drives.hunger ?? DEFAULT_DRIVES.hunger),
    thirst: clamp01(drives.thirst ?? DEFAULT_DRIVES.thirst),
    playfulness: clamp01(drives.playfulness ?? DEFAULT_DRIVES.playfulness),
    groomNeed: clamp01(drives.groomNeed ?? DEFAULT_DRIVES.groomNeed),
  };

  if (safeDt === 0) {
    return next;
  }

  // 基礎自然代謝變化
  next.hunger += 0.012 * safeDt;
  next.thirst += 0.015 * safeDt;
  next.groomNeed += 0.008 * safeDt;

  if (VIGOROUS_PLAY_ACTIVITIES.has(activity)) {
    // 劇烈玩耍：消耗 energy，提升 thirst 與 hunger，降低 playfulness
    next.energy -= 0.08 * safeDt;
    next.thirst += 0.07 * safeDt;
    next.hunger += 0.05 * safeDt;
    next.playfulness -= 0.09 * safeDt;
    next.groomNeed += 0.02 * safeDt;
  } else if (SLEEP_ACTIVITIES.has(activity)) {
    // 睡眠 / 小睡：恢復 energy
    next.energy += 0.12 * safeDt;
    next.playfulness += 0.02 * safeDt;
  } else if (activity === 'snack_time') {
    // 吃點心：降低 hunger，微幅提升 groomNeed
    next.hunger -= 0.22 * safeDt;
    next.energy += 0.02 * safeDt;
  } else if (activity === 'water_break') {
    // 喝水：降低 thirst，微幅提升 groomNeed
    next.thirst -= 0.25 * safeDt;
  } else if (activity === 'groom_break') {
    // 理毛：降低 groomNeed
    next.groomNeed -= 0.25 * safeDt;
  } else {
    // 一般探索 / 待機
    next.energy -= 0.015 * safeDt;
    next.playfulness += 0.025 * safeDt;
  }

  // 吃喝、貓草、被抓起放下會微幅提升 groomNeed
  if (MESSY_OR_HANDLED_ACTIVITIES.has(activity)) {
    next.groomNeed += 0.04 * safeDt;
  }

  return {
    energy: clamp01(next.energy),
    hunger: clamp01(next.hunger),
    thirst: clamp01(next.thirst),
    playfulness: clamp01(next.playfulness),
    groomNeed: clamp01(next.groomNeed),
  };
}

/**
 * 依據 brainState 與 ctx（含生理數值 drives 與焦點狀態）選擇下一個連鎖劇本
 * @param {object} brainState
 * @param {object} ctx
 * @param {function} rng
 * @returns {{ chain: object, focusBiased: boolean }}
 */
export function selectNextChain(brainState = {}, ctx = {}, rng = Math.random) {
  const drives = {
    energy: clamp01(ctx.drives?.energy ?? brainState.drives?.energy ?? DEFAULT_DRIVES.energy),
    hunger: clamp01(ctx.drives?.hunger ?? brainState.drives?.hunger ?? DEFAULT_DRIVES.hunger),
    thirst: clamp01(ctx.drives?.thirst ?? brainState.drives?.thirst ?? DEFAULT_DRIVES.thirst),
    playfulness: clamp01(
      ctx.drives?.playfulness ?? brainState.drives?.playfulness ?? DEFAULT_DRIVES.playfulness
    ),
    groomNeed: clamp01(
      ctx.drives?.groomNeed ?? brainState.drives?.groomNeed ?? DEFAULT_DRIVES.groomNeed
    ),
  };

  const recentIds = Array.isArray(brainState.recentIds) ? brainState.recentIds : [];
  const hasFocusTarget = Boolean(ctx.hasFocusTarget);

  const weighted = CHAIN_DEFS.map((chain) => {
    let weight = chain.baseWeight;

    // 效用 AI（Utility AI）依據生理數值調整權重
    if (chain.id === 'power_nap') {
      const lowEnergyFactor = Math.max(0, 1 - drives.energy);
      weight *= 1 + lowEnergyFactor * 3.5;
    } else if (chain.id === 'snack_time') {
      weight *= 1 + drives.hunger * 3.5;
    } else if (chain.id === 'water_break') {
      weight *= 1 + drives.thirst * 3.5;
    } else if (chain.id === 'groom_break') {
      weight *= 1 + drives.groomNeed * 3.0;
    } else if (chain.category === 'play') {
      weight *= 0.5 + drives.playfulness * 1.4;
      if (drives.energy < 0.25) {
        weight *= 0.35;
      }
    }

    // 冷卻與防重複機制
    const recentIndex = recentIds.lastIndexOf(chain.id);
    const turnsSinceUsed = recentIndex === -1 ? Infinity : recentIds.length - 1 - recentIndex;

    if (hasFocusTarget) {
      if (chain.id === 'event_nudger') {
        // 即使 recentIds 剛播過也維持高機率
        weight *= 14;
        if (turnsSinceUsed < chain.cooldownTurns) {
          weight *= 0.85;
        }
      } else if (
        chain.id === 'power_nap' ||
        chain.id === 'stare_into_void' ||
        chain.id === 'fourth_wall_tap'
      ) {
        // 壓低心不在焉/睡覺/打破第四面牆的劇本
        weight *= 0.1;
      } else if (turnsSinceUsed < chain.cooldownTurns) {
        weight *= 0.45;
      }
    } else {
      // 無焦點目標時維持防重複冷卻與多樣化自由探索
      if (turnsSinceUsed === 0) {
        weight *= 0.08;
      } else if (turnsSinceUsed < chain.cooldownTurns) {
        weight *= 0.25;
      }

      if (chain.category === 'explore' || chain.category === 'play' || chain.category === 'ambient') {
        weight *= 1.25;
      }
    }

    return { chain, weight: Math.max(0.001, weight) };
  });

  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  const rawRand = typeof rng === 'function' ? rng() : Math.random();
  const sample = clamp01(rawRand) * totalWeight;

  let cumulative = 0;
  let chosen = weighted[weighted.length - 1].chain;
  for (const item of weighted) {
    cumulative += item.weight;
    if (sample <= cumulative) {
      chosen = item.chain;
      break;
    }
  }

  return {
    chain: chosen,
    focusBiased: hasFocusTarget,
  };
}

/**
 * 建立純邏輯寵物大腦實例（零 DOM 依賴）
 * @param {object} initialDrives
 */
export function createPetBrain(initialDrives = {}) {
  let state = {
    drives: {
      energy: clamp01(initialDrives.energy ?? DEFAULT_DRIVES.energy),
      hunger: clamp01(initialDrives.hunger ?? DEFAULT_DRIVES.hunger),
      thirst: clamp01(initialDrives.thirst ?? DEFAULT_DRIVES.thirst),
      playfulness: clamp01(initialDrives.playfulness ?? DEFAULT_DRIVES.playfulness),
      groomNeed: clamp01(initialDrives.groomNeed ?? DEFAULT_DRIVES.groomNeed),
    },
    recentIds: [],
    currentChain: null,
    stepIndex: 0,
    turnCount: 0,
  };

  function getState() {
    return {
      drives: { ...state.drives },
      recentIds: [...state.recentIds],
      currentChain: state.currentChain,
      stepIndex: state.stepIndex,
      turnCount: state.turnCount,
    };
  }

  function tick(dt = 1, activity = 'idle') {
    state.drives = stepDrives(state.drives, activity, dt);
    return getState();
  }

  function decideNextChain(ctx = {}, rng = Math.random) {
    const decision = selectNextChain(getState(), { ...ctx, drives: state.drives }, rng);
    state.currentChain = decision.chain;
    state.stepIndex = 0;
    state.turnCount += 1;
    state.recentIds = [...state.recentIds.slice(-15), decision.chain.id];
    return {
      ...decision,
      state: getState(),
    };
  }

  function advanceStep() {
    if (!state.currentChain) return null;
    const nextIdx = state.stepIndex + 1;
    if (nextIdx >= state.currentChain.steps.length) {
      state.currentChain = null;
      state.stepIndex = 0;
      return null;
    }
    state.stepIndex = nextIdx;
    return state.currentChain.steps[state.stepIndex];
  }

  return {
    getState,
    tick,
    decideNextChain,
    advanceStep,
  };
}
