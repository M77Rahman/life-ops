// Blocks personal data from being committed. Checks added lines, file names and who
// the commit says it's from. With --message <file> it checks a message. With a range,
// like main...HEAD, it checks commits already made. Reports where, never what.
// Your own words to block go in .git/info/privacy-words (one per line). That file
// is inside .git, so it can't be committed.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const PATTERNS = [
  ['email address', /\b(?!noreply@)[\w.+-]+@(?!example\.|users\.noreply)[\w-]+\.[a-z]{2,}\b/i],
  ['session link', /claude\.ai\/(?:code|chat)\/\w|claude-(?:session)/i],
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
// Everyone can see who a commit is from, so only a no-reply address will do.
const NO_REPLY = /^(noreply@[\w.-]+|[^@\s]+@users\.noreply\.github\.com)$/i;
const who = (at, name, email) => [...(NO_REPLY.test(email) ? [] : [`${at}: an email address that isn’t a no-reply one`]), ...problems(name).map(p => `${at}: ${p} in the name`)];
const lines = (at, text) => text.split('\n').flatMap((l, i) => problems(l).map(p => `${at} line ${i + 1}: ${p}`));

if (import.meta.url === `file://${process.argv[1]}`) {
  const found = [], m = process.argv.indexOf('--message');
  if (m > 0) found.push(...lines('message', readFileSync(process.argv[m + 1], 'utf8').split('\n').filter(l => !l.startsWith('#')).join('\n')));
  else {
    const range = process.argv[2] ? [process.argv[2]] : ['--cached'];
    if (process.argv[2]) for (const c of git('log', '--format=%h%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x1e', range[0].replace('...', '..')).split('\x1e').map(c => c.trimStart()).filter(Boolean)) {
      const [id, an, ae, cn, ce, body] = c.split('\0'); found.push(...who(`commit ${id}, author`, an, ae), ...who(`commit ${id}, committer`, cn, ce), ...lines(`commit ${id}, message`, body));
    }
    else for (const k of ['author', 'committer']) { const [, name, email] = /^(.*) <(.*)> /.exec(git('var', `GIT_${k.toUpperCase()}_IDENT`)) ?? [, '', '']; found.push(...who(`the commit’s ${k} (git config user.name and user.email)`, name, email)); }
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
  if (found.length) { console.error(`Possible personal data.${m > 0 || process.argv[2] ? '' : ' Nothing committed.'}\n  ${found.join('\n  ')}`); process.exit(1); }
  console.log(`Privacy check passed (${words.length} private words loaded).`);
}
