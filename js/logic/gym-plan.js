// The 4-day plan: exercises, sets, reps, rest and the 12-week blocks. It's only a starting
// point, added when you tap to use it. After that the plan on your phone is yours: an app
// update never changes it, and every session keeps its own copy of what it asked for.
// `minimum` is the 40-minute version: the same sets as the full one unless it says otherwise.
export const PLAN = {
  id: 'four-day', name: '4-day gym plan',
  sessions: [
    { id: 'push', name: 'Push', focus: 'Chest, shoulders, triceps', minutes: 75, minimumMinutes: 40, exercises: [
      { id: 'bench', name: 'Bench press', sets: [{ kind: 'ramp', count: 3 }, { kind: 'top', count: 1, reps: [6, 8], repsLeft: 1 }, { kind: 'backoff', count: 2, reps: [8, 10], percentOfTop: 90 }], restSeconds: [180, 180], step: 'fixed', stepKg: 2.5, notes: 'Leg drive on, bar touches the chest every rep. Lower for 2 seconds. Top set leaves 1 rep in reserve.' },
      { id: 'incline-machine', name: 'Incline chest machine', sets: [{ kind: 'work', count: 3, reps: [8, 10], lastToFailure: true }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5 },
      { id: 'db-shoulder-press', name: 'Seated dumbbell shoulder press', sets: [{ kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5, notes: 'Full range, no bouncing at the bottom.' },
      { id: 'cable-fly', name: 'Cable fly, high to low', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Squeeze at the centre for 1 second.' },
      { id: 'lateral-raise', name: 'Lateral raise (dumbbell or cable)', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Lighter than your ego wants.' },
      { id: 'pushdown', name: 'Triceps pushdown', sets: [{ kind: 'work', count: 3, reps: [8, 10], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest' },
      { id: 'rope-extension', name: 'Overhead rope extension', sets: [{ kind: 'work', count: 2, reps: [10, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Full stretch at the bottom.' },
    ], minimum: [
      { exerciseId: 'bench' },
      { exerciseId: 'incline-machine' },
      { exerciseId: 'lateral-raise' },
      { exerciseId: 'pushdown' },
    ] },
    { id: 'pull', name: 'Pull', focus: 'Back, biceps, rear delts', minutes: 75, minimumMinutes: 40, exercises: [
      { id: 'pull-up', name: 'Weighted pull-up', sets: [{ kind: 'warmup', count: 1 }, { kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [180, 180], step: 'fixed', stepKg: 2.5, notes: 'Add belt weight once you hit 10 on every set.' },
      { id: 'lat-pulldown', name: 'Lat pulldown', sets: [{ kind: 'work', count: 3, reps: [8, 10], lastToFailure: true }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5, notes: 'Control the way up.' },
      { id: 'row', name: 'Chest-supported or barbell row', sets: [{ kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5, notes: 'Pull to the lower ribs, no body swing.' },
      { id: 'face-pull', name: 'Face pull', sets: [{ kind: 'work', count: 3, reps: [12, 15], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Builds rear delts and upper back.' },
      { id: 'back-extension', name: 'Weighted back extension', sets: [{ kind: 'work', count: 3, reps: [10, 12] }], restSeconds: [90, 90], step: 'fixed', stepKg: 5, notes: 'Hold a plate at the chest.' },
      { id: 'db-curl', name: 'Dumbbell curl', sets: [{ kind: 'work', count: 3, reps: [8, 10], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'No swinging.' },
      { id: 'hammer-curl', name: 'Hammer curl', sets: [{ kind: 'work', count: 2, reps: [10, 10], lastToFailure: true }], restSeconds: [60, 60], step: 'smallest' },
    ], minimum: [
      { exerciseId: 'pull-up' },
      { exerciseId: 'row' },
      { exerciseId: 'face-pull' },
      { exerciseId: 'db-curl' },
    ] },
    { id: 'legs', name: 'Legs', focus: 'Legs and abs. Your only leg session.', minutes: 90, minimumMinutes: 40, exercises: [
      { id: 'squat', name: 'Squat', sets: [{ kind: 'ramp', count: 3 }, { kind: 'work', count: 4, reps: [8, 8], repsLeft: 1 }], restSeconds: [180, 180], step: 'fixed', stepKg: 2.5, notes: 'Hip crease below the knee. Stop the set when depth or form goes.' },
      { id: 'rdl', name: 'Romanian deadlift', sets: [{ kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5, notes: 'Flat back, bar close to the legs.' },
      { id: 'leg-press', name: 'Leg press', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [120, 120], step: 'fixed', stepKg: 5, notes: 'Full depth, no locking out hard.' },
      { id: 'ham-curl', name: 'Hamstring curl', sets: [{ kind: 'work', count: 3, reps: [10, 10], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest' },
      { id: 'leg-extension', name: 'Leg extension', sets: [{ kind: 'work', count: 2, reps: [12, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest' },
      { id: 'calf-raise', name: 'Calf raise', sets: [{ kind: 'work', count: 4, reps: [10, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: '1 second pause at the stretch.' },
      { id: 'leg-raise', name: 'Hanging leg raise', sets: [{ kind: 'work', count: 3, reps: [12, 15] }], restSeconds: [90, 90], step: 'none', notes: 'Controlled, no swinging.' },
      { id: 'ab-crunch', name: 'Ab machine crunch', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Heavy, slow.' },
    ], minimum: [
      { exerciseId: 'squat', sets: [{ kind: 'ramp', count: 3 }, { kind: 'work', count: 3, reps: [8, 8], repsLeft: 1 }] },
      { exerciseId: 'rdl', sets: [{ kind: 'work', count: 2, reps: [10, 10] }] },
      { exerciseId: 'ham-curl', sets: [{ kind: 'work', count: 2, reps: [10, 10], lastToFailure: true }] },
      { exerciseId: 'calf-raise', sets: [{ kind: 'work', count: 3, reps: [12, 12], lastToFailure: true }] },
    ] },
    { id: 'upper-b', name: 'Upper B', focus: 'Second chest, back and shoulder session, arms, forearms', minutes: 75, minimumMinutes: 40, exercises: [
      { id: 'incline-db', name: 'Incline dumbbell press', sets: [{ kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5, notes: 'Variation slot: close-grip bench or Spoto press in later blocks.' },
      { id: 'cable-row', name: 'Wide-grip seated cable row', sets: [{ kind: 'work', count: 3, reps: [10, 10], lastToFailure: true }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5, notes: 'Squeeze the shoulder blades together.' },
      { id: 'ohp', name: 'Standing barbell overhead press', sets: [{ kind: 'work', count: 3, reps: [8, 10], repsLeft: 1 }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5, notes: 'Glutes tight, no back lean.' },
      { id: 'neutral-pulldown', name: 'Neutral-grip lat pulldown', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5, notes: 'Second vertical pull of the week.' },
      { id: 'lateral-raise-b', name: 'Lateral raise', sets: [{ kind: 'work', count: 4, reps: [12, 15], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Slow lowering.' },
      { id: 'rear-delt-fly', name: 'Rear delt fly', sets: [{ kind: 'work', count: 3, reps: [12, 15], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Light, strict.' },
      { id: 'skull-crusher', name: 'EZ-bar skull crusher', sets: [{ kind: 'work', count: 3, reps: [10, 10], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', notes: 'Superset with the EZ-bar curl.', supersetWith: 'ez-curl', restLabel: 'after the pair' },
      { id: 'ez-curl', name: 'EZ-bar curl', sets: [{ kind: 'work', count: 3, reps: [10, 10], lastToFailure: true }], restSeconds: [90, 90], step: 'smallest', supersetWith: 'skull-crusher', restLabel: 'after the pair' },
      { id: 'wrist-curl', name: 'Wrist curl', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [60, 60], step: 'smallest' },
      { id: 'reverse-wrist-curl', name: 'Reverse wrist curl', sets: [{ kind: 'work', count: 3, reps: [10, 12], lastToFailure: true }], restSeconds: [60, 60], step: 'smallest' },
      { id: 'plate-curl', name: 'Plate curl finisher', sets: [{ kind: 'work', count: 2, lastToFailure: true }], restSeconds: [60, 60], step: 'none', notes: 'Both hands: 5 kg plate to failure, then 2.5 kg plate to failure.' },
    ], minimum: [
      { exerciseId: 'incline-db' },
      { exerciseId: 'cable-row' },
      { exerciseId: 'ohp' },
      { exerciseId: 'lateral-raise-b' },
    ] },
  ],
  blocks: [
    { id: 'reset', name: 'Reset', kind: 'reset', fromWeek: 1, toWeek: 2, notes: '85-90% of old weights. Log every set. Week 1 finds your squat and overhead press weights.' },
    { id: 'block-a', name: 'Block A', kind: 'build', fromWeek: 3, toWeek: 5, changes: [{ session: 'upper-b', exerciseId: 'incline-db', swapTo: { id: 'close-grip-bench', name: 'Close-grip bench press', sets: [{ kind: 'work', count: 3, reps: [8, 8] }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5 } }, { session: 'legs', exerciseId: 'squat', notes: '2-second pause at the bottom.' }, { session: 'pull', exerciseId: 'pull-up', notes: '3-second lowering.' }] },
    { id: 'deload-1', name: 'Deload', kind: 'deload', fromWeek: 6, toWeek: 6, notes: 'Same exercises and weights, half the sets, nothing to failure.' },
    { id: 'block-b', name: 'Block B', kind: 'build', fromWeek: 7, toWeek: 9, changes: [{ session: 'upper-b', exerciseId: 'incline-db', swapTo: { id: 'spoto-press', name: 'Spoto press', sets: [{ kind: 'work', count: 3, reps: [8, 8] }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5, notes: 'Pause 2-3 cm above the chest.' } }, { session: 'legs', exerciseId: 'rdl', swapTo: { id: 'trap-bar-deadlift', name: 'Trap bar deadlift', sets: [{ kind: 'work', count: 3, reps: [6, 8] }], restSeconds: [120, 180], step: 'fixed', stepKg: 2.5, notes: 'Start light and add weight slowly.' } }, { session: 'pull', exerciseId: 'row', swapTo: { id: 'pendlay-row', name: 'Dead-stop Pendlay row', sets: [{ kind: 'work', count: 3, reps: [8, 10] }], restSeconds: [120, 120], step: 'fixed', stepKg: 2.5 } }] },
    { id: 'block-c', name: 'Block C', kind: 'build', fromWeek: 10, toWeek: 11, changes: [{ session: 'push', exerciseId: 'bench', sets: [{ kind: 'ramp', count: 3 }, { kind: 'top', count: 1, reps: [5, 6], repsLeft: 1 }, { kind: 'backoff', count: 2, reps: [8, 10], percentOfTop: 90 }] }, { session: 'legs', exerciseId: 'squat', sets: [{ kind: 'ramp', count: 3 }, { kind: 'top', count: 1, reps: [6, 6], repsLeft: 1 }, { kind: 'backoff', count: 3, reps: [8, 8] }] }, { session: 'pull', exerciseId: 'pull-up', sets: [{ kind: 'warmup', count: 1 }, { kind: 'top', count: 1, reps: [6, 8] }, { kind: 'backoff', count: 2, reps: [8, 10] }] }] },
    { id: 'deload-test', name: 'Deload and test', kind: 'test', fromWeek: 12, toWeek: 12, notes: 'Test a clean 8-rep set on bench, squat and weighted pull-up. Half the other sets.' },
  ],
};

// Before the first lift. Ramp sets come after it, on the lift itself.
export const warmUp = id => `5 minutes on the bike or an incline walk, then 2 sets of ${id === 'legs' ? 'hip openers' : 'band pull-aparts and arm circles'}.`;
