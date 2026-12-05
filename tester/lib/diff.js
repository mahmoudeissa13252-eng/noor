const fs = require('fs');

function loadBaseline(p) {
  if (!p || !fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function classify(issues, baseline) {
  if (!baseline) return { status: 'no-baseline', summary: null };
  const baseIds = new Set((baseline.issues || []).filter(i => !i.suppressed).map(i => i.id));
  const prevFixed = new Set(baseline.fixedIds || []);
  const currentIds = new Set(issues.filter(i => !i.suppressed).map(i => i.id));
  let nNew = 0, nPersist = 0, nRegressed = 0;
  for (const i of issues) {
    if (i.suppressed) continue;
    if (!baseIds.has(i.id)) { i.status = prevFixed.has(i.id) ? 'regressed' : 'new'; if (i.status === 'regressed') nRegressed++; else nNew++; }
    else { i.status = 'persistent'; nPersist++; }
  }
  const fixedIds = [...baseIds].filter(id => !currentIds.has(id));
  return {
    status: 'compared',
    summary: { new: nNew, persistent: nPersist, regressed: nRegressed, fixed: fixedIds.length },
    fixedIds,
  };
}

module.exports = { loadBaseline, classify };
