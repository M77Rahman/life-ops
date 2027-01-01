// Every section, its icon, and the stage that builds it. `locked` needs the passcode (Mind locks
// some of its own pages).
export const SECTIONS = [
  { id: 'today', title: 'Today', stage: 2 },
  { id: 'plan', title: 'Plan', stage: 2 },
  { id: 'journal', title: 'Journal', stage: 2, locked: true },
  { id: 'deen', title: 'Deen', stage: 3 },
  { id: 'body', title: 'Body', stage: 6 },
  { id: 'habits', title: 'Habits', stage: 5 },
  { id: 'routine', title: 'Routine', stage: 5 },
  { id: 'mind', title: 'Mind', stage: 7 },
  { id: 'money', title: 'Money', stage: 8, locked: true },
  { id: 'life', title: 'Life', stage: 9 },
  { id: 'review', title: 'Sunday review', stage: 10, locked: true },
];
export const TABS = ['today', 'plan', 'deen', 'body'];
