const fs = require('fs');
const path = require('path');

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CHECK_LABEL = {
  'overflow-x': 'خروج أفقي', 'text-clipped': 'نص مقصوص', 'tap-target': 'هدف لمس صغير', 'img-alt': 'صورة بدون alt',
  'asset-failed': 'ملف فشل تحميله', contrast: 'تباين ضعيف', rtl: 'اتجاه الصفحة', 'rtl-element': 'اتجاه عنصر',
  'rtl-align': 'محاذاة نص', 'overlay-covering': 'عنصر ثابت يغطي الشاشة', console: 'خطأ console',
  pageerror: 'استثناء JS', requestfailed: 'طلب فشل', 'http-error': 'استجابة خطأ', navigation: 'فشل فتح الصفحة',
};

const shortUrl = (u) => { const s = String(u || ''); return s.length > 110 ? s.slice(0, 110) + '…' : s; };

function html(result, cfg) {
  const issues = result.issues.filter(i => !i.suppressed);
  const suppressed = result.issues.filter(i => i.suppressed);
  const byCheck = {};
  for (const i of issues) (byCheck[i.check] = byCheck[i.check] || []).push(i);
  const order = Object.keys(byCheck).sort((a, b) => byCheck[b].length - byCheck[a].length);
  const statusLabel = { new: 'جديد', persistent: 'مستمر', regressed: 'رجع', 'no-baseline': '' };
  const sevLabel = { error: 'خطأ', warning: 'تحذير', info: 'ملاحظة' };

  const card = (i) => `
    <article class="issue ${i.severity}">
      <div class="row">
        <span class="badge ${i.severity}">${sevLabel[i.severity] || i.severity}</span>
        <span class="badge conf">ثقة ${Math.round((i.confidence || 0) * 100)}%</span>
        ${i.status ? `<span class="badge st-${i.status}">${statusLabel[i.status] || i.status}</span>` : ''}
        <span class="chk">${esc(CHECK_LABEL[i.check] || i.check)}</span>
      </div>
      <div class="detail">${esc(i.detail)}</div>
      ${i.text ? `<div class="text">النص: ${esc(i.text)}</div>` : ''}
      ${i.selector ? `<code class="sel">${esc(i.selector)}</code>` : ''}
      <div class="meta">${esc(shortUrl(i.url || ''))}${i.rect ? ` · ${i.rect.w}×${i.rect.h}px` : ''}</div>
      ${i.fix ? `<div class="fix">إصلاح مقترح: ${esc(i.fix)}</div>` : ''}
    </article>`;

  const pageRows = result.pages.map(p => `
    <tr>
      <td><span class="dot ${p.issues.some(i => i.severity === 'error' && !i.suppressed) ? 'bad' : 'good'}"></span></td>
      <td class="url">${esc(shortUrl(p.url))}</td>
      <td>${esc(p.viewport)}</td>
      <td>${esc(p.status)}</td>
      <td>${p.issues.filter(i => i.severity === 'error' && !i.suppressed).length}</td>
      <td>${p.issues.filter(i => i.severity === 'warning' && !i.suppressed).length}</td>
    </tr>`).join('');

  const summary = result.diffSummary ? `
    <div class="compare">
      ${['new', 'persistent', 'regressed', 'fixed'].map(k => `<div class="cmp ${k}"><b>${result.diffSummary[k]}</b><span>${{ new: 'جديد', persistent: 'مستمر', regressed: 'رجع', fixed: 'اتصلح' }[k]}</span></div>`).join('')}
    </div>` : '';

  return `<!doctype html>
<html dir="rtl" lang="ar"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>تقرير اختبار ${esc(cfg.name)}</title>
<style>
:root{--bg:#0f1216;--card:#171c22;--line:#242c36;--txt:#e8edf3;--mut:#93a1b1;--bad:#ef4444;--warn:#f59e0b;--ok:#22c55e;--info:#38bdf8}
*{box-sizing:border-box}html,body{max-width:100%;overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;padding:20px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 10px;border-right:4px solid #3b82f6;padding-right:10px}
.sub{color:var(--mut);font-size:14px;word-break:break-all;overflow-wrap:anywhere}
.kpis{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 16px;min-width:96px}
.kpi b{display:block;font-size:22px}.kpi span{color:var(--mut);font-size:12px}
.kpi.bad b{color:var(--bad)}.kpi.warn b{color:var(--warn)}.kpi.ok b{color:var(--ok)}
table{width:100%;border-collapse:collapse;background:var(--card);border-radius:12px;overflow:hidden;font-size:14px}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right}th{color:var(--mut);font-weight:600}
td.url{word-break:break-all;font-size:12px;color:var(--mut)}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%}.dot.bad{background:var(--bad)}.dot.good{background:var(--ok)}
.issue{background:var(--card);border:1px solid var(--line);border-right-width:4px;border-radius:12px;padding:12px 14px;margin:10px 0}
.issue.error{border-right-color:var(--bad)}.issue.warning{border-right-color:var(--warn)}.issue.info{border-right-color:var(--info)}
.row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px}
.badge{font-size:11px;padding:2px 8px;border-radius:999px;background:#222b35;color:var(--mut)}
.badge.error{background:#3b1116;color:#fca5a5}.badge.warning{background:#3a2a0a;color:#fcd34d}
.badge.st-new{background:#3b1116;color:#fca5a5}.badge.st-regressed{background:#3b1116;color:#fca5a5}.badge.st-persistent{background:#222b35}
.chk{font-weight:700}
.detail{margin:4px 0}.text{color:var(--mut);font-size:14px}
.sel{max-width:100%;word-break:break-all;overflow-wrap:anywhere;display:inline-block;background:#0b0f13;border:1px solid var(--line);border-radius:6px;padding:2px 6px;font-size:12px;margin:4px 0;direction:ltr}
.meta{color:#6b7a8c;font-size:12px;direction:ltr;text-align:left;word-break:break-all;overflow-wrap:anywhere}
.fix{color:#86efac;font-size:14px;margin-top:4px}
.compare{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}
.cmp{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;text-align:center}
.cmp b{display:block;font-size:20px}.cmp.new b,.cmp.regressed b{color:var(--bad)}.cmp.fixed b{color:var(--ok)}
.cmp span{color:var(--mut);font-size:12px}
.env{color:#6b7a8c;font-size:12px;margin-top:24px;direction:ltr;text-align:left}
</style></head><body>
<h1>تقرير اختبار ${esc(cfg.name)}</h1>
<div class="sub">${esc(shortUrl(result.config.url))} · ${esc(result.env.startedAt)} · ${esc(result.config.sizes.length)} مقاس · ${esc(result.pages.length)} صفحة</div>
<div class="kpis">
  <div class="kpi bad"><b>${result.counts.error}</b><span>أخطاء</span></div>
  <div class="kpi warn"><b>${result.counts.warning}</b><span>تحذيرات</span></div>
  <div class="kpi"><b>${result.counts.info}</b><span>ملاحظات</span></div>
  <div class="kpi"><b>${result.pages.length}</b><span>صفحات</span></div>
  <div class="kpi ok"><b>${result.counts.suppressed}</b><span>متجاهَل معتمد</span></div>
</div>
${summary}
${result.flaky && result.flaky.length ? `<h2>غير مستقرة (اتأكدت إنها مش ثابتة)</h2><div class="sub">${result.flaky.length} نتيجة ظهرت مرة واختفت في إعادة المحاولة.</div>` : ''}
<h2>الصفحات</h2>
<table><thead><tr><th></th><th>الرابط</th><th>المقاس</th><th>الحالة</th><th>أخطاء</th><th>تحذيرات</th></tr></thead><tbody>${pageRows}</tbody></table>
<h2>العيوب (${issues.length})</h2>
${order.map(k => `<h3 style="margin:18px 0 6px;font-size:16px">${esc(CHECK_LABEL[k] || k)} <span class="sub">(${byCheck[k].length})</span></h3>${byCheck[k].map(card).join('')}`).join('') || '<div class="sub">مفيش عيوب 🎉</div>'}
${suppressed.length ? `<h2>متجاهَل معتمد (${suppressed.length})</h2>${suppressed.map(i => `<div class="sub">${esc(i.check)} · ${esc(i.suppressedReason)}</div>`).join('')}` : ''}
<div class="env">browser ${esc(result.env.browser)} · node ${esc(result.env.node)} · ${esc(result.finishedAt)}${result.crawlStop ? ' · ' + esc(result.crawlStop) : ''}</div>
</body></html>`;
}

function junit(result, cfg) {
  const cases = result.pages.map((p) => {
    const errs = p.issues.filter(i => i.severity === 'error' && !i.suppressed);
    const name = `${p.url} [${p.viewport}]`;
    if (!errs.length) return `  <testcase classname="${esc(cfg.name)}" name="${esc(name)}"/>`;
    return `  <testcase classname="${esc(cfg.name)}" name="${esc(name)}">\n` +
      errs.map(e => `    <failure message="${esc((e.detail || '').slice(0, 180))}">${esc(e.check + ' ' + (e.selector || '') + ' ' + (e.fix || ''))}</failure>`).join('\n') +
      `\n  </testcase>`;
  }).join('\n');
  const failures = result.pages.reduce((n, p) => n + (p.issues.some(i => i.severity === 'error' && !i.suppressed) ? 1 : 0), 0);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>\n<testsuite name="${esc(cfg.name)}" tests="${result.pages.length}" failures="${failures}" errors="0">\n${cases}\n</testsuite>\n</testsuites>\n`;
}

module.exports = { html, junit };
