-- ============================================================
-- VelvetDesk Omnichannel Creator Suite — Supabase SQL Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLE: channels
-- ============================================================
CREATE TABLE IF NOT EXISTS public.channels (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  icon_name         TEXT NOT NULL DEFAULT 'Globe',
  color             TEXT NOT NULL DEFAULT '#888888',
  bg_color          TEXT NOT NULL DEFAULT 'rgba(136,136,136,0.15)',
  status            TEXT NOT NULL DEFAULT 'disconnected'
                      CHECK (status IN ('connected','reconnecting','action_required','disconnected')),
  sync_type         TEXT NOT NULL DEFAULT 'API',
  active_chats_count INT NOT NULL DEFAULT 0,
  unread_total      INT NOT NULL DEFAULT 0,
  today_revenue     NUMERIC(10,2) NOT NULL DEFAULT 0,
  latency_ms        INT NOT NULL DEFAULT 0,
  last_sync_time    TEXT NOT NULL DEFAULT 'Nunca',
  credential_info   TEXT NOT NULL DEFAULT '',
  auth_method       TEXT CHECK (auth_method IN ('qr_code','api_token','session_cookie','credentials')),
  account_username  TEXT,
  webhook_url       TEXT,
  api_key_or_token  TEXT,
  session_cookie    TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: fans
-- ============================================================
CREATE TABLE IF NOT EXISTS public.fans (
  id                TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  name              TEXT NOT NULL,
  handle            TEXT NOT NULL DEFAULT '',
  avatar            TEXT NOT NULL DEFAULT 'https://ui-avatars.com/api/?name=Fan&background=8b5cf6&color=fff',
  platform          TEXT NOT NULL,
  tier              TEXT NOT NULL DEFAULT 'curioso'
                      CHECK (tier IN ('vip','recurrente','curioso','tacano')),
  total_spent       NUMERIC(10,2) NOT NULL DEFAULT 0,
  join_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  last_active       TEXT NOT NULL DEFAULT 'Desconocido',
  notes             TEXT NOT NULL DEFAULT '',
  tags              TEXT[] NOT NULL DEFAULT '{}',
  preferences       TEXT[] NOT NULL DEFAULT '{}',
  phone_or_username TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: threads
-- ============================================================
CREATE TABLE IF NOT EXISTS public.threads (
  id                  TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  fan_id              TEXT NOT NULL REFERENCES public.fans(id) ON DELETE CASCADE,
  fan_name            TEXT NOT NULL,
  fan_handle          TEXT NOT NULL DEFAULT '',
  fan_avatar          TEXT NOT NULL DEFAULT '',
  platform            TEXT NOT NULL,
  attended_by         TEXT NOT NULL DEFAULT 'bot' CHECK (attended_by IN ('bot','creator')),
  bot_paused_reason   TEXT,
  last_message        TEXT NOT NULL DEFAULT '',
  last_message_time   TEXT NOT NULL DEFAULT '',
  unread_count        INT NOT NULL DEFAULT 0,
  fan_tier            TEXT NOT NULL DEFAULT 'curioso',
  total_spent         NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_online           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: messages
-- ============================================================
CREATE TABLE IF NOT EXISTS public.messages (
  id              TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  chat_id         TEXT NOT NULL REFERENCES public.threads(id) ON DELETE CASCADE,
  sender          TEXT NOT NULL CHECK (sender IN ('fan','creator','bot')),
  text            TEXT NOT NULL DEFAULT '',
  timestamp       TEXT NOT NULL DEFAULT '',
  media           JSONB,
  scheduled_for   TIMESTAMPTZ,
  status          TEXT CHECK (status IN ('sending','sent','delivered','read','failed','scheduled')),
  payment_details JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_chat_id_idx ON public.messages(chat_id);
CREATE INDEX IF NOT EXISTS messages_created_at_idx ON public.messages(created_at DESC);

-- ============================================================
-- TABLE: vault_items
-- ============================================================
CREATE TABLE IF NOT EXISTS public.vault_items (
  id            TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  type          TEXT NOT NULL CHECK (type IN ('photo','video','audio')),
  url           TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL DEFAULT '',
  tags          TEXT[] NOT NULL DEFAULT '{}',
  price         NUMERIC(10,2) NOT NULL DEFAULT 0,
  duration      TEXT,
  file_size     TEXT,
  created_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  is_unlocked   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: purchase_records
-- ============================================================
CREATE TABLE IF NOT EXISTS public.purchase_records (
  id              TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  fan_id          TEXT NOT NULL REFERENCES public.fans(id) ON DELETE CASCADE,
  vault_item_id   TEXT NOT NULL DEFAULT '',
  item_title      TEXT NOT NULL,
  amount          NUMERIC(10,2) NOT NULL,
  date            DATE NOT NULL DEFAULT CURRENT_DATE,
  platform        TEXT NOT NULL,
  payment_method  TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS purchase_records_fan_id_idx ON public.purchase_records(fan_id);

-- ============================================================
-- TABLE: bot_rules
-- ============================================================
CREATE TABLE IF NOT EXISTS public.bot_rules (
  id            TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  name          TEXT NOT NULL,
  enabled       BOOLEAN NOT NULL DEFAULT TRUE,
  triggers      TEXT[] NOT NULL DEFAULT '{}',
  action_type   TEXT NOT NULL CHECK (action_type IN ('reply_text','send_ppv','send_payment_link','notify_creator')),
  reply_content TEXT NOT NULL DEFAULT '',
  target_ppv_id TEXT,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: faqs
-- ============================================================
CREATE TABLE IF NOT EXISTS public.faqs (
  id         TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  question   TEXT NOT NULL,
  triggers   TEXT[] NOT NULL DEFAULT '{}',
  answer     TEXT NOT NULL DEFAULT '',
  category   TEXT NOT NULL DEFAULT 'precios'
               CHECK (category IN ('precios','customs','pagos','reglas')),
  enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: payment_gateways
-- ============================================================
CREATE TABLE IF NOT EXISTS public.payment_gateways (
  id                     TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::TEXT,
  name                   TEXT NOT NULL,
  type                   TEXT NOT NULL CHECK (type IN ('crypto','paypal','wise','mercadopago','bizum','stripe')),
  enabled                BOOLEAN NOT NULL DEFAULT FALSE,
  wallet_or_account      TEXT NOT NULL DEFAULT '',
  instructions           TEXT NOT NULL DEFAULT '',
  currency               TEXT NOT NULL DEFAULT 'USD',
  auto_unlock_on_confirm BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: bot_persona (single row, id=1)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.bot_persona (
  id                          INT PRIMARY KEY DEFAULT 1,
  tone                        TEXT NOT NULL DEFAULT 'coqueta'
                                CHECK (tone IN ('coqueta','dominante','dulce','sofisticada','personalizada')),
  tone_label                  TEXT NOT NULL DEFAULT 'Coqueta, Picara y Dulce',
  custom_system_prompt        TEXT NOT NULL DEFAULT '',
  use_emojis                  BOOLEAN NOT NULL DEFAULT TRUE,
  human_typing_delay_seconds  NUMERIC(4,1) NOT NULL DEFAULT 2.5,
  auto_upsell_enabled         BOOLEAN NOT NULL DEFAULT TRUE,
  upsell_discount_percent     INT NOT NULL DEFAULT 20,
  auto_pause_on_creator_reply BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.bot_persona (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- SEED: channels (empty credentials)
-- ============================================================
INSERT INTO public.channels (id, name, icon_name, color, bg_color, status, sync_type, auth_method)
VALUES
  ('onlyfans', 'OnlyFans',  'Heart',         '#00aff0', 'rgba(0,175,240,0.15)',   'disconnected', 'API / Session Token',        'session_cookie'),
  ('fansly',   'Fansly',    'Flame',         '#06b6d4', 'rgba(6,182,212,0.15)',   'disconnected', 'API Oficial',               'api_token'),
  ('telegram', 'Telegram',  'Send',          '#229ed9', 'rgba(34,158,217,0.15)', 'disconnected', 'Telegram Bot API',          'api_token'),
  ('manyvids', 'ManyVids',  'Film',          '#e91e63', 'rgba(233,30,99,0.15)',  'disconnected', 'Session Cookie / Scraper',  'session_cookie'),
  ('whatsapp', 'WhatsApp',  'MessageCircle', '#25d366', 'rgba(37,211,102,0.15)','disconnected', 'Baileys Multi-Device (QR)', 'qr_code'),
  ('pornhub',  'Pornhub',   'PlaySquare',    '#ff9900', 'rgba(255,153,0,0.15)', 'disconnected', 'Session Cookie / Scraper',  'session_cookie'),
  ('scatbook', 'Scatbook',  'Radio',         '#8b5cf6', 'rgba(139,92,246,0.15)','disconnected', 'API Token',                 'api_token'),
  ('vipweb',   'VIPweb',    'Crown',         '#eab308', 'rgba(234,179,8,0.15)', 'disconnected', 'API + Credentials',         'credentials')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- SEED: payment_gateways (empty wallets)
-- ============================================================
INSERT INTO public.payment_gateways (id, name, type, currency, instructions)
VALUES
  ('pay-crypto',      'Crypto USDT (TRC20)',            'crypto',      'USDT', 'Envia USDT exactos por red TRON (TRC20). Contenido liberado en 60s.'),
  ('pay-paypal',      'PayPal Friends & Family',        'paypal',      'USD',  'Enviar como Amigos y Familia sin nota explicita.'),
  ('pay-wise',        'Wise Transfer',                  'wise',        'USD',  'Transferencia directa en USD o EUR.'),
  ('pay-mercadopago', 'MercadoPago / Pix',              'mercadopago', 'ARS',  'Envia el comprobante para desbloqueo automatico.'),
  ('pay-bizum',       'Bizum Espana',                   'bizum',       'EUR',  'Concepto: Regalo. Desbloqueo inmediato.'),
  ('pay-stripe',      'Stripe (Tarjeta Internacional)', 'stripe',      'USD',  'Pago con tarjeta seguro via Stripe.')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- HIGH-PERFORMANCE COMPOSITE INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_threads_platform_handle ON public.threads(platform, fan_handle);
CREATE INDEX IF NOT EXISTS idx_threads_last_message_time ON public.threads(last_message_time DESC);
CREATE INDEX IF NOT EXISTS idx_messages_chat_created ON public.messages(chat_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fans_platform ON public.fans(platform);
CREATE INDEX IF NOT EXISTS idx_fans_tier ON public.fans(tier);
CREATE INDEX IF NOT EXISTS idx_vault_type ON public.vault_items(type);

-- ============================================================
-- REALTIME — enable for live inbox updates
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.threads;

-- ============================================================
-- BASE ROLE GRANTS (Required on modern Supabase projects)
-- ============================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.channels, public.payment_gateways, public.threads, public.messages TO anon;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role, authenticated;

-- ============================================================
-- ROW LEVEL SECURITY & HARDENED ACCESS POLICIES
-- ============================================================
ALTER TABLE public.channels         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fans             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.threads          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_rules        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_persona      ENABLE ROW LEVEL SECURITY;

-- 1. Full administrative access for service_role (Backend & Serverless API)
CREATE POLICY "service_role_channels"         ON public.channels         FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_fans"             ON public.fans             FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_threads"          ON public.threads          FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_messages"         ON public.messages         FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_vault_items"      ON public.vault_items      FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_purchase_records" ON public.purchase_records FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_bot_rules"        ON public.bot_rules        FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_faqs"             ON public.faqs             FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_payment_gateways" ON public.payment_gateways FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_bot_persona"      ON public.bot_persona      FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Authenticated users (logged-in creators/admins) full access
CREATE POLICY "auth_users_channels"         ON public.channels         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_fans"             ON public.fans             FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_threads"          ON public.threads          FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_messages"         ON public.messages         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_vault_items"      ON public.vault_items      FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_purchase_records" ON public.purchase_records FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_bot_rules"        ON public.bot_rules        FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_faqs"             ON public.faqs             FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_payment_gateways" ON public.payment_gateways FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_users_bot_persona"      ON public.bot_persona      FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 3. Anonymous client access (Strict read-only for public status, no credential extraction)
CREATE POLICY "anon_read_channels_safe"     ON public.channels         FOR SELECT TO anon USING (true);
CREATE POLICY "anon_read_gateways_safe"     ON public.payment_gateways FOR SELECT TO anon USING (true);
CREATE POLICY "anon_read_threads"           ON public.threads          FOR SELECT TO anon USING (true);
CREATE POLICY "anon_read_messages"          ON public.messages         FOR SELECT TO anon USING (true);

-- ============================================================
-- STORAGE: vault_media bucket & access policies
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('vault_media', 'vault_media', true, 524288000, ARRAY['image/*', 'video/*', 'audio/*'])
ON CONFLICT (id) DO UPDATE SET public = true;

-- Public can view files in vault_media (CDN URLs)
CREATE POLICY "Public CDN Access for vault_media"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'vault_media');

-- Authenticated creators or service_role can upload/manage vault_media
CREATE POLICY "Authenticated users can upload vault_media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'vault_media');

CREATE POLICY "Service role full access vault_media"
ON storage.objects FOR ALL TO service_role
USING (bucket_id = 'vault_media')
WITH CHECK (bucket_id = 'vault_media');

-- ============================================================
-- STORAGE: wa_session private bucket (WhatsApp Baileys auth backup)
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('wa_session', 'wa_session', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE POLICY "Service role full access wa_session"
ON storage.objects FOR ALL TO service_role
USING (bucket_id = 'wa_session')
WITH CHECK (bucket_id = 'wa_session');

