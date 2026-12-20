// A routine's icon, as the Coach reads and writes it (#311).
//
// A routine's `emoji` holds an icon key now ('figureStrength'), a legacy emoji only on old state —
// and the model copies whichever it sees in the plan. It is stored in the routine and sent back
// to the model with the plan on every later job, so it is not free text: an icon key a routine
// can hold, or a legacy emoji made of pictographs and their joiners only — no letter, digit or
// tag character in any script, so no words fit through. Anything else becomes the default icon.
//
// The keys are the app's (frontend/src/lib/glyphs.js); coach-parity.test.js holds the two lists
// together, so a round trip through a plan never resets an icon the app shows.

// What the picker offers today (fork, 20.12.2026: MingCute's icons, frontend/src/lib/mingcute.js).
export const ROUTINE_GLYPHS = [
  'mcWeightlifting', 'mcBarbell', 'mcSquats', 'mcAbs', 'mcBody', 'mcFist', 'mcFlexibility', 'mcFoot',
  'mcRun', 'mcRun2', 'mcTreadmill', 'mcRowing', 'mcBike', 'mcEbike', 'mcSwimming', 'mcPool', 'mcJump', 'mcWalk', 'mcShoe',
  'mcBasketball', 'mcFootball', 'mcSoccer', 'mcAmFootball', 'mcVolleyball', 'mcBaseball', 'mcPingpong', 'mcBadminton', 'mcSkateboard', 'mcSnowboard', 'mcSurf',
  'mcWarmUp', 'mcWarmUp2', 'mcWarmUp3', 'mcCooldown', 'mcYoga', 'mcLotus', 'mcSleep', 'mcBed', 'mcHeartbeat', 'mcHeartbeat2', 'mcLungs', 'mcBrain', 'mcDrop', 'mcDroplets', 'mcTeacup', 'mcSun', 'mcLeaf', 'mcWave', 'mcBandage',
  'mcApple', 'mcEgg', 'mcFriedEgg', 'mcBowl', 'mcGreens', 'mcFish', 'mcCup', 'mcCupcake', 'mcIceCream',
  'mcFire', 'mcFlame', 'mcLightning', 'mcPower', 'mcBattery', 'mcStopwatch', 'mcTrophy', 'mcMedal', 'mcAward', 'mcTarget', 'mcFlag', 'mcMountain', 'mcRocket', 'mcStar', 'mcSparkles', 'mcDiamond', 'mcThumbUp', 'mcFirework',
  'mcSkull', 'mcGhost', 'mcCat', 'mcDog', 'mcPaw', 'mcBird', 'mcDragonfly', 'mcPlanet', 'mcSword', 'mcShield'
];
// What a routine may still hold: the keys of the pickers before, and the icons old emoji map onto.
export const LEGACY_ROUTINE_GLYPHS = [
  'figureStrength', 'arm', 'abs', 'legs', 'pullup',
  'dumbbell', 'barbell', 'kettlebell', 'plate', 'machine',
  'figureRun', 'bike', 'swim', 'boxing', 'timer',
  'stretch', 'moon', 'heart', 'flame', 'bolt',
  'trophy', 'medal', 'crown', 'flag', 'star', 'target', 'shield'
];
// The first picker's key, kept as the default: the app shows it as MingCute's weightlifter
export const DEFAULT_GLYPH = 'figureStrength';

const KNOWN = new Set([...ROUTINE_GLYPHS, ...LEGACY_ROUTINE_GLYPHS]);
// Pictographs with their joiners, variation selectors and skin tones — or a single flag, which is
// the one emoji spelled with letters (two regional indicators). A run of them is not a flag but
// a word, so no more than the one pair, and nothing else beside it.
const PICTOGRAPHS = /^(?:\p{Extended_Pictographic}|[‍️\u{1F3FB}-\u{1F3FF}])+$/u;
const FLAG = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;

export const glyphStr = v => {
  if (typeof v !== 'string' || !v) return DEFAULT_GLYPH;
  if (KNOWN.has(v)) return v;
  return v.length <= 16 && (PICTOGRAPHS.test(v) || FLAG.test(v)) ? v : DEFAULT_GLYPH;
};
