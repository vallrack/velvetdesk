import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  Lock,
  Unlock,
  Volume2,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  UserPlus,
  CreditCard,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  ArrowLeft,
} from 'lucide-react';
import type { PlatformId, FanTier } from '../../types';

interface PortalMessage {
  id: string;
  chat_id: string;
  sender: 'fan' | 'bot' | 'creator';
  text: string;
  timestamp: string;
  status?: string;
  media?: {
    id?: string;
    type?: 'photo' | 'video' | 'audio';
    url?: string;
    thumbnailUrl?: string;
    title?: string;
    price?: number;
    isUnlocked?: boolean;
  } | null;
  payment_details?: {
    amount: number;
    itemTitle: string;
    method: string;
  } | null;
}

const PLATFORM_THEMES: Record<
  string,
  { name: string; handle: string; accent: string; badgeBg: string; headerGradient: string }
> = {
  onlyfans: {
    name: 'OnlyFans',
    handle: '@velvet_exclusive',
    accent: '#00aff0',
    badgeBg: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    headerGradient: 'from-sky-600/25 via-slate-900 to-slate-950',
  },
  fansly: {
    name: 'Fansly',
    handle: '@velvet_fansly',
    accent: '#06b6d4',
    badgeBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    headerGradient: 'from-cyan-600/25 via-slate-900 to-slate-950',
  },
  manyvids: {
    name: 'ManyVids',
    handle: '@velvet_mv',
    accent: '#e91e63',
    badgeBg: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    headerGradient: 'from-pink-600/25 via-slate-900 to-slate-950',
  },
  vipweb: {
    name: 'VIPweb',
    handle: '@velvet_vip',
    accent: '#ec4899',
    badgeBg: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    headerGradient: 'from-rose-600/25 via-slate-900 to-slate-950',
  },
  pornhub: {
    name: 'Pornhub Model',
    handle: '@velvet_ph',
    accent: '#ff9900',
    badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    headerGradient: 'from-amber-600/25 via-slate-900 to-slate-950',
  },
  scatbook: {
    name: 'Scatbook',
    handle: '@velvet_sb',
    accent: '#8b5cf6',
    badgeBg: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    headerGradient: 'from-violet-600/25 via-slate-900 to-slate-950',
  },
};

export const FanLivePortal: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const initialPlatform = (params.get('platform') as PlatformId) || 'onlyfans';

  const [platform, setPlatform] = useState<string>(
    PLATFORM_THEMES[initialPlatform] ? initialPlatform : 'onlyfans'
  );
  const [fanName, setFanName] = useState<string>(() => localStorage.getItem('vd_fan_name') || 'Carlos VIP');
  const [fanHandle, setFanHandle] = useState<string>(() => localStorage.getItem('vd_fan_handle') || '@carlos_vip');
  const [fanTier, setFanTier] = useState<FanTier>(() => (localStorage.getItem('vd_fan_tier') as FanTier) || 'vip');
  const [showConfig, setShowConfig] = useState<boolean>(false);

  const [chatId, setChatId] = useState<string | null>(null);
  const [attendedBy, setAttendedBy] = useState<'bot' | 'creator'>('bot');
  const [messages, setMessages] = useState<PortalMessage[]>([]);
  const [gateways, setGateways] = useState<any[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const theme = PLATFORM_THEMES[platform] || PLATFORM_THEMES.onlyfans;

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/fan-portal/session?platform=${encodeURIComponent(platform)}&fanHandle=${encodeURIComponent(fanHandle)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        if (data.thread) {
          setChatId(data.thread.id);
          setAttendedBy(data.thread.attended_by || 'bot');
        } else {
          setChatId(null);
          setAttendedBy('bot');
        }
        setMessages(data.messages || []);
        setGateways(data.gateways || []);
      }
    } catch {
      // ignore transient network poll errors
    }
  }, [platform, fanHandle]);

  useEffect(() => {
    fetchSession();
    const t = setInterval(fetchSession, 2500);
    return () => clearInterval(t);
  }, [fetchSession]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const saveIdentity = (newName: string, newHandle: string, newTier: FanTier) => {
    setFanName(newName);
    setFanHandle(newHandle);
    setFanTier(newTier);
    localStorage.setItem('vd_fan_name', newName);
    localStorage.setItem('vd_fan_handle', newHandle);
    localStorage.setItem('vd_fan_tier', newTier);
  };

  const handleNewRandomFan = () => {
    const names = ['Mateo Rivera', 'Sebastián Gómez', 'Lucas M.', 'Andrés K.', 'Diego Platinum', 'Martín Royale'];
    const picked = names[Math.floor(Math.random() * names.length)];
    const suffix = Math.floor(100 + Math.random() * 900);
    const handle = `@${picked.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${suffix}`;
    saveIdentity(picked, handle, 'curioso');
    setMessages([]);
    setChatId(null);
  };

  const handleSend = async (customText?: string) => {
    const textToSend = (customText ?? inputText).trim();
    if (!textToSend || isSending) return;

    setErrorMsg(null);
    if (!customText) setInputText('');
    setIsSending(true);

    // Optimistic bubble
    const tempId = `temp-${Date.now()}`;
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      { id: tempId, chat_id: chatId || 'pending', sender: 'fan', text: textToSend, timestamp: nowStr },
    ]);

    try {
      const res = await fetch('/api/fan-portal/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform,
          fanName,
          fanHandle,
          fanTier,
          text: textToSend,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Error enviando mensaje');
      }
      setChatId(data.chatId);
      setAttendedBy(data.attendedBy || 'bot');
      setMessages(data.messages || []);
    } catch (e: any) {
      setErrorMsg(e.message || 'No se pudo enviar el mensaje');
    } finally {
      setIsSending(false);
    }
  };

  const handleUnlockPpv = async (msg: PortalMessage) => {
    if (!msg.media || !chatId) return;
    setUnlockingId(msg.id);
    try {
      const res = await fetch('/api/fan-portal/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: msg.id,
          chatId,
          price: msg.media.price || 15,
          itemTitle: msg.media.title || 'Contenido Exclusivo PPV',
          paymentMethod: `${theme.name} Wallet`,
          media: msg.media,
        }),
      });
      const data = await res.json();
      if (data.ok && data.messages) {
        setMessages(data.messages);
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Error al procesar desbloqueo');
    } finally {
      setUnlockingId(null);
    }
  };

  const quickPrompts = [
    'Hola amor 🔥 ¿Qué contenido exclusivo tienes hoy y qué precios manejas?',
    '🎙️ Mándame una nota de voz coqueta saludándome por mi nombre',
    '💳 Quiero comprarte un video privado ahora mismo, ¿por dónde te pago?',
    '😈 Muéstrame tu mejor pack sin censura para desbloquearlo ya',
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-0 sm:p-4 font-sans">
      <div className="w-full max-w-md h-screen sm:h-[88vh] bg-slate-900 sm:rounded-3xl border-0 sm:border border-slate-800 shadow-2xl flex flex-col overflow-hidden relative">
        {/* Top Sim Switcher Bar */}
        <div className="bg-slate-950 px-3 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {Object.entries(PLATFORM_THEMES).map(([id, info]) => (
              <button
                key={id}
                onClick={() => setPlatform(id)}
                className={`px-2.5 py-1 rounded-full font-semibold whitespace-nowrap border transition-all cursor-pointer ${
                  platform === id
                    ? info.badgeBg + ' ring-1 ring-white/20'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {info.name}
              </button>
            ))}
          </div>
          <a
            href="/"
            className="shrink-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 flex items-center gap-1"
            title="Volver al Panel VelvetDesk"
          >
            <ArrowLeft className="w-3 h-3" />
            <span className="hidden sm:inline">Panel</span>
          </a>
        </div>

        {/* Creator Profile Header (Mimics OnlyFans / Fansly App) */}
        <div className={`px-4 py-3 bg-gradient-to-r ${theme.headerGradient} border-b border-slate-800 flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <div className="relative">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-white text-base shadow-lg border-2"
                style={{ borderColor: theme.accent, background: 'linear-gradient(135deg, #ec4899, #8b5cf6)' }}
              >
                V
              </div>
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-slate-900" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold text-white text-sm">Velvet Creator</h1>
                <CheckCircle2 className="w-4 h-4" style={{ color: theme.accent }} />
                <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${theme.badgeBg}`}>
                  {theme.name}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span>En línea ahora</span>
                <span>•</span>
                <span className={attendedBy === 'creator' ? 'text-amber-300 font-medium' : 'text-emerald-400'}>
                  {attendedBy === 'creator' ? '👩‍💻 Creadora en vivo' : '⚡ Respuesta inmediata'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleNewRandomFan}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-white cursor-pointer"
              title="Simular otro fan nuevo"
            >
              <UserPlus className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowConfig(!showConfig)}
              className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                showConfig
                  ? 'bg-pink-600 border-pink-500 text-white'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/70 text-slate-300'
              }`}
              title="Cambiar identidad del Fan"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Fan Identity Config */}
        {showConfig && (
          <div className="p-3.5 bg-slate-950/95 border-b border-slate-800 space-y-2.5 text-xs animate-in fade-in">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-pink-400 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                Estás escribiendo como este Fan:
              </span>
              <span className="text-[10px] text-slate-500 font-mono">{fanHandle}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Nombre del Fan</label>
                <input
                  type="text"
                  value={fanName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const handle = `@${name.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'fan'}`;
                    saveIdentity(name, handle, fanTier);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Nivel (Tier CRM)</label>
                <select
                  value={fanTier}
                  onChange={(e) => saveIdentity(fanName, fanHandle, e.target.value as FanTier)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white text-xs"
                >
                  <option value="vip">💎 VIP (Ballena)</option>
                  <option value="recurrente">🔥 Recurrente</option>
                  <option value="curioso">👀 Curioso</option>
                  <option value="tacano">🚫 Tacaño</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-950/50">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg"
                style={{ backgroundColor: `${theme.accent}20`, color: theme.accent }}
              >
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h2 className="font-bold text-white text-sm">
                  Vista Real de Fan en {theme.name}
                </h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Escribe como <strong>{fanName}</strong> ({fanHandle}). Tu mensaje entrará en vivo a la{' '}
                  <strong>Bandeja Unificada de VelvetDesk</strong>, activará Gemini IA, notas de voz y cobros PPV reales.
                </p>
              </div>
              <div className="w-full space-y-1.5 pt-2">
                <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Toca un mensaje rápido para probar:
                </p>
                {quickPrompts.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(q)}
                    className="w-full text-left p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-pink-500/40 text-xs text-slate-200 transition-all cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isFan = m.sender === 'fan';
              const hasAudio = m.media?.type === 'audio' && m.media?.url;
              const hasPpv = m.media && m.media.type !== 'audio' && (m.media.price || m.media.url);
              const isLocked = Boolean(hasPpv && !m.media?.isUnlocked && Number(m.media?.price) > 0);

              return (
                <div key={m.id} className={`flex ${isFan ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 shadow-md space-y-2 ${
                      isFan
                        ? 'text-white rounded-br-sm'
                        : 'bg-slate-800/95 border border-slate-700/70 text-slate-100 rounded-bl-sm'
                    }`}
                    style={isFan ? { backgroundColor: theme.accent } : undefined}
                  >
                    {/* Audio Voice Note */}
                    {hasAudio && (
                      <div className="p-2.5 rounded-xl bg-slate-950/70 border border-pink-500/30 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-pink-300 font-semibold">
                          <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                          <span>Nota de Voz Exclusiva</span>
                        </div>
                        <audio controls src={m.media!.url} className="w-full h-8" />
                      </div>
                    )}

                    {/* PPV Media Card (Locked or Unlocked) */}
                    {hasPpv && (
                      <div className="rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                        <div className="relative h-44 bg-slate-900 flex items-center justify-center overflow-hidden">
                          {m.media?.url || m.media?.thumbnailUrl ? (
                            <img
                              src={m.media.thumbnailUrl || m.media.url}
                              alt={m.media.title || 'PPV'}
                              className={`w-full h-full object-cover transition-all duration-500 ${
                                isLocked ? 'blur-xl scale-110 opacity-60' : 'blur-0 opacity-100'
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-pink-900/40 to-purple-900/40" />
                          )}

                          {isLocked ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/50 p-3 text-center">
                              <div className="w-10 h-10 rounded-full bg-pink-500/20 border border-pink-500/40 flex items-center justify-center text-pink-300 mb-1.5">
                                <Lock className="w-5 h-5" />
                              </div>
                              <span className="text-xs font-bold text-white">
                                {m.media?.title || 'Contenido Privado PPV'}
                              </span>
                              <span className="text-[11px] text-pink-300 font-semibold mt-0.5">
                                Precio: ${m.media?.price} USD
                              </span>
                            </div>
                          ) : (
                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-bold flex items-center gap-1">
                              <Unlock className="w-3 h-3" />
                              Desbloqueado
                            </div>
                          )}
                        </div>

                        {isLocked && (
                          <div className="p-2.5 bg-slate-900 flex items-center justify-between gap-2">
                            <div className="text-[11px] text-slate-300 truncate">
                              <ShieldCheck className="w-3.5 h-3.5 inline text-emerald-400 mr-1" />
                              Entrega inmediata
                            </div>
                            <button
                              onClick={() => handleUnlockPpv(m)}
                              disabled={unlockingId === m.id}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-lg"
                            >
                              {unlockingId === m.id ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CreditCard className="w-3.5 h-3.5" />
                              )}
                              <span>Desbloquear ${m.media?.price}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Text */}
                    {m.text && <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap">{m.text}</p>}

                    <div className="flex items-center justify-end gap-1 text-[10px] opacity-75">
                      <span>{m.timestamp}</span>
                      {!isFan && (
                        <span className="uppercase font-mono text-[9px]">
                          • {m.sender === 'creator' ? 'Creadora' : 'Velvet'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="bg-slate-800/80 border border-slate-700 rounded-2xl px-3.5 py-2 text-xs text-slate-300 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-pink-400" />
                <span>Velvet está escribiendo...</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Active Payment Gateways Strip (if configured) */}
        {gateways.length > 0 && (
          <div className="px-3 py-1.5 bg-slate-950/90 border-t border-slate-800/80 flex items-center gap-2 overflow-x-auto text-[10px] text-slate-400">
            <span className="shrink-0 font-semibold text-emerald-400">Pagos activos:</span>
            {gateways.map((g, idx) => (
              <span key={idx} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 shrink-0">
                {g.name} ({g.currency || g.type})
              </span>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="px-3 py-1.5 bg-red-950/70 border-t border-red-800/60 text-[11px] text-red-200">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Escribe a Velvet en ${theme.name}...`}
            className="flex-1 bg-slate-950 border border-slate-800 focus:border-pink-500 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            className="p-2.5 rounded-2xl text-white font-semibold disabled:opacity-40 cursor-pointer transition-transform active:scale-95 shadow-lg"
            style={{ backgroundColor: theme.accent }}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
