// Blocks personal data from being committed. Checks added lines, file names and,
// with --message <file>, the commit message. Reports where, never what.
// Your own words to block go in .git/info/privacy-words (one per line). That file
// is inside .git, so it can't be committed.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const PATTERNS = [
  ['email address', /\b(?!noreply@)[\w.+-]+@(?!example\.|users\.noreply)[\w-]+\.[a-z]{2,}\b/i],
  ['session link', /claude\.ai\/(?:code)|claude-(?:session)/i],
  ['sort code', /\b\d{2}-\d{2}-\d{2}\b/],
  ['UK phone number', /(?:\+44\s?|\b0)7\d{3}\s?\d{3}\s?\d{3}\b/],
  ['card or account number', /\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b|\baccount(?: number)?\W{1,3}\d{8}\b/i],
  ['money figure', /£\s?\d/],
  ['body weight', /\b\d{2,3}\.\d{1,2}\s?kg\b/i],
];
const FILES = /(^|\/)private\/|\.private\.json$|life-ops-(setup|backup)[^/]*\.(json|zip)$|\.lifeops$|\.(heic|jpe?g|pdf|docx?|xlsx?)$/i;

const wordFile = join(git('rev-parse', '--absolute-git-dir').trim(), 'info/privacy-words');
const words = existsSync(wordFile) ? readFileSync(wordFile, 'utf8').split('\n').map(w => w.trim().toLowerCase()).filter(Boolean) : [];
export function problems(text, list = words) {
  const low = text.toLowerCase();
  return [...PATTERNS.filter(([, re]) => re.test(text)).map(([n]) => n), ...(list.some(w => low.includes(w)) ? ['a word from your private list'] : [])];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const found = [], m = process.argv.indexOf('--message');
  if (m > 0) readFileSync(process.argv[m + 1], 'utf8').split('\n').filter(l => !l.startsWith('#')).forEach((l, i) => problems(l).forEach(p => found.push(`commit message line ${i + 1}: ${p}`)));
  else {
    const range = process.argv[2] ? [process.argv[2]] : ['--cached'];
    for (const f of git('diff', ...range, '--name-only', '--diff-filter=d').split('\n').filter(Boolean)) {
      if (FILES.test(f)) found.push(`${f}: private file type`);
      problems(f).forEach(p => found.push(`${f}: ${p} in the file name`));
    }
    let file = '', line = 0;
    for (const l of git('diff', ...range, '-U0', '--no-color', '--diff-filter=d').split('\n')) {
      if (l.startsWith('+++ ')) file = l.slice(6);
      else if (l.startsWith('@@')) line = +l.match(/\+(\d+)/)[1];
      else if (l.startsWith('+')) { if (!file.startsWith('vendor/')) problems(l.slice(1)).forEach(p => found.push(`${file}:${line}: ${p}`)); line++; }
    }
  }
  if (found.length) { console.error('Possible personal data. Nothing committed.\n  ' + found.join('\n  ')); process.exit(1); }
  console.log(`Privacy check passed (${words.length} private words loaded).`);
}
