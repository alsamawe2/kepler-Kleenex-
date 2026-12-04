# الأمان
- الاعتماد على **RLS في Supabase** (لا مفتاح service_role في الواجهة) وCSP في الصفحات.
- لوحة `admin.html` تتطلب تسجيل دخول وإيميلًا ضمن قائمة المسموح بها في قاعدة البيانات؛ لا تعتمد على إخفاء الرابط.
- فعّل 2FA على GitHub وSupabase، وSecret scanning، وحماية فرع `main`.
- للإبلاغ عن ثغرة: kkbb.iraq@gmail.com
