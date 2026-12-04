const serverInput = document.getElementById('serverUrl');
const handleInput = document.getElementById('creatorHandle');
const saveBtn = document.getElementById('saveBtn');
const testMsgBtn = document.getElementById('testMsgBtn');
const statusBox = document.getElementById('statusBox');

chrome.storage.local.get(['serverUrl', 'creatorHandle', 'syncedCount', 'lastSyncAt'], (data) => {
  serverInput.value = data.serverUrl || 'http://localhost:3000';
  handleInput.value = data.creatorHandle || '@velvet_creator';
  if (data.lastSyncAt) {
    statusBox.textContent = `Última sincronización: ${data.lastSyncAt} • Mensajes procesados: ${data.syncedCount || 0}`;
  }
});

saveBtn.addEventListener('click', async () => {
  const serverUrl = serverInput.value.trim().replace(/\/+$/, '') || 'http://localhost:3000';
  const creatorHandle = handleInput.value.trim() || '@velvet_creator';
  await chrome.storage.local.set({ serverUrl, creatorHandle, bridgeEnabled: true });

  statusBox.textContent = 'Conectando con VelvetDesk...';
  try {
    const res = await fetch(`${serverUrl}/api/bridge/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'onlyfans',
        accountUsername: creatorHandle,
        activeUrl: 'chrome-extension://popup',
      }),
    });
    const json = await res.json();
    if (json.ok) {
      statusBox.textContent = `✅ Conectado a VelvetDesk (${creatorHandle}). Canal OnlyFans activo en tiempo real.`;
    } else {
      statusBox.textContent = '⚠️ VelvetDesk respondió con advertencia. Verifica la URL.';
    }
  } catch (e) {
    statusBox.textContent = `❌ No se pudo conectar a ${serverUrl}. Asegúrate de tener VelvetDesk abierto.`;
  }
});

testMsgBtn.addEventListener('click', async () => {
  const serverUrl = serverInput.value.trim().replace(/\/+$/, '') || 'http://localhost:3000';
  statusBox.textContent = 'Enviando mensaje de prueba desde OnlyFans...';
  try {
    const res = await fetch(`${serverUrl}/api/webhooks/onlyfans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fanName: 'Suscriptor OnlyFans Real',
        fanHandle: '@of_subscriber_vip',
        tier: 'vip',
        text: 'Hola amor! Te escribo desde OnlyFans, ¿qué videos exclusivos tienes hoy? 🔥',
      }),
    });
    const json = await res.json();
    if (json.success) {
      statusBox.textContent = `✅ Mensaje recibido en Bandeja Unificada (${json.latencyMs}ms). Respuesta IA generada.`;
    } else {
      statusBox.textContent = `⚠️ Error: ${json.error || 'Respuesta inesperada'}`;
    }
  } catch (e) {
    statusBox.textContent = `❌ Error de red hacia ${serverUrl}.`;
  }
});
