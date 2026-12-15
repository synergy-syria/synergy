# سينرجي للتوزيع — كتالوج الجملة

الموقع الحي: https://essa332211-source.github.io/synergy-catalog-site/

كتالوج جملة عربي (RTL) يعمل كتطبيق ويب (PWA) ويشتغل أوفلاين بعد أول زيارة أونلاين، مع مزامنة المنتجات والطلبات عبر Supabase.

## كيف يُنشر الموقع

- النشر تلقائي عند كل دفع إلى `main` عبر `.github/workflows/pages.yml` (GitHub Pages).
- الصفحة المنشورة تُبنى من `synergy-catalog-images-separated.zip`، ثم تُنسخ فوقها ملفات المستودع: `admin.html` و`supabase-config.js` و`catalog-loader.js` و`manifest.webmanifest` و`sw.js` و`supabase-sync.js`.
- لذلك تعديل `index.html` في المستودع وحده لا يصل للزبائن؛ التحسينات التي تصل فعليًا تكون في `supabase-sync.js` أو `catalog-loader.js` أو `admin.html` أو `sw.js`.

## ملاحظات مهمة

- المنتجات المخفية (`isHidden`) لا تظهر للزبائن في العرض والبحث، وتبقى ظاهرة للإدارة والمندوب.
- سعر الصرف الافتراضي للزبائن يُضبط من `supabase-sync.js`؛ تغييره في لوحة الإدارة وحده لا يصل للزبائن.
- لا تحذف `admin-panel-package.zip` ولا ملفات SQL دون التأكد أن النشر لا يحتاجها.
