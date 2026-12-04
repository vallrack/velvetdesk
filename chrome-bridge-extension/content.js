// VelvetDesk Chrome Bridge — Content Script (Runs inside authorized creator tab)
(function () {
  const host = window.location.hostname.toLowerCase();
  const platform = host.includes('fansly')
    ? 'fansly'
    : host.includes('manyvids')
    ? 'manyvids'
    : 'onlyfans';

  const seenFingerprints = new Set();

  function detectCreatorHandle() {
    const profileLink =
      document.querySelector('a[href*="/my/profile"]') ||
      document.querySelector('[class*="username"]') ||
      document.querySelector('header a[href^="/"]');
    const raw = profileLink?.textContent?.trim();
    if (raw && raw.length > 1 && raw.length < 35) {
      return raw.startsWith('@') ? raw : `@${raw.replace(/\s+/g, '_')}`;
    }
    return `@${platform}_conectado`;
  }

  function pingHeartbeat() {
    chrome.runtime.sendMessage({
      type: 'VD_HEARTBEAT',
      payload: {
        platform,
        accountUsername: detectCreatorHandle(),
        activeUrl: window.location.href,
      },
    });
  }

  // Initial heartbeat + every 20s while creator tab is open
  pingHeartbeat();
  setInterval(pingHeartbeat, 20000);

  // Observe incoming chat messages in active conversation DOM
  function scanActiveChatMessages() {
    // Selectors covering OnlyFans & Fansly incoming message bubbles
    const candidateBubbles = document.querySelectorAll(
      '.b-chat__message:not(.m-from-me), [class*="chat-message"]:not([class*="own"]), [data-e2e="chat-message-incoming"]'
    );
    if (!candidateBubbles.length) return;

    const lastBubble = candidateBubbles[candidateBubbles.length - 1];
    const text = (lastBubble.textContent || '').trim();
    if (!text || text.length < 2) return;

    const headerNameEl =
      document.querySelector('.b-chat__header__title, .g-user-name, [class*="chat-header"] [class*="name"]');
    const fanName = (headerNameEl?.textContent || 'Suscriptor VIP').trim().slice(0, 40);
    const fanHandle = `@${fanName.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'fan_vip'}`;

    const fingerprint = `${platform}:${fanHandle}:${text.slice(0, 120)}`;
    if (seenFingerprints.has(fingerprint)) return;
    seenFingerprints.add(fingerprint);

    // Avoid firing on initial history load; only forward live new messages after first scan
    if (seenFingerprints.size === 1) return;

    chrome.runtime.sendMessage({
      type: 'VD_FAN_MESSAGE',
      payload: {
        platform,
        fanName,
        fanHandle,
        text,
        tier: 'recurrente',
      },
    });
  }

  const observer = new MutationObserver(() => {
    scanActiveChatMessages();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // Handle outbound reply dispatch from VelvetDesk Bot / Creator Inbox
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'VD_SEND_OUTBOUND' && msg.payload?.text) {
      const composer =
        document.querySelector('textarea#new_post_text_input') ||
        document.querySelector('.b-chat__form textarea') ||
        document.querySelector('textarea[placeholder]') ||
        document.querySelector('[contenteditable="true"]');

      if (!composer) {
        sendResponse({ dispatched: false, reason: 'No active chat input open' });
        return;
      }

      if (composer.tagName === 'TEXTAREA' || composer.tagName === 'INPUT') {
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(composer, msg.payload.text);
        } else {
          composer.value = msg.payload.text;
        }
        composer.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        composer.textContent = msg.payload.text;
        composer.dispatchEvent(new InputEvent('input', { bubbles: true }));
      }

      setTimeout(() => {
        const sendBtn =
          document.querySelector('button.b-chat__btn-submit:not([disabled])') ||
          document.querySelector('button[type="submit"]:not([disabled])');
        if (sendBtn) sendBtn.click();
        sendResponse({ dispatched: true });
      }, 250);

      return true;
    }
  });
})();
