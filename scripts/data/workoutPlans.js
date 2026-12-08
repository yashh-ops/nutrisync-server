// SAMPLE WORKOUT PLANS FOR DEVELOPMENT. Written for testing, NOT reviewed by a qualified coach.
// They only use exercises from exercises.js (referenced by slug). Saved with isSample = true.
// Entry formats: reps(slug, sets, reps, rest) | hold(slug, sets, seconds, rest) | dist(slug, sets, metres, minutes)

const reps = (exercise, sets, count, restSeconds = 60) => ({ exercise, sets, reps: count, restSeconds });
const hold = (exercise, sets, durationSeconds, restSeconds = 30) => ({ exercise, sets, durationSeconds, restSeconds });
const dist = (exercise, sets, distanceMeters, minutes) => ({ exercise, sets, distanceMeters, durationSeconds: minutes * 60, restSeconds: 0 });

export const plans = [
  {
    name: 'Full body starter', goal: 'general_fitness', difficulty: 'beginner', weeks: 4,
    description: 'Three easy full-body sessions a week using mostly bodyweight.',
    days: [
      { name: 'Day 1: Full body A', exercises: [reps('bodyweight-squat', 3, 12), reps('incline-push-up', 3, 10), reps('glute-bridge', 3, 12), hold('plank', 3, 20)] },
      { name: 'Day 2: Full body B', exercises: [reps('reverse-lunge', 3, 8), reps('push-up', 3, 8), reps('resistance-band-row', 3, 12), reps('crunch', 3, 12)] },
      { name: 'Day 3: Full body C', exercises: [reps('standing-calf-raise', 3, 15), reps('dumbbell-row', 3, 10), reps('bodyweight-squat', 3, 15), hold('jumping-jacks', 3, 30)] },
    ],
  },
  {
    name: 'Upper and lower strength', goal: 'strength', difficulty: 'intermediate', weeks: 6,
    description: 'Four days a week alternating upper and lower body with weights.',
    days: [
      { name: 'Day 1: Upper', exercises: [reps('dumbbell-bench-press', 4, 8, 90), reps('dumbbell-row', 4, 8, 90), reps('dumbbell-overhead-press', 3, 10), reps('dumbbell-bicep-curl', 3, 12, 45), reps('bench-triceps-dip', 3, 10, 45)] },
      { name: 'Day 2: Lower', exercises: [reps('goblet-squat', 4, 10, 90), reps('romanian-deadlift', 4, 8, 90), reps('reverse-lunge', 3, 10), reps('standing-calf-raise', 3, 15, 45), hold('plank', 3, 40)] },
      { name: 'Day 3: Upper', exercises: [reps('push-up', 4, 12), reps('resistance-band-row', 4, 12), reps('lateral-raise', 3, 12, 45), reps('dumbbell-bicep-curl', 3, 12, 45)] },
      { name: 'Day 4: Lower', exercises: [reps('kettlebell-swing', 4, 12, 75), reps('goblet-squat', 3, 12), reps('glute-bridge', 3, 15, 45), hold('side-plank', 3, 30)] },
    ],
  },
  {
    name: 'Cardio and core builder', goal: 'endurance', difficulty: 'beginner', weeks: 4,
    description: 'Gentle cardio sessions with short core finishers, three days a week.',
    days: [
      { name: 'Day 1: Easy run', exercises: [dist('running', 1, 2000, 15), hold('plank', 2, 20), reps('crunch', 2, 12)] },
      { name: 'Day 2: Intervals', exercises: [hold('jumping-jacks', 4, 30, 30), hold('mountain-climber', 3, 20), hold('cat-cow-stretch', 1, 60, 0)] },
      { name: 'Day 3: Steady ride', exercises: [dist('cycling', 1, 5000, 20), hold('side-plank', 2, 20), hold('childs-pose', 1, 60, 0)] },
    ],
  },
];
