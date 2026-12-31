// Exercise library + weekly plan builder. Deterministic: same equipment and settings give the same plan,
// with variety week to week.
export const EQUIPMENT = [
  ['bodyweight', 'Bodyweight', 'bodyweight|nothing|no equipment'],
  ['dumbbells', 'Dumbbells', 'dumbbell|dumbbells|db|dbs'],
  ['barbell', 'Barbell & plates', 'barbell|barbells|plates|squat rack|power rack|rack'],
  ['bench', 'Bench', 'bench|benches'],
  ['pullup', 'Pull-up bar', 'pull up bar|pullup bar|pull-up bar|chin up bar|pull up|pullup'],
  ['kettlebell', 'Kettlebell', 'kettlebell|kettlebells|kb'],
  ['bands', 'Resistance bands', 'band|bands|resistance band|resistance bands'],
  ['cable', 'Cable machine', 'cable|cables|cable machine|lat pulldown'],
  ['machines', 'Gym machines', 'machine|machines|leg press|gym'],
  ['treadmill', 'Treadmill', 'treadmill'],
  ['bike', 'Bike', 'bike|peloton|stationary bike|spin bike|cycling'],
  ['rower', 'Rower', 'rower|rowing machine|erg'],
  ['jumprope', 'Jump rope', 'jump rope|skipping rope|rope'],
];

// [name, slot, needs (any one set satisfies: 'a+b' means both), cue]
export const EXERCISES = [
  // Horizontal push
  ['Barbell Bench Press', 'hpush', ['barbell+bench'], 'Feet planted, bar to mid-chest, press up and slightly back.'],
  ['Dumbbell Bench Press', 'hpush', ['dumbbells+bench'], 'Lower with control until elbows are just below the bench.'],
  ['Dumbbell Floor Press', 'hpush', ['dumbbells'], 'Lie on the floor; pause when elbows touch, then press.'],
  ['Push-Up', 'hpush', ['bodyweight'], 'Body in one straight line, chest to just above the floor.'],
  ['Machine Chest Press', 'hpush', ['machines'], 'Handles at chest height; press without locking elbows hard.'],
  ['Band Chest Press', 'hpush', ['bands'], 'Anchor band behind you at chest height; press forward.'],
  // Vertical push
  ['Overhead Press', 'vpush', ['barbell'], 'Squeeze glutes, press bar straight up, head through at the top.'],
  ['Dumbbell Shoulder Press', 'vpush', ['dumbbells'], 'Seated or standing; press up without arching your back.'],
  ['Pike Push-Up', 'vpush', ['bodyweight'], 'Hips high, lower the top of your head toward the floor.'],
  ['Kettlebell Press', 'vpush', ['kettlebell'], 'Bell rests on your forearm; press one arm at a time.'],
  ['Band Overhead Press', 'vpush', ['bands'], 'Stand on the band, press handles overhead.'],
  // Horizontal pull
  ['Barbell Row', 'hpull', ['barbell'], 'Hinge to about 45°, pull bar to your belly button.'],
  ['One-Arm Dumbbell Row', 'hpull', ['dumbbells'], 'Hand on bench or knee, pull elbow back toward your hip.'],
  ['Inverted Row', 'hpull', ['barbell', 'pullup'], 'Under a low bar, pull chest to the bar with a straight body.'],
  ['Seated Cable Row', 'hpull', ['cable', 'machines'], 'Tall chest, pull handle to your stomach, squeeze shoulder blades.'],
  ['Band Row', 'hpull', ['bands'], 'Anchor band in front at chest height, pull elbows back.'],
  ['Towel Door Row', 'hpull', ['bodyweight'], 'Loop a towel around a sturdy door handle, lean back and pull.'],
  ['Kettlebell Row', 'hpull', ['kettlebell'], 'Hinge forward, row the bell to your hip.'],
  // Vertical pull
  ['Pull-Up', 'vpull', ['pullup'], 'Full hang to chin over bar. Use a band for help if needed.'],
  ['Lat Pulldown', 'vpull', ['cable', 'machines'], 'Pull the bar to your upper chest, elbows down and back.'],
  ['Band Pulldown', 'vpull', ['bands'], 'Anchor band high; pull down to your chest.'],
  ['Dumbbell Pullover', 'vpull', ['dumbbells+bench', 'dumbbells'], 'Arms long, lower the weight behind your head, pull back over.'],
  ['Superman Pull', 'vpull', ['bodyweight'], 'Lying face down, lift chest and pull elbows to your sides.'],
  // Squat
  ['Back Squat', 'squat', ['barbell'], 'Bar on upper back, sit down between your hips, knees track over toes.'],
  ['Goblet Squat', 'squat', ['dumbbells', 'kettlebell'], 'Hold the weight at your chest, squat deep, chest tall.'],
  ['Leg Press', 'squat', ['machines'], 'Feet shoulder width; lower until knees are near your chest.'],
  ['Bodyweight Squat', 'squat', ['bodyweight'], 'Arms forward, sit back and down, stand up tall.'],
  ['Band Squat', 'squat', ['bands'], 'Stand on band, handles at shoulders, squat.'],
  // Hinge
  ['Deadlift', 'hinge', ['barbell'], 'Bar over mid-foot, flat back, push the floor away.'],
  ['Romanian Deadlift', 'hinge', ['barbell', 'dumbbells'], 'Soft knees, push hips back until you feel your hamstrings.'],
  ['Kettlebell Swing', 'hinge', ['kettlebell'], 'Snap your hips forward; the bell floats to chest height.'],
  ['Glute Bridge', 'hinge', ['bodyweight'], 'Feet flat, drive hips up, squeeze at the top.'],
  ['Single-Leg Hip Hinge', 'hinge', ['bodyweight'], 'Balance on one leg, tip forward with a flat back, return.'],
  ['Hip Thrust', 'hinge', ['barbell+bench', 'dumbbells+bench'], 'Upper back on the bench, weight on hips, drive up.'],
  // Lunge / single leg
  ['Walking Lunge', 'lunge', ['bodyweight', 'dumbbells'], 'Long step, back knee toward the floor, drive through the front heel.'],
  ['Bulgarian Split Squat', 'lunge', ['bench', 'bodyweight'], 'Back foot on a bench or chair, lower straight down.'],
  ['Step-Up', 'lunge', ['bench', 'dumbbells+bench'], 'Whole foot on the box or bench, stand up without pushing off the back leg.'],
  ['Reverse Lunge', 'lunge', ['bodyweight'], 'Step back, lower, return. Easier on the knees.'],
  // Arms
  ['Dumbbell Curl', 'biceps', ['dumbbells'], 'Elbows pinned at your sides, curl up, lower slowly.'],
  ['Band Curl', 'biceps', ['bands'], 'Stand on the band and curl.'],
  ['Barbell Curl', 'biceps', ['barbell'], 'Elbows still, curl the bar to your shoulders.'],
  ['Chin-Up', 'biceps', ['pullup'], 'Palms facing you, pull chin over the bar.'],
  ['Cable Curl', 'biceps', ['cable'], 'Face the cable, curl without swinging.'],
  ['Triceps Dip', 'triceps', ['bench', 'bodyweight'], 'Hands on a bench or chair behind you, lower and press up.'],
  ['Overhead Triceps Extension', 'triceps', ['dumbbells', 'bands', 'kettlebell'], 'Weight behind your head, extend arms straight up.'],
  ['Close-Grip Push-Up', 'triceps', ['bodyweight'], 'Hands under shoulders, elbows close to your body.'],
  ['Cable Pushdown', 'triceps', ['cable'], 'Elbows at your sides, push the bar down to your thighs.'],
  // Shoulders accessory
  ['Lateral Raise', 'delts', ['dumbbells', 'bands', 'cable'], 'Raise arms out to shoulder height, slight bend in elbows.'],
  ['Band Pull-Apart', 'delts', ['bands'], 'Arms straight, pull the band apart to your chest.'],
  ['Prone Y-Raise', 'delts', ['bodyweight'], 'Lying face down, raise arms in a Y shape, thumbs up.'],
  // Core
  ['Plank', 'core', ['bodyweight'], 'Elbows under shoulders, squeeze glutes, hold a straight line.'],
  ['Dead Bug', 'core', ['bodyweight'], 'Low back pressed down, extend opposite arm and leg slowly.'],
  ['Hanging Knee Raise', 'core', ['pullup'], 'Hang, bring knees to chest without swinging.'],
  ['Side Plank', 'core', ['bodyweight'], 'Stack feet, lift hips, hold each side.'],
  ['Russian Twist', 'core', ['bodyweight', 'dumbbells', 'kettlebell'], 'Lean back slightly, rotate side to side.'],
  ['Cable Woodchop', 'core', ['cable', 'bands'], 'Rotate from high to low across your body.'],
  ['Calf Raise', 'calves', ['bodyweight', 'dumbbells', 'machines'], 'Rise onto your toes, pause, lower slowly.'],
  // Conditioning
  ['Brisk Walk', 'cardio', ['bodyweight'], 'Fast enough that talking takes a little effort.'],
  ['Treadmill Intervals', 'cardio', ['treadmill'], '1 minute fast, 1 minute easy.'],
  ['Bike Intervals', 'cardio', ['bike'], '30 seconds hard, 90 seconds easy.'],
  ['Rowing Intervals', 'cardio', ['rower'], '250 m hard, 1 minute easy.'],
  ['Jump Rope', 'cardio', ['jumprope'], '30 seconds on, 30 seconds off.'],
  ['Burpees', 'cardio', ['bodyweight'], 'Squat, kick back, chest down, jump up.'],
  ['Kettlebell Complex', 'cardio', ['kettlebell'], 'Swing, clean, squat, press. Repeat for rounds.'],
  // Mobility (recovery days)
  ['Hip Opener Flow', 'mobility', ['bodyweight'], '90/90 switches, deep squat hold, hip flexor stretch.'],
  ['Thoracic Spine Rotations', 'mobility', ['bodyweight'], 'On all fours, hand behind head, rotate elbow to the sky.'],
  ['Hamstring and Calf Stretch', 'mobility', ['bodyweight'], 'Hold each stretch 30 to 45 seconds.'],
  ['Foam Roll or Easy Stretch', 'mobility', ['bodyweight'], 'Ten easy minutes on whatever feels tight.'],
];

const SPLITS = {
  2: [['Full Body A', ['squat', 'hpush', 'hpull', 'hinge', 'core']], ['Full Body B', ['hinge', 'vpush', 'vpull', 'lunge', 'core']]],
  3: [['Full Body A', ['squat', 'hpush', 'hpull', 'delts', 'core']], ['Full Body B', ['hinge', 'vpush', 'vpull', 'lunge', 'core']], ['Full Body C', ['lunge', 'hpush', 'hpull', 'biceps', 'triceps']]],
  4: [['Upper', ['hpush', 'hpull', 'vpush', 'vpull', 'biceps', 'triceps']], ['Lower', ['squat', 'hinge', 'lunge', 'calves', 'core']], ['Upper', ['vpush', 'vpull', 'hpush', 'hpull', 'delts', 'core']], ['Lower', ['hinge', 'squat', 'lunge', 'core', 'calves']]],
  5: [['Push', ['hpush', 'vpush', 'hpush', 'delts', 'triceps']], ['Pull', ['vpull', 'hpull', 'hpull', 'biceps', 'core']], ['Legs', ['squat', 'hinge', 'lunge', 'calves', 'core']], ['Upper', ['hpush', 'hpull', 'vpush', 'vpull', 'delts']], ['Lower', ['hinge', 'squat', 'lunge', 'core', 'calves']]],
  6: [['Push', ['hpush', 'vpush', 'hpush', 'delts', 'triceps']], ['Pull', ['vpull', 'hpull', 'hpull', 'biceps', 'core']], ['Legs', ['squat', 'hinge', 'lunge', 'calves', 'core']], ['Push', ['vpush', 'hpush', 'delts', 'triceps', 'core']], ['Pull', ['hpull', 'vpull', 'biceps', 'delts', 'core']], ['Legs', ['hinge', 'squat', 'lunge', 'core', 'calves']]],
};
// Which weekdays (0=Sun) are training days for each count.
const DAYS = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const DOSE = { strength: [4, '5'], muscle: [3, '8–12'], fit: [3, '12–15'] };

export const can = (ex, eq) => ex[2].some(opt => opt.split('+').every(n => eq.includes(n)));
export const options = (slot, eq) => EXERCISES.filter(e => e[1] === slot && can(e, eq));
const weekNo = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return Math.floor(x / 6048e5); };

/** The session for a date: { title, kind: 'train'|'recovery', exercises: [{ name, slot, sets, reps, cue }] } */
export function sessionFor(date, prof, swaps = {}) {
  const eq = ['bodyweight', ...(prof.equipment || [])];
  const n = Math.min(6, Math.max(2, prof.days || 4));
  const d = new Date(date), dow = d.getDay(), wk = weekNo(d);
  const idx = DAYS[n].indexOf(dow);
  const [sets, reps] = DOSE[prof.goal || 'muscle'];
  const pick = (slot, k) => {
    const key = `${wk}:${dow}:${k}`;
    // Prefer moves that use your equipment; bodyweight versions are the fallback.
    const all = options(slot, eq); if (!all.length) return null;
    const loaded = ['core', 'cardio', 'mobility'].includes(slot) ? [] : all.filter(o => o[2].every(x => x !== 'bodyweight'));
    const opts = loaded.length ? loaded : all;
    const chosen = swaps[key] ? opts.find(o => o[0] === swaps[key]) : null;
    return chosen || opts[(wk + k) % opts.length];
  };
  if (idx < 0) {
    const cardio = options('cardio', eq), mob = options('mobility', eq);
    const c = cardio[wk % cardio.length], m1 = mob[(wk + dow) % mob.length], m2 = mob[(wk + dow + 1) % mob.length];
    return { title: 'Active Recovery', kind: 'recovery', exercises: [
      { name: c[0], slot: 'cardio', sets: 1, reps: dow === 0 ? '30 min easy' : '20 min easy', cue: c[3], key: null },
      { name: m1[0], slot: 'mobility', sets: 1, reps: '10 min', cue: m1[3], key: null },
      { name: m2[0], slot: 'mobility', sets: 1, reps: '5 min', cue: m2[3], key: null }] };
  }
  const [title, slots] = SPLITS[n][idx];
  const seen = new Set();
  const exercises = slots.map((slot, k) => {
    let e = pick(slot, k);
    if (e && seen.has(e[0])) { const alt = options(slot, eq).sort((a, b) => (a[2].includes('bodyweight') ? 1 : 0) - (b[2].includes('bodyweight') ? 1 : 0)).find(o => !seen.has(o[0])); if (alt) e = alt; }
    if (!e) return null; seen.add(e[0]);
    const isCore = slot === 'core' || slot === 'calves';
    return { name: e[0], slot, sets: isCore ? 3 : sets, reps: e[0].includes('Plank') ? '30–45 s' : isCore ? '12–15' : reps, cue: e[3], key: `${wk}:${dow}:${k}` };
  }).filter(Boolean);
  if ((prof.minutes || 45) >= 45 && prof.goal !== 'strength') {
    const c = options('cardio', eq).filter(x => x[0] !== 'Brisk Walk');
    if (c.length) exercises.push({ name: c[wk % c.length][0], slot: 'cardio', sets: 1, reps: '8 min finisher', cue: c[wk % c.length][3], key: null });
  }
  return { title, kind: 'train', exercises };
}

/** "I have dumbbells and a bench, no barbell" -> new equipment list */
export function parseEquipment(text, current = []) {
  const t = ' ' + text.toLowerCase().replace(/[^a-z\- ]+/g, ' ') + ' ';
  const out = new Set(current);
  for (const [id, , words] of EQUIPMENT) {
    for (const w of words.split('|')) {
      const i = t.indexOf(' ' + w + ' ');
      if (i < 0) continue;
      const clause = t.slice(0, i).split(/\bbut\b|\band\b|\bor\b|\balso\b|\bgot\b|\bhave\b/).pop();
      const neg = /\b(no|not|don t|dont|without|lost|sold|rid of|never|anymore)\b/.test(clause) || /^\s*(anymore|any more)\b/.test(t.slice(i + w.length + 1));
      neg ? out.delete(id) : out.add(id);
      break;
    }
  }
  out.delete('bodyweight');
  return [...out];
}
