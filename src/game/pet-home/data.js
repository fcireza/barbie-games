// Casa de Patitas data (S3-S7). Pure constants, no logic. The owner fixed these numbers: do not tune them here silently.
// DECISION (owner, rev 2): the first numbers (awake decay 10/12.5/6.25/4.17/8.33; amounts 40/35/25/60; play costs sleep 8, food 4)
// left a diligent player a sad pet at the 15:00 visit and cost 17.5 actions a day; sleep decay 6.25 made every evening visit sad
// although the pet sleeps alone at night. Now: decay food 8, play 9, sleep 4.4, clean 3, love 6 per awake hour; amounts feed 50,
// play 45 (costs sleep 6, food 3), pet 35, wash 70. Everything else is unchanged.
//
// Exports
//   NEEDS                 ['food','play','sleep','clean','love']   (fixed order; ties in `warnings` follow it)
//   MAX 100, FLOOR 10, WARN_AT 30, REFUSE_ABOVE 85
//   DECAY_PER_HOUR        awake points lost per real hour { food 8, play 9, sleep 4.4, clean 3, love 6 }
//   ASLEEP_DECAY_FACTOR   0.25: while asleep food, play, clean and love decay at this fraction of the awake rate
//   SLEEP_REFILL_PER_HOUR 12.5: sleep refills this much per hour while asleep (8 h to full)
//   CATCHUP_CAP_MS        24 h: at most this much time is simulated per return
//   SEGMENT_MS            15 min: the longest simulation step
//   NIGHT_START 22, NIGHT_END 7   local hours: asleep by schedule from 22:00 to 07:00
//   ACTIONS               { feed, play, pet, wash }: { need, amount, cooldownMs, costs? }
//   WAKE_COST_LOVE 10, CARE_DAY_ACTIONS 4
//   STAGES                [{ id, below }] in order; the last has below Infinity
//   MOOD_SAD_AT 30, MOOD_HAPPY_AT 60
//   DEFAULT_NAMES         { barbie, lula, milo, michi, chapo }: the pet name when none is given
//   ARRIVAL_NEEDS         the needs of a pet that was just adopted: under REFUSE_ABOVE, so every care works in the first session, and
//                         above WARN_AT, so she is not suffering. Sleep stays full.
//   NAME_MAX 16, CARE_DAYS_KEEP 400, HEARTS_MAX 99999
export const NEEDS = ['food', 'play', 'sleep', 'clean', 'love'];
export const MAX = 100;
export const FLOOR = 10;
export const WARN_AT = 30;
export const REFUSE_ABOVE = 85;

export const DECAY_PER_HOUR = { food: 8, play: 9, sleep: 4.4, clean: 3, love: 6 };
export const ASLEEP_DECAY_FACTOR = 0.25;
export const SLEEP_REFILL_PER_HOUR = 12.5;
export const CATCHUP_CAP_MS = 24 * 3600 * 1000;
export const SEGMENT_MS = 15 * 60 * 1000;
export const NIGHT_START = 22;
export const NIGHT_END = 7;

export const ACTIONS = {
  feed: { need: 'food', amount: 50, cooldownMs: 20000 },
  play: { need: 'play', amount: 45, cooldownMs: 15000, costs: { sleep: 6, food: 3 } },
  pet: { need: 'love', amount: 35, cooldownMs: 5000 },
  wash: { need: 'clean', amount: 70, cooldownMs: 30000 },
};

export const WAKE_COST_LOVE = 10;
export const CARE_DAY_ACTIONS = 4;
export const STAGES = [
  { id: 'cachorra', below: 3 },
  { id: 'joven', below: 10 },
  { id: 'adulta', below: Infinity },
];
export const MOOD_SAD_AT = 30;
export const MOOD_HAPPY_AT = 60;

export const ARRIVAL_NEEDS = { food: 45, play: 50, sleep: 100, clean: 60, love: 60 };

export const DEFAULT_NAMES = { barbie: 'Barbie', lula: 'Lula', milo: 'Milo', michi: 'Michi', chapo: 'Chapó' };
export const NAME_MAX = 16;
export const CARE_DAYS_KEEP = 400;
export const HEARTS_MAX = 99999;
