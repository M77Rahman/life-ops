import { html, Card, Note } from '../ui/kit.js';

// What to set in the iPhone's own Reminders app, because this app can't notify you without a server. The
// times are where SPEC.md gives one, and otherwise only a suggestion.
const LISTS = [
  ['Every day', [
    ['Morning weigh-in', 'When you get up', 'Body, before you eat or drink.'],
    ['Night checklist', '22:15', 'Routine. It ends with tomorrow’s plan, your alarm and the phone across the room.'],
    ['Steps and Screen Time', 'With the night checklist', 'You type both in, in Body and Habits.'],
  ]],
  ['Every week', [
    ['Sunday review', 'Sunday evening', 'Review. Then the Spending review in Money.'],
    ['Back up', 'Sunday, after the review', 'Settings, then Backup and restore. It’s the only copy of your data if you lose the phone.'],
    ['Teacher log', 'The day of your lesson', 'Deen, then Hifz.'],
  ]],
  ['Every 4 weeks', [
    ['Waist', 'In the morning', 'Body. Take photos on the same day if you want them.'],
  ]],
  ['Every month', [
    ['Rate the seven pillars', 'The 1st', 'Mind. You write the evidence for each one.'],
    ['Investments and pots', 'The last day', 'Money. Type in what each one is worth now.'],
    ['Net worth', 'The last day, after those', 'Money. Save it once a month to see it move.'],
    ['Budgets', 'The 1st', 'Money. Check this month’s before you spend it.'],
  ]],
  ['Once a year', [
    ['Zakat', 'Your zakat date', 'Money. Check the nisab that day.'],
  ]],
];
export const Reminders = () => html`<p>This app can’t send you notifications. Set these once in Apple’s Reminders app and your iPhone will.</p>
  ${LISTS.map(([title, list]) => html`<${Card} class="rows" key=${title}><h2 class="row-title">${title}</h2>${list.map(([what, when, why]) => html`<div class="row" key=${what}><span class="row-text"><b>${what}</b><small>${when}</small><small>${why}</small></span></div>`)}</${Card}>`)}
  <${Card} title="How to set one"><ol class="steps"><li>Open <b>Reminders</b> and tap <b>New Reminder</b>.</li><li>Type its name, then open its details.</li><li>Turn on <b>Date</b> and <b>Time</b>.</li><li>Tap <b>Repeat</b> and choose how often.</li></ol></${Card}>
  <${Note} title="Bills, birthdays and plans">The app warns you about these on Today, but only when you open it. Put the ones you can’t miss in Calendar, with an alert.</${Note}>
  <${Note} title="Salah">The times move every day, so a fixed reminder would soon be wrong. Use an adhan app for those.</${Note}>`;
