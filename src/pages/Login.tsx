import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Lock, ArrowRight, Activity, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { db } from '../lib/db';
import MeshGradient from '../components/ui/MeshGradient';
import MagicButton from '../components/MagicButton';

export default function Login() {
  const mountedRef = useRef(true);
  useEffect(() => {
    return () => { mountedRef.current = false; };
  }, []);

  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  // Summary sahifasi PIN talab qilganda ?id= bilan shu yerga yo'naltiradi
  const [id, setId] = useState(() => searchParams.get('id') || '');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(-1);
  const navigate = useNavigate();

  const loadingSteps = [
    t('login.load_step1'),
    t('login.load_step2'),
    t('login.load_step3')
  ];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    // Hardcoded admin login block removed for security.
    if (!pin) {
      setError(t('login.err_no_pin'));
      return;
    }
    
    setIsLoading(true);
    
    try {
      // PIN serverda tekshiriladi (avval natija PIN bilan birga brauzerga yuborilib, shu yerda solishtirilardi)
      const result = await db.verifyResultAccess(id.trim(), pin.trim());

      if (!result) {
        setError(t('login.err_wrong_pin'));
        setIsLoading(false);
      } else {
        // Intrigue Loading Sequence
        setLoadingStep(0);
        setTimeout(() => mountedRef.current && setLoadingStep(1), 1800);
        setTimeout(() => mountedRef.current && setLoadingStep(2), 3600);
        setTimeout(() => {
          if (mountedRef.current) navigate('/summary/' + encodeURIComponent(id.trim()));
        }, 4500);
      }
    } catch (err) {
      setError(t('login.err_system'));
      setIsLoading(false);
    }
  };

  if (loadingStep >= 0) {
    return (
      <div className="min-h-screen bg-[#fdfdfd] flex flex-col items-center justify-center p-6 relative font-sans text-[#111111] overflow-hidden">
        
        <div className="z-10 w-full max-w-sm">
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="bg-white/70 backdrop-blur-xl border border-white/60 rounded-2xl p-6 md:p-8 shadow-xl"
          >
            <div className="flex flex-col items-center text-center mb-8">
              <div className="relative w-16 h-16 mb-6">
                <div className="absolute inset-0 border border-black/10 rounded-full"></div>
                <div className="absolute inset-0 border-2 border-accent rounded-full border-t-transparent animate-spin" style={{ animationDuration: '1s' }}></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-accent animate-pulse" strokeWidth={1.5} />
                </div>
              </div>
              
              <h3 className="text-lg font-medium text-black mb-2">{t('login.analyzing')}</h3>
              
              <div className="h-5 relative w-full flex justify-center">
                <AnimatePresence mode="wait">
                  <motion.p 
                    key={loadingStep}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.2 }}
                    className="text-xs font-medium text-gray-500 absolute"
                  >
                    {loadingSteps[loadingStep]}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>
            
            <div className="w-full h-[2px] bg-neutral-200 overflow-hidden">
              <motion.div 
                className="h-full bg-accent"
                initial={{ width: '0%' }}
                animate={{ width: `${((loadingStep + 1) / loadingSteps.length) * 100}%` }}
                transition={{ duration: 1.5, ease: "easeInOut" }}
              />
            </div>
          </motion.div>
        </div>

      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#111111] flex flex-col justify-center py-12 px-[15px] sm:px-6 lg:px-8 font-sans selection:bg-black selection:text-white relative overflow-hidden bg-[#fdfdfd]">
      
      <MeshGradient />
      {/* Subtle Dot Pattern Background */}
      <div className="absolute inset-0 z-0 opacity-40 pointer-events-none mix-blend-overlay" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23000000' fill-opacity='0.08' fill-rule='evenodd'%3E%3Ccircle cx='2' cy='2' r='1'/%3E%3C/g%3E%3C/svg%3E")` }}></div>
      
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="sm:mx-auto sm:w-full sm:max-w-md z-10 relative"
      >
        <button 
          onClick={() => navigate('/')} 
          className="absolute top-0 -left-12 hidden md:flex items-center justify-center p-2 text-neutral-500 hover:text-black bg-transparent transition-all hover:-translate-x-1"
          title={t('login.back_home')}
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
        </button>
        
        <div className="flex justify-center mb-6">
          <img src="/logo.png" alt="HB Ta'lim Diagnostikasi" className="h-14 md:h-18 w-auto object-contain mx-auto mb-6 md:mb-8" />
        </div>
        <h2 className="mt-2 text-center text-3xl font-medium tracking-tight text-black">
          {t('login.title')}
        </h2>
        <p className="mt-2 text-center text-sm text-gray-500">
          {t('login.subtitle')}
        </p>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
        className="mt-8 sm:mx-auto sm:w-full sm:max-w-[420px] z-10"
      >
        <div className="bg-white/60 backdrop-blur-xl py-8 px-5 sm:px-10 border-t border-white/50 md:border md:border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-2xl md:rounded-3xl relative z-10">
          <form className="space-y-6 relative z-20" onSubmit={handleLogin}>
            
            <div>
              <label htmlFor="id" className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                {t('login.label_id')}
              </label>
              <div className="mt-2 relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Search className="h-4 w-4 text-gray-500" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <input
                  id="id"
                  type="text"
                  required
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  className="block w-full rounded-xl border border-neutral-200 py-3 pl-10 text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent sm:text-sm sm:leading-6 transition-all duration-300 bg-transparent"
                  placeholder={t('login.placeholder_id')}
                />
              </div>
            </div>

            <div>
              <label htmlFor="pin" className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                {t('login.label_pin')}
              </label>
              <div className="mt-2 relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Lock className="h-4 w-4 text-gray-500" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <input
                  id="pin"
                  type={showPin ? "text" : "password"}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="block w-full rounded-xl border border-neutral-200 py-3 pl-10 pr-10 text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent sm:text-sm sm:leading-6 transition-all duration-300 bg-transparent tracking-[0.2em]"
                  placeholder="••••"
                  maxLength={4}
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  aria-label={showPin ? 'PIN kodni yashirish' : "PIN kodni ko'rsatish"}
                  aria-pressed={showPin}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-500 hover:text-gray-600 transition-colors"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="border border-red-200 bg-red-50/50 p-3 rounded-xl animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center">
                  <div className="ml-2">
                    <h3 className="text-sm font-medium text-red-600">{error}</h3>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-center">
              <MagicButton
                type="submit"
                disabled={isLoading}
                label={t('login.continue')}
                loading={isLoading}
                loadingLabel="Kirilmoqda..."
                icon={<ArrowRight />}
                fullWidth
              />
            </div>
          </form>

          <div className="mt-8 md:hidden">
            <button 
              onClick={() => navigate('/')}
              className="w-full flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500 hover:text-black bg-transparent py-3 transition-colors border-t border-black/10"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              {t('login.back_home')}
            </button>
          </div>
        </div>
      </motion.div>
      
      <div className="mt-auto pb-6 text-center z-10 pt-8">
        <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-gray-500">&copy; {new Date().getFullYear()} {t('login.footer')}</p>
      </div>
    </div>
  );
}

