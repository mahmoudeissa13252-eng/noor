module.exports = {
  name: 'fixture', url: process.env.WT_URL || 'http://127.0.0.1:8123/index.html',
  out: 'runs/fixture', locale: 'ar-EG', dir: 'rtl',
  sizes: [{ width: 390, height: 844, name: '390x844' }],
  crawl: { maxPages: 5, maxDepth: 1, maxDurationMs: 60000, sameOriginOnly: true, waitAfterLoadMs: 300, appFrameWaitMs: 3000 },
  checks: { a11y: true, captureScreenshots: true, videoOnFailure: false },
  failOn: 'none',
};
