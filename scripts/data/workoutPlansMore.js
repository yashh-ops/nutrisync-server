// MORE WORKOUT PLANS (batch 3). General programmes, not reviewed by a qualified coach. Saved with isSample = true.
const R = (exercise, sets, reps, restSeconds = 60) => ({ exercise, sets, reps, restSeconds });
const T = (exercise, sets, durationSeconds, restSeconds = 30) => ({ exercise, sets, durationSeconds, restSeconds });
const D = (exercise, sets, distanceMeters, minutes, restSeconds = 0) => ({ exercise, sets, distanceMeters, ...(minutes ? { durationSeconds: minutes * 60 } : {}), restSeconds });

export const morePlans = [
  {
    name: 'Glute and leg shaping at home', goal: 'muscle_building', difficulty: 'beginner', weeks: 6,
    description: 'Three lower-body sessions using bodyweight and a resistance band.',
    days: [
      { name: 'Day 1: Glutes', exercises: [R('glute-bridge', 3, 15, 45), R('donkey-kick', 3, 12, 30), R('fire-hydrant', 3, 12, 30), R('glute-kickback-with-band', 3, 12, 30), R('banded-lateral-walk', 3, 12, 30)] },
      { name: 'Day 2: Legs', exercises: [R('sumo-squat', 3, 15, 45), R('walking-lunge', 3, 12, 45), R('curtsy-lunge', 3, 10, 45), R('step-up', 3, 10, 45), R('standing-calf-raise-on-step', 3, 15, 30)] },
      { name: 'Day 3: Strength and stretch', exercises: [R('resistance-band-squat', 3, 15, 45), R('single-leg-glute-bridge', 3, 10, 45), T('wall-sit', 3, 30), T('butterfly-stretch', 2, 40, 10), T('quad-stretch', 2, 30, 10)] },
    ],
  },
  {
    name: 'Upper body at home with bands', goal: 'muscle_building', difficulty: 'beginner', weeks: 6,
    description: 'Push and pull work for the chest, back, shoulders and arms with a resistance band and your bodyweight.',
    days: [
      { name: 'Day 1: Push', exercises: [R('knee-push-up', 3, 10), R('resistance-band-chest-press', 3, 12), R('lateral-raise-with-band', 3, 12, 45), R('bench-dip', 3, 10, 45)] },
      { name: 'Day 2: Pull', exercises: [R('seated-cable-style-band-row', 3, 12), R('band-pull-apart', 3, 15, 30), R('face-pull-with-band', 3, 15, 30), R('resistance-band-curl', 3, 12, 45)] },
      { name: 'Day 3: Mixed', exercises: [R('incline-push-up', 3, 10), R('reverse-fly', 3, 12, 45), R('diamond-push-up', 2, 8, 60), T('superman-hold', 3, 20)] },
    ],
  },
  {
    name: 'Jump rope and cardio mix', goal: 'endurance', difficulty: 'intermediate', weeks: 6,
    description: 'Four cardio sessions mixing skipping, intervals and steady work.',
    days: [
      { name: 'Day 1: Skipping intervals', exercises: [T('jump-rope', 6, 60, 30), T('high-knees', 3, 30, 30), T('butt-kicks', 3, 30, 30)] },
      { name: 'Day 2: Steady ride or walk', exercises: [D('cycling-outdoors', 1, 8000, 35), T('hamstring-stretch', 2, 30, 10)] },
      { name: 'Day 3: Bodyweight cardio', exercises: [R('skater-jumps', 3, 15, 30), R('burpee-without-push-up', 3, 10, 45), T('mountain-climber', 3, 30, 30), R('bicycle-crunch', 3, 20, 30)] },
      { name: 'Day 4: Rowing and hills', exercises: [D('rowing-machine', 4, 600, 3, 60), D('hill-walking', 1, 3000, 30), T('calf-stretch-against-wall', 2, 30, 10)] },
    ],
  },
  {
    name: 'Desk worker reset', goal: 'general_fitness', difficulty: 'beginner', weeks: 4,
    description: 'Short sessions to loosen the neck, shoulders, back and hips after long sitting, plus light strength.',
    days: [
      { name: 'Day 1: Upper back and neck', exercises: [T('neck-stretch', 2, 30, 10), T('shoulder-circles', 1, 40, 0), R('thoracic-rotation', 2, 8, 20), R('band-pull-apart', 3, 15, 30), T('cobra-stretch', 2, 25, 10)] },
      { name: 'Day 2: Hips and legs', exercises: [T('hip-circles', 1, 40, 0), T('pigeon-pose', 2, 40, 10), R('glute-bridge', 3, 12, 30), T('hamstring-stretch', 2, 30, 10), T('supine-twist', 2, 30, 10)] },
      { name: 'Day 3: Core and posture', exercises: [R('bird-dog', 3, 10, 30), R('dead-bug', 3, 8, 30), T('plank', 3, 25), T('childs-pose-with-reach', 2, 40, 10)] },
    ],
  },
];
