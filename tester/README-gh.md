# أداة اختبار التطبيقات (wt)

أداة مجانية بتشتغل بـ Node + Playwright + axe-core، بتفحص أي تطبيق ويب على مقاسات موبايل وتطلع تقرير HTML.

## التشغيل
```
npm i
node bin/wt.js run --config configs/noor.js --out runs/latest
```
- `configs/noor.js` بيقرأ الرابط من `NOOR_URL` أو من `/tmp/preview-url.txt`.
- `--fail-on new` بيرجّع كود خروج 1 لو ظهرت مشكلة جديدة مقارنة بآخر تشغيل.
- التقرير: `runs/latest/report.html`

## إيه اللي بتقيسه
تباين الألوان، أحجام أهداف اللمس، اتجاه الصفحة واللغة، axe-core للوصولية، صور/أصول مكسورة، تمرير أفقي، حالات تحميل عالقة، تحدي بوت، مقارنة مع baseline، وتحديد الاختبارات غير المستقرة.
