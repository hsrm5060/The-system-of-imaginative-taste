# 🚀 دليل النشر على Render (مجاني 100%)

## الخطوة 1: رفع الكود على GitHub

1. أنشئ حساب على GitHub إذا لم يكن لديك
2. أنشئ Repository جديد باسم `driver-api`
3. ارفع محتويات مجلد `deploy-render` إليه

---

## الخطوة 2: النشر على Render

1. اذهب إلى: https://render.com
2. سجل دخول بحساب GitHub
3. اضغط **"New +"** > **"Web Service"**
4. اختر الـ Repository الذي أنشأته
5. املأ الإعدادات:

| الإعداد | القيمة |
|---------|--------|
| Name | `driver-api` |
| Region | `Singapore` أو الأقرب لك |
| Branch | `main` |
| Runtime | `Node` |
| Build Command | `npm install` |
| Start Command | `node server.js` |
| Plan | **Free** ✅ |

6. اضغط **"Create Web Service"**

---

## الخطوة 3: إضافة المتغيرات

في Render Dashboard > Environment:

```
JWT_SECRET = اكتب_كلمة_سرية_طويلة_هنا
NODE_ENV = production
```

---

## الخطوة 4: إضافة Disk (مهم للبيانات!)

1. اذهب إلى **"Disks"** في الـ Service
2. اضغط **"Add Disk"**
3. الإعدادات:
   - Name: `data`
   - Mount Path: `/opt/render/project/src/data`
   - Size: `1 GB` (مجاني)

---

## الخطوة 5: منع النوم (مهم جداً!)

### الطريقة 1: UptimeRobot (مجاني)

1. اذهب إلى: https://uptimerobot.com
2. أنشئ حساب مجاني
3. اضغط **"Add New Monitor"**
4. الإعدادات:
   - Monitor Type: `HTTP(s)`
   - Friendly Name: `Driver API`
   - URL: `https://YOUR-APP.onrender.com/health`
   - Monitoring Interval: `5 minutes`
5. اضغط **"Create Monitor"**

### الطريقة 2: cron-job.org (مجاني)

1. اذهب إلى: https://cron-job.org
2. أنشئ حساب
3. أنشئ Cron Job جديد:
   - URL: `https://YOUR-APP.onrender.com/health`
   - Schedule: كل 14 دقيقة

---

## ✅ اختبار الـ API

افتح في المتصفح:
```
https://YOUR-APP.onrender.com/
```

يجب أن ترى:
```json
{
  "message": "نظام إدارة السائقين API",
  "version": "2.0",
  "status": "running"
}
```

---

## 🔐 بيانات الدخول

- **المستخدم:** `2414239299`
- **كلمة المرور:** `Aa123456@`

---

## 📱 ربط الواجهة الأمامية

عدّل ملف `.env` في مشروع الواجهة:
```
VITE_API_URL=https://YOUR-APP.onrender.com/api
```

ثم انشرها على Vercel (مجاني أيضاً)

---

## ⚠️ ملاحظات مهمة

1. ✅ **Render مجاني للأبد** - لا يحتاج بطاقة
2. ✅ **750 ساعة/شهر** - كافية لتطبيق واحد 24/7
3. ✅ **SSL مجاني** - https تلقائي
4. ⚠️ **بدون UptimeRobot** - ينام بعد 15 دقيقة
5. ✅ **مع UptimeRobot** - يبقى صاحي 24/7

---

## 🎉 مبروك!

الآن عندك API مجاني يعمل 24/7!
