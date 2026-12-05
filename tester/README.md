# wt — أداة اختبار تطبيقات الويب (مجانية)

اختبار آلي لتطبيقات الويب على الموبايل: زحف آمن للقراءة فقط، فحوصات واجهة/وصول/شبكة، تقرير HTML عربي مستقل، ومقارنة بين التشغيلات.

## التشغيل
```bash
node bin/wt.js run --config configs/app.js [--out runs/x] [--baseline runs/prev/results.json] [--fail-on new|any|none]
```
أكواد الخروج: 0 = مفيش جديد، 1 = فيه عيوب جديدة/فشل، 2 = خطأ تشغيل.

## الإعداد (config)
- `name`, `url`, `out`, `locale`, `dir`
- `sizes[]`: `{width,height,name}` — ٣-٤ مقاسات تمثل breakpoints
- `crawl`: `maxPages`, `maxDepth`, `maxDurationMs`, `sameOriginOnly`, `allowHosts`, `denyHosts`, `denyPatterns`, `waitAfterLoadMs`, `settleTimeoutMs`, `appFrameWaitMs`, `challengeCooldownMs`
- `checks`: `minTapTarget`, `tapTargetIsGuidance`, `contrastMin`, `contrastLargeMin`, `captureScreenshots`, `videoOnFailure`, `maxVideoBytes`, `a11y`
- `retries.attempts`, `suppressions[]` (`{check, selector?, reason, expires}`), `failOn`

## الفحوصات
overflow أفقي · نص مقصوص · أهداف لمس · صور بدون alt وصور فاشلة · تباين بدرجة ثقة (خلفية متدرجة = تقديري) · RTL (صفحة/عناصر/محاذاة) · عنصر ثابت بيغطي الشاشة · meta viewport ومنع التكبير · واقف على التحميل · أخطاء console/JS/شبكة/HTTP · axe-core (WCAG 2 A/AA) · عيوب بيئة (تحدي Cloudflare / توكن معاينة منتهي)

## الناتج
`results.json` + `report.html` (عربي RTL مستقل) + `junit.xml` + `shots/` + `videos/`

## حالات معروفة
- تطبيقات Files بتشتغل جوه iframe من `*.instinctusercontent.com`؛ الأداة بتلقط إطار التطبيق تلقائيًا.
- لو الإطار مش بيوصل للمحتوى (بيفضل «جارٍ التحميل») فده غالبًا لأن التطبيق محتاج شلّ الصفحة الأصلي (بيانات من الأب) — لازم يتقاس من رابط الشلّ مش من رابط الإطار مباشرة.
- `files.instinct.com` بيعرض Cloudflare Turnstile للمتصفح الآلي لما نتضرب بسرعة؛ الحل: UA موبايل + `--disable-blink-features=AutomationControlled` + انتظار وإعادة تحميل مرة واحدة.

## ملاحظة Cloudflare (٥ ديسمبر)
`files.instinct.com` بيحجب المتصفح الآلي (Turnstile) حتى مع UA موبايل و`--disable-blink-features=AutomationControlled`، وحتى مع Chrome مرئي تحت Xvfb، وحتى مع بروفايل دائم وتباعد زمني. لما يحصل ده الأداة بتوقف الزحف فورًا وبتسجل «تحدي Cloudflare» في التقرير بدل ما تقيس شلّ الصفحة.
بدائل: رابط للتطبيق مش ورا التحدي، أو تشغيل الأداة من جهاز/شبكة تانية (`xvfb-run -a node bin/wt.js run --config ...` أو `headed: true`).
