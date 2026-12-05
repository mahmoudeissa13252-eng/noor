#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { run } = require('../lib/run');
const { loadBaseline, classify } = require('../lib/diff');
const { html, junit } = require('../lib/report');

function parse(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) out[k] = true;
      else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

async function main() {
  const args = parse(process.argv.slice(2));
  const cmd = args._[0] || 'run';
  if (cmd === 'help' || args.help) {
    console.log(`wt — أداة اختبار تطبيقات الويب (مجانية)

الاستخدام:
  wt run --config configs/app.js [--out dir] [--baseline prev.json] [--fail-on new|any|none]

الخيارات:
  --config     ملف الإعداد (إجباري)
  --out        مجلد النتائج (افتراضي من الإعداد)
  --baseline   نتيجة تشغيل سابق للمقارنة
  --fail-on    new (افتراضي) | any | none
  --json       طباعة ملخص JSON على stdout
أكواد الخروج: 0 نجاح، 1 عيوب جديدة/فشل، 2 خطأ تشغيل`);
    return 0;
  }
  if (cmd !== 'run') { console.error(`أمر غير معروف: ${cmd}`); return 2; }
  if (!args.config) { console.error('محتاج --config'); return 2; }

  let result, cfg, out;
  try {
    ({ result, cfg, out } = await run(args.config));
  } catch (e) {
    console.error('فشل التشغيل:', e.message);
    return 2;
  }
  if (args.out) out = path.resolve(args.out);
  fs.mkdirSync(out, { recursive: true });

  const baseline = loadBaseline(args.baseline);
  const diff = classify(result.issues, baseline);
  result.diffSummary = diff.summary;
  result.fixedIds = diff.fixedIds || [];

  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 1));
  fs.writeFileSync(path.join(out, 'report.html'), html(result, cfg));
  fs.writeFileSync(path.join(out, 'junit.xml'), junit(result, cfg));

  const failOn = args['fail-on'] || cfg.failOn || 'new';
  const active = result.issues.filter(i => !i.suppressed && i.severity === 'error');
  const newOnes = active.filter(i => !i.status || i.status === 'new' || i.status === 'regressed');
  let code = 0;
  if (failOn === 'any' && active.length) code = 1;
  if (failOn === 'new' && newOnes.length) code = 1;

  const summary = {
    name: cfg.name,
    pages: result.pages.length,
    sizes: cfg.sizes.length,
    counts: result.counts,
    diff: diff.summary,
    flaky: result.flaky.length,
    failOn,
    exitCode: code,
    out,
    report: path.join(out, 'report.html'),
  };
  if (args.json) console.log(JSON.stringify(summary, null, 1));
  else {
    console.log(`\n${cfg.name}: ${result.pages.length} صفحة × ${cfg.sizes.length} مقاس`);
    console.log(`أخطاء ${result.counts.error} · تحذيرات ${result.counts.warning} · ملاحظات ${result.counts.info} · غير مستقرة ${result.flaky.length}`);
    if (diff.summary) console.log(`مقارنة: جديد ${diff.summary.new} · مستمر ${diff.summary.persistent} · رجع ${diff.summary.regressed} · اتصلح ${diff.summary.fixed}`);
    console.log(`التقرير: ${path.join(out, 'report.html')}`);
    console.log(`الخروج: ${code} (fail-on=${failOn})`);
  }
  return code;
}

main().then(c => process.exit(c)).catch(e => { console.error(e); process.exit(2); });
