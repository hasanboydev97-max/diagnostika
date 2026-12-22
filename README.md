# 🏫 Maktab Diagnostika Platformasi

Zamonaviy maktablar va o'quv markazlari uchun mo'ljallangan **Senior-level** Fullstack diagnostika platformasi. O'quvchining bilim darajasini avtomatik tahlil qilib, ota-onalar va o'qituvchilar uchun professional neyrotarmoq (Sun'iy Intellekt) xulosasi bilan birga taqdim etadi.
   
---

## 🌟 Asosiy Imkoniyatlar (Features)

- **MERN Arxitekturasi:** React (Vite) orqali yozilgan Frontend va xavfsiz Express (Node.js) Backend.
- **Ommaviy baholash (Bulk Actions):** O'qituvchilar uchun 15 yillik dasturchilar uslubida yozilgan tezkor baholash tizimi (Kategoriya bo'yicha belgilash, Invert qilish).
- **Intriga-Loading Tizimi:** Ota-onalarda psixologik ishonch uyg'otuvchi dinamik loading animatsiyasi.
- **Mukammal Hisobotlar (Summary):** PDF formatida saqlash imkoniyatiga ega, chiroyli infografikalar, radar-chart va progress panellari.
- **Xavfsiz Arxitektura:** `.env` orqali MongoDB va Cloudinary maxfiy kalitlari himoyalangan. Tizim IP yoki DNS cheklovlarini aylanib o'tuvchi to'g'ridan-to'g'ri (Direct) bazaga ulanish arxitekturasiga ega.

## 🛠️ Texnologiyalar (Tech Stack)

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React
- **Backend:** Node.js, Express, Mongoose, Multer
- **Ma'lumotlar bazasi:** MongoDB (Atlas Cloud)
- **Fayllarni saqlash:** Cloudinary (Rasmlar)
- **Sun'iy Intellekt:** Google Gemini AI API (Avtomatlashtirilgan xulosa va tavsiyalar)

---

## 🚀 Qanday ishga tushiriladi? (Qo'llanma)

Ushbu loyiha bitta papka ichida hamma narsani mujassam etgan (Monorepo uslubiga o'xshash). Siz front va back-ni alohida yurgizib ovora bo'lmaysiz.

### 1-qadam: Kutubxonalarni o'rnatish
Loyihani kompyuteringizga yuklab olgach, terminalni oching va quyidagi komandani yozing:
```bash
npm install
```

### 2-qadam: Muhit o'zgaruvchilarini sozlash (.env)
Loyiha asosiy papkasida `.env` nomli fayl yarating (agar yo'q bo'lsa) va xavfsizlik kalitlaringizni kiriting:
```env
VITE_GEMINI_API_KEY=sizning_gemini_kalitingiz

# MongoDB va Cloudinary 
MONGODB_URI=mongodb://....
CLOUDINARY_CLOUD_NAME=name
CLOUDINARY_API_KEY=key
CLOUDINARY_API_SECRET=secret
```
*(Eslatma: Xavfsizlik maqsadida bu fayl GitHub'ga yuklanmaydi, `.gitignore` da himoyalangan)*

### 3-qadam: Serverni ishga tushirish
Shunchaki terminalda quyidagi buyruqni kiriting:
```bash
npm run dev
```
Bu buyruq avtomatik ravishda **ikkovini birga** yurgizadi:
- **Backend API:** `http://localhost:5000` portida.
- **Frontend App:** `http://localhost:3000` portida.

Brauzeringizdan `http://localhost:3000` ga kiring va tizimdan zavqlaning!

---

## 👮‍♂️ Admin Panel (O'qituvchilar uchun)

O'qituvchilar tizimga kirish va o'quvchilar natijasini kiritish uchun:
- **Login:** Sahifasiga kiring.
- **ID:** qismiga `admin` so'zini yozib davom eting.
- Siz darhol Diagnostika Boshqaruv (Admin Panel) sahifasiga o'tasiz. U yerdan o'quvchilarni yaratishingiz va javoblarini belgilashingiz mumkin.

*(C) Maktab Diagnostikasi - Hamma huquqlar himoyalangan.*
