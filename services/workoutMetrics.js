// Pure workout maths (no database). All sums use COMPLETED sets only.
//
// Rules (also in docs/WORKOUT_RULES.md):
// - volume (kg)        = sum of weight x reps over completed weight_reps sets
// - estimated 1RM (kg) = Epley: weight x (1 + reps / 30); only for sets of 1 to 12 reps with weight above 0.
//                        It is an ESTIMATE of the heaviest single rep, not a tested max.
// - reps exercises count total reps, time exercises total seconds, distance exercises total metres.

const round1 = (n) => Math.round(n * 10) / 10;

export const estimateOneRepMax = (weightKg, reps) => (reps === 1 ? weightKg : weightKg * (1 + reps / 30));

// Which fields a set may use, by measurement type, and which are required once the set is marked completed.
const SET_FIELDS = {
  reps: { allowed: ['reps'], required: [['reps', 'reps']] },
  weight_reps: { allowed: ['reps', 'weightKg'], required: [['reps', 'reps'], ['weightKg', 'weight (use 0 for no weight)']] },
  time: { allowed: ['durationSeconds'], required: [['durationSeconds', 'a duration']] },
  distance: { allowed: ['distanceMeters', 'durationSeconds'], required: [['distanceMeters', 'a distance']] },
};

const has = (set, key) => set[key] !== undefined && set[key] !== null;

export function setProblems(measurementType, set) {
  const rule = SET_FIELDS[measurementType];
  const problems = [];
  for (const key of ['reps', 'weightKg', 'durationSeconds', 'distanceMeters']) {
    if (has(set, key) && !rule.allowed.includes(key)) problems.push(`does not use ${key}`);
  }
  if (set.completed) {
    for (const [key, label] of rule.required) if (!has(set, key)) problems.push(`needs ${label}`);
  }
  return problems;
}

export function summariseExercise(entry) {
  const done = entry.sets.filter((s) => s.completed);
  const summary = { setsCompleted: done.length };
  const sum = (key) => done.reduce((total, s) => total + (s[key] ?? 0), 0);

  if (entry.measurementType === 'reps') summary.totalReps = sum('reps');
  if (entry.measurementType === 'weight_reps') {
    summary.totalReps = sum('reps');
    summary.volumeKg = round1(done.reduce((total, s) => total + s.weightKg * s.reps, 0));
    summary.topWeightKg = done.length ? Math.max(...done.map((s) => s.weightKg)) : 0;
    const estimates = done.filter((s) => s.reps >= 1 && s.reps <= 12 && s.weightKg > 0).map((s) => estimateOneRepMax(s.weightKg, s.reps));
    if (estimates.length) summary.bestEstimatedOneRepMaxKg = round1(Math.max(...estimates));
  }
  if (entry.measurementType === 'time') summary.totalSeconds = sum('durationSeconds');
  if (entry.measurementType === 'distance') {
    summary.totalMeters = sum('distanceMeters');
    if (done.some((s) => has(s, 'durationSeconds'))) summary.totalSeconds = sum('durationSeconds');
  }
  return summary;
}

export function summariseSession(session) {
  const exercises = session.exercises.map((entry) => ({ entryId: String(entry._id), exercise: String(entry.exercise), ...summariseExercise(entry) }));
  return {
    exercises,
    setsCompleted: exercises.reduce((n, e) => n + e.setsCompleted, 0),
    volumeKg: round1(exercises.reduce((n, e) => n + (e.volumeKg ?? 0), 0)),
  };
}

// The most recent COMPLETED session (other than `excludeId`) that contains each exercise.
// `sessions` must be newest first. Returns Map(exerciseId -> { date, sessionId, sets, ...summary }).
export function previousPerformance(exerciseIds, sessions, excludeId) {
  const wanted = new Set(exerciseIds.map(String));
  const found = new Map();
  for (const session of sessions) {
    if (String(session._id) === String(excludeId) || session.status !== 'completed') continue;
    for (const entry of session.exercises) {
      const id = String(entry.exercise);
      if (!wanted.has(id) || found.has(id)) continue;
      const sets = entry.sets.filter((s) => s.completed);
      if (sets.length === 0) continue;
      found.set(id, { date: session.date, sessionId: String(session._id), sets, ...summariseExercise(entry) });
    }
  }
  return found;
}

// History of one exercise (oldest first, for charts) and all-time bests, from completed sessions.
export function exerciseHistory(exerciseId, sessions) {
  const id = String(exerciseId);
  const points = [];
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    const entries = session.exercises.filter((e) => String(e.exercise) === id);
    for (const entry of entries) {
      const summary = summariseExercise(entry);
      if (summary.setsCompleted > 0) points.push({ date: session.date, sessionId: String(session._id), ...summary });
    }
  }
  points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const best = (key) => {
    const values = points.map((p) => p[key]).filter((v) => v !== undefined);
    return values.length ? Math.max(...values) : undefined;
  };
  const bests = { maxWeightKg: best('topWeightKg'), bestEstimatedOneRepMaxKg: best('bestEstimatedOneRepMaxKg'), mostReps: best('totalReps'), longestSeconds: best('totalSeconds'), longestMeters: best('totalMeters') };
  for (const key of Object.keys(bests)) if (bests[key] === undefined) delete bests[key];
  return { history: points, personalBests: bests };
}

// Per-day totals for completed sessions. Days with no completed session are simply absent (nothing is filled in).
export function dayTotals(sessions) {
  const days = new Map();
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    const { setsCompleted, volumeKg } = summariseSession(session);
    const day = days.get(session.date) ?? { date: session.date, sessions: 0, setsCompleted: 0, volumeKg: 0, durationSeconds: 0 };
    day.sessions += 1;
    day.setsCompleted += setsCompleted;
    day.volumeKg = round1(day.volumeKg + volumeKg);
    day.durationSeconds += session.durationSeconds ?? 0;
    days.set(session.date, day);
  }
  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
