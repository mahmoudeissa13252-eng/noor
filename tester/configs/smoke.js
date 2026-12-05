const fs = require('fs');
const url = process.env.NOOR_URL || fs.readFileSync('/tmp/preview-url.txt', 'utf8').trim();
module.exports = {
  name: 'noor-smoke', profile: 'runs/profile', url, out: 'runs/smoke', locale: 'ar-EG', dir: 'rtl',
  sizes: [{ width: 390, height: 844, name: '390x844' }],
  crawl: { maxPages: 3, maxDepth: 1, maxDurationMs: 90000, sameOriginOnly: true, waitAfterLoadMs: 1500, appFrameWaitMs: 20000, settleTimeoutMs: 15000 },
  checks: { a11y: true, captureScreenshots: true, videoOnFailure: false },
  failOn: 'none',
};
