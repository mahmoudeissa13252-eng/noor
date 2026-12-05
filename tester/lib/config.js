const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  name: 'app',
  url: '',
  out: 'runs/latest',
  headed: false,
  locale: 'ar-EG',
  dir: 'rtl',
  sizes: [
    { width: 360, height: 740, name: '360x740 baseline' },
    { width: 390, height: 844, name: '390x844 baseline' },
    { width: 768, height: 1024, name: '768x1024 tablet' },
  ],
  crawl: {
    maxPages: 12,
    maxDepth: 2,
    maxDurationMs: 240000,
    sameOriginOnly: true,
    allowHosts: [],
    denyHosts: [],
    denyPatterns: ['logout', 'signout', 'delete', 'checkout', 'pay', 'subscribe', 'unsubscribe'],
    waitAfterLoadMs: 900,
    settleTimeoutMs: 8000,
    appFrameWaitMs: 30000,
    challengeCooldownMs: 45000,
  },
  checks: {
    minTapTarget: 24,
    tapTargetIsGuidance: true,
    contrastMin: 4.5,
    contrastLargeMin: 3,
    maxVideoBytes: 40 * 1024 * 1024,
    videoOnFailure: true,
    captureScreenshots: true,
    a11y: true,
  },
  retries: { attempts: 2, flakyWindowMs: 0 },
  suppressions: [],
  failOn: 'new',
};

function deepMerge(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra)) return extra === undefined ? base : extra;
  if (typeof base !== 'object' || base === null) return extra === undefined ? base : extra;
  if (typeof extra !== 'object' || extra === null) return base;
  const out = { ...base };
  for (const k of Object.keys(extra)) out[k] = deepMerge(base[k], extra[k]);
  return out;
}

function load(configPath) {
  const abs = path.resolve(configPath);
  if (!fs.existsSync(abs)) throw new Error(`config not found: ${abs}`);
  delete require.cache[abs];
  const user = require(abs);
  const cfg = deepMerge(DEFAULTS, user);
  if (!cfg.url) throw new Error('config.url is required');
  if (!/^https?:\/\//.test(cfg.url)) throw new Error('config.url must be http(s)');
  if (!Array.isArray(cfg.sizes) || !cfg.sizes.length) throw new Error('config.sizes must be a non-empty array');
  cfg.sizes = cfg.sizes.map((s, i) => ({
    width: Number(s.width), height: Number(s.height), name: s.name || `${s.width}x${s.height} #${i + 1}`,
  }));
  for (const s of cfg.sizes) if (!s.width || !s.height) throw new Error('each size needs width and height');
  return cfg;
}

module.exports = { load, DEFAULTS };
