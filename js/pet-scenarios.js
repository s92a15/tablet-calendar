// FILE: js/pet-scenarios.js

export const SPRITE_KEYS = Object.freeze([
  'walk_0',
  'walk_1',
  'walk_2',
  'walk_3',
  'idle_sit',
  'jump_up',
  'fall_down',
  'pounce_bat',
  'doze_nod',
  'sleep_curl',
  'eat_bow',
  'drink_lap',
  'catnip_roll_1',
  'catnip_roll_2',
  'groom_lick',
  'fourth_wall',
]);

export const PROP_KEYS = Object.freeze([
  'yarn_ball',
  'plush_fish',
  'feather_wand',
  'cat_wheel',
  'cardboard_box',
  'catnip_pot',
  'food_bowl',
  'water_bowl',
]);

const WALK_CYCLE = ['walk_0', 'walk_1', 'walk_2', 'walk_3'];

export const SCENARIO_DEFS = Object.freeze([
  {
    id: 'roam_explore',
    label: 'Roam & Explore',
    category: 'explore',
    prop: null,
    baseWeight: 1.2,
    cooldownTurns: 3,
    durationRange: [6, 12],
    targetHint: 'any_ledge',
    sprites: [...WALK_CYCLE, 'jump_up', 'fall_down', 'idle_sit'],
    phases: [
      { name: 'patrol', action: 'walk_to_ledge', sprites: WALK_CYCLE, durationRange: [2.5, 5] },
      { name: 'hop', action: 'jump_to_target', sprites: ['jump_up', 'fall_down'], durationRange: [0.6, 1.4] },
      { name: 'survey', action: 'sit_look_around', sprites: ['idle_sit'], durationRange: [2, 4] },
    ],
  },
  {
    id: 'clock_watcher',
    label: 'Clock Watcher',
    category: 'context',
    prop: null,
    baseWeight: 0.9,
    cooldownTurns: 4,
    durationRange: [6, 11],
    targetHint: 'clock_card',
    sprites: [...WALK_CYCLE, 'jump_up', 'fall_down', 'idle_sit', 'pounce_bat'],
    phases: [
      { name: 'climb_to_clock', action: 'path_to_target', sprites: [...WALK_CYCLE, 'jump_up', 'fall_down'], durationRange: [1.8, 3.5] },
      { name: 'watch_ticks', action: 'track_clock_digits', sprites: ['idle_sit'], durationRange: [2.5, 4.5] },
      { name: 'swat_second', action: 'playful_bat', sprites: ['pounce_bat', 'idle_sit'], durationRange: [1.2, 2.5] },
    ],
  },
  {
    id: 'event_nudger',
    label: 'Event Nudger',
    category: 'context',
    prop: null,
    baseWeight: 0.75,
    cooldownTurns: 4,
    durationRange: [5, 9],
    targetHint: 'urgent_event',
    sprites: [...WALK_CYCLE, 'jump_up', 'fall_down', 'pounce_bat', 'fourth_wall'],
    phases: [
      { name: 'hurry_over', action: 'path_to_event', sprites: [...WALK_CYCLE, 'jump_up', 'fall_down'], durationRange: [1.5, 3] },
      { name: 'paw_event', action: 'tap_event_row', sprites: ['pounce_bat'], durationRange: [1.5, 3] },
      { name: 'alert_glance', action: 'look_at_user', sprites: ['fourth_wall'], durationRange: [1.5, 2.8] },
    ],
  },
  {
    id: 'yarn_chase',
    label: 'Yarn Ball Chase',
    category: 'toy',
    prop: 'yarn_ball',
    baseWeight: 1.15,
    cooldownTurns: 5,
    durationRange: [8, 14],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'pounce_bat', 'jump_up', 'fall_down'],
    phases: [
      { name: 'spawn_yarn', action: 'drop_prop', propState: 'rolling', sprites: WALK_CYCLE, durationRange: [1, 2] },
      { name: 'bat_and_sprint', action: 'chase_prop', propState: 'bouncing', sprites: [...WALK_CYCLE, 'pounce_bat'], durationRange: [5, 9] },
      { name: 'victory_pounce', action: 'pounce_prop', propState: 'stopped', sprites: ['jump_up', 'fall_down', 'pounce_bat'], durationRange: [1.5, 2.5] },
    ],
  },
  {
    id: 'yarn_ledge_drop',
    label: 'Ledge Yarn Drop',
    category: 'toy',
    prop: 'yarn_ball',
    baseWeight: 0.95,
    cooldownTurns: 5,
    durationRange: [7, 13],
    targetHint: 'high_ledge',
    sprites: [...WALK_CYCLE, 'jump_up', 'fall_down', 'pounce_bat', 'idle_sit'],
    phases: [
      { name: 'ascend_ledge', action: 'path_to_high_ledge', sprites: [...WALK_CYCLE, 'jump_up', 'fall_down'], durationRange: [2, 4] },
      { name: 'nudge_off_edge', action: 'push_prop_off', propState: 'falling', sprites: ['pounce_bat'], durationRange: [1.5, 2.5] },
      { name: 'watch_bounce', action: 'peer_down', propState: 'bouncing', sprites: ['idle_sit'], durationRange: [2.5, 4.5] },
    ],
  },
  {
    id: 'plush_cuddle_kick',
    label: 'Plush Fish Bunny-Kick',
    category: 'toy',
    prop: 'plush_fish',
    baseWeight: 1.05,
    cooldownTurns: 5,
    durationRange: [7, 12],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'pounce_bat', 'catnip_roll_1', 'catnip_roll_2', 'idle_sit'],
    phases: [
      { name: 'stalk_fish', action: 'approach_prop', propState: 'idle', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'grab_and_kick', action: 'bunny_kick_prop', propState: 'wiggling', sprites: ['pounce_bat', 'catnip_roll_1', 'catnip_roll_2'], durationRange: [3.5, 6] },
      { name: 'snuggle_pause', action: 'rest_by_prop', propState: 'idle', sprites: ['idle_sit'], durationRange: [1.5, 3] },
    ],
  },
  {
    id: 'feather_hunt',
    label: 'Feather Wand Hunt',
    category: 'toy',
    prop: 'feather_wand',
    baseWeight: 1.1,
    cooldownTurns: 5,
    durationRange: [7, 13],
    targetHint: 'floor',
    sprites: ['idle_sit', 'pounce_bat', 'jump_up', 'fall_down', ...WALK_CYCLE],
    phases: [
      { name: 'crouch_lock', action: 'track_wand', propState: 'swaying', sprites: ['idle_sit'], durationRange: [1.5, 2.5] },
      { name: 'aerial_leap', action: 'jump_swat_prop', propState: 'fluttering', sprites: ['jump_up', 'pounce_bat', 'fall_down'], durationRange: [3.5, 7] },
      { name: 'trotting_reset', action: 'circle_prop', propState: 'swaying', sprites: WALK_CYCLE, durationRange: [1.5, 3] },
    ],
  },
  {
    id: 'wheel_sprint',
    label: 'Cat Wheel Zoomies',
    category: 'toy',
    prop: 'cat_wheel',
    baseWeight: 1.0,
    cooldownTurns: 5,
    durationRange: [7, 12],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'idle_sit'],
    phases: [
      { name: 'hop_in_wheel', action: 'enter_prop', propState: 'idle', sprites: WALK_CYCLE, durationRange: [1.2, 2] },
      { name: 'full_zoomies', action: 'sprint_in_place', propState: 'spinning', sprites: WALK_CYCLE, durationRange: [4, 7.5] },
      { name: 'catch_breath', action: 'exit_prop', propState: 'coasting', sprites: ['idle_sit'], durationRange: [1.5, 2.5] },
    ],
  },
  {
    id: 'box_fits_sits',
    label: 'If I Fits, I Sits',
    category: 'toy',
    prop: 'cardboard_box',
    baseWeight: 1.1,
    cooldownTurns: 5,
    durationRange: [8, 15],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'jump_up', 'fall_down', 'idle_sit', 'doze_nod'],
    phases: [
      { name: 'inspect_box', action: 'approach_prop', propState: 'open', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'leap_inside', action: 'hop_into_prop', propState: 'occupied', sprites: ['jump_up', 'fall_down'], durationRange: [0.8, 1.4] },
      { name: 'cozy_loaf', action: 'sit_in_box', propState: 'occupied', sprites: ['idle_sit', 'doze_nod'], durationRange: [5, 10] },
    ],
  },
  {
    id: 'catnip_bliss',
    label: 'Catnip Pot Bliss',
    category: 'toy',
    prop: 'catnip_pot',
    baseWeight: 0.95,
    cooldownTurns: 6,
    durationRange: [8, 14],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'catnip_roll_1', 'catnip_roll_2', 'doze_nod'],
    phases: [
      { name: 'sniff_leaves', action: 'approach_prop', propState: 'swaying', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'bliss_roll', action: 'roll_loop', propState: 'sparkling', sprites: ['catnip_roll_1', 'catnip_roll_2'], durationRange: [4.5, 8] },
      { name: 'mellow_out', action: 'drowsy_sit', propState: 'idle', sprites: ['doze_nod'], durationRange: [2, 3.5] },
    ],
  },
  {
    id: 'snack_time',
    label: 'Kibble Snack Time',
    category: 'care',
    prop: 'food_bowl',
    baseWeight: 1.0,
    cooldownTurns: 5,
    durationRange: [7, 12],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'eat_bow', 'groom_lick', 'idle_sit'],
    phases: [
      { name: 'trot_to_bowl', action: 'approach_prop', propState: 'full', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'munch_kibble', action: 'eat_loop', propState: 'eating', sprites: ['eat_bow'], durationRange: [3.5, 6.5] },
      { name: 'lick_whiskers', action: 'post_meal_groom', propState: 'low', sprites: ['groom_lick', 'idle_sit'], durationRange: [1.5, 3] },
    ],
  },
  {
    id: 'water_break',
    label: 'Hydration Lap Break',
    category: 'care',
    prop: 'water_bowl',
    baseWeight: 0.95,
    cooldownTurns: 5,
    durationRange: [6, 11],
    targetHint: 'floor',
    sprites: [...WALK_CYCLE, 'drink_lap', 'groom_lick', 'idle_sit'],
    phases: [
      { name: 'walk_to_water', action: 'approach_prop', propState: 'calm', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'lap_water', action: 'drink_loop', propState: 'rippling', sprites: ['drink_lap'], durationRange: [3, 5.5] },
      { name: 'tidy_chin', action: 'quick_groom', propState: 'calm', sprites: ['groom_lick', 'idle_sit'], durationRange: [1.5, 2.5] },
    ],
  },
  {
    id: 'power_nap',
    label: 'Curled Power Nap',
    category: 'rest',
    prop: null,
    baseWeight: 1.0,
    cooldownTurns: 4,
    durationRange: [10, 18],
    targetHint: 'any_ledge',
    sprites: ['idle_sit', 'doze_nod', 'sleep_curl'],
    phases: [
      { name: 'settle_down', action: 'sit_calmly', sprites: ['idle_sit'], durationRange: [1.5, 2.5] },
      { name: 'nod_off', action: 'head_bob', sprites: ['doze_nod'], durationRange: [2.5, 4] },
      { name: 'deep_curl', action: 'sleep_loop', sprites: ['sleep_curl'], durationRange: [6, 11] },
    ],
  },
  {
    id: 'groom_break',
    label: 'Paw Grooming Session',
    category: 'care',
    prop: null,
    baseWeight: 1.0,
    cooldownTurns: 4,
    durationRange: [6, 10],
    targetHint: 'current',
    sprites: ['idle_sit', 'groom_lick'],
    phases: [
      { name: 'sit_neat', action: 'sit_calmly', sprites: ['idle_sit'], durationRange: [1, 2] },
      { name: 'groom_paws', action: 'groom_loop', sprites: ['groom_lick'], durationRange: [4, 7] },
      { name: 'fluff_finish', action: 'sit_calmly', sprites: ['idle_sit'], durationRange: [1, 1.5] },
    ],
  },
  {
    id: 'fourth_wall_tap',
    label: 'Fourth-Wall Glass Tap',
    category: 'quirk',
    prop: null,
    baseWeight: 0.85,
    cooldownTurns: 5,
    durationRange: [5, 9],
    targetHint: 'screen_edge',
    sprites: [...WALK_CYCLE, 'fourth_wall', 'pounce_bat', 'idle_sit'],
    phases: [
      { name: 'saunter_front', action: 'walk_center', sprites: WALK_CYCLE, durationRange: [1.5, 2.5] },
      { name: 'tap_glass', action: 'paw_screen', sprites: ['fourth_wall', 'pounce_bat'], durationRange: [2.5, 4.5] },
      { name: 'head_tilt', action: 'sit_stare', sprites: ['idle_sit'], durationRange: [1, 2] },
    ],
  },
  {
    id: 'stare_into_void',
    label: 'Stare Into The Void',
    category: 'quirk',
    prop: null,
    baseWeight: 0.85,
    cooldownTurns: 5,
    durationRange: [6, 11],
    targetHint: 'current',
    sprites: ['idle_sit', 'doze_nod', 'fourth_wall'],
    phases: [
      { name: 'freeze_stare', action: 'unblinking_gaze', sprites: ['idle_sit'], durationRange: [3, 6] },
      { name: 'slow_blink', action: 'heavy_blink', sprites: ['doze_nod'], durationRange: [1.5, 2.5] },
      { name: 'sudden_eye_contact', action: 'look_at_user', sprites: ['fourth_wall'], durationRange: [1.5, 2.5] },
    ],
  },
]);

/**
 * Compute selection weights for all scenarios using anti-repetition cooldowns and context boosts.
 *
 * @param {Record<string, any>} [ctx={}]
 * @param {string[]} [recentIds=[]] - Ordered oldest-to-newest list of recently played scenario IDs.
 * @returns {Array<{ def: (typeof SCENARIO_DEFS)[number], weight: number }>}
 */
export function computeScenarioWeights(ctx = {}, recentIds = []) {
  const safeCtx = ctx && typeof ctx === 'object' ? ctx : {};
  const history = Array.isArray(recentIds) ? recentIds : [];

  const lastPlayedId = history.length > 0 ? history[history.length - 1] : null;
  const lastPlayedDef = lastPlayedId ? SCENARIO_DEFS.find((d) => d.id === lastPlayedId) : null;

  return SCENARIO_DEFS.map((def) => {
    let weight = def.baseWeight;
    const hasFocus = Boolean(safeCtx.hasFocusTarget || safeCtx.hasUrgentEvent);

    // Context boosts.
    if (hasFocus) {
      if (def.id === 'event_nudger') {
        weight *= 9.5;
      } else if (def.id === 'power_nap') {
        weight *= 0.15;
      } else if (def.id === 'stare_into_void') {
        weight *= 0.25;
      } else if (def.id === 'fourth_wall_tap' || def.id === 'wheel_sprint') {
        weight *= 0.45;
      }
    }
    if (safeCtx.isRestTime) {
      if (def.id === 'power_nap') {
        weight *= 5.5;
      } else if (def.id === 'groom_break' || def.id === 'box_fits_sits') {
        weight *= 1.35;
      } else if (def.id === 'wheel_sprint') {
        weight *= 0.5;
      }
    }
    if (safeCtx.activePage === 1 && def.id === 'clock_watcher') {
      weight *= 4.5;
    }
    if (safeCtx.hasLedges === false && def.id === 'yarn_ledge_drop') {
      weight *= 0.15;
    }

    // Anti-repetition cooldown decay based on recency and frequency in recentIds.
    const lastIdx = history.lastIndexOf(def.id);
    if (lastIdx !== -1) {
      const distanceFromLatest = history.length - 1 - lastIdx;
      const isFocusedNudger = hasFocus && def.id === 'event_nudger';
      const decayTable = isFocusedNudger
        ? [0.35, 0.55, 0.75, 0.9, 1.0]
        : [0.02, 0.08, 0.18, 0.35, 0.55];
      if (distanceFromLatest < decayTable.length) {
        weight *= decayTable[distanceFromLatest];
      } else if (!isFocusedNudger && distanceFromLatest < def.cooldownTurns) {
        weight *= 0.65;
      }

      if (!isFocusedNudger) {
        let occurrences = 0;
        for (const id of history) {
          if (id === def.id) occurrences += 1;
        }
        if (occurrences > 1) {
          weight *= Math.pow(0.4, occurrences - 1);
        }
      }
    }

    // Encourage toy/prop variety when the immediately previous scenario used the same prop.
    if (def.prop && lastPlayedDef && lastPlayedDef.prop === def.prop && def.id !== lastPlayedDef.id) {
      weight *= 0.35;
    }

    return { def, weight: Math.max(0.0001, weight) };
  });
}

/**
 * Pick the next autonomous scenario using weighted sampling with anti-repetition and context boosts.
 *
 * @param {Record<string, any>} [ctx={}]
 * @param {string[]} [recentIds=[]]
 * @param {() => number} [rng=Math.random]
 * @returns {(typeof SCENARIO_DEFS)[number]}
 */
export function pickNextScenario(ctx = {}, recentIds = [], rng = Math.random) {
  const weighted = computeScenarioWeights(ctx, recentIds);
  let totalWeight = 0;
  for (const entry of weighted) {
    totalWeight += entry.weight;
  }

  const sample = (typeof rng === 'function' ? rng() : Math.random()) * totalWeight;
  let cumulative = 0;
  for (const entry of weighted) {
    cumulative += entry.weight;
    if (sample <= cumulative) {
      return entry.def;
    }
  }

  return weighted[weighted.length - 1].def;
}
