// EXTENDED WORKOUT PLANS. General programmes written for development and NOT reviewed by a qualified coach.
// They only use exercises from exercises.js and exercisesExtended.js (by slug). Saved with isSample = true.
// R(slug, sets, reps, rest) reps/weight_reps | T(slug, sets, seconds, rest) time | D(slug, sets, metres, minutes) distance
const R = (exercise, sets, reps, restSeconds = 60) => ({ exercise, sets, reps, restSeconds });
const T = (exercise, sets, durationSeconds, restSeconds = 30) => ({ exercise, sets, durationSeconds, restSeconds });
const D = (exercise, sets, distanceMeters, minutes, restSeconds = 0) => ({ exercise, sets, distanceMeters, ...(minutes ? { durationSeconds: minutes * 60 } : {}), restSeconds });

export const extendedPlans = [
  {
    name: 'Home bodyweight basics', goal: 'general_fitness', difficulty: 'beginner', weeks: 6,
    description: 'No equipment needed. Three short full-body sessions a week to build a routine and basic strength.',
    days: [
      { name: 'Day 1: Push and legs', exercises: [R('knee-push-up', 3, 8), R('sumo-squat', 3, 12), R('glute-bridge', 3, 12), T('plank', 3, 20), T('high-knees', 2, 20)] },
      { name: 'Day 2: Pull and core', exercises: [T('superman-hold', 3, 20), R('bird-dog', 3, 8), R('dead-bug', 3, 8), R('walking-lunge', 3, 10), T('wall-sit', 2, 25)] },
      { name: 'Day 3: Mixed', exercises: [R('incline-push-up', 3, 10), R('bodyweight-squat', 3, 15), R('bicycle-crunch', 3, 12), T('butt-kicks', 3, 30), T('childs-pose', 1, 45, 0)] },
    ],
  },
  {
    name: 'Dumbbell full body', goal: 'muscle_building', difficulty: 'beginner', weeks: 8,
    description: 'Three full-body days with a pair of adjustable dumbbells and a bench.',
    days: [
      { name: 'Day 1: Full body A', exercises: [R('goblet-squat', 3, 10, 75), R('dumbbell-bench-press', 3, 10, 75), R('single-arm-dumbbell-row', 3, 10, 60), R('dumbbell-overhead-press', 2, 10), R('hammer-curl', 2, 12, 45)] },
      { name: 'Day 2: Full body B', exercises: [R('dumbbell-romanian-deadlift', 3, 10, 75), R('incline-dumbbell-press', 3, 10, 75), R('dumbbell-row', 3, 10), R('lateral-raise', 2, 12, 45), R('overhead-triceps-extension', 2, 12, 45)] },
      { name: 'Day 3: Full body C', exercises: [R('bulgarian-split-squat', 3, 8, 75), R('dumbbell-fly', 3, 12, 60), R('reverse-fly', 3, 12, 45), R('dumbbell-shrug', 2, 12, 45), T('plank', 3, 30)] },
    ],
  },
  {
    name: 'Push pull legs', goal: 'muscle_building', difficulty: 'intermediate', weeks: 8,
    description: 'Six days a week split into pushing, pulling and legs. Needs a gym or a good home setup.',
    days: [
      { name: 'Day 1: Push', exercises: [R('barbell-bench-press', 4, 8, 90), R('incline-dumbbell-press', 3, 10, 75), R('barbell-overhead-press', 3, 8, 90), R('lateral-raise', 3, 15, 45), R('overhead-triceps-extension', 3, 12, 45)] },
      { name: 'Day 2: Pull', exercises: [R('barbell-bent-over-row', 4, 8, 90), R('pull-up', 3, 6, 90), R('single-arm-dumbbell-row', 3, 10, 60), R('face-pull-with-band', 3, 15, 45), R('barbell-curl', 3, 10, 45)] },
      { name: 'Day 3: Legs', exercises: [R('barbell-back-squat', 4, 8, 120), R('romanian-deadlift', 3, 8, 90), R('bulgarian-split-squat', 3, 10, 75), R('hip-thrust', 3, 10, 75), R('seated-calf-raise', 4, 15, 45)] },
      { name: 'Day 4: Push', exercises: [R('dumbbell-bench-press', 4, 10, 75), R('arnold-press', 3, 10, 75), R('decline-push-up', 3, 12, 60), R('front-raise', 3, 12, 45), R('triceps-kickback', 3, 12, 45)] },
      { name: 'Day 5: Pull', exercises: [R('chin-up', 3, 6, 90), R('inverted-row', 3, 10, 75), R('dumbbell-row', 3, 10, 60), R('band-pull-apart', 3, 20, 30), R('hammer-curl', 3, 12, 45)] },
      { name: 'Day 6: Legs', exercises: [R('goblet-squat', 4, 12, 90), R('dumbbell-romanian-deadlift', 3, 10, 75), R('walking-lunge', 3, 12, 60), R('single-leg-glute-bridge', 3, 12, 45), R('standing-calf-raise', 4, 15, 45)] },
    ],
  },
  {
    name: 'Barbell strength base', goal: 'strength', difficulty: 'advanced', weeks: 8,
    description: 'Three days a week built around heavy compound lifts. Learn the lifts with light weight and good form first.',
    days: [
      { name: 'Day 1: Squat and press', exercises: [R('barbell-back-squat', 5, 5, 150), R('barbell-bench-press', 5, 5, 150), R('barbell-bent-over-row', 3, 8, 90), T('plank', 3, 45)] },
      { name: 'Day 2: Deadlift and press', exercises: [R('deadlift', 3, 5, 180), R('barbell-overhead-press', 5, 5, 150), R('pull-up', 4, 6, 120), T('side-plank', 3, 30)] },
      { name: 'Day 3: Squat and bench', exercises: [R('barbell-back-squat', 4, 6, 150), R('barbell-bench-press', 4, 6, 120), R('hip-thrust', 3, 8, 90), R('hanging-knee-raise', 3, 10, 60)] },
    ],
  },
  {
    name: 'Resistance band travel plan', goal: 'general_fitness', difficulty: 'beginner', weeks: 4,
    description: 'Packs in a bag. Three sessions using only a resistance band and your body.',
    days: [
      { name: 'Day 1: Upper', exercises: [R('resistance-band-chest-press', 3, 12), R('resistance-band-row', 3, 12), R('face-pull-with-band', 3, 15, 45), R('resistance-band-curl', 2, 12, 45)] },
      { name: 'Day 2: Lower', exercises: [R('resistance-band-squat', 3, 15), R('leg-curl-with-band', 3, 12), R('banded-lateral-walk', 3, 12, 45), R('glute-bridge', 3, 15, 45)] },
      { name: 'Day 3: Full body and core', exercises: [R('band-pull-apart', 3, 15, 30), R('bodyweight-squat', 3, 15), R('dead-bug', 3, 8), T('plank', 3, 25)] },
    ],
  },
  {
    name: 'Mobility and recovery', goal: 'general_fitness', difficulty: 'beginner', weeks: 4,
    description: 'Gentle sessions for stiff days or rest days. Hold each stretch only to a mild stretch, never pain.',
    days: [
      { name: 'Day 1: Hips and legs', exercises: [T('hamstring-stretch', 2, 30, 10), T('quad-stretch', 2, 30, 10), T('pigeon-pose', 2, 40, 10), T('hip-circles', 1, 40, 0), T('calf-stretch-against-wall', 2, 30, 10)] },
      { name: 'Day 2: Back and shoulders', exercises: [T('cat-cow-stretch', 1, 60, 0), R('thoracic-rotation', 2, 8, 20), T('cobra-stretch', 2, 25, 10), T('shoulder-circles', 1, 40, 0), T('childs-pose-with-reach', 2, 40, 10)] },
      { name: 'Day 3: Full body flow', exercises: [R('worlds-greatest-stretch', 2, 6, 20), R('inchworm', 2, 6, 20), T('downward-dog', 2, 40, 10), T('neck-stretch', 1, 30, 0), T('childs-pose', 1, 60, 0)] },
    ],
  },
  {
    name: 'Fat-loss conditioning', goal: 'endurance', difficulty: 'intermediate', weeks: 6,
    description: 'Four days mixing short intervals, strength circuits and steady cardio.',
    days: [
      { name: 'Day 1: Intervals', exercises: [T('jumping-jacks', 4, 30, 30), T('high-knees', 4, 30, 30), T('mountain-climber', 3, 30, 30), R('skater-jumps', 3, 12, 30)] },
      { name: 'Day 2: Strength circuit', exercises: [R('goblet-squat', 3, 12, 30), R('push-up', 3, 10, 30), R('dumbbell-row', 3, 12, 30), R('squat-to-press', 3, 10, 45), T('plank', 3, 40)] },
      { name: 'Day 3: Steady cardio', exercises: [D('brisk-walking', 1, 3000, 30), T('stair-climbing', 3, 120, 60), R('bicycle-crunch', 3, 15, 30)] },
      { name: 'Day 4: Full-body circuit', exercises: [R('jump-squat', 3, 12, 30), R('burpee-without-push-up', 3, 10, 45), R('reverse-lunge', 3, 10, 30), T('bear-crawl', 3, 20, 30), R('russian-twist', 3, 20, 30)] },
    ],
  },
  {
    name: 'Walk to run starter', goal: 'endurance', difficulty: 'beginner', weeks: 8,
    description: 'Builds from brisk walking to continuous easy running across three days a week.',
    days: [
      { name: 'Day 1: Brisk walk', exercises: [D('brisk-walking', 1, 3000, 35), T('quad-stretch', 2, 30, 10)] },
      { name: 'Day 2: Run and walk', exercises: [D('running', 1, 2000, 18), R('glute-bridge', 2, 12, 45), T('calf-stretch-against-wall', 2, 30, 10)] },
      { name: 'Day 3: Easy long walk', exercises: [D('brisk-walking', 1, 4000, 45), T('hamstring-stretch', 2, 30, 10)] },
    ],
  },
  {
    name: 'Core strength focus', goal: 'general_fitness', difficulty: 'intermediate', weeks: 4,
    description: 'Three short sessions that train the abdominals, back and hips together.',
    days: [
      { name: 'Day 1: Stability', exercises: [T('plank', 3, 40), T('side-plank', 3, 30), R('bird-dog', 3, 10), R('dead-bug', 3, 10)] },
      { name: 'Day 2: Movement', exercises: [R('bicycle-crunch', 3, 20), R('leg-raise', 3, 10), R('russian-twist', 3, 20), R('plank-shoulder-tap', 3, 16)] },
      { name: 'Day 3: Challenge', exercises: [T('hollow-hold', 3, 25), R('hanging-knee-raise', 3, 10), T('mountain-climber', 3, 30)] },
    ],
  },
  {
    name: 'Upper lower muscle builder', goal: 'muscle_building', difficulty: 'intermediate', weeks: 8,
    description: 'Four days a week alternating upper and lower body with higher repetitions.',
    days: [
      { name: 'Day 1: Upper A', exercises: [R('dumbbell-bench-press', 4, 10, 75), R('single-arm-dumbbell-row', 4, 10, 75), R('arnold-press', 3, 10, 60), R('hammer-curl', 3, 12, 45), R('close-grip-push-up', 3, 12, 45)] },
      { name: 'Day 2: Lower A', exercises: [R('goblet-squat', 4, 12, 90), R('dumbbell-romanian-deadlift', 4, 10, 90), R('step-up', 3, 10, 60), R('seated-calf-raise', 4, 15, 45), T('wall-sit', 2, 40)] },
      { name: 'Day 3: Upper B', exercises: [R('incline-dumbbell-press', 4, 10, 75), R('inverted-row', 4, 10, 75), R('lateral-raise', 3, 15, 45), R('barbell-curl', 3, 10, 45), R('triceps-kickback', 3, 12, 45)] },
      { name: 'Day 4: Lower B', exercises: [R('bulgarian-split-squat', 3, 10, 75), R('hip-thrust', 4, 10, 75), R('walking-lunge', 3, 12, 60), R('leg-curl-with-band', 3, 15, 45), R('standing-calf-raise', 4, 15, 45)] },
    ],
  },
];
