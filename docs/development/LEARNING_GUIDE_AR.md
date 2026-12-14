# دليل التعلّم

1. ابدأ بقراءة [خريطة الطريق](../ROADMAP.md) و[بنية النظام](../architecture/SYSTEM_ARCHITECTURE.md). تعرّف على npm workspaces ودور كل package.
2. في Phase 01، ارسم مسار طلب HTTP من `node:http` إلى Router ثم Handler. جرّب شرح دور Middleware وكيف يُعاد خطأ موحّد.
3. في Phase 02، ادرس PostgreSQL وParameterized SQL وTransactions. فسّر كيف تسجّل أداة Migrations التغييرات بالترتيب.
4. في Phase 03، تعلّم كيف تربط Session المستخدم بالطلب، وكيف تحمي CSRF tokens عمليات تغيير الحالة.
5. في Phase 05، جرّب تدفّق واجهة React من لوحة المفاتيح، وراجع أثر `lang` و`dir` على العربية والإنجليزية.
6. في Phase 06، احسب TF-IDF وCosine Similarity لثلاث وثائق صغيرة، وقارن أثر Normalization على ترتيب النتائج. راجع [خطة NLP](../research/NLP_ROADMAP.md).

## تجربة Phase 01

شغّل الخادم باتباع [دليل التطوير](DEVELOPMENT_GUIDE.md)، ثم اطلب `GET /health`. تؤكد إجابة Liveness أن عملية Node.js قادرة على استقبال الطلبات. ينشئ Server معرّف Request ID، وتحيط Middleware بتنفيذ Router باستخدام `await next()`. يطابق Router طريقة الطلب والمسار ويجهّز Path Parameters وQuery Parameters للـ Handler. جرّب مساراً غير موجود وقارن قيمة `X-Request-Id` مع `requestId` في JSON Error. جرّب أيضاً Ctrl+C لملاحظة بداية Graceful Shutdown.
