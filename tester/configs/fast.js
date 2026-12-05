const fs = require('fs');
const url = process.env.NOOR_URL || fs.readFileSync('/tmp/preview-url.txt', 'utf8').trim();
module.exports = {
  name: 'noor-fast', headed: true, profile: 'runs/profile', url, out: 'runs/noor-fast', locale: 'ar-EG', dir: 'rtl',
  sizes: [{ width: 390, height: 844, name: '390x844' }],
  crawl: { maxPages: 2, maxDepth: 1, maxDurationMs: 40000, sameOriginOnly: true, waitAfterLoadMs: 800, appFrameWaitMs: 12000, settleTimeoutMs: 6000, challengeCooldownMs: 3000 },
  checks: { a11y: true, captureScreenshots: true, videoOnFailure: false },
  retries: { attempts: 1 },
  failOn: 'none',
};
