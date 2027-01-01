// The one data model for every section. Every record has a text `id`.
// One-per-day records use fixed ids such as "2030-01-02|fajr", so a double tap
// writes the same record twice instead of making two.
//
// MIGRATION RULE: never edit a step that has shipped. Add a new step at the end.
// A step may have:
//   create  { store: [index fields] }   new stores only. Never add an index to an
//           existing store: if that rolls back, WebKit can't add it again.
//   touches [stores] + up(data)         change records; data = { store: [records] }
//   remove  [stores]                    dropped after up() has run
export const DB_NAME = 'm77-life-ops';
export const SAFETY_DB_NAME = 'm77-life-ops-safety';

// Kept on this phone only: never in a backup, never changed by a restore.
export const DEVICE_STORE = 'meta';
export const PHOTO_STORE = 'photos';

export const MIGRATIONS = [
  {
    to: 1,
    create: {
      // Core
      meta: [], settings: [], ticks: ['date'], photos: [], setupItems: [],
      // Today, Plan, Journal
      days: ['date'], tasks: ['date'], weeklyTargets: [], journal: ['date'], notes: ['date'],
      // Deen
      salah: ['date'], quranLog: ['date'], khatms: [], hifzPages: [], hifzReviews: ['date'],
      teacherLog: ['date'], weeklyFocus: ['date'], knowledgeLog: ['date'], fasts: ['date'], seasons: [],
      // Body
      gymPlans: [], gymBlocks: [], gymSessions: ['date'], gymSets: ['date'], measures: ['date'],
      cardio: ['date'], calorieReviews: ['date'],
      // Habits
      habits: [], habitChanges: ['date'], scorecard: [], urges: ['date'], screenTime: ['date'], boredomMenu: [],
      // Routine
      templates: [], dayPlans: ['date'], sleep: ['date'],
      // Mind
      pillarRatings: [], focusSessions: ['date'], library: [], decisions: ['date'], setbacks: ['date'], struggles: ['date'],
      // Money (whole pence)
      accounts: [], categories: [], transactions: ['date'], importBatches: [], budgets: [], bills: [],
      pots: [], potBalances: ['date'], investments: ['date'], giving: ['date'], cars: [], carEntries: ['date'],
      zakat: ['date'], netWorth: ['date'],
      // Life
      plans: [], lifeDates: ['date'], people: [], contactLog: ['date'], memories: ['date'],
      // Review
      weeklyReviews: ['date'], changes: ['date'],
    },
  },
];

export const SECTIONS = {
  Core: ['settings', 'ticks', 'photos', 'setupItems'],
  'Today, Plan, Journal': ['days', 'tasks', 'weeklyTargets', 'journal', 'notes'],
  Deen: ['salah', 'quranLog', 'khatms', 'hifzPages', 'hifzReviews', 'teacherLog', 'weeklyFocus', 'knowledgeLog', 'fasts', 'seasons'],
  Body: ['gymPlans', 'gymBlocks', 'gymSessions', 'gymSets', 'measures', 'cardio', 'calorieReviews'],
  Habits: ['habits', 'habitChanges', 'scorecard', 'urges', 'screenTime', 'boredomMenu'],
  Routine: ['templates', 'dayPlans', 'sleep'],
  Mind: ['pillarRatings', 'focusSessions', 'library', 'decisions', 'setbacks', 'struggles'],
  Money: ['accounts', 'categories', 'transactions', 'importBatches', 'budgets', 'bills', 'pots', 'potBalances', 'investments', 'giving', 'cars', 'carEntries', 'zakat', 'netWorth'],
  Life: ['plans', 'lifeDates', 'people', 'contactLog', 'memories'],
  'Sunday review': ['weeklyReviews', 'changes'],
};
