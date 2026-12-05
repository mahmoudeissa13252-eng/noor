const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');
const { pageChecks } = require('./checks');

const CHROME = process.env.WT_CHROME || '/usr/bin/google-chrome';

const idOf = (issue, pageUrl) => {
  const norm = [
    issue.check,
    issue.selector || '',
    new URL(pageUrl).pathname,
    (issue.detail || '').replace(/[\d.]+/g, '#').slice(0, 80),
  ].join('|');
  return crypto.createHash('sha1').update(norm).digest('hex').slice(0, 10);
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function normalize(u) {
  const x = new URL(u);
  x.hash = '';
  return x.href.replace(/\/$/, '');
}

function shouldSkip(url, cfg) {
  const u = new URL(url);
  const base = new URL(cfg.url);
  if (cfg.crawl.sameOriginOnly && u.origin !== base.origin) return 'cross-origin';
  if ((cfg.crawl.denyHosts || []).some(h => u.hostname.includes(h))) return 'deny-host';
  if ((cfg.crawl.allowHosts || []).length && !cfg.crawl.allowHosts.some(h => u.hostname.includes(h))) return 'not-allowed';
  if ((cfg.crawl.denyPatterns || []).some(p => u.pathname.toLowerCase().includes(p))) return 'deny-pattern';
  return null;
}

async function attachCollectors(page, bag) {
  page.on('console', (m) => { if (m.type() === 'error') bag.console.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => bag.pageerror.push(String(e.message || e).slice(0, 300)));
  page.on('requestfailed', (r) => bag.failed.push(`${r.failure() && r.failure().errorText} ${r.url()}`.slice(0, 300)));
  page.on('response', (r) => { if (r.status() >= 400) bag.http.push(`${r.status()} ${r.url()}`.slice(0, 300)); });
}

async function runAxe(page, cfg) {
  if (!cfg.checks.a11y) return [];
  let axe;
  try { axe = require('axe-core'); } catch (e) { return [{ check: 'axe', severity: 'info', confidence: 1, selector: '', detail: 'axe-core غير مثبت — الفحص الوصولي متخطّى', fix: 'npm i axe-core' }]; }
  await page.addScriptTag({ content: axe.source });
  const res = await page.evaluate(async () => {
    return await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
  });
  return res.violations.map(v => ({
    check: 'axe:' + v.id,
    severity: v.impact === 'critical' || v.impact === 'serious' ? 'error' : 'warning',
    confidence: 0.9,
    selector: v.nodes[0] && v.nodes[0].target ? v.nodes[0].target.join(' ') : '',
    text: (v.nodes[0] && v.nodes[0].html || '').slice(0, 120),
    detail: v.help + ' — ' + v.nodes.length + ' عنصر',
    fix: v.description,
  }));
}


async function getAppFrame(page, waitMs) {
  if (process.env.WT_DEBUG) console.log('FRAMES n=' + page.frames().length + ' :: ' + page.frames().map(f => f.url().slice(0, 45)).join(' | '));
  const deadline = Date.now() + (waitMs || 30000);
  let best = null, bestCount = 0;
  while (Date.now() < deadline) {
    const frames = page.frames().filter(f => f !== page.mainFrame() && /^https?:/.test(f.url()) && !/challenges\.cloudflare|cloudflareinsights|recaptcha|gstatic\.com|google\.com\/recaptcha/.test(f.url()));
    const app = frames.find(f => /instinctusercontent|file-.*\.instinct/.test(f.url()));
    if (app) { try { if (await app.evaluate(() => document.querySelectorAll('*').length) >= 5) return app; } catch (e) {} }
    best = null; bestCount = 0;
    for (const f of frames) {
      try {
        const n = await f.evaluate(() => document.querySelectorAll('*').length);
        if (n > bestCount) { bestCount = n; best = f; }
      } catch (e) {}
    }
    if (best && bestCount >= 10) return best;
    await sleep(400);
  }
  if (best && bestCount >= 3) return best;
  return page.mainFrame();
}


async function waitForSettled(frame, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 8000);
  let last = -1, stable = 0;
  while (Date.now() < deadline) {
    let len = -1;
    try { len = await frame.evaluate(() => (document.body ? document.body.innerText.length : 0)); } catch (e) { return; }
    if (len === last && len > 40) { stable++; if (stable >= 2) return; } else { stable = 0; }
    last = len;
    await sleep(350);
  }
}

async function checkPage(page, cfg) {
  let frame = await getAppFrame(page, cfg.crawl.appFrameWaitMs);
  const challenged = () => frame === page.mainFrame() && page.frames().some(f => /challenges\.cloudflare|cdn-cgi\/challenge/.test(f.url()));
  if (challenged()) {
    await sleep(cfg.crawl.challengeCooldownMs || 45000);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: cfg.crawl.settleTimeoutMs }).catch(() => {});
    await sleep(cfg.crawl.waitAfterLoadMs);
    frame = await getAppFrame(page, cfg.crawl.appFrameWaitMs);
  }
  await waitForSettled(frame, cfg.crawl.settleTimeoutMs);
  const opts = {
    minTapTarget: cfg.checks.minTapTarget,
    tapTargetIsGuidance: cfg.checks.tapTargetIsGuidance,
    contrastMin: cfg.checks.contrastMin,
    contrastLargeMin: cfg.checks.contrastLargeMin,
    dir: cfg.dir,
  };
  const res = await frame.evaluate(pageChecks, opts);
  let axe = [];
  try { axe = await runAxe(frame, cfg); } catch (e) { axe = [{ check: 'axe', severity: 'info', confidence: 1, selector: '', detail: 'تعذّر تشغيل axe على الصفحة: ' + String(e.message).slice(0, 120), fix: '' }]; }
  res.meta.frameUrl = frame.url();
  res.meta.framePath = frame === page.mainFrame() ? '' : 'iframe';
  res.meta.noAppFrame = frame === page.mainFrame() && page.frames().some(f => /challenges\.cloudflare|cdn-cgi\/challenge/.test(f.url()));
  return { issues: res.issues.concat(axe), meta: res.meta };
}

async function run(configPath) {
  const { load } = require('./config');
  const cfg = load(configPath);
  const out = path.resolve(cfg.out);
  const shots = path.join(out, 'shots');
  const vids = path.join(out, 'videos');
  fs.mkdirSync(shots, { recursive: true });
  fs.mkdirSync(vids, { recursive: true });

  const startedAt = new Date();
  const ARGS = ['--no-sandbox', '--font-render-hinting=none', '--disable-blink-features=AutomationControlled', '--disable-features=IsolateOrigins,site-per-process'];
  const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  let persistent = null;
  let browser = null;
  if (cfg.profile) {
    persistent = await chromium.launchPersistentContext(path.resolve(cfg.profile), {
      executablePath: CHROME, headless: !cfg.headed, args: ARGS,
      viewport: { width: cfg.sizes[0].width, height: cfg.sizes[0].height },
      deviceScaleFactor: 2, isMobile: true, hasTouch: true, bypassCSP: true, locale: cfg.locale, userAgent: UA,
    });
    browser = persistent.browser();
  } else {
    browser = await chromium.launch({ executablePath: CHROME, headless: !cfg.headed, args: ARGS });
  }
  const browserVersion = browser ? browser.version() : 'persistent-profile';
  const env = {
    startedAt: startedAt.toISOString(),
    node: process.version,
    browser: browserVersion,
    chromePath: CHROME,
    network: 'local',
    url: cfg.url,
  };

  const pages = [];
  const allIssues = [];
  const flaky = [];
  let crawlStop = null;

  for (const size of cfg.sizes) {
    let context, page;
    if (persistent) {
      context = persistent;
      page = persistent.pages()[0] || await persistent.newPage();
      await page.setViewportSize({ width: size.width, height: size.height });
    } else {
      context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        deviceScaleFactor: 2,
        isMobile: true,
        bypassCSP: true,
        userAgent: UA,
        hasTouch: true,
        locale: cfg.locale,
        recordVideo: cfg.checks.videoOnFailure ? { dir: vids, size: { width: size.width, height: size.height } } : undefined,
      });
      page = await context.newPage();
    }
    const bag = { console: [], pageerror: [], failed: [], http: [] };
    await attachCollectors(page, bag);

    const queue = [{ url: normalize(cfg.url), depth: 0 }];
    const seen = new Set([normalize(cfg.url)]);
    const deadline = Date.now() + cfg.crawl.maxDurationMs;
    let sizeIssues = 0;

    while (queue.length && seen.size <= cfg.crawl.maxPages && Date.now() < deadline) {
      const { url, depth } = queue.shift();
      const before = { c: bag.console.length, p: bag.pageerror.length, f: bag.failed.length, h: bag.http.length };
      const rec = { url, depth, size: size.name, viewport: `${size.width}x${size.height}`, issues: [], console: [], pageerror: [], failed: [], http: [], status: 'ok', screenshot: null };

      try {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        rec.status = resp ? String(resp.status()) : 'no-response';
        await page.waitForLoadState('networkidle', { timeout: cfg.crawl.settleTimeoutMs }).catch(() => {});
        await sleep(cfg.crawl.waitAfterLoadMs);

        if (rec.status === '401' || (/lease=/.test(url) && (await page.title()).trim() === '')) {
          rec.issues.push({ id: idOf({ check: 'env-token', selector: '', detail: 'expired' }, url), check: 'env-token', severity: 'error', confidence: 1, selector: '', detail: 'بيئة: توكن المعاينة انتهت صلاحيته (٦٠ ثانية) — الصفحة دي مش صالحة للقياس', fix: 'ولّد رابط معاينة جديد قبل كل تشغيل', url });
        }

        let { issues, meta } = await checkPage(page, cfg);
        rec.meta = meta;

        // confirm once to separate flaky from real
        const errs = issues.filter(i => i.severity === 'error');
        if (errs.length && cfg.retries.attempts > 1) {
          await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
          await sleep(cfg.crawl.waitAfterLoadMs);
          const second = await checkPage(page, cfg);
          const secondKeys = new Set(second.issues.map(i => i.check + '|' + i.selector));
          const confirmed = [], flakyNow = [];
          for (const i of issues) (secondKeys.has(i.check + '|' + i.selector) ? confirmed : flakyNow).push(i);
          for (const f of flakyNow) flaky.push({ url, check: f.check, selector: f.selector, detail: f.detail });
          issues = confirmed.concat(second.issues.filter(i => !issues.some(x => x.check === i.check && x.selector === i.selector)));
        }

        if (rec.meta && rec.meta.noAppFrame) rec.issues.push({ id: idOf({ check: 'env-challenge', selector: '', detail: 'cloudflare' }, url), check: 'env-challenge', severity: 'error', confidence: 1, selector: '', detail: 'بيئة: تحدي Cloudflare منع تحميل إطار التطبيق — القياس اتعمل على شلّ الصفحة بس', fix: 'افتح الرابط في متصفح عادي أو استخدم preview جديد وباعد بين التشغيلات', url });

        if (cfg.checks.captureScreenshots) {
          const file = path.join(shots, `${size.width}x${size.height}-${new URL(url).pathname.replace(/[^\w]+/g, '_').slice(0, 40) || 'root'}.png`);
          await page.screenshot({ path: file }).catch(() => {});
          rec.screenshot = path.relative(out, file);
        }

        rec.issues = issues.map(i => ({ ...i, id: idOf(i, url), url }));
        rec.console = bag.console.slice(before.c);
        rec.pageerror = bag.pageerror.slice(before.p);
        rec.failed = bag.failed.slice(before.f);
        rec.http = bag.http.slice(before.h);
        for (const e of rec.console) rec.issues.push({ id: idOf({ check: 'console', selector: '', detail: e }, url), check: 'console', severity: 'error', confidence: 1, selector: '', detail: 'console error: ' + e, fix: 'أصلح الخطأ أو عالجه بـtry/catch', url });
        for (const e of rec.pageerror) rec.issues.push({ id: idOf({ check: 'pageerror', selector: '', detail: e }, url), check: 'pageerror', severity: 'error', confidence: 1, selector: '', detail: 'JS exception: ' + e, fix: 'أصلح الاستثناء', url });
        for (const e of rec.failed) rec.issues.push({ id: idOf({ check: 'requestfailed', selector: '', detail: e }, url), check: 'requestfailed', severity: 'error', confidence: 1, selector: '', detail: 'طلب فشل: ' + e, fix: 'راجع المسار/الشبكة', url });
        for (const e of rec.http) rec.issues.push({ id: idOf({ check: 'http-error', selector: '', detail: e }, url), check: 'http-error', severity: 'error', confidence: 1, selector: '', detail: 'استجابة خطأ: ' + e, fix: 'راجع السيرفر/المسار', url });

        if (depth < cfg.crawl.maxDepth) {
          const appFrame = await getAppFrame(page);
          const links = await appFrame.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.href)).catch(() => []);
          for (const l of links) {
            try {
              const n = normalize(l);
              if (seen.has(n) || seen.size >= cfg.crawl.maxPages) continue;
              const skip = shouldSkip(n, cfg);
              if (skip) continue;
              seen.add(n);
              queue.push({ url: n, depth: depth + 1 });
            } catch (e) {}
          }
        }
      } catch (e) {
        rec.status = 'error';
        rec.issues.push({ id: idOf({ check: 'navigation', selector: '', detail: String(e.message).slice(0, 120) }, url), check: 'navigation', severity: 'error', confidence: 1, selector: '', detail: 'فشل فتح الصفحة: ' + String(e.message).slice(0, 160), fix: 'راجع الرابط', url });
      }

      // تجميع المتكرر داخل الصفحة
      const seenD = new Map();
      rec.issues = rec.issues.filter(i => {
        const k = i.check + '|' + (i.detail || '') + '|' + (i.selector || '');
        if (seenD.has(k)) { const t = seenD.get(k); t.occurrences = (t.occurrences || 1) + 1; return false; }
        seenD.set(k, i); return true;
      });

      sizeIssues += rec.issues.filter(i => i.severity === 'error').length;
      if (rec.meta && rec.meta.noAppFrame) { crawlStop = 'توقف الزحف: تحدي Cloudflare بيمنع تحميل التطبيق'; pages.push(rec); allIssues.push(...rec.issues); break; }
      pages.push(rec);
      allIssues.push(...rec.issues);
    }

    if (queue.length) crawlStop = crawlStop || `توقف الزحف: ${queue.length} صفحة لم تُفتح (حد maxPages=${cfg.crawl.maxPages} أو maxDuration)`;

    const video = page.video && page.video();
    if (!persistent) await context.close();
    if (video) {
      const vp = await video.path().catch(() => null);
      if (vp) {
        const st = fs.statSync(vp);
        if (cfg.checks.videoOnFailure && sizeIssues > 0 && st.size <= cfg.checks.maxVideoBytes) {
          const target = path.join(vids, `${size.width}x${size.height}.webm`);
          fs.renameSync(vp, target);
          for (const p of pages.filter(p => p.viewport === `${size.width}x${size.height}`)) p.video = path.relative(out, target);
        } else {
          fs.unlinkSync(vp);
        }
      }
    }
  }

  if (persistent) await persistent.close(); else await browser.close();

  // suppressions
  const suppressions = (cfg.suppressions || []).filter(s => !s.expires || new Date(s.expires) > new Date());
  for (const i of allIssues) {
    const s = suppressions.find(x => x.check === i.check && (!x.selector || (i.selector || '').includes(x.selector)));
    if (s) { i.suppressed = true; i.suppressedReason = s.reason || ''; }
  }

  const result = {
    config: { name: cfg.name, url: cfg.url, sizes: cfg.sizes, locale: cfg.locale, failOn: cfg.failOn },
    env,
    finishedAt: new Date().toISOString(),
    pages,
    issues: allIssues,
    flaky,
    crawlStop,
    counts: count(allIssues),
  };
  return { result, cfg, out };
}

function count(issues) {
  const c = { total: 0, error: 0, warning: 0, info: 0, suppressed: 0 };
  for (const i of issues) {
    if (i.suppressed) { c.suppressed++; continue; }
    c.total++;
    c[i.severity] = (c[i.severity] || 0) + 1;
  }
  return c;
}

module.exports = { run, count };
