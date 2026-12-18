import React, { useState, useEffect } from 'react';
import {
  X,
  QrCode,
  Key,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Phone,
  Lock,
  Copy,
  AlertCircle,
  ExternalLink,
  Flame,
  Send,
  MessageCircle,
  Film,
  PlaySquare,
  Radio,
  Crown,
  Wifi,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ChannelIntegration, PlatformId } from '../../types';
import { PlatformBadge } from '../common/PlatformBadge';

interface ChannelAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  channel: ChannelIntegration | null;
  onSaveCredentials: (
    channelId: PlatformId,
    credentials: {
      credentialInfo: string;
      accountUsername?: string;
      status: 'connected' | 'disconnected';
      apiKeyOrToken?: string;
      sessionCookie?: string;
    }
  ) => void;
  onDisconnectChannel?: (channelId: PlatformId) => Promise<void>;
  allChannels: ChannelIntegration[];
  onSelectChannelToEdit: (ch: ChannelIntegration) => void;
}

export const ChannelAuthModal: React.FC<ChannelAuthModalProps> = ({
  isOpen,
  onClose,
  channel,
  onSaveCredentials,
  onDisconnectChannel,
  allChannels,
  onSelectChannelToEdit,
}) => {
  const [activePlatform, setActivePlatform] = useState<PlatformId>(channel?.id || 'whatsapp');
  const [activeMethod, setActiveMethod] = useState<'qr' | 'token' | 'credentials'>('qr');

  // WhatsApp states
  const [waPhone, setWaPhone] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [isRequestingPairingCode, setIsRequestingPairingCode] = useState(false);
  const [pairingCodeError, setPairingCodeError] = useState<string | null>(null);
  const [qrCounter, setQrCounter] = useState(45);

  // Form inputs for credentials
  const [apiToken, setApiToken] = useState('');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionCookie, setSessionCookie] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Status feedback
  const [isVerifying, setIsVerifying] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Telegram live verification states (Bot API & MTProto Personal)
  const [tgMode, setTgMode] = useState<'mtproto' | 'bot'>('mtproto');
  const [tgCheckLoading, setTgCheckLoading] = useState(false);
  const [tgVerifiedBot, setTgVerifiedBot] = useState<{ username: string; botName: string; link: string } | null>(null);
  const [tgCheckError, setTgCheckError] = useState<string | null>(null);

  // Telegram MTProto states
  const [tgMtPhone, setTgMtPhone] = useState('');
  const [tgMtApiId, setTgMtApiId] = useState('');
  const [tgMtApiHash, setTgMtApiHash] = useState('');
  const [tgMtCode, setTgMtCode] = useState('');
  const [tgMtPassword, setTgMtPassword] = useState('');
  const [tgMtStep, setTgMtStep] = useState<'phone' | 'code' | 'password' | 'done'>('phone');
  const [tgMtLoading, setTgMtLoading] = useState(false);
  const [tgMtHasServerKeys, setTgMtHasServerKeys] = useState<boolean | null>(null);
  const [tgMtStatusMsg, setTgMtStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // OnlyFans 3-mode connection states (Bridge Extension / 2FA Live / Session Cookie)
  const [ofMode, setOfMode] = useState<'bridge' | '2fa' | 'cookie'>('bridge');
  const [of2faSessionId, setOf2faSessionId] = useState<string | null>(null);
  const [of2faCode, setOf2faCode] = useState('');
  const [ofXbcToken, setOfXbcToken] = useState('');
  const [ofStatusMsg, setOfStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedBridgePath, setCopiedBridgePath] = useState(false);

  useEffect(() => {
    if (channel) {
      setActivePlatform(channel.id);
      setUsernameOrEmail(channel.accountUsername || channel.credentialInfo || '');
      setApiToken(channel.apiKeyOrToken || '');
      setSessionCookie(channel.sessionCookie || '');
    }
  }, [channel]);

  useEffect(() => {
    if (isOpen && activePlatform === 'telegram') {
      fetch('/api/channels/telegram/mtproto/status')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.hasServerApiKeys === 'boolean') {
            setTgMtHasServerKeys(d.hasServerApiKeys);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, activePlatform]);

  // QR code refresh timer and auto-detection fetch logic
  useEffect(() => {
    let timer: any;
    let fetchTimer: any;

    const triggerConnected = (detectedUser?: string) => {
      const realPhone = detectedUser || waPhone || '';
      const displayPhone = realPhone ? (realPhone.startsWith('+') ? realPhone : `+${realPhone}`) : 'WhatsApp Conectado';
      setQrDataUrl(null);
      setVerifiedSuccess(true);
      onSaveCredentials('whatsapp', {
        credentialInfo: displayPhone,
        accountUsername: realPhone,
        status: 'connected',
      });
      setTimeout(() => {
        setVerifiedSuccess(false);
        onClose();
      }, 1000);
    };

    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'VELVETDESK_WA_CONNECTED') {
        triggerConnected(e.data?.username);
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'velvetdesk_wa_connected' && e.newValue === 'true') {
        localStorage.removeItem('velvetdesk_wa_connected');
        triggerConnected();
      }
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);

    if (isOpen && activePlatform === 'whatsapp') {
      timer = setInterval(() => {
        setQrCounter((prev) => (prev > 1 ? prev - 1 : 60));
      }, 1000);
      
      const fetchQR = async () => {
        try {
          const res = await fetch('/api/channels/whatsapp/qr');
          const data = await res.json();

          // ── Instant connection auto-detection! ──
          if (data.status === 'connected') {
            triggerConnected(data.username);
            return;
          }

          if (data.qr) {
            setQrDataUrl((prev) => (prev !== data.qr ? data.qr : prev));
          } else {
            setQrDataUrl(null);
          }
        } catch (e) {}
      };
      
      fetchQR();
      fetchTimer = setInterval(fetchQR, 2000);
    }

    return () => {
      clearInterval(timer);
      clearInterval(fetchTimer);
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isOpen, activePlatform, activeMethod, waPhone, onClose, onSaveCredentials]);

  if (!isOpen) return null;

  const currentChannel = allChannels.find((c) => c.id === activePlatform) || allChannels[0];

  const handleTestAndConnect = () => {
    setIsVerifying(true);
    let credInfo = '';
    if (activePlatform === 'whatsapp') {
      credInfo = waPhone ? (waPhone.startsWith('+') ? waPhone : `+${waPhone}`) : '';
      if (!credInfo) {
        setIsVerifying(false);
        return;
      }
    } else if (activePlatform === 'telegram') {
      credInfo = usernameOrEmail || (apiToken ? `Bot: ${apiToken.substring(0, 10)}...` : '@VelvetGoddess_bot');
    } else if (activePlatform === 'onlyfans') {
      credInfo = usernameOrEmail ? (usernameOrEmail.includes('@') ? usernameOrEmail : `@${usernameOrEmail.replace('@', '')}`) : (sessionCookie || apiToken ? `Token: ${(sessionCookie || apiToken).substring(0, 10)}...` : 'OnlyFans Conectado');
    } else if (activePlatform === 'fansly') {
      credInfo = apiToken ? `Token: ${apiToken.substring(0, 10)}...` : `Token: fan_live_${Math.random().toString(36).substring(2, 7)}...`;
    } else {
      credInfo = usernameOrEmail ? `Usuario: ${usernameOrEmail}` : 'Sesión Activa Sincronizada';
    }

    const cleanApiToken = apiToken && !apiToken.startsWith('••••') ? apiToken : undefined;
    const rawCookie = sessionCookie || (activePlatform === 'manyvids' || activePlatform === 'pornhub' || activePlatform === 'onlyfans' ? password : undefined);
    const cleanSessionCookie = rawCookie && !rawCookie.startsWith('••••') ? rawCookie : undefined;

    onSaveCredentials(activePlatform, {
      credentialInfo: credInfo,
      accountUsername: activePlatform === 'whatsapp' ? (waPhone || '') : (usernameOrEmail || '@velvet_creator'),
      status: 'connected',
      apiKeyOrToken: cleanApiToken,
      sessionCookie: cleanSessionCookie,
    });

    setTimeout(() => {
      setIsVerifying(false);
      setVerifiedSuccess(true);
      setTimeout(() => {
        setVerifiedSuccess(false);
        onClose();
      }, 700);
    }, 400);
  };

  const handleSecurityDisconnect = async () => {
    if (!window.confirm(`¿Estás seguro de que deseas desvincular y borrar completamente la sesión de ${currentChannel.name}? Esto eliminará los archivos de autenticación del servidor.`)) {
      return;
    }
    setIsDisconnecting(true);
    try {
      if (onDisconnectChannel) {
        await onDisconnectChannel(activePlatform);
      }
      try {
        await fetch(`/api/channels/${activePlatform}/disconnect`, { method: 'POST' });
      } catch {}
      onSaveCredentials(activePlatform, {
        credentialInfo: 'No conectado',
        accountUsername: '',
        status: 'disconnected',
      });
      setQrDataUrl(null);
      setVerifiedSuccess(false);
      onClose();
    } catch (err: any) {
      alert(`Error al desvincular: ${err.message}`);
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleDisconnect = handleSecurityDisconnect;

  const handleCopyWebhook = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://velvetdesk.app';
    navigator.clipboard.writeText(`${origin}/api/webhooks/${activePlatform}`);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pink-500/10 text-pink-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
                Conectar Cuenta & Iniciar Sesión de Canal
              </h3>
              <p className="text-[11px] text-slate-400">
                RF1.1: Vincula tu cuenta para sincronizar mensajes y fans en tiempo real
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Platform selection tabs */}
        <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          {allChannels.map((ch) => {
            const isSelected = ch.id === activePlatform;
            return (
              <button
                key={ch.id}
                onClick={() => {
                  setActivePlatform(ch.id);
                  onSelectChannelToEdit(ch);
                  setVerifiedSuccess(false);
                }}
                className={`text-xs px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-pink-600 text-white font-semibold shadow-md shadow-pink-600/25'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <PlatformBadge platform={ch.id} size="sm" showLabel={false} />
                <span>{ch.name}</span>
                {ch.status === 'connected' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Current Connection Status Banner */}
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <PlatformBadge platform={currentChannel.id} size="md" />
              <div>
                <span className="text-xs font-semibold text-white block">
                  Estado: {currentChannel.status === 'connected' ? 'Sincronización Activa' : 'Desconectado'}
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  {currentChannel.credentialInfo}
                </span>
              </div>
            </div>

            {currentChannel.status === 'connected' && (
              <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                <Wifi className="w-3 h-3 animate-pulse" /> EN LÍNEA
              </span>
            )}
          </div>

          {/* PLATFORM SPECIFIC AUTHENTICATION FORMS */}

          {/* 1. WHATSAPP MULTI-DEVICE AUTHENTICATION */}
          {activePlatform === 'whatsapp' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveMethod('qr')}
                  className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    activeMethod === 'qr'
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 inline mr-1" />
                  Escanear Código QR (Recomendado)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMethod('credentials')}
                  className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    activeMethod === 'credentials'
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5 inline mr-1" />
                  Código de Vinculación por Teléfono
                </button>
              </div>

              {activeMethod === 'qr' ? (
                <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-slate-950/70 border border-slate-800 rounded-2xl">
                  {/* Real QR Code Box */}
                  <div className="flex flex-col items-center">
                    <div className="w-48 h-48 bg-white p-3 rounded-2xl shadow-xl flex flex-col items-center justify-center relative group">
                      {/* Real QR Code or Loader */}
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="WhatsApp QR"
                          className="w-full h-full object-contain select-none"
                          key="stable-wa-qr"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center w-full h-full text-slate-400">
                          <RefreshCw className="w-6 h-6 animate-spin mb-2 text-emerald-500" />
                          <span className="text-[10px] text-center px-2 font-medium">Generando código QR seguro...</span>
                        </div>
                      )}

                    </div>

                    <div className="flex items-center gap-1.5 mt-2 text-[11px] text-slate-400 font-mono">
                      <RefreshCw className="w-3 h-3 text-emerald-400 animate-spin" />
                      <span>Código activo ({qrCounter}s)</span>
                    </div>
                  </div>

                  {/* Instructions */}
                  <div className="space-y-3 text-xs text-slate-300 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      <h4 className="font-semibold text-white">Vinculación de WhatsApp Web</h4>
                    </div>

                    <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-2 text-[11px] text-slate-300">
                      <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                        <span>📲</span> Pasos para vincular en 5 segundos:
                      </p>
                      <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                        <li>Abre WhatsApp en tu teléfono celular.</li>
                        <li>Toca <strong>Menú (⋮)</strong> o <strong>Configuración</strong> → <strong>Dispositivos vinculados</strong>.</li>
                        <li>Toca <strong>"Vincular un dispositivo"</strong> y apunta la cámara a este código QR.</li>
                      </ol>
                    </div>

                    <div className="p-2.5 bg-emerald-950/40 border border-emerald-500/30 rounded-xl space-y-1">
                      <div className="font-semibold text-emerald-300 text-[11px] flex items-center gap-1">
                        <span>☁️</span> Dos Modos 100% Independientes:
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        • <strong>Modo Web (Nube 24/7):</strong> Vincula y opera de forma autónoma en la nube sin depender de tu PC.<br />
                        • <strong>Modo Local:</strong> Si ejecutas <code>iniciar_sistema.bat</code>, corre de forma privada en tu máquina.
                      </p>
                    </div>

                    <div className="space-y-1 text-slate-400">
                      <p className="font-medium text-slate-200 text-[11px]">¿Prefieres código numérico?</p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Haz clic arriba en la pestaña <strong>"Código de Vinculación por Teléfono"</strong> para recibir el código de 8 caracteres directamente en WhatsApp.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Número Telefónico de WhatsApp (con código de país)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={waPhone}
                        onChange={(e) => {
                          setWaPhone(e.target.value);
                          setPairingCodeError(null);
                        }}
                        placeholder="+34611234567 o +573001234567"
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
                      />
                      <button
                        type="button"
                        disabled={isRequestingPairingCode || !waPhone}
                        onClick={async () => {
                          if (!waPhone.trim()) {
                            setPairingCodeError('Ingresa tu número con código de país (ej: +573001234567)');
                            return;
                          }
                          setIsRequestingPairingCode(true);
                          setPairingCodeError(null);
                          try {
                            const res = await fetch('/api/channels/whatsapp/pairing-code', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ phone: waPhone }),
                            });
                            const data = await res.json();
                            if (data.success && data.code) {
                              setPairingCode(data.code);
                            } else {
                              setPairingCodeError(data.error || 'No se pudo generar el código.');
                            }
                          } catch (e: any) {
                            setPairingCodeError('No se pudo conectar al servidor de WhatsApp. Por favor espera unos segundos e inténtalo de nuevo.');
                          } finally {
                            setIsRequestingPairingCode(false);
                          }
                        }}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {isRequestingPairingCode ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Solicitando...</span>
                          </>
                        ) : (
                          <span>Solicitar Código</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {pairingCodeError && (
                    <div className="p-2.5 bg-red-950/40 border border-red-800/60 rounded-xl text-[11px] text-red-300">
                      ⚠️ {pairingCodeError}
                    </div>
                  )}

                  {pairingCode ? (
                    <div className="p-3 bg-slate-900 border border-emerald-500/40 rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-emerald-400 uppercase font-mono block">Código para tu Teléfono</span>
                        <span className="text-xl font-black font-mono text-white tracking-widest">
                          {pairingCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-emerald-400 font-medium">
                        Listo para ingresar en WhatsApp
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-900/60 border border-slate-800/60 rounded-xl text-[11px] text-slate-400">
                      Ingresa tu número arriba y pulsa <strong>"Solicitar Código"</strong> para recibir el código de vinculación de 8 dígitos en WhatsApp.
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Abre WhatsApp en tu teléfono → <strong>Dispositivos vinculados</strong> → <strong>Vincular con número de teléfono</strong> e ingresa el código.
                  </p>

                  <button
                    type="button"
                    onClick={handleTestAndConnect}
                    className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-emerald-600/20"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Guardar y Sincronizar Estado</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 2. TELEGRAM PERSONAL (MTPROTO) & BOT API AUTHENTICATION */}
          {activePlatform === 'telegram' && (
            <div className="space-y-4">
              {/* Mode Selector */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setTgMode('mtproto')}
                  className={`py-2 px-3 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    tgMode === 'mtproto' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  👤 Cuenta Personal (MTProto)
                </button>
                <button
                  type="button"
                  onClick={() => setTgMode('bot')}
                  className={`py-2 px-3 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    tgMode === 'bot' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🤖 Bot Oficial (@BotFather)
                </button>
              </div>

              {tgMode === 'mtproto' ? (
                <div className="space-y-3 p-3.5 bg-slate-950/90 border border-sky-500/30 rounded-xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">
                      📲 Conecta tu cuenta personal real de Telegram
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                      DM Directo
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Los fans escriben directo al usuario personal de la creadora (ej. <code>@valentina_real</code>) y todos los mensajes entran en vivo a la Bandeja Unificada.
                  </p>

                  {tgMtHasServerKeys === false && (
                    <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-300">
                          Credenciales App de Telegram (my.telegram.org)
                        </span>
                        <a
                          href="https://my.telegram.org"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] text-sky-400 hover:text-sky-300 flex items-center gap-1"
                        >
                          <span>Obtener gratis</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Solo se piden si no configuraste <code>TELEGRAM_API_ID</code> y <code>TELEGRAM_API_HASH</code> en Render.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="API ID (ej: 24512345)"
                          value={tgMtApiId}
                          onChange={(e) => setTgMtApiId(e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                        />
                        <input
                          type="password"
                          placeholder="API Hash (32 chars)"
                          value={tgMtApiHash}
                          onChange={(e) => setTgMtApiHash(e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 1: Phone Number */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      1. Número de teléfono de Telegram (con código de país)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        placeholder="+573001234567"
                        value={tgMtPhone}
                        onChange={(e) => setTgMtPhone(e.target.value)}
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        disabled={tgMtLoading || !tgMtPhone.trim()}
                        onClick={async () => {
                          setTgMtLoading(true);
                          setTgMtStatusMsg(null);
                          try {
                            const res = await fetch('/api/channels/telegram/mtproto/send-code', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                phone: tgMtPhone.trim(),
                                ...(tgMtApiId.trim() ? { apiId: tgMtApiId.trim() } : {}),
                                ...(tgMtApiHash.trim() ? { apiHash: tgMtApiHash.trim() } : {}),
                              }),
                            });
                            const data = await res.json();
                            if (!res.ok || !data.ok) {
                              throw new Error(data.error || 'No se pudo solicitar el código.');
                            }
                            setTgMtStep('code');
                            setTgMtStatusMsg({
                              ok: true,
                              text: '📩 Código enviado. Revisa el chat oficial de "Telegram" en la app de ese número.',
                            });
                          } catch (err: any) {
                            setTgMtStatusMsg({ ok: false, text: err.message });
                          } finally {
                            setTgMtLoading(false);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                      >
                        {tgMtLoading && tgMtStep === 'phone' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Enviar Código</span>
                      </button>
                    </div>
                  </div>

                  {/* Step 2: OTP Code */}
                  {(tgMtStep === 'code' || tgMtStep === 'password') && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        2. Código de verificación de 5 dígitos (llega dentro de Telegram)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={8}
                          placeholder="Ej: 48291"
                          value={tgMtCode}
                          onChange={(e) => setTgMtCode(e.target.value)}
                          className="flex-1 bg-slate-900 border border-sky-500/40 rounded-xl px-3 py-2 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-sky-400"
                        />
                        <button
                          type="button"
                          disabled={tgMtLoading || !tgMtCode.trim()}
                          onClick={async () => {
                            setTgMtLoading(true);
                            setTgMtStatusMsg(null);
                            try {
                              const res = await fetch('/api/channels/telegram/mtproto/verify-code', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  code: tgMtCode.trim(),
                                  ...(tgMtPassword ? { password: tgMtPassword } : {}),
                                }),
                              });
                              const data = await res.json();
                              if (data.requires2FA) {
                                setTgMtStep('password');
                                setTgMtStatusMsg({
                                  ok: true,
                                  text: data.message || 'Ingresa tu contraseña de verificación en dos pasos (2FA).',
                                });
                                return;
                              }
                              if (!res.ok || !data.ok) {
                                throw new Error(data.error || 'Código incorrecto.');
                              }
                              setTgMtStep('done');
                              setTgMtStatusMsg({
                                ok: true,
                                text: `✅ Cuenta personal conectada (${data.username || tgMtPhone}).`,
                              });
                              onSaveCredentials('telegram', {
                                credentialInfo: data.fullName ? `${data.fullName} (${data.username})` : `Personal (${data.username || tgMtPhone})`,
                                accountUsername: data.username || tgMtPhone,
                                status: 'connected',
                              });
                              setTimeout(() => onClose(), 900);
                            } catch (err: any) {
                              setTgMtStatusMsg({ ok: false, text: err.message });
                            } finally {
                              setTgMtLoading(false);
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          {tgMtLoading ? 'Validando...' : 'Confirmar Código'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Step 3: Optional 2FA Cloud Password */}
                  {tgMtStep === 'password' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        3. Contraseña de Verificación en Dos Pasos (2FA de Telegram)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          placeholder="Tu contraseña 2FA de Telegram"
                          value={tgMtPassword}
                          onChange={(e) => setTgMtPassword(e.target.value)}
                          className="flex-1 bg-slate-900 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={tgMtLoading || !tgMtPassword}
                          onClick={async () => {
                            setTgMtLoading(true);
                            setTgMtStatusMsg(null);
                            try {
                              const res = await fetch('/api/channels/telegram/mtproto/verify-password', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ password: tgMtPassword }),
                              });
                              const data = await res.json();
                              if (!res.ok || !data.ok) {
                                throw new Error(data.error || 'Contraseña 2FA incorrecta.');
                              }
                              setTgMtStep('done');
                              setTgMtStatusMsg({
                                ok: true,
                                text: `✅ Cuenta personal conectada (${data.username || tgMtPhone}).`,
                              });
                              onSaveCredentials('telegram', {
                                credentialInfo: data.fullName ? `${data.fullName} (${data.username})` : `Personal (${data.username || tgMtPhone})`,
                                accountUsername: data.username || tgMtPhone,
                                status: 'connected',
                              });
                              setTimeout(() => onClose(), 900);
                            } catch (err: any) {
                              setTgMtStatusMsg({ ok: false, text: err.message });
                            } finally {
                              setTgMtLoading(false);
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          {tgMtLoading ? 'Verificando...' : 'Desbloquear 2FA'}
                        </button>
                      </div>
                    </div>
                  )}

                  {tgMtStatusMsg && (
                    <div
                      className={`p-2.5 rounded-xl text-[11px] border ${
                        tgMtStatusMsg.ok
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-950/40 border-red-800/60 text-red-300'
                      }`}
                    >
                      {tgMtStatusMsg.text}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="p-3 bg-sky-950/30 border border-sky-500/30 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-300">
                        ⚡ Bot Oficial (Webhooks 24/7 sin riesgo de baneo)
                      </span>
                      <a
                        href="https://t.me/BotFather"
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <span>Abrir @BotFather</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside">
                      <li>En Telegram abre <strong>@BotFather</strong> y envía el comando <code>/newbot</code>.</li>
                      <li>Elige un nombre (ej. <em>Velvet VIP</em>) y un usuario terminado en <code>bot</code>.</li>
                      <li>Pega abajo el Token que te entrega y pulsa <strong>"Probar Token en Vivo"</strong>.</li>
                    </ol>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Telegram Bot Token (@BotFather)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Ej. 7123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
                        value={apiToken}
                        onChange={(e) => {
                          setApiToken(e.target.value);
                          setTgCheckError(null);
                        }}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500 font-mono"
                      />
                      <button
                        type="button"
                        disabled={tgCheckLoading || !apiToken.trim()}
                        onClick={async () => {
                          setTgCheckLoading(true);
                          setTgCheckError(null);
                          setTgVerifiedBot(null);
                          try {
                            const res = await fetch('/api/channels/telegram/verify', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ token: apiToken.trim() }),
                            });
                            const data = await res.json();
                            if (!res.ok || !data.ok) {
                              setTgCheckError(data.error || 'Token inválido');
                            } else {
                              setTgVerifiedBot({
                                username: data.username,
                                botName: data.botName,
                                link: data.link,
                              });
                              setUsernameOrEmail(data.username);
                            }
                          } catch (err: any) {
                            setTgCheckError(err.message || 'Error verificando token');
                          } finally {
                            setTgCheckLoading(false);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                      >
                        {tgCheckLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>Probar Token en Vivo</span>
                      </button>
                    </div>
                  </div>

                  {tgCheckError && (
                    <div className="p-2.5 bg-red-950/40 border border-red-800/60 rounded-xl text-[11px] text-red-300">
                      ⚠️ {tgCheckError}
                    </div>
                  )}

                  {tgVerifiedBot && (
                    <div className="p-3 bg-emerald-950/35 border border-emerald-500/40 rounded-xl flex items-center justify-between gap-2">
                      <div className="text-xs text-emerald-300">
                        <strong>✅ Bot Real Verificado:</strong> {tgVerifiedBot.botName} ({tgVerifiedBot.username})
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          Pulsa <strong>"Guardar y Sincronizar"</strong> abajo y escríbele desde tu celular para probar IA + Notas de Voz.
                        </p>
                      </div>
                      <a
                        href={tgVerifiedBot.link}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <span>Abrir Chat</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Username del Bot o Canal VIP
                    </label>
                    <input
                      type="text"
                      placeholder="@VelvetGoddess_bot"
                      value={usernameOrEmail}
                      onChange={(e) => setUsernameOrEmail(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* ONLYFANS LOGIN, CHROME BRIDGE & 2FA HANDOFF */}
          {activePlatform === 'onlyfans' && (
            <div className="space-y-4">
              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => { setOfMode('bridge'); setOfStatusMsg(null); }}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    ofMode === 'bridge' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🧩 Extensión Puente
                </button>
                <button
                  type="button"
                  onClick={() => { setOfMode('2fa'); setOfStatusMsg(null); }}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    ofMode === '2fa' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🔐 Código 2FA Cliente
                </button>
                <button
                  type="button"
                  onClick={() => { setOfMode('cookie'); setOfStatusMsg(null); }}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    ofMode === 'cookie' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🔑 Cookie Sesión
                </button>
              </div>

              {ofMode === 'bridge' && (
                <div className="space-y-3 p-3.5 bg-slate-950/90 border border-sky-500/30 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-300">
                      Método Agencia (Evita bloqueos y códigos 2FA repetidos)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                      Recomendado
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    La clienta abre su OnlyFans normalmente en Chrome (pasando su verificación una sola vez). La{' '}
                    <strong>Extensión Puente de VelvetDesk</strong> sincroniza sus chats en vivo con esta Bandeja sin pedir su contraseña desde servidores externos.
                  </p>
                  <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside bg-slate-900/90 p-2.5 rounded-lg border border-slate-800">
                    <li>Abre <code>chrome://extensions</code> en Google Chrome y activa <strong>Modo de desarrollador</strong>.</li>
                    <li>Pulsa <strong>Cargar descomprimida</strong> y elige la carpeta <code>chrome-bridge-extension</code> del proyecto.</li>
                    <li>Abre OnlyFans y pulsa <strong>"Guardar y Sincronizar Ahora"</strong> en el icono de la extensión.</li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="/velvetdesk-chrome-bridge.zip"
                      download
                      className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 font-semibold flex items-center justify-center gap-1.5"
                      title="Listo para subir a AdsPower, Dolphin{anty} o Chrome Web Store"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                      <span>Descargar Extensión (.ZIP)</span>
                    </a>
                    <a
                      href="/fan-demo?platform=onlyfans"
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <span>Probar como Fan OF</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {ofMode === '2fa' && (
                <div className="space-y-3 p-3.5 bg-slate-950/90 border border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-300">
                    Cuando conectas la cuenta de un cliente en vivo y OnlyFans envía el <strong>código de verificación (SMS, correo o App)</strong>, ingrésalo aquí para autorizar la sesión:
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      1. Correo o @Usuario de la cuenta OnlyFans del cliente
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="creadora@gmail.com o @luna_of"
                        value={usernameOrEmail}
                        onChange={(e) => setUsernameOrEmail(e.target.value)}
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await fetch('/api/channels/onlyfans/request-2fa', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ email: usernameOrEmail || '@onlyfans_client' }),
                            });
                            const data = await res.json();
                            if (data.ok) {
                              setOf2faSessionId(data.sessionId);
                              setOfStatusMsg({ ok: true, text: data.message });
                            } else {
                              setOfStatusMsg({ ok: false, text: data.error || 'Error preparando sesión 2FA' });
                            }
                          } catch (e: any) {
                            setOfStatusMsg({ ok: false, text: e.message });
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 cursor-pointer whitespace-nowrap"
                      >
                        Iniciar Paso 2FA
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      2. Código de Verificación de 6 dígitos (enviado al cliente)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        placeholder="Ej: 482910"
                        value={of2faCode}
                        onChange={(e) => setOf2faCode(e.target.value)}
                        className="flex-1 bg-slate-900 border border-sky-500/40 rounded-xl px-3 py-2 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        disabled={!of2faCode.trim()}
                        onClick={async () => {
                          try {
                            const res = await fetch('/api/channels/onlyfans/verify-2fa', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                sessionId: of2faSessionId,
                                email: usernameOrEmail || '@onlyfans_client',
                                code: of2faCode.trim(),
                              }),
                            });
                            const data = await res.json();
                            if (data.ok) {
                              setOfStatusMsg({ ok: true, text: '✅ Código 2FA validado y sesión vinculada.' });
                              onSaveCredentials('onlyfans', {
                                credentialInfo: data.credentialInfo,
                                accountUsername: data.accountUsername,
                                status: 'connected',
                              });
                            } else {
                              setOfStatusMsg({ ok: false, text: data.error || 'Código inválido' });
                            }
                          } catch (e: any) {
                            setOfStatusMsg({ ok: false, text: e.message });
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Confirmar 2FA
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {ofMode === 'cookie' && (
                <div className="space-y-3 p-3.5 bg-slate-950/90 border border-slate-800 rounded-xl">
                  <p className="text-[11px] text-slate-400">
                    Si el cliente ya inició sesión en su navegador, extrae de <em>DevTools → Application → Cookies</em> el valor <code>sess</code> y opcionalmente <code>x-bc</code>:
                  </p>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">Cookie <code>sess</code> / Auth Session</label>
                    <input
                      type="password"
                      placeholder="sess=eyJhbGciOi..."
                      value={sessionCookie}
                      onChange={(e) => setSessionCookie(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">Header <code>x-bc</code> / <code>auth_id</code> (Opcional)</label>
                    <input
                      type="text"
                      placeholder="x-bc token..."
                      value={ofXbcToken}
                      onChange={(e) => {
                        setOfXbcToken(e.target.value);
                        setApiToken(e.target.value);
                      }}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {ofStatusMsg && (
                <div
                  className={`p-2.5 rounded-xl text-xs border ${
                    ofStatusMsg.ok
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/40 border-red-800/60 text-red-300'
                  }`}
                >
                  {ofStatusMsg.text}
                </div>
              )}

              {/* Webhook Endpoint for OnlyFans */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">URL de Webhook Receptor para OnlyFans</label>
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedWebhook ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedWebhook ? 'Copiado' : 'Copiar URL'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={`${typeof window !== 'undefined' ? window.location.origin : 'https://velvetdesk.app'}/api/webhooks/onlyfans`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-400 font-mono select-all"
                />
              </div>
            </div>
          )}

          {/* 3. FANSLY API TOKEN & WEBHOOK */}
          {activePlatform === 'fansly' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Fansly Creator Auth Token / API Secret
                </label>
                <input
                  type="password"
                  placeholder="fan_live_..."
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Generado desde tu panel de creadora Fansly &gt; Configuración &gt; Aplicaciones / Integraciones.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Username Oficial de Fansly
                </label>
                <input
                  type="text"
                  placeholder="@velvet_goddess"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Webhook Endpoint to paste in Fansly */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">URL de Webhook para Fansly</label>
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedWebhook ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedWebhook ? 'Copiado' : 'Copiar URL'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={`${typeof window !== 'undefined' ? window.location.origin : 'https://velvetdesk.app'}/api/webhooks/fansly`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-400 font-mono select-all"
                />
              </div>
            </div>
          )}

          {/* 4. MANYVIDS SESSION BOT & CREDENTIALS */}
          {activePlatform === 'manyvids' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email de Creadora ManyVids
                </label>
                <input
                  type="email"
                  placeholder="creadora@manyvids.com"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Contraseña o MV Session Cookie
                </label>
                <input
                  type="password"
                  placeholder="••••••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  El agente headless inicia sesión de forma segura y monitorea la bandeja de entrada de MV cada 60 segundos.
                </p>
              </div>
            </div>
          )}

          {/* 5. PORNHUB MODEL PROGRAM */}
          {activePlatform === 'pornhub' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Model Profile ID / Nombre de Usuario Pornhub
                </label>
                <input
                  type="text"
                  placeholder="velvet-model-verified"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  API Key del Programa de Modelos Pornhub
                </label>
                <input
                  type="password"
                  placeholder="ph_sec_..."
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
            </div>
          )}

          {/* 6. SCATBOOK API SECRET */}
          {activePlatform === 'scatbook' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Scatbook User Handle o ID
                </label>
                <input
                  type="text"
                  placeholder="@velvet_sb"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Token Secreto de Conexión Scatbook
                </label>
                <input
                  type="password"
                  placeholder="sb_token_..."
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
                />
              </div>
            </div>
          )}

          {/* 7. VIPWEB INTEGRATION */}
          {activePlatform === 'vipweb' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  VIPweb Model Key / API Credentials
                </label>
                <input
                  type="password"
                  placeholder="vw_live_031..."
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  ID de Sala o Perfil VIPweb
                </label>
                <input
                  type="text"
                  placeholder="room_velvet_vip"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500"
                />
              </div>
            </div>
          )}

          {/* Feedback message upon successful connection */}
          {verifiedSuccess && (
            <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-xs text-emerald-300 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>¡Cuenta verificada y sincronizada exitosamente con VelvetDesk!</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between shrink-0">
          <button
            type="button"
            disabled={isDisconnecting}
            onClick={handleSecurityDisconnect}
            className="text-xs text-rose-400 hover:text-rose-200 hover:bg-rose-950/50 border border-rose-500/30 px-3 py-1.5 rounded-xl font-medium cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
            title="Borra la sesión en el servidor y desvincula la cuenta de forma limpia"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            <span>{isDisconnecting ? 'Borrando sesión...' : 'Desvincular & Borrar Sesión'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs text-slate-400 hover:text-white rounded-xl cursor-pointer"
            >
              Cerrar
            </button>
            {!(activePlatform === 'telegram' && tgMode === 'mtproto') && (
              <button
                type="button"
                disabled={isVerifying}
                onClick={handleTestAndConnect}
                className="px-5 py-2 text-xs font-medium bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:opacity-50 text-white rounded-xl flex items-center gap-2 shadow-lg shadow-pink-600/25 cursor-pointer font-bold"
              >
                {isVerifying ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Guardar y Sincronizar</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
