// Hash routes ("#/settings/backup") work offline and under /life-ops/.
export const currentRoute = () => (location.hash.replace(/^#\/?/, '') || 'today').split('/').map(decodeURIComponent);
export const go = path => { location.hash = `#/${path}`; };
