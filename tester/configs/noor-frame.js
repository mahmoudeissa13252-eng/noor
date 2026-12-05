const fs = require('fs');
const url = process.env.WT_URL || fs.readFileSync('/tmp/frame-url.txt', 'utf8').trim();
module.exports = {
  name: 'noor-frame', url, out: 'runs/noor-frame1', locale: 'ar-EG', dir: 'rtl',
  sizes: [
    { width: 360, height: 740, name: '360x740' },
    { width: 390, height: 844, name: '390x844' },
    { width: 768, height: 1024, name: '768x1024' },
  ],
  crawl: { maxPages: 1, maxDepth: 0, maxDurationMs: 60000, sameOriginOnly: true, waitAfterLoadMs: 1200, appFrameWaitMs: 8000, challengeCooldownMs: 1000 },
  checks: { a11y: true, captureScreenshots: true, videoOnFailure: false },
  retries: { attempts: 1 },
  failOn: 'none',
};
