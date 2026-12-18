import React, { useState, useEffect } from 'react';
import {
  Radio,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Shield,
  Key,
  Wifi,
  Sparkles,
  Server,
  Zap,
  Plus,
  QrCode,
  LogIn,
  Trash2,
  Copy,
  Link2,
} from 'lucide-react';
import { ChannelIntegration, PlatformId } from '../../types';
import { PlatformBadge } from '../common/PlatformBadge';
import { ChannelAuthModal } from './ChannelAuthModal';

interface ChannelsViewProps {
  channels: ChannelIntegration[];
  onRefreshChannel: (channelId: string) => void;
  onUpdateChannelCredentials?: (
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
  onOpenWebhooks?: () => void;
}

export const ChannelsView: React.FC<ChannelsViewProps> = ({
  channels,
  onRefreshChannel,
  onUpdateChannelCredentials,
  onDisconnectChannel,
  onOpenWebhooks,
}) => {
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [authModalChannel, setAuthModalChannel] = useState<ChannelIntegration | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Zero-Friction Client Invite Link & Live 2FA Relay Monitor
  const [inviteClientName, setInviteClientName] = useState('Valentina');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [pendingRelays, setPendingRelays] = useState<any[]>([]);
  const [copiedRelayCode, setCopiedRelayCode] = useState<string | null>(null);
  const [healthWarning, setHealthWarning] = useState<string | null>(null);

  const clientInviteUrl = `${
    typeof window !== 'undefined' ? window.location.origin : 'https://velvetdesk.app'
  }/conectar?client=${encodeURIComponent(inviteClientName.trim() || 'Creadora')}`;

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (!h) return;
        if (h.hasSupabase === false) {
          setHealthWarning(`Supabase no está configurado correctamente en Vercel (${h.supabaseError || 'faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'}).`);
        } else if (h.hasServiceRoleKey === false) {
          setHealthWarning('Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno de Vercel. Sin esta clave, Supabase bloquea el guardado de sesiones.');
        } else if (h.supabaseReachable === false) {
          setHealthWarning(`Vercel no puede conectar con Supabase (${h.supabaseHost || 'host desconocido'}): ${h.supabaseError || 'Proyecto pausado o URL inválida — revisa tu proyecto en supabase.com'}.`);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const pollRelays = async () => {
      try {
        const token = localStorage.getItem('vd_auth_token') || 'velvet-master-admin-token';
        const res = await fetch('/api/onboarding/pending-codes', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok) setPendingRelays(data.relays || []);
      } catch {}
    };
    pollRelays();
    const t = setInterval(pollRelays, 3500);
    return () => clearInterval(t);
  }, []);

  const handleConfirmRelay = async (relay: any) => {
    try {
      const token = localStorage.getItem('vd_auth_token') || 'velvet-master-admin-token';
      await fetch('/api/onboarding/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platform: relay.platform || relay.channelId,
          accountUsername: relay.accountUsername || '@creator_vip',
          clientName: relay.clientName || 'Creadora',
        }),
      });
      onUpdateChannelCredentials?.((relay.platform || relay.channelId) as PlatformId, {
        credentialInfo: `Agencia Activa (${relay.clientName} • ${relay.accountUsername})`,
        accountUsername: relay.accountUsername,
        status: 'connected',
      });
      setPendingRelays((prev) => prev.filter((r) => r.channelId !== relay.channelId));
    } catch {}
  };

  const handleRefresh = (id: string) => {
    setRefreshingId(id);
    onRefreshChannel(id);
    setTimeout(() => setRefreshingId(null), 1200);
  };

  const handleOpenAuth = (ch: ChannelIntegration) => {
    setAuthModalChannel(ch);
    setIsAuthModalOpen(true);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden">
      {/* Top Header */}
      <div className="p-4 sm:p-6 border-b border-slate-800 bg-slate-900/50 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-pink-400" />
              Canales Conectados & Centralización Omnicanal (RF1.1)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Inicia sesión y sincroniza tus cuentas de OnlyFans, Fansly, Telegram, ManyVids, WhatsApp, Pornhub, Scatbook y VIPweb.
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <button
              onClick={() => handleOpenAuth(channels[0])}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-pink-600/20 cursor-pointer transition-all"
            >
              <LogIn className="w-4 h-4" />
              <span>Vincular / Iniciar Sesión</span>
            </button>

            {onOpenWebhooks && (
              <button
                onClick={onOpenWebhooks}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-pink-500/50 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
              >
                <Radio className="w-4 h-4 text-pink-400" />
                <span>Monitor de Webhooks</span>
              </button>
            )}

            <div className="hidden md:flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 rounded-xl text-xs text-emerald-300 font-semibold">
              <Wifi className="w-4 h-4 text-emerald-400" />
              <span>{channels.filter((c) => c.status === 'connected').length}/{channels.length} Sincronizados</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {healthWarning && (
          <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{healthWarning}</span>
          </div>
        )}
        {/* Zero-Friction Client Onboarding Link Generator */}
        <div className="bg-gradient-to-r from-pink-950/40 via-slate-900 to-purple-950/40 border border-pink-500/30 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-pink-400" />
              <h3 className="font-bold text-white text-sm">
                Enlace de Vinculación Rápida para tu Cliente (Cero Pasos Técnicos)
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                Modo Agencia
              </span>
            </div>
            <p className="text-xs text-slate-300 max-w-2xl">
              Envía este link por WhatsApp a la creadora: ella vincula su WhatsApp en 10 segundos y te envía su código de verificación de OnlyFans/Fansly directo aquí en tiempo real sin instalar nada.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={inviteClientName}
              onChange={(e) => setInviteClientName(e.target.value)}
              placeholder="Nombre creadora"
              className="w-36 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
              title="Nombre artístico de tu cliente"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(clientInviteUrl);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2000);
              }}
              className="px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md"
            >
              {copiedInvite ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedInvite ? '¡Link Copiado!' : 'Copiar Link Cliente'}</span>
            </button>
            <a
              href={clientInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              title="Ver cómo lo ve la creadora en su celular"
            >
              <span>Vista Cliente</span>
              <ExternalLink className="w-3.5 h-3.5 text-pink-400" />
            </a>
          </div>
        </div>

        {/* Live Incoming 2FA Codes from Client (/conectar) */}
        {pendingRelays.length > 0 && (
          <div className="space-y-2.5">
            {pendingRelays.map((relay, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>
                      Solicitud en Vivo de {relay.clientName} ({String(relay.platform || relay.channelId).toUpperCase()})
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Cuenta: <strong className="text-white">{relay.accountUsername || 'Pendiente'}</strong>
                    {relay.code ? (
                      <>
                        {' '}• Código 2FA recibido:{' '}
                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-emerald-500/50 font-mono font-black text-emerald-300 tracking-widest text-sm">
                          {relay.code}
                        </span>
                      </>
                    ) : (
                      ' • La clienta ya está lista esperando que inicies sesión en AdsPower para enviarte su código.'
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {relay.code && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(relay.code);
                        setCopiedRelayCode(relay.code);
                        setTimeout(() => setCopiedRelayCode(null), 2000);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedRelayCode === relay.code ? 'Copiado' : 'Copiar Código'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleConfirmRelay(relay)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmar Sesión Activa</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {channels.map((ch) => {
            const isRefreshing = refreshingId === ch.id;

            return (
              <div
                key={ch.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 hover:border-pink-500/30 transition-all flex flex-col justify-between shadow-lg"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-center justify-between mb-3">
                    <PlatformBadge platform={ch.id} size="md" />
                    <span
                      className={`flex items-center gap-1.5 text-[11px] font-semibold font-mono px-2.5 py-1 rounded-full border ${
                        ch.status === 'connected'
                          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                          : ch.status === 'reconnecting'
                            ? 'text-sky-400 bg-sky-500/10 border-sky-500/20'
                            : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          ch.status === 'connected'
                            ? 'bg-emerald-400 animate-pulse'
                            : ch.status === 'reconnecting'
                              ? 'bg-sky-400 animate-pulse'
                              : 'bg-amber-400'
                        }`}
                      />
                      {ch.status === 'connected'
                        ? 'EN LÍNEA'
                        : ch.status === 'reconnecting'
                          ? 'RECONECTANDO'
                          : ch.status === 'action_required'
                            ? 'REVISAR SESIÓN'
                            : 'DESCONECTADO'}
                    </span>
                  </div>

                  {/* Sync type & credential info */}
                  <div className="space-y-2 my-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Tipo de Enlace:</span>
                      <span className="font-semibold text-white truncate max-w-[170px] text-right">
                        {ch.syncType}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Latencia Webhook:</span>
                      <span className="font-mono text-emerald-400 font-bold">{ch.latencyMs} ms</span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Última Sincronización:</span>
                      <span className="text-slate-300 font-mono">{ch.lastSyncTime}</span>
                    </div>

                    <div className="p-2.5 bg-slate-950 border border-slate-800/80 rounded-xl mt-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-500 uppercase block font-mono">
                          Cuenta / Credenciales:
                        </span>
                        <span className="text-xs font-mono text-pink-300 truncate block mt-0.5">
                          {ch.credentialInfo}
                        </span>
                      </div>
                      <button
                        onClick={() => handleOpenAuth(ch)}
                        className="px-2.5 py-1 rounded-lg bg-pink-600/20 hover:bg-pink-600/30 text-pink-300 text-[11px] font-semibold border border-pink-500/30 shrink-0 cursor-pointer transition-colors"
                      >
                        Gestionar
                      </button>
                    </div>
                  </div>

                  {/* Live Stats */}
                  <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-slate-950/60 rounded-xl border border-slate-800/60 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-mono">Chats Activos</span>
                      <span className="font-bold text-white font-mono text-sm">{ch.activeChatsCount}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-mono">Ventas Hoy</span>
                      <span className="font-bold text-emerald-400 font-mono text-sm">
                        ${ch.todayRevenue.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer action */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between mt-2">
                  <button
                    onClick={() => handleOpenAuth(ch)}
                    className="text-xs text-pink-400 hover:text-pink-300 font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    {ch.id === 'whatsapp' ? (
                      <QrCode className="w-3.5 h-3.5" />
                    ) : (
                      <Key className="w-3.5 h-3.5" />
                    )}
                    <span>{ch.status === 'connected' ? 'Configurar Sesión' : 'Iniciar Sesión'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {(ch.status === 'connected' || ch.status === 'reconnecting' || ch.status === 'action_required') && onDisconnectChannel && (
                      <button
                        onClick={async () => {
                          if (window.confirm(`¿Desvincular ${ch.name} y borrar sesión del servidor?`)) {
                            await onDisconnectChannel(ch.id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 hover:text-rose-200 cursor-pointer transition-colors border border-rose-800/40"
                        title="Desvincular y borrar sesión"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => handleRefresh(ch.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
                      title="Forzar resincronización"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-pink-400' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Account Login and Credential Modal */}
      <ChannelAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        channel={authModalChannel}
        allChannels={channels}
        onSelectChannelToEdit={(ch) => setAuthModalChannel(ch)}
        onSaveCredentials={(channelId, creds) => {
          if (onUpdateChannelCredentials) {
            onUpdateChannelCredentials(channelId, creds);
          }
        }}
        onDisconnectChannel={onDisconnectChannel}
      />
    </div>
  );
};
