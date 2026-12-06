// dice.js — seeded randomness for the whole expedition.
// One job: the same seed always builds the same region, so a screenshot
// taken twice is the same frame and a run can be replayed exactly.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function roll() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeDice(seed) {
  const roll = mulberry32(seed);
  return {
    roll,
    span(min, max) {
      return min + roll() * (max - min);
    },
    whole(min, max) {
      return Math.floor(min + roll() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(roll() * list.length)];
    },
    maybe(p) {
      return roll() < p;
    },
  };
}
