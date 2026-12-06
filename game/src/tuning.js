// tuning.js — every fixed number, name and price in Slingshot Survey v3.
// One job: the whole economy and fiction in one place, so a balance change
// is a one-line edit here and nowhere else.

export const GAME_TITLE = 'SLINGSHOT SURVEY';
export const ONE_LAW = 'ONE LAW: GRAVITY IS FREE. FUEL IS NOT.';
export const GAME_SUBTITLE =
  'pick a priced route, sling past a planet to charge the scanner, bank the cache before the bonus runs out';
export const GAME_NUMBERS =
  '20 star systems · 16 ships · 16 pilots · 128 named sectors · a 20-leg expedition · 120 medals';

export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const WORLD_W = 4600;
export const WORLD_H = 3000;

export const THRUST = 150;
export const TURN_RATE = 3.4;
export const DRAG = 0.1;
export const TOP_SPEED = 420;
export const FUEL_CAP = 100;
export const BURN_RATE = 5.5;
export const HULL_CAP = 100;
export const HOLD_CAP = 300;
export const CHARGE_CAP = 100;
export const SCAN_PRICE = 25;
export const SCAN_REACH = 460;
export const SLING_MIN_SPEED = 110;
export const SLING_CHARGE = 26;
export const LEGS = 20;
export const MEDAL_KINDS = ['Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer'];
export const MEDAL_TOTAL = LEGS * MEDAL_KINDS.length; // 120

// The economy: fuel and hull are bought with credits, never free.
export const REFUEL_PRICE = 2; // credits per 1% fuel at the station
export const REPAIR_PRICE = 5; // credits per 1% hull at the station
export const BONUS_PER_SECOND = 15; // swift bonus credits per second under par
export const SALVAGE_CREDITS = 350;
export const SALVAGE_HULL_COST = 12;
export const BEACON_CREDITS = 150;
export const CACHE_TONNES = 120;
export const CACHE_VALUE = 40; // credits per tonne of survey cache

// Two priced routes. The choice is binding for the leg.
export const ROUTES = {
  burn: {
    key: 'burn',
    label: 'DIRECT BURN',
    blurb: 'Straight there. Fast, thirsty, no free charge.',
    fuelCost: 45,
    parFactor: 0.6,
    chargeFactor: 1,
  },
  chain: {
    key: 'chain',
    label: 'GRAVITY CHAIN',
    blurb: 'Sling planet to planet. Slow, nearly free, charge ×2.',
    fuelCost: 5,
    parFactor: 1.6,
    chargeFactor: 2,
  },
};
export const LEG_PAR_SECONDS = 150;

export const SHIPS = [
  'Kestrel', 'Longbow', 'Firefly', 'Meridian', 'Cormorant', 'Dartwing', 'Starling',
  'Wayfarer', 'Tempest', 'Lantern', 'Heron', 'Sable', 'Comet', 'Vesper', 'Osprey', 'Aurora',
];

export const PILOTS = [
  'Ila Voss', 'Rin Calder', 'Mara Okonkwo', 'Tomas Ashe', 'Yuki Tanaka', 'Dara Quinn',
  'Felix Brandt', 'Noor Haddad', 'Petra Lind', 'Sol Reyes', 'Ada Kowal', 'Jae Park',
  'Lena Frost', 'Omar Diallo', 'Sana Ito', 'Kip Marlowe',
];

export const SYSTEM_NAMES = [
  'Vireo', 'Kestrel Reach', 'Thalassa Deep', 'Emberfall', 'Glassmere', 'Halcyon Drift',
  'Nadir Gate', 'Pale Meridian', 'Sable Coast', 'Tarnmoor', 'Vesper Fields', 'Zephyr Shoals',
  'Cinderwake', 'Lumen Hollow', 'Orison', 'Rookery', 'Saltwind', 'Tidecaller', 'Umbral Vale', 'Wrenwood',
];

export const PLANET_FIRST = [
  'Ember', 'Glass', 'Iron', 'Pale', 'Crimson', 'Silent', 'Hollow', 'Bright', 'Ashen',
  'Golden', 'Frozen', 'Storm', 'Velvet', 'Copper', 'Mist', 'Obsidian',
];
export const PLANET_SECOND = [
  'fall', 'mere', 'reach', 'hold', 'spire', 'garden', 'veil', 'coast', 'deep',
  'field', 'gate', 'haven', 'shore', 'watch', 'forge', 'light',
];

export const SECTOR_ADJ = [
  'Woven', 'Silent', 'Burning', 'Hollow', 'Velvet', 'Copper', 'Frozen', 'Singing',
  'Broken', 'Golden', 'Drifting', 'Patient', 'Hungry', 'Bright', 'Ancient', 'Restless',
];
export const SECTOR_NOUN = [
  'Veil', 'Shoals', 'Garden', 'Choir', 'Reef', 'Stair', 'Harbor', 'Maze',
  'Lantern', 'Field', 'Gate', 'Mirror', 'Road', 'Hollow', 'Crown', 'Tide',
];

export const ORES = [
  { name: 'Helium-3', color: '#7fe7ff', value: 12, rare: false },
  { name: 'Titanium ore', color: '#c8ccd4', value: 10, rare: false },
  { name: 'Xenocrystals', color: '#b78cff', value: 26, rare: true },
  { name: 'Water ice', color: '#9fd8ff', value: 8, rare: false },
  { name: 'Platinum dust', color: '#ffe9a8', value: 22, rare: true },
  { name: 'Silicate glass', color: '#a8f0c8', value: 9, rare: false },
  { name: 'Dark matter trace', color: '#ff9de2', value: 30, rare: true },
  { name: 'Iron bloom', color: '#ffb08a', value: 7, rare: false },
];

export const WRECK_TALES = [
  'a derelict probe, still warm',
  'a freighter that never sent its mayday',
  'a survey skiff with its log intact',
  'a seed vault, frozen mid-bloom',
];

export const FIND_TALES = [
  'crystal caves humming in the dark',
  'fossil reefs under a methane sea',
  'a signal repeating prime numbers',
  'ruins older than any chart',
  'a comet with a metal heart',
  'a garden growing in vacuum',
  'a beacon no one remembers launching',
  'an ocean that rings like a bell',
];

export const CONTROLS_HINT =
  'W/↑ thrust · A/D turn · S brake · SPACE scan · 1/2 choose route · CLICK set course · B bank · F service · P pause · R restart';
