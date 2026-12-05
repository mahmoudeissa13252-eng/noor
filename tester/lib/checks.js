// Browser-side page checks. Runs inside page.evaluate — must be self-contained.
function pageChecks(opts) {
  const issues = [];
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const AR = /[\u0600-\u06FF]/;

  const vis = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const txtOf = (el) => (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);

  const pathOf = (el) => {
    if (!el || el.nodeType !== 1) return 'html';
    if (el.dataset && el.dataset.testid) return `[data-testid="${el.dataset.testid}"]`;
    const parts = [];
    let cur = el, depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4 && cur !== document.body) {
      let p = cur.tagName.toLowerCase();
      if (cur.id) { parts.unshift(`${p}#${cur.id}`); break; }
      const cls = (cur.className && typeof cur.className === 'string') ? cur.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      if (cls) p += '.' + cls;
      const parent = cur.parentElement;
      if (parent) {
        const same = [...parent.children].filter(c => c.tagName === cur.tagName);
        if (same.length > 1) p += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(p);
      cur = cur.parentElement; depth++;
    }
    return parts.join(' > ') || 'body';
  };

  const add = (check, o) => issues.push({
    check,
    severity: o.severity || 'warning',
    confidence: o.confidence == null ? 0.9 : o.confidence,
    selector: o.selector || '',
    text: o.text || '',
    rect: o.rect || null,
    detail: o.detail || '',
    fix: o.fix || '',
  });

  // --- stuck on a loading state -------------------------------------------
  const bodyText = (document.body && document.body.innerText || '').replace(/\s+/g, ' ').trim();
  if (/جار[يٍ] التحميل|loading…|loading\.\.\.|please wait/i.test(bodyText) && bodyText.length < 200) {
    add('stuck-loading', {
      severity: 'error', confidence: 0.85, selector: 'body',
      detail: 'الصفحة واقفة على حالة تحميل بعد انتهاء مهلة الانتظار — المحتوى مظهرش',
      fix: 'راجع مصدر البيانات اللي التطبيق مستنيه (شبكة/API/تهيئة) ووفّر حالة فشل واضحة مع إعادة محاولة',
    });
  }

  // --- mobile viewport meta ------------------------------------------------
  const vp = document.querySelector('meta[name="viewport"]');
  if (!vp) add('viewport-meta', {
    severity: 'error', confidence: 0.95, selector: 'head',
    detail: `مفيش meta viewport — المتصفح بيرسم الصفحة بعرض ${document.documentElement.clientWidth}px بدل عرض الشاشة`,
    fix: 'أضف <meta name="viewport" content="width=device-width, initial-scale=1">',
  });
  else if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/.test(vp.getAttribute('content') || '')) add('viewport-zoom-blocked', {
    severity: 'warning', confidence: 0.9, selector: 'meta[name="viewport"]',
    detail: 'إعداد viewport بيمنع التكبير (user-scalable=no / maximum-scale=1)',
    fix: 'شيل منع التكبير عشان الوصول',
  });

  // --- horizontal overflow -------------------------------------------------
  const docOver = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (docOver > 1) {
    const offenders = [];
    document.querySelectorAll('body *').forEach((el) => {
      if (!vis(el)) return;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) {
        if (r.width >= vw * 0.5 || (r.right - vw) > 8 || r.left < -8) offenders.push(el);
      }
    });
    offenders.slice(0, 6).forEach((el) => add('overflow-x', {
      severity: 'error', confidence: 0.95, selector: pathOf(el), text: txtOf(el), rect: rectOf(el),
      detail: `الصفحة أعرض من الشاشة بـ${Math.round(docOver)}px؛ العنصر بيخرج ${Math.round(el.getBoundingClientRect().right - vw)}px بره الشاشة`,
      fix: 'حدد max-width:100% وbox-sizing:border-box، وشيل العرض الثابت الأكبر من الشاشة أو خليه يلف',
    }));
  }

  // --- clipped text --------------------------------------------------------
  document.querySelectorAll('body *').forEach((el) => {
    if (el.children.length || !vis(el)) return;
    const t = txtOf(el);
    if (!t) return;
    const s = getComputedStyle(el);
    if (!/hidden|clip/.test(s.overflow + s.overflowX + s.overflowY)) return;
    if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
      add('text-clipped', {
        severity: 'error', confidence: 0.85, selector: pathOf(el), text: t, rect: rectOf(el),
        detail: `نص مقصوص: المحتوى ${el.scrollWidth}px والعرض الظاهر ${el.clientWidth}px`,
        fix: 'استخدم line-clamp مع tooltip، أو وسّع العنصر، أو لف النص بدل القص',
      });
    }
  });

  // --- tap targets ---------------------------------------------------------
  const tapSel = 'a[href],button,[role="button"],input[type="submit"],input[type="button"],select,[onclick]';
  document.querySelectorAll(tapSel).forEach((el) => {
    if (!vis(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width < opts.minTapTarget || r.height < opts.minTapTarget) {
      add('tap-target', {
        severity: opts.tapTargetIsGuidance ? 'warning' : 'error',
        confidence: 0.9, selector: pathOf(el), text: txtOf(el) || el.getAttribute('aria-label') || '', rect: rectOf(el),
        detail: `هدف لمس ${Math.round(r.width)}×${Math.round(r.height)}px (الحد المقترح ${opts.minTapTarget}px)`,
        fix: 'كبّر المساحة القابلة للضغط لـ44×44px على الأقل (أو أضف padding شفاف حول العنصر)',
      });
    }
  });

  // --- images without alt / failed images ----------------------------------
  document.querySelectorAll('img').forEach((img) => {
    if (!vis(img)) return;
    if (!img.hasAttribute('alt')) add('img-alt', {
      severity: 'warning', confidence: 0.9, selector: pathOf(img), rect: rectOf(img),
      detail: `صورة بدون alt: ${(img.currentSrc || img.src || '').split('/').pop()}`,
      fix: 'أضف alt وصفي، أو alt="" لو الصورة زخرفية',
    });
    if (img.complete && img.naturalWidth === 0) add('asset-failed', {
      severity: 'error', confidence: 0.95, selector: pathOf(img), rect: rectOf(img),
      detail: `صورة فشل تحميلها: ${(img.currentSrc || img.src || '').slice(0, 120)}`,
      fix: 'تأكد إن مسار الصورة موجود ومرفوع، أو استخدم placeholder مع onerror',
    });
  });

  // --- contrast ------------------------------------------------------------
  const parse = (s) => {
    const m = String(s).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const bgOf = (el) => {
    let cur = el, confidence = 0.95;
    while (cur && cur !== document.documentElement) {
      const s = getComputedStyle(cur);
      if (s.backgroundImage && s.backgroundImage !== 'none') confidence = 0.5;
      const c = parse(s.backgroundColor);
      if (c && c.a >= 0.95) return { c, confidence };
      if (c && c.a > 0.05) confidence = Math.min(confidence, 0.6);
      cur = cur.parentElement;
    }
    return { c: { r: 255, g: 255, b: 255, a: 1 }, confidence: Math.min(confidence, 0.6) };
  };
  const contrastDone = new Set();
  document.querySelectorAll('body *').forEach((el) => {
    if (el.children.length || !vis(el)) return;
    const t = txtOf(el);
    if (!t || t.length < 2) return;
    const s = getComputedStyle(el);
    const fg = parse(s.color);
    if (!fg) return;
    const bg = bgOf(el);
    const L1 = lum(fg), L2 = lum(bg.c);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(s.fontSize);
    const bold = Number(s.fontWeight) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const min = large ? opts.contrastLargeMin : opts.contrastMin;
    if (ratio < min) {
      const key = pathOf(el) + t;
      if (contrastDone.has(key)) return;
      contrastDone.add(key);
      const gradient = bg.confidence < 0.8;
      add('contrast', {
        severity: gradient ? 'info' : (ratio < min - 1 ? 'error' : 'warning'),
        confidence: Math.round(bg.confidence * 100) / 100,
        selector: pathOf(el), text: t, rect: rectOf(el),
        detail: gradient
          ? `تباين تقديري ${ratio.toFixed(2)}:1 على خلفية متدرجة/صورة — محتاج تأكيد بصري (${Math.round(size)}px)`
          : `تباين ${ratio.toFixed(2)}:1 (المطلوب ${min}:1) — ${Math.round(size)}px`,
        fix: 'غمّق لون النص أو افتح الخلفية لحد ما توصل النسبة المطلوبة',
      });
    }
  });

  // --- RTL geometry --------------------------------------------------------
  const pageDir = getComputedStyle(document.documentElement).direction;
  if (opts.dir === 'rtl' && pageDir !== 'rtl') add('rtl', {
    severity: 'error', confidence: 1, selector: 'html',
    detail: `اتجاه الصفحة ${pageDir} بدل rtl`, fix: 'اضبط dir="rtl" وlang="ar" على html',
  });
  document.querySelectorAll('body *').forEach((el) => {
    if (!vis(el)) return;
    const t = txtOf(el);
    if (!t || !AR.test(t)) return;
    const s = getComputedStyle(el);
    if (s.direction === 'ltr' && el.children.length === 0) add('rtl-element', {
      severity: 'warning', confidence: 0.7, selector: pathOf(el), text: t, rect: rectOf(el),
      detail: 'نص عربي داخل عنصر اتجاهه ltr', fix: 'شيل direction:ltr أو خليه inherit من الصفحة',
    });
    if (s.textAlign === 'left' && el.children.length === 0 && el.getBoundingClientRect().width > 80) add('rtl-align', {
      severity: 'info', confidence: 0.5, selector: pathOf(el), text: t, rect: rectOf(el),
      detail: 'محاذاة يسار لنص عربي في حاوية عريضة', fix: 'text-align: start/right',
    });
  });

  // --- fixed overlays covering the screen ---------------------------------
  document.querySelectorAll('body *').forEach((el) => {
    if (!vis(el)) return;
    const s = getComputedStyle(el);
    if (s.position !== 'fixed') return;
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    if (area > vw * vh * 0.35 && Number(s.zIndex || 0) >= 1) add('overlay-covering', {
      severity: 'info', confidence: 0.6, selector: pathOf(el), text: txtOf(el).slice(0, 40), rect: rectOf(el),
      detail: `عنصر ثابت بيغطي ${Math.round((area / (vw * vh)) * 100)}% من الشاشة`,
      fix: 'تأكد إنه مش بيحجب محتوى أو أزرار تحته، ووفّر طريقة لإغلاقه',
    });
  });

  return { issues, meta: { vw, vh, dir: pageDir, title: document.title, url: location.href } };
}

module.exports = { pageChecks };
