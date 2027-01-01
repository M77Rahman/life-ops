const light = matchMedia('(prefers-color-scheme: light)');
let choice = 'dark';
export function applyTheme(v) {
  choice = v;
  const t = v === 'auto' ? (light.matches ? 'light' : 'dark') : v;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t === 'light' ? '#16362a' : '#101413';
}
light.addEventListener('change', () => applyTheme(choice));
