// إعداد اختبار تطبيق نور — v1 على قرار اللجنة
const fs = require('fs');
const url = process.env.NOOR_URL || (fs.existsSync('/tmp/preview-url.txt') ? fs.readFileSync('/tmp/preview-url.txt', 'utf8').trim() : '');

module.exports = {
  name: 'noor',
  url,
  out: 'runs/noor-wt',
  locale: 'ar-EG',
  dir: 'rtl',
  sizes: [
    { width: 360, height: 740, name: '360x740 (breakpoint صغير)' },
    { width: 390, height: 844, name: '390x844 (شائع)' },
    { width: 768, height: 1024, name: '768x1024 (تابلت)' },
  ],
  crawl: {
    maxPages: 4,
    maxDepth: 1,
    maxDurationMs: 150000,
    sameOriginOnly: true,
    waitAfterLoadMs: 1500, appFrameWaitMs: 40000,
  },
  checks: {
    minTapTarget: 24,
    tapTargetIsGuidance: true,
    contrastMin: 4.5,
    contrastLargeMin: 3,
    captureScreenshots: true,
    a11y: true,
  },
  suppressions: [],
  failOn: 'new',
};
