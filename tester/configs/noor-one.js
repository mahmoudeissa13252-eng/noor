const fs = require('fs');
const url = process.env.WT_URL || fs.readFileSync('/tmp/frame-url.txt', 'utf8').trim();
module.exports = {
  name: 'noor-390', url, out: 'runs/noor-390', locale: 'ar-EG', dir: 'rtl',
  sizes: [{ width: 390, height: 844, name: '390x844' }],
  crawl: { maxPages: 1, maxDepth: 0, maxDurationMs: 90000, sameOriginOnly: true, waitAfterLoadMs: 500, appFrameWaitMs: 8000, settleTimeoutMs: 20000, challengeCooldownMs: 1000 },
  checks: { a11y: true, captureScreenshots: true, videoOnFailure: false },
  retries: { attempts: 1 },
  failOn: 'none',
};
