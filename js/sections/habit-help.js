import { html, Card, Note } from '../ui/kit.js';

// The App trigger and Show Alert are from Apple's Shortcuts User Guide. Its menus changed
// between iOS versions, so both ways in are given, with links to check.
const GUIDE = 'https://support.apple.com/guide/shortcuts/';
const out = (path, text) => html`<a class="source" href=${GUIDE + path} target="_blank" rel="noopener noreferrer">${text}</a>`;
export const Help = () => html`
  <p>Your iPhone can show a message the moment you open an app that pulls you in. Set it up once in Apple’s Shortcuts app.</p>
  <${Card} title="1. Start an automation"><ol class="steps"><li>Open <b>Shortcuts</b> and tap <b>Automation</b> at the bottom.</li><li>Tap <b>+</b>, or <b>New Automation</b> if it’s your first.</li></ol>
    <p class="muted">No Automation tab? On newer versions, create a shortcut, tap <b>Edit</b>, then <b>Automation</b>.</p></${Card}>
  <${Card} title="2. Choose the app"><ol class="steps"><li>Choose <b>App</b> from the list.</li><li>Tap <b>Choose</b> and pick the app. If it lets you pick several, pick them all. If not, repeat these steps for each app.</li><li>Tick <b>Is Opened</b> and leave <b>Is Closed</b> off.</li><li>Choose <b>Run Immediately</b>. If you see <b>Ask Before Running</b> instead, turn it off.</li><li>Tap <b>Next</b>.</li></ol></${Card}>
  <${Card} title="3. Write the message"><ol class="steps"><li>Choose <b>New Blank Automation</b>, or add an action if you’re already in a shortcut.</li><li>Search for <b>Show Alert</b> and add it.</li><li>Type your message. For example: “Is this what you want to be doing? Open Life Ops and tap I have an urge.”</li><li>Tap <b>Done</b>.</li></ol></${Card}>
  <${Card} title="4. Try it"><p>Open the app you chose. Your message should appear on top of it. If nothing happens, check that Run Immediately is chosen.</p></${Card}>
  <${Note} title="Don’t use Open URL for this app">A link opens in Safari, which keeps its own separate data. Open Life Ops from your Home Screen instead.</${Note}>
  <${Note} title="What it can’t do">The alert doesn’t block the app. To block it, use App Limits in Settings, then Screen Time, and ask someone you trust to set the passcode.</${Note}>
  <p class="muted small-text sources"><span>Apple’s guide: ${out('apdfbdbd7123/ios', 'Automations')} ${out('apde31e9638b/ios', 'App trigger')} ${out('apdb9661c761/ios', 'Show Alert')}</span></p>`;
