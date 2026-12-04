import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Copy,
  RefreshCw,
  Send,
  Heart,
  Lock,
  ExternalLink,
} from 'lucide-react';

export const ClientConnectPortal: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const initialClient = params.get('client') || 'Creadora VIP';

  const [clientName, setClientName] = useState(initialClient);
  const [info, setInfo] = useState<{
    hasOnlyFansCloudBridge: boolean;
    telegramUsername: string | null;
    telegramLink: string | null;
    whatsappConnected: boolean;
    onlyfansConnected: boolean;
  }>({
    hasOnlyFansCloudBridge: false,
    telegramUsername: null,
    telegramLink: null,
    whatsappConnected: false,
    onlyfansConnected: false,
  });

  // WhatsApp 10-second pairing state
  const [waPhone, setWaPhone] = useState('');
  const [waCode, setWaCode] = useState('');
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  // OnlyFans / Fansly 1-tap code relay state
  const [ofPlatform, setOfPlatform] = useState<'onlyfans' | 'fansly'>('onlyfans');
  const [ofAccount, setOfAccount] = useState('');
  const [ofPassword, setOfPassword] = useState('');
  const [ofCode, setOfCode] = useState('');
  const [ofLoading, setOfLoading] = useState(false);
  const [ofFeedback, setOfFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Telegram copy state
  const [copiedTg, setCopiedTg] = useState(false);

  useEffect(() => {
    const loadInfo = async () => {
      try {
        const res = await fetch('/api/onboarding/info');
        const data = await res.json();
        if (data.ok) setInfo(data);
      } catch {}
    };
    loadInfo();
    const timer = setInterval(loadInfo, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleRequestWhatsAppCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = waPhone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 8) {
      setWaError('Escribe tu número con código de país (ej: 573001234567)');
      return;
    }
    setWaLoading(true);
    setWaError(null);
    try {
      const res = await fetch('/api/channels/whatsapp/pairing-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json();
      if (!res.ok || !data.code) {
        throw new Error(data.error || 'Espera unos segundos y vuelve a pulsar para generar tu código.');
      }
      setWaCode(data.code);
    } catch (err: any) {
      setWaError(err.message || 'No se pudo obtener el código en este momento.');
    } finally {
      setWaLoading(false);
    }
  };

  const handleSubmitOnlyFansRelay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ofAccount.trim() && !ofCode.trim()) return;
    setOfLoading(true);
    setOfFeedback(null);
    try {
      const res = await fetch('/api/onboarding/submit-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          platform: ofPlatform,
          accountUsername: ofAccount.trim(),
          password: ofPassword || undefined,
          code: ofCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Error enviando datos');
      }
      setOfFeedback({ ok: true, text: data.message });
      if (ofCode.trim()) setOfCode('');
    } catch (err: any) {
      setOfFeedback({ ok: false, text: err.message || 'Error de conexión' });
    } finally {
      setOfLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 flex flex-col items-center font-sans">
      <div className="w-full max-w-lg space-y-5">
        {/* Luxury Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-pink-500 via-rose-500 to-purple-600 text-white shadow-xl shadow-pink-500/25">
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            ¡Hola, <span className="text-pink-400">{clientName}</span>! ✨
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            Bienvenida a tu enlace privado de activación. Conecta tus cuentas en menos de 1 minuto sin configuraciones técnicas.
          </p>
        </div>

        {/* Name Customizer if generic */}
        {initialClient === 'Creadora VIP' && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 flex items-center gap-3">
            <span className="text-xs text-slate-400 shrink-0">Tu nombre artístico:</span>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-pink-500"
            />
          </div>
        )}

        {/* STEP 1: ONLYFANS / FANSLY ZERO-FRICTION RELAY */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center border border-sky-500/30">
                <Heart className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-white text-sm">1. Activar OnlyFans / Fansly</h2>
                <p className="text-[11px] text-slate-400">
                  {info.hasOnlyFansCloudBridge
                    ? 'Conexión directa 24/7 en la nube'
                    : 'Solo comparte el código único de 6 dígitos con tu agencia'}
                </p>
              </div>
            </div>
            {info.onlyfansConnected && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Activo
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setOfPlatform('onlyfans')}
              className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                ofPlatform === 'onlyfans' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              OnlyFans
            </button>
            <button
              type="button"
              onClick={() => setOfPlatform('fansly')}
              className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                ofPlatform === 'fansly' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Fansly
            </button>
          </div>

          <form onSubmit={handleSubmitOnlyFansRelay} className="space-y-3">
            <div>
              <label className="block text-[11px] text-slate-300 mb-1 font-medium">
                Tu correo o @usuario de {ofPlatform === 'onlyfans' ? 'OnlyFans' : 'Fansly'}
              </label>
              <input
                type="text"
                placeholder="ejemplo@correo.com o @tu_usuario"
                value={ofAccount}
                onChange={(e) => setOfAccount(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            {info.hasOnlyFansCloudBridge && (
              <div>
                <label className="block text-[11px] text-slate-300 mb-1 font-medium">
                  Contraseña (conexión cifrada Cloud 24/7)
                </label>
                <input
                  type="password"
                  placeholder="••••••••••••"
                  value={ofPassword}
                  onChange={(e) => setOfPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] text-slate-300 mb-1 font-medium">
                Código de verificación de 6 dígitos (cuando te llegue por SMS o correo)
              </label>
              <input
                type="text"
                maxLength={8}
                placeholder="Ej: 482910"
                value={ofCode}
                onChange={(e) => setOfCode(e.target.value)}
                className="w-full bg-slate-950 border border-sky-500/40 rounded-xl px-3.5 py-2.5 text-base font-mono tracking-widest text-center text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            {ofFeedback && (
              <div
                className={`p-3 rounded-xl text-xs border ${
                  ofFeedback.ok
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-950/40 border-red-800/60 text-red-300'
                }`}
              >
                {ofFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={ofLoading || (!ofAccount.trim() && !ofCode.trim())}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              {ofLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              <span>{ofCode.trim() ? 'Enviar Código de Verificación' : 'Avisar que estoy lista'}</span>
            </button>
          </form>
        </div>

        {/* STEP 2: WHATSAPP IN 10 SECONDS */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-white text-sm">2. Vincular WhatsApp (10 segundos)</h2>
                <p className="text-[11px] text-slate-400">Sin escanear QR — solo ingresa un código de 8 letras/números</p>
              </div>
            </div>
            {info.whatsappConnected && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Conectado
              </span>
            )}
          </div>

          <form onSubmit={handleRequestWhatsAppCode} className="flex gap-2">
            <input
              type="tel"
              placeholder="Ej: +57 300 123 4567"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={waLoading || !waPhone.trim()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              {waLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Obtener Código</span>
            </button>
          </form>

          {waError && (
            <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-800/60 text-[11px] text-red-300">
              ⚠️ {waError}
            </div>
          )}

          {waCode && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/40 text-center space-y-2">
              <span className="text-[10px] uppercase font-mono text-emerald-400 block">
                Escribe este código en tu WhatsApp → Dispositivos vinculados
              </span>
              <div className="text-2xl font-black font-mono tracking-widest text-white">{waCode}</div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(waCode);
                  setCopiedWa(true);
                  setTimeout(() => setCopiedWa(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedWa ? '¡Copiado!' : 'Copiar Código'}</span>
              </button>
            </div>
          )}
        </div>

        {/* STEP 3: TELEGRAM ZERO STEPS */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center border border-sky-500/30">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-white text-sm">3. Tu Bot VIP de Telegram (Listo)</h2>
              <p className="text-[11px] text-slate-400">Tu equipo ya lo configura por ti — solo copia tu enlace</p>
            </div>
          </div>

          {info.telegramLink ? (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-xs font-mono text-sky-300 truncate">{info.telegramLink}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(info.telegramLink!);
                    setCopiedTg(true);
                    setTimeout(() => setCopiedTg(false), 2000);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedTg ? 'Copiado' : 'Copiar'}</span>
                </button>
                <a
                  href={info.telegramLink}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 bg-slate-950 p-3 rounded-xl border border-slate-800">
              Tu agencia está creando tu enlace automático de Telegram. No tienes que hacer ningún paso adicional.
            </p>
          )}
        </div>

        {/* Security Footer */}
        <div className="text-center text-[11px] text-slate-500 flex items-center justify-center gap-1.5 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Cifrado AES-256 • VelvetDesk Creator Suite</span>
        </div>
      </div>
    </div>
  );
};
