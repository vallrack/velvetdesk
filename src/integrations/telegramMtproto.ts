/**
 * Telegram Personal Account Integration (MTProto via GramJS) — VelvetDesk
 *
 * Connects a creator's personal Telegram account using phone + OTP code (+ optional 2FA)
 * so DMs sent directly to her personal @username enter the Unified Inbox and can be
 * replied to manually or by Gemini AI + VoiceStudio.
 */
import { createRequire } from 'module';
import fs from 'fs';
import type { DB } from './types.js';
import { generateBotReply, synthesizeTts } from './botEngine.js';

const require = createRequire(import.meta.url);
const { TelegramClient, Api } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { NewMessage } = require('telegram/events');

export interface MtprotoStoredConfig {
  type: 'mtproto';
  apiId: number;
  apiHash: string;
  sessionString: string;
  username?: string;
  phone?: string;
}

interface PendingMtprotoAuth {
  client: any;
  apiId: number;
  apiHash: string;
  phone: string;
  phoneCodeHash: string;
  createdAt: number;
}

let mtClient: any | null = null;
let mtUsername: string | null = null;
let mtPhone: string | null = null;
let mtSelfId: string | null = null;
let isStartingMtproto = false;
let pendingAuth: PendingMtprotoAuth | null = null;
let activeDbRef: DB | null = null;
let handlerAttached = false;

const handledMsgIds = new Set<string>();

function resolveApiCredentials(apiIdInput?: string | number, apiHashInput?: string): { apiId: number; apiHash: string } {
  const rawId = apiIdInput || process.env.TELEGRAM_API_ID;
  const rawHash = apiHashInput || process.env.TELEGRAM_API_HASH;
  const apiId = Number(String(rawId || '').trim());
  const apiHash = String(rawHash || '').trim();

  if (!apiId || Number.isNaN(apiId) || !apiHash) {
    throw new Error(
      'Faltan TELEGRAM_API_ID y TELEGRAM_API_HASH (obténlos gratis una sola vez en my.telegram.org).'
    );
  }
  return { apiId, apiHash };
}

export function hasServerMtprotoCredentials(): boolean {
  const id = Number(process.env.TELEGRAM_API_ID || 0);
  const hash = String(process.env.TELEGRAM_API_HASH || '').trim();
  return Boolean(id && !Number.isNaN(id) && hash);
}

export function isTelegramMtprotoConnected(): boolean {
  return Boolean(mtClient && mtClient.connected);
}

export function getTelegramMtprotoUser(): string | null {
  return mtUsername || mtPhone || null;
}

export function parseMtprotoConfig(rawCookie: string): MtprotoStoredConfig | null {
  if (!rawCookie || !rawCookie.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(rawCookie);
    if (parsed?.type === 'mtproto' && parsed.sessionString && parsed.apiId && parsed.apiHash) {
      return {
        type: 'mtproto',
        apiId: Number(parsed.apiId),
        apiHash: String(parsed.apiHash),
        sessionString: String(parsed.sessionString),
        username: parsed.username,
        phone: parsed.phone,
      };
    }
  } catch {}
  return null;
}

async function clearPendingAuth() {
  if (pendingAuth?.client) {
    try {
      await pendingAuth.client.disconnect();
    } catch {}
  }
  pendingAuth = null;
}

async function updateTelegramChannelRow(db: DB | undefined, fields: Record<string, any>) {
  if (!db) return;
  try {
    const payload = { ...fields, updated_at: new Date().toISOString() };
    const { data, error } = await db.from('channels').update(payload).eq('id', 'telegram').select('id');
    if (error) {
      console.warn('[Telegram MTProto] DB update warning:', error.message);
      return;
    }
    if (!data || data.length === 0) {
      await db.from('channels').upsert({
        id: 'telegram',
        name: 'Telegram',
        icon_name: 'Send',
        color: '#229ed9',
        bg_color: 'rgba(34,158,217,0.15)',
        ...payload,
      });
    }
  } catch (e: any) {
    console.warn('[Telegram MTProto] Channel upsert warning:', e?.message);
  }
}

function extractMessageText(message: any): string {
  if (!message) return '[Mensaje]';
  if (message.message) return String(message.message);
  if (message.voice) return '[Nota de voz]';
  if (message.photo) return '[Foto]';
  if (message.video) return '[Video]';
  if (message.document) return '[Archivo]';
  if (message.sticker) return '[Sticker]';
  return '[Mensaje]';
}

async function ensureFanAndThread(
  db: DB,
  peerId: string,
  peerEntity: any,
  lastText: string,
  lastTime: string,
  unreadDeltaOrCount: number,
  setExactUnread = false,
  updatedAtIso?: string
) {
  const firstName = peerEntity?.firstName || '';
  const lastName = peerEntity?.lastName || '';
  const fanName = `${firstName} ${lastName}`.trim() || peerEntity?.username || `Telegram ${peerId.slice(-4)}`;
  const fanHandle = peerEntity?.username ? `@${peerEntity.username}` : `tg_${peerId}`;
  const threadId = `tg-${peerId}`;

  let { data: fan } = await db
    .from('fans')
    .select('*')
    .eq('platform', 'telegram')
    .or(`phone_or_username.eq.${peerId},handle.eq.${fanHandle}`)
    .limit(1)
    .maybeSingle();

  if (!fan) {
    const { data: newFan } = await db
      .from('fans')
      .insert({
        name: fanName,
        handle: fanHandle,
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(fanName)}&background=229ed9&color=fff`,
        platform: 'telegram',
        phone_or_username: peerId,
        notes: 'Fan conectado vía Telegram Personal (MTProto)',
      })
      .select()
      .single();
    fan = newFan;
  } else if (fan.phone_or_username !== peerId) {
    await db.from('fans').update({ phone_or_username: peerId }).eq('id', fan.id);
  }

  if (!fan) return null;

  let { data: thread } = await db.from('threads').select('*').eq('id', threadId).maybeSingle();
  if (!thread) {
    const { data: legacyThread } = await db
      .from('threads')
      .select('*')
      .eq('fan_id', fan.id)
      .eq('platform', 'telegram')
      .maybeSingle();
    thread = legacyThread;
  }

  if (!thread) {
    const { data: newThread } = await db
      .from('threads')
      .insert({
        id: threadId,
        fan_id: fan.id,
        fan_name: fanName,
        fan_handle: fanHandle,
        fan_avatar: fan.avatar,
        platform: 'telegram',
        attended_by: 'bot',
        last_message: lastText,
        last_message_time: lastTime,
        unread_count: Math.max(0, unreadDeltaOrCount),
        fan_tier: fan.tier,
        total_spent: fan.total_spent,
        is_online: true,
        ...(updatedAtIso ? { updated_at: updatedAtIso } : {}),
      })
      .select()
      .single();
    thread = newThread;
  } else {
    const nextUnread = setExactUnread
      ? Math.max(0, unreadDeltaOrCount)
      : Math.max(0, (thread.unread_count || 0) + unreadDeltaOrCount);
    await db
      .from('threads')
      .update({
        last_message: lastText,
        last_message_time: lastTime,
        unread_count: nextUnread,
        is_online: true,
        updated_at: updatedAtIso || new Date().toISOString(),
      })
      .eq('id', thread.id);
  }

  if (!thread) return null;
  return { fan, thread, fanName, fanHandle };
}

export async function syncRecentTelegramMtprotoDialogs(
  db: DB,
  limitDialogs = 12,
  msgsPerDialog = 10
): Promise<{ ok: boolean; syncedDialogs: number; syncedMessages: number }> {
  if (!mtClient || !mtClient.connected) {
    return { ok: false, syncedDialogs: 0, syncedMessages: 0 };
  }

  let syncedDialogs = 0;
  let syncedMessages = 0;

  try {
    const me = await mtClient.getMe().catch(() => null);
    if (me?.id) mtSelfId = String(me.id);

    const dialogs = await mtClient.getDialogs({ limit: 25 });
    const privateDialogs = (dialogs || []).filter((d: any) => {
      const ent = d?.entity;
      if (!d?.isUser || !ent || ent.bot) return false;
      const eid = String(ent.id || '');
      if (!eid || eid === '777000' || (mtSelfId && eid === mtSelfId)) return false;
      return true;
    }).slice(0, limitDialogs);

    for (const dialog of privateDialogs) {
      const ent = dialog.entity;
      const peerId = String(ent.id);
      const history = await mtClient.getMessages(ent, { limit: msgsPerDialog }).catch(() => []);
      if (!history || history.length === 0) continue;

      const chronological = [...history].reverse();
      const latest = chronological[chronological.length - 1];
      const latestDate = latest?.date ? new Date(Number(latest.date) * 1000) : new Date();
      const latestText = extractMessageText(latest);
      const latestTimeStr = latestDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const ensured = await ensureFanAndThread(
        db,
        peerId,
        ent,
        latestText,
        latestTimeStr,
        Number(dialog.unreadCount || 0),
        true,
        latestDate.toISOString()
      );
      if (!ensured) continue;

      const activeThreadId = ensured.thread.id;
      syncedDialogs++;

      for (const m of chronological) {
        if (!m?.id) continue;
        const msgId = `tg-mt-${peerId}-${m.id}`;
        const { data: exists } = await db.from('messages').select('id').eq('id', msgId).maybeSingle();
        if (exists) continue;

        const mDate = m.date ? new Date(Number(m.date) * 1000) : new Date();
        const mText = extractMessageText(m);
        const { error: insErr } = await db.from('messages').insert({
          id: msgId,
          chat_id: activeThreadId,
          sender: m.out ? 'creator' : 'fan',
          text: mText,
          timestamp: mDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: m.out ? 'delivered' : 'read',
          created_at: mDate.toISOString(),
        });
        if (!insErr) syncedMessages++;
      }
    }

    console.log(`[Telegram MTProto] Synced ${syncedDialogs} chats, ${syncedMessages} messages ✅`);
    return { ok: true, syncedDialogs, syncedMessages };
  } catch (err: any) {
    console.warn('[Telegram MTProto] Dialog sync warning:', err?.message || err);
    return { ok: false, syncedDialogs, syncedMessages };
  }
}

function attachMessageHandler(client: any, db: DB) {
  activeDbRef = db;
  if (handlerAttached) return;
  handlerAttached = true;

  client.addEventHandler(async (event: any) => {
    try {
      const message = event?.message;
      if (!message) return;

      const isPrivate = Boolean(
        event?.isPrivate ||
        message?.isPrivate ||
        message?.peerId?.className === 'PeerUser'
      );
      if (!isPrivate) return;

      const chatEntity = await message.getChat().catch(() => null);
      const senderEntity = await message.getSender().catch(() => null);
      const peerEntity = message.out ? (chatEntity || senderEntity) : (senderEntity || chatEntity);

      if (peerEntity?.bot) return;

      const peerId = String(
        peerEntity?.id ||
        message?.peerId?.userId ||
        message?.chatId ||
        message?.senderId ||
        ''
      ).replace(/^-/, '').trim();

      if (!peerId || peerId === '777000' || (mtSelfId && peerId === mtSelfId)) return;

      const dedupKey = `${peerId}:${message.id}`;
      if (handledMsgIds.has(dedupKey)) return;
      handledMsgIds.add(dedupKey);
      if (handledMsgIds.size > 1000) {
        const first = handledMsgIds.values().next().value;
        if (first) handledMsgIds.delete(first);
      }

      const text = extractMessageText(message);
      const msgId = `tg-mt-${peerId}-${message.id}`;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Skip if already stored in DB
      const { data: existingMsg } = await db.from('messages').select('id').eq('id', msgId).maybeSingle();
      if (existingMsg) return;

      const isFromCreatorPhone = Boolean(message.out);
      const ensured = await ensureFanAndThread(
        db,
        peerId,
        peerEntity,
        text,
        nowTime,
        isFromCreatorPhone ? 0 : 1,
        isFromCreatorPhone
      );
      if (!ensured) return;

      const { fan, thread, fanName } = ensured;
      const activeThreadId = thread.id;

      await db.from('messages').insert({
        id: msgId,
        chat_id: activeThreadId,
        sender: isFromCreatorPhone ? 'creator' : 'fan',
        text,
        timestamp: nowTime,
        status: isFromCreatorPhone ? 'delivered' : 'read',
      });

      console.log(`[Telegram MTProto] ${isFromCreatorPhone ? 'Outbound' : 'Incoming'} DM synced (${fanName} / ${peerId}): "${text.slice(0, 40)}" ✅`);

      // Auto-reply ONLY for incoming fan messages when attended by bot
      if (!isFromCreatorPhone && thread.attended_by === 'bot' && text.trim()) {
        const [personaRes, rulesRes, vaultRes, gatewaysRes, historyRes] = await Promise.all([
          db.from('bot_persona').select('*').eq('id', 1).single(),
          db.from('bot_rules').select('*').eq('enabled', true),
          db.from('vault_items').select('id, title, type, price'),
          db.from('payment_gateways').select('name, type, currency, wallet_or_account, instructions').eq('enabled', true),
          db.from('messages').select('sender, text').eq('chat_id', activeThreadId).order('created_at', { ascending: true }).limit(20),
        ]);

        const persona = personaRes.data;
        const delayMs = Math.max(1500, (persona?.human_typing_delay_seconds || 2.5) * 1000);
        const replyPeer = peerEntity || Number(peerId);

        setTimeout(async () => {
          try {
            if (!mtClient || !mtClient.connected) return;

            const { reply, isVoice } = await generateBotReply({
              fanName,
              fanTier: fan?.tier || 'curioso',
              platform: 'telegram',
              persona: { tone: persona?.tone, customSystemPrompt: persona?.custom_system_prompt },
              rules: (rulesRes.data || []).map((r: any) => ({
                id: r.id,
                name: r.name,
                enabled: r.enabled,
                triggers: r.triggers,
                actionType: r.action_type,
                replyContent: r.reply_content,
                targetPpvId: r.target_ppv_id,
              })),
              messages: (historyRes.data || []).map((m: any) => ({ sender: m.sender, text: m.text })),
              vaultMenu: (vaultRes.data || []).map((v: any) => ({ id: v.id, title: v.title, type: v.type, price: v.price })),
              gateways: (gatewaysRes.data || []).map((g: any) => ({
                name: g.name,
                type: g.type,
                currency: g.currency,
                wallet_or_account: g.wallet_or_account,
                instructions: g.instructions,
              })),
            });

            if (!reply || !mtClient || !mtClient.connected) return;

            // Show natural typing indicator before sending
            try {
              await mtClient.invoke(
                new Api.messages.SetTyping({
                  peer: replyPeer,
                  action: isVoice ? new Api.SendMessageRecordAudioAction({}) : new Api.SendMessageTypingAction({}),
                })
              );
            } catch {}

            let sent = false;
            if (isVoice) {
              const tts = await synthesizeTts(reply);
              if (tts.success && tts.audioPath && fs.existsSync(tts.audioPath)) {
                await mtClient.sendFile(replyPeer, {
                  file: tts.audioPath,
                  voiceNote: true,
                });
                sent = true;
              }
            }
            if (!sent) {
              await mtClient.sendMessage(replyPeer, { message: reply });
            }

            const botTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            await db.from('messages').insert({
              chat_id: activeThreadId,
              sender: 'bot',
              text: reply,
              timestamp: botTime,
              status: 'delivered',
            });
            await db
              .from('threads')
              .update({
                last_message: reply,
                last_message_time: botTime,
                unread_count: 0,
                updated_at: new Date().toISOString(),
              })
              .eq('id', activeThreadId);
          } catch (botErr: any) {
            console.error('[Telegram MTProto] Bot reply error:', botErr?.message || botErr);
          }
        }, delayMs);
      }
    } catch (e: any) {
      console.error('[Telegram MTProto] Incoming message error:', e?.message || e);
    }
  }, new NewMessage({}));
}

export async function sendTelegramMtprotoCode(params: {
  phone: string;
  apiId?: string | number;
  apiHash?: string;
}): Promise<{ phoneCodeHash: string; phone: string }> {
  const cleanPhone = String(params.phone || '').replace(/[^\d+]/g, '').trim();
  if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 8) {
    throw new Error('Ingresa un número válido con código de país (ej: +573001234567).');
  }

  const { apiId, apiHash } = resolveApiCredentials(params.apiId, params.apiHash);

  await clearPendingAuth();

  const client = new TelegramClient(new StringSession(''), apiId, apiHash, {
    connectionRetries: 5,
  });

  await client.connect();

  const res = await client.sendCode({ apiId, apiHash }, cleanPhone);
  const phoneCodeHash = res?.phoneCodeHash;
  if (!phoneCodeHash) {
    await client.disconnect().catch(() => {});
    throw new Error('Telegram no devolvió phoneCodeHash. Verifica el número.');
  }

  pendingAuth = {
    client,
    apiId,
    apiHash,
    phone: cleanPhone,
    phoneCodeHash,
    createdAt: Date.now(),
  };

  console.log(`[Telegram MTProto] OTP code requested for ${cleanPhone} ✅`);
  return { phoneCodeHash, phone: cleanPhone };
}

async function finalizeMtprotoLogin(
  client: any,
  apiId: number,
  apiHash: string,
  phone: string,
  db: DB,
  encryptSecret: (s: string) => string
) {
  if (mtClient && mtClient !== client) {
    try {
      await mtClient.disconnect();
    } catch {}
  }

  const me = await client.getMe();
  const username = me?.username ? `@${me.username}` : phone;
  const fullName = [me?.firstName, me?.lastName].filter(Boolean).join(' ').trim();
  const sessionString = String(client.session.save() || '');

  mtClient = client;
  mtUsername = username;
  mtPhone = phone;
  mtSelfId = me?.id ? String(me.id) : null;
  handlerAttached = false;
  pendingAuth = null;

  attachMessageHandler(client, db);
  // Sync recent private dialogs (also initializes GramJS update state for live DMs)
  await syncRecentTelegramMtprotoDialogs(db, 12, 10);

  const storedConfig: MtprotoStoredConfig = {
    type: 'mtproto',
    apiId,
    apiHash,
    sessionString,
    username,
    phone,
  };

  await updateTelegramChannelRow(db, {
    status: 'connected',
    sync_type: 'MTProto (Cuenta Personal)',
    auth_method: 'credentials',
    account_username: username,
    credential_info: fullName ? `${fullName} (${username})` : `Personal (${username})`,
    session_cookie: encryptSecret(JSON.stringify(storedConfig)),
    last_sync_time: 'En tiempo real (MTProto)',
    latency_ms: 35,
  });

  console.log(`[Telegram MTProto] Signed in and listening as ${username} ✅`);
  return { ok: true, username, fullName, phone };
}

export async function verifyTelegramMtprotoCode(
  params: { code: string; password?: string },
  db: DB,
  encryptSecret: (s: string) => string
): Promise<{ ok: boolean; requires2FA?: boolean; username?: string; fullName?: string; message?: string }> {
  if (!pendingAuth) {
    throw new Error('La solicitud de código expiró. Vuelve a pulsar "Enviar Código a Telegram".');
  }

  const cleanCode = String(params.code || '').replace(/\s+/g, '');
  if (!cleanCode || cleanCode.length < 4) {
    throw new Error('Ingresa el código de 5 dígitos que te envió Telegram.');
  }

  const { client, apiId, apiHash, phone, phoneCodeHash } = pendingAuth;

  try {
    await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: phone,
        phoneCodeHash,
        phoneCode: cleanCode,
      })
    );
  } catch (err: any) {
    const errMsg = String(err?.errorMessage || err?.message || '');
    if (errMsg.includes('SESSION_PASSWORD_NEEDED')) {
      if (!params.password) {
        return {
          ok: false,
          requires2FA: true,
          message: 'Esta cuenta tiene verificación en dos pasos (2FA). Ingresa tu contraseña de Telegram.',
        };
      }
      await client.signInWithPassword(
        { apiId, apiHash },
        {
          password: async () => String(params.password),
          onError: (e: any) => {
            throw e;
          },
        }
      );
    } else {
      throw new Error(errMsg || 'Código incorrecto o expirado.');
    }
  }

  return await finalizeMtprotoLogin(client, apiId, apiHash, phone, db, encryptSecret);
}

export async function verifyTelegramMtprotoPassword(
  password: string,
  db: DB,
  encryptSecret: (s: string) => string
): Promise<{ ok: boolean; username?: string; fullName?: string }> {
  if (!pendingAuth) {
    throw new Error('No hay una sesión MTProto esperando contraseña 2FA. Solicita un código nuevo.');
  }
  if (!password) {
    throw new Error('Ingresa la contraseña de verificación en dos pasos de Telegram.');
  }

  const { client, apiId, apiHash, phone } = pendingAuth;
  await client.signInWithPassword(
    { apiId, apiHash },
    {
      password: async () => password,
      onError: (e: any) => {
        throw e;
      },
    }
  );

  return await finalizeMtprotoLogin(client, apiId, apiHash, phone, db, encryptSecret);
}

export async function startTelegramMtproto(config: MtprotoStoredConfig, db: DB): Promise<boolean> {
  if (isStartingMtproto) return false;
  if (mtClient && mtClient.connected) return true;
  isStartingMtproto = true;

  try {
    const client = new TelegramClient(
      new StringSession(config.sessionString),
      config.apiId,
      config.apiHash,
      { connectionRetries: 5 }
    );

    await client.connect();
    const authorized = await client.isUserAuthorized();
    if (!authorized) {
      await client.disconnect().catch(() => {});
      await updateTelegramChannelRow(db, {
        status: 'action_required',
        last_sync_time: 'Sesión MTProto expirada — vuelve a iniciar sesión',
      });
      return false;
    }

    const me = await client.getMe().catch(() => null);
    mtClient = client;
    mtUsername = me?.username ? `@${me.username}` : config.username || config.phone || null;
    mtPhone = config.phone || null;
    mtSelfId = me?.id ? String(me.id) : null;
    handlerAttached = false;

    attachMessageHandler(client, db);
    // Warm dialogs + import recent DMs so live updates fire reliably
    syncRecentTelegramMtprotoDialogs(db, 12, 10).catch(() => {});
    await updateTelegramChannelRow(db, {
      status: 'connected',
      sync_type: 'MTProto (Cuenta Personal)',
      last_sync_time: 'En tiempo real (MTProto)',
      ...(mtUsername ? { account_username: mtUsername } : {}),
    });

    console.log(`[Telegram MTProto] Restored session for ${mtUsername || 'personal account'} ✅`);
    return true;
  } catch (err: any) {
    console.warn('[Telegram MTProto] Restore error:', err?.message || err);
    return false;
  } finally {
    isStartingMtproto = false;
  }
}

export async function disconnectTelegramMtproto(db?: DB) {
  await clearPendingAuth();
  if (mtClient) {
    try {
      await mtClient.disconnect();
    } catch {}
    try {
      await mtClient.destroy();
    } catch {}
    mtClient = null;
  }
  mtUsername = null;
  mtPhone = null;
  mtSelfId = null;
  handlerAttached = false;
  activeDbRef = null;

  if (db) {
    await updateTelegramChannelRow(db, {
      status: 'disconnected',
      api_key_or_token: null,
      session_cookie: null,
      account_username: null,
      credential_info: 'No conectado',
      last_sync_time: 'Desconectado',
      latency_ms: 0,
    });
  }
  console.log('[Telegram MTProto] Disconnected cleanly ✅');
}

export async function sendTelegramMtprotoMessage(
  target: string | number,
  text: string,
  media?: any
): Promise<boolean> {
  if (!mtClient || !mtClient.connected) {
    if (activeDbRef) {
      const { data: ch } = await activeDbRef
        .from('channels')
        .select('session_cookie')
        .eq('id', 'telegram')
        .maybeSingle();
      if (ch?.session_cookie) {
        console.warn('[Telegram MTProto] Client temporarily disconnected.');
      }
    }
    return false;
  }

  const raw = String(target).replace(/^tg-/, '').trim();
  if (!raw) return false;

  // GramJS accepts numeric IDs (BigInt or number) or @username
  const peer: any = /^\d+$/.test(raw) ? raw : raw.startsWith('@') ? raw : `@${raw}`;

  try {
    let entity: any = peer;
    try {
      entity = await mtClient.getInputEntity(/^\d+$/.test(raw) ? Number(raw) : peer);
    } catch {
      entity = peer;
    }

    if (media?.url) {
      const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
      const mediaUrl = String(media.url).startsWith('http')
        ? String(media.url)
        : `${appUrl}${String(media.url).startsWith('/') ? '' : '/'}${media.url}`;

      await mtClient.sendFile(entity, {
        file: mediaUrl,
        caption: text || '',
        voiceNote: Boolean(media.type === 'audio' || media.isVoice),
      });
    } else {
      await mtClient.sendMessage(entity, { message: text || '' });
    }
    console.log(`[Telegram MTProto] Outbound message sent to ${raw} ✅`);
    return true;
  } catch (err: any) {
    console.error(`[Telegram MTProto] Send error to ${raw}:`, err?.message || err);
    return false;
  }
}
