import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import uz from './locales/uz.json';
import ru from './locales/ru.json';
import en from './locales/en.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      uz: { translation: uz },
      ru: { translation: ru },
      en: { translation: en },
    },
    // Asosiy til — o'zbekcha. Brauzer tiliga qaramaymiz (ko'p telefonlar inglizcha sozlangan),
    // faqat foydalanuvchining o'zi tanlagan tilini eslab qolamiz.
    lng: localStorage.getItem('hb_lang') || 'uz',
    supportedLngs: ['uz', 'ru', 'en'],
    fallbackLng: 'uz',
    detection: { order: ['localStorage'], lookupLocalStorage: 'hb_lang', caches: ['localStorage'] },
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
  });

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

// Set initial lang
document.documentElement.lang = i18n.language || 'uz';

export default i18n;
