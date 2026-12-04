// VelvetDesk Chrome Bridge — Background Service Worker (Manifest V3)
const DEFAULT_SERVER_URL = 'http://localhost:3000';

async function getConfig() {
  const data = await chrome.storage.local.get([
    'serverUrl',
    'bridgeEnabled',
    'creatorHandle',
    'syncedCount',
  ]);
  return {
    serverUrl: (data.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, ''),
    bridgeEnabled: data.bridgeEnabled !== false,
    creatorHandle: data.creatorHandle || '@creator_of',
    syncedCount: Number(data.syncedCount || 0),
  };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('velvetdesk-bridge-poll', { periodInMinutes: 0.25 });
});

// Listen for incoming fan messages detected by content.js
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'VD_FAN_MESSAGE') {
    forwardIncomingToVelvetDesk(msg.payload)
      .then((res) => sendResponse({ ok: true, data: res }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg?.type === 'VD_HEARTBEAT') {
    sendHeartbeat(msg.payload)
      .then((res) => sendResponse({ ok: true, data: res }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});

async function sendHeartbeat(payload) {
  const cfg = await getConfig();
  if (!cfg.bridgeEnabled) return { skipped: true };

  const res = await fetch(`${cfg.serverUrl}/api/bridge/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: payload.platform || 'onlyfans',
      accountUsername: payload.accountUsername || cfg.creatorHandle,
      activeUrl: payload.activeUrl || '',
    }),
  });
  return res.json();
}

async function forwardIncomingToVelvetDesk(payload) {
  const cfg = await getConfig();
  if (!cfg.bridgeEnabled) return { skipped: true };

  const platform = payload.platform || 'onlyfans';
  const res = await fetch(`${cfg.serverUrl}/api/webhooks/${platform}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fanName: payload.fanName,
      fanHandle: payload.fanHandle,
      text: payload.text,
      tier: payload.tier || 'recurrente',
    }),
  });
  const data = await res.json();

  await chrome.storage.local.set({
    syncedCount: cfg.syncedCount + 1,
    lastSyncAt: new Date().toLocaleTimeString(),
  });

  // Also check if VelvetDesk generated an immediate AI reply to dispatch back
  await pollOutboundForPlatform(platform);
  return data;
}

async function pollOutboundForPlatform(platform) {
  const cfg = await getConfig();
  if (!cfg.bridgeEnabled) return;

  try {
    const res = await fetch(`${cfg.serverUrl}/api/bridge/pending?platform=${encodeURIComponent(platform)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (!data?.messages?.length) return;

    const tabs = await chrome.tabs.query({});
    const targetTab = tabs.find((t) => {
      const url = (t.url || '').toLowerCase();
      if (platform === 'onlyfans') return url.includes('onlyfans.com');
      if (platform === 'fansly') return url.includes('fansly.com');
      if (platform === 'manyvids') return url.includes('manyvids.com');
      return false;
    });

    if (!targetTab?.id) return;

    for (const item of data.messages) {
      chrome.tabs.sendMessage(
        targetTab.id,
        { type: 'VD_SEND_OUTBOUND', payload: item },
        async (reply) => {
          if (reply?.dispatched) {
            await fetch(`${cfg.serverUrl}/api/bridge/ack`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ messageId: item.id }),
            }).catch(() => {});
          }
        }
      );
    }
  } catch {
    // ignore transient offline state
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'velvetdesk-bridge-poll') {
    pollOutboundForPlatform('onlyfans');
    pollOutboundForPlatform('fansly');
  }
});
