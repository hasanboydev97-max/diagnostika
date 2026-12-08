import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Gamepad2, Loader2 } from 'lucide-react';
import { joinGameClass } from '../../../lib/gameClass';

/** O'quvchi o'qituvchi bergan sinf kodi va ismi bilan o'yinlarga kiradi (hisob ochish shart emas) */
export default function JoinGameClass() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState((params.get('code') || '').toUpperCase().slice(0, 6));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[A-Za-z0-9]{6}$/.test(code.trim())) { setError("Sinf kodi 6 ta belgidan iborat"); return; }
    if (!name.trim()) { setError('Ismingizni kiriting'); return; }
    setBusy(true);
    try {
      await joinGameClass(code, name);
      navigate('/games');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
      <form onSubmit={submit} className="w-full max-w-sm bg-white border border-zinc-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold">Sinf o'yinlariga kirish</h1>
          <p className="text-sm text-zinc-500 mt-1">O'qituvchingiz bergan kodni va ismingizni kiriting</p>
        </div>

        <label className="block">
          <span className="block text-xs font-semibold text-zinc-500 mb-1">Sinf kodi</span>
          <input
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="AB3K7Q"
            autoCapitalize="characters"
            className="w-full px-4 py-3 border border-zinc-200 rounded-xl text-center text-xl font-mono tracking-[0.3em] focus:outline-none focus:border-indigo-500"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-zinc-500 mb-1">Ism va familiya</span>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={30}
            placeholder="Ali Valiyev"
            className="w-full px-4 py-3 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500"
          />
        </label>

        {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}

        <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 text-white font-semibold disabled:opacity-60 cursor-pointer">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Kirish
        </button>
        <p className="text-center text-xs text-zinc-500">
          O'qituvchimisiz? <Link to="/teacher/login" className="font-semibold text-indigo-600 underline">Hisobingizga kiring</Link>
        </p>
      </form>
    </div>
  );
}
