// ============================================================
// CONTENT.JS — Multi-Platform Batch Generator (v6)
// Gemini selectors (verified):
//   Input : div.ql-editor[role="textbox"]
//   Send  : button[aria-label="Send message"]
// ChatGPT selectors:
//   Input : div#prompt-textarea[contenteditable] or textarea#prompt-textarea
//   Send  : button[data-testid="send-button"]
//   Images: .group img, [data-message-author-role="assistant"] img
// ============================================================

const PLATFORM = window.location.hostname.includes('chatgpt.com') ? 'chatgpt' : 'gemini';
console.log(`[BatchGen] Content script v6 loaded ✓ — platform: ${PLATFORM}`);

// ========== CHATGPT HELPERS ==========

function findChatGPTInput() {
  // VERIFIED: ChatGPT uses ProseMirror contenteditable div
  const pm = document.querySelector('div#prompt-textarea.ProseMirror[contenteditable="true"]');
  if (pm) return { el: pm, type: 'contenteditable' };

  // Fallback: any #prompt-textarea contenteditable
  const div = document.querySelector('#prompt-textarea[contenteditable]');
  if (div) return { el: div, type: 'contenteditable' };

  // Fallback: textarea variant
  const ta = document.querySelector('textarea#prompt-textarea');
  if (ta) return { el: ta, type: 'textarea' };
  return null;
}

function findChatGPTSendButton() {
  return document.querySelector('button[data-testid="send-button"]')
    || document.querySelector('button[aria-label="Send prompt"]')
    || document.querySelector('button[aria-label*="Send" i]')
    || null;
}

function findChatGPTImages() {
  // Try last assistant message first
  const msgs = [...document.querySelectorAll('[data-message-author-role="assistant"]')];
  if (msgs.length > 0) {
    const last = msgs[msgs.length - 1];
    const imgs = [...last.querySelectorAll('img')].filter(img => {
      const src = img.src || img.currentSrc || '';
      return (src.includes('oaiusercontent') || src.startsWith('blob:') || src.startsWith('data:'))
        && (img.naturalWidth > 50 || img.width > 50);
    });
    if (imgs.length > 0) return imgs;
  }

  // Broader fallback: any oaiusercontent or blob image on page
  return [...document.querySelectorAll('img')].filter(img => {
    const src = img.src || img.currentSrc || '';
    return src.includes('oaiusercontent') || src.includes('files.oaiusercontent')
      || (src.startsWith('blob:') && (img.naturalWidth > 100 || img.width > 100));
  });
}

async function typeChatGPT(text) {
  const field = findChatGPTInput();
  if (!field) return false;
  const { el } = field;

  el.focus();
  await sleep(200);

  // Clear existing content (ProseMirror responds to selectAll + delete)
  document.execCommand('selectAll', false, null);
  await sleep(50);
  document.execCommand('delete', false, null);
  await sleep(50);

  // Insert text — execCommand works with ProseMirror (same as Gemini)
  const ok = document.execCommand('insertText', false, text);
  if (!ok || !el.textContent.trim()) {
    // Fallback: innerText setter
    el.innerText = text;
    el.dispatchEvent(new InputEvent('input', { data: text, bubbles: true, cancelable: true }));
  }

  el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(300);
  return el.textContent.trim().length > 0;
}


// ========== HELPERS ==========

/** Wait for element using MutationObserver (no polling) */
function waitForElement(selectorOrFn, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const check = () => {
      return typeof selectorOrFn === 'function'
        ? selectorOrFn()
        : document.querySelector(selectorOrFn);
    };

    const existing = check();
    if (existing) { resolve(existing); return; }

    const observer = new MutationObserver(() => {
      const found = check();
      if (found) { observer.disconnect(); resolve(found); }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timeout (${timeout}ms): element not found`));
    }, timeout);
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ========== SHADOW DOM HELPER ==========
// Gemini wraps input inside <rich-textarea> with Shadow DOM
// Normal querySelector can't find it — we must pierce the shadow root

function queryShadow(selector, root = document) {
  // Check in regular DOM first
  const el = root.querySelector(selector);
  if (el) return el;

  // Check all shadow roots recursively
  for (const host of root.querySelectorAll('*')) {
    if (host.shadowRoot) {
      const found = queryShadow(selector, host.shadowRoot);
      if (found) return found;
    }
  }
  return null;
}

// ========== FIND INPUT FIELD ==========
// VERIFIED: Gemini input = div.ql-editor[role="textbox"] inside rich-textarea.text-input-field_textarea
// DOM chain: DIV.ql-editor → RICH-TEXTAREA.text-input-field_textarea → DIV.text-input-field-main-area

function findInputField() {
  // ✅ VERIFIED #1: Exact Gemini selector (confirmed from live DOM)
  const exact = document.querySelector('div.ql-editor[role="textbox"]');
  if (exact && isVisible(exact)) return { el: exact, type: 'contenteditable' };

  // ✅ VERIFIED #2: Inside rich-textarea (non-shadow — ql-editor is NOT in shadow DOM)
  const rtChild = document.querySelector('rich-textarea .ql-editor');
  if (rtChild && isVisible(rtChild)) return { el: rtChild, type: 'contenteditable' };

  // Fallback #3: Any .ql-editor
  const quill = document.querySelector('.ql-editor[contenteditable="true"]');
  if (quill && isVisible(quill)) return { el: quill, type: 'contenteditable' };

  // Fallback #4: role=textbox
  const textbox = document.querySelector('[role="textbox"][contenteditable]');
  if (textbox && isVisible(textbox)) return { el: textbox, type: 'contenteditable' };

  // Fallback #5: Pierce shadow DOM just in case
  const richTextarea = document.querySelector('rich-textarea');
  if (richTextarea?.shadowRoot) {
    const inner = richTextarea.shadowRoot.querySelector('[contenteditable="true"], .ql-editor, [role="textbox"]');
    if (inner) return { el: inner, type: 'contenteditable' };
  }

  // Fallback #6: Any visible contenteditable
  for (const el of document.querySelectorAll('[contenteditable="true"]')) {
    const r = el.getBoundingClientRect();
    if (r.width > 100 && r.height > 10) return { el, type: 'contenteditable' };
  }

  // Fallback #7: plain textarea
  const ta = document.querySelector('textarea');
  if (ta && isVisible(ta)) return { el: ta, type: 'textarea' };

  return null;
}

function isVisible(el) {
  try {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  } catch { return false; }
}

// ========== TYPE TEXT INTO FIELD ==========

async function typeText(fieldInfo, text) {
  const { el, type } = fieldInfo;

  if (type === 'textarea') {
    el.focus();
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // contenteditable — Quill/Angular style
  el.focus();
  await sleep(150);

  // Clear
  document.execCommand('selectAll', false, null);
  await sleep(50);
  document.execCommand('delete', false, null);
  await sleep(50);

  // Insert
  const ok = document.execCommand('insertText', false, text);

  if (!ok || el.textContent.trim().length === 0) {
    // Fallback A: set innerText
    el.innerText = text;
    el.dispatchEvent(new InputEvent('input', { data: text, bubbles: true, cancelable: true }));
  }

  // Fire all framework events
  el.dispatchEvent(new InputEvent('input', { data: text, bubbles: true, cancelable: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));

  // Quill-specific: trigger model update
  try {
    const quillInstance = el.__quill || el._quill;
    if (quillInstance) quillInstance.setText(text);
  } catch (_) {}

  return el.textContent.trim().length > 0;
}

// ========== FIND SEND BUTTON ==========
// VERIFIED: button[aria-label="Send message"]

function findSendButton() {
  // ✅ VERIFIED: Exact Gemini send button aria-label
  const exact = document.querySelector('button[aria-label="Send message"]');
  if (exact) return exact;

  // Fallback: any button with aria-label containing "send"
  for (const btn of document.querySelectorAll('button[aria-label]')) {
    const lbl = btn.getAttribute('aria-label').toLowerCase();
    if (lbl.includes('send') || lbl.includes('submit')) return btn;
  }

  // Fallback: mat-icon with send/arrow_upward
  for (const icon of document.querySelectorAll('mat-icon, .material-icons, .material-symbols-outlined')) {
    const t = icon.textContent.trim().toLowerCase();
    if (t === 'send' || t === 'arrow_upward') {
      const btn = icon.closest('button');
      if (btn) return btn;
    }
  }

  // Fallback: last enabled button near input
  const field = findInputField();
  if (field) {
    const container = field.el.closest('.text-input-field, form, [class*="input"]')
      || field.el.parentElement?.parentElement;
    if (container) {
      const nearby = [...container.querySelectorAll('button')].filter(b => !b.disabled);
      if (nearby.length) return nearby[nearby.length - 1];
    }
  }

  return null;
}

// ========== FIND UPLOAD BUTTON ==========
// VERIFIED: button[aria-label="Open upload file menu"]

function findUploadButton() {
  return document.querySelector('button[aria-label="Open upload file menu"]')
    || document.querySelector('button[aria-label*="upload" i]')
    || document.querySelector('button[aria-label*="attach" i]')
    || null;
}

// ========== CHECK IF LOADING ==========

function isLoading() {
  // ====== CHATGPT ======
  if (PLATFORM === 'chatgpt') {
    // Stop / streaming button = still generating
    const stopBtn = document.querySelector(
      'button[data-testid="stop-button"], button[aria-label="Stop streaming"], button[aria-label*="Stop" i]'
    );
    if (stopBtn && isVisible(stopBtn)) return true;
    // If send button is gone/disabled = generating
    const send = findChatGPTSendButton();
    if (!send || send.disabled) return true;
    return false;
  }

  // ====== GEMINI ======
  // Step 1: Check Send Button (Primary Indicator)
  const sendBtn = findSendButton();
  if (sendBtn && (sendBtn.disabled || sendBtn.getAttribute('disabled') !== null)) {
    console.log('[GeminiBatch] Loading check: Send button disabled');
    return true;
  }

  // Step 2: Check for Stop/Stop-like buttons in the active area
  const chatArea = document.querySelector('message-content, model-response, .response-container, .conversation-container, main');
  if (chatArea) {
    const stopBtn = chatArea.querySelector('button[aria-label*="stop" i], button[aria-label*="Stop" i]');
    if (stopBtn && isVisible(stopBtn)) {
      console.log('[GeminiBatch] Loading check: Stop button visible');
      return true;
    }
  }

  // Step 3: Generic loading indicators (Fallback)
  const selectors = [
    'mat-progress-bar', 'mat-spinner', 'mat-progress-spinner',
    '[class*="loading"]', '[class*="thinking"]', '[class*="generating"]',
    '[aria-label*="loading" i]', '[aria-label*="thinking" i]',
  ];

  if (chatArea) {
    for (const sel of selectors) {
      const el = chatArea.querySelector(sel);
      if (el && isVisible(el)) {
        // Double check: if it's a very tiny/invisible bar, ignore it
        const r = el.getBoundingClientRect();
        if (r.width > 20 && r.height > 2) return true;
      }
    }
  }

  return false;
}

// ========== FIND GENERATED IMAGES ==========

function findGeneratedImages(isStrict = true) {
  // ====== CHATGPT ======
  if (PLATFORM === 'chatgpt') {
    return findChatGPTImages();
  }

  // ====== GEMINI ======
  const images = [];
  const minDim = isStrict ? 100 : 20; // Relax requirements during loading/checking

  // Method 1: Images in response/model containers
  const responseImgs = document.querySelectorAll([
    '.response-container img', '.model-response img', 'model-response img',
    '[class*="response"] img', '[class*="message"] img', '[class*="generated"] img',
    'img[src*="googleusercontent.com"]', 'img[src^="blob:"]', 'img[src^="data:image"]',
  ].join(', '));

  responseImgs.forEach(img => {
    // During loading, naturalWidth might be 0, so we check offsetWidth if not strict
    const w = img.naturalWidth || (isStrict ? 0 : img.offsetWidth);
    const h = img.naturalHeight || (isStrict ? 0 : img.offsetHeight);

    if (w > minDim && h > minDim) {
      const src = img.src || '';
      if (!src.includes('avatar') && !src.includes('icon') && !src.includes('logo')) {
        images.push(img);
      }
    }
  });

  // Method 2: Last model-response turn (more targeted)
  if (images.length === 0) {
    const turns = document.querySelectorAll(
      'model-response, .response-container, message-content, [data-content-type="response"]'
    );
    if (turns.length > 0) {
      const last = turns[turns.length - 1];
      last.querySelectorAll('img').forEach(img => {
        const w = img.naturalWidth || (isStrict ? 0 : img.offsetWidth);
        const h = img.naturalHeight || (isStrict ? 0 : img.offsetHeight);
        if (w > 32 && h > 32) images.push(img);
      });
    }
  }

  // Method 3: Large images (broad fallback)
  if (images.length === 0) {
    document.querySelectorAll('img').forEach(img => {
      const w = img.naturalWidth || (isStrict ? 0 : img.offsetWidth);
      const h = img.naturalHeight || (isStrict ? 0 : img.offsetHeight);
      if (w >= 128 && h >= 128) {
        const src = img.src || '';
        if (src.startsWith('blob:') || src.startsWith('data:') || src.includes('googleusercontent')) {
          images.push(img);
        }
      }
    });
  }

  return images;
}

// Check if the last response is an error/refusal
function isErrorTurn() {
  const turns = document.querySelectorAll('model-response, .response-container, message-content');
  if (turns.length === 0) return false;
  const last = turns[turns.length - 1];
  const text = last.innerText.toLowerCase();
  const errorPhrases = [
    "can't help with that", "can't do that", "policy", "unsafe",
    "sorry", "apologize", "unable to generate", "violation"
  ];
  return errorPhrases.some(p => text.includes(p));
}

// ========== IMAGE → DATA URL ==========

async function imageToDataUrl(imgEl) {
  if (imgEl.tagName === 'CANVAS') return imgEl.toDataURL('image/png');

  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      try { resolve(canvas.toDataURL('image/png')); }
      catch (e) { reject(new Error('Canvas CORS: ' + e.message)); }
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = imgEl.src;
  });
}

// ========== CLIPBOARD PASTE IMAGE ==========
// Strategy: write image to real system clipboard → simulate Ctrl+V
// User confirmed Ctrl+V works in Gemini's text box

async function pasteImageFromBase64(base64DataUrl) {
  try {
    // 1. Convert base64 → Blob
    const res = await fetch(base64DataUrl);
    const blob = await res.blob();

    // 2. Write to the REAL system clipboard (requires clipboardWrite permission)
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob })
    ]);
    console.log('[GeminiBatch] Image written to clipboard');
    await sleep(300);

    // 3. Focus the Gemini input field
    const field = findInputField();
    if (!field) { console.warn('[GeminiBatch] No field to paste into'); return false; }
    field.el.focus();
    await sleep(200);

    // 4. Simulate Ctrl+V — this is the same as what the user does manually
    field.el.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'v', code: 'KeyV', keyCode: 86, which: 86,
      ctrlKey: true, bubbles: true, cancelable: true
    }));
    await sleep(100);

    // 5. Also try execCommand paste as backup
    document.execCommand('paste');
    await sleep(100);

    field.el.dispatchEvent(new KeyboardEvent('keyup', {
      key: 'v', code: 'KeyV', keyCode: 86, which: 86,
      ctrlKey: true, bubbles: true
    }));

    // 6. Wait for the image thumbnail to appear in the input area
    await sleep(1200);
    console.log('[GeminiBatch] Image paste done');
    return true;

  } catch (err) {
    console.warn('[GeminiBatch] Image paste failed:', err.message);
    return false;
  }
}

// ========== MESSAGE LISTENER ==========

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[GeminiBatch] Message:', message.action);

  switch (message.action) {
    case 'typePrompt':
      handleTypePrompt(message).then(sendResponse).catch(e => sendResponse({ success: false, error: e.message }));
      return true;

    case 'clickSend':
      handleClickSend().then(sendResponse).catch(e => sendResponse({ success: false, error: e.message }));
      return true;

    case 'waitForImages':
      handleWaitForImages(message).then(sendResponse).catch(e => sendResponse({ success: false, error: e.message }));
      return true;

    case 'downloadImage':
      handleDownloadImage(message).then(sendResponse).catch(e => sendResponse({ success: false, error: e.message }));
      return true;

    case 'ping':
      sendResponse({ success: true });
      return false;
  }
});

// ========== HANDLERS ==========

async function handleTypePrompt(message) {
  // ====== CHATGPT ======
  if (PLATFORM === 'chatgpt') {
    await waitForElement(() => findChatGPTInput()?.el, 15000);
    const ok = await typeChatGPT(message.prompt);
    return { success: ok, error: ok ? null : 'ChatGPT input not found' };
  }

  // ====== GEMINI ======
  await waitForElement(() => {
    const f = findInputField();
    return f ? f.el : null;
  }, 15000);

  let field = findInputField();
  if (!field) return { success: false, error: 'Input field not found' };
  console.log('[BatchGen] Input field:', field.type, field.el.tagName);

  // Type the prompt text
  field.el.focus();
  await sleep(150);
  document.execCommand('selectAll', false, null);
  await sleep(50);
  document.execCommand('delete', false, null);
  await sleep(50);

  const ok = document.execCommand('insertText', false, message.prompt);
  if (!ok || field.el.textContent.trim().length === 0) {
    field.el.innerText = message.prompt;
    field.el.dispatchEvent(new InputEvent('input', { data: message.prompt, bubbles: true, cancelable: true }));
  }

  field.el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }));
  field.el.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(400);

  return { success: true };
}

async function handleClickSend() {
  await sleep(400);

  // ====== CHATGPT ======
  if (PLATFORM === 'chatgpt') {
    const btn = findChatGPTSendButton();
    if (btn && !btn.disabled) {
      btn.click();
      return { success: true, method: 'chatgpt-button' };
    }
    // Wait a moment and retry (ChatGPT enables button after text is detected)
    await sleep(800);
    const btn2 = findChatGPTSendButton();
    if (btn2 && !btn2.disabled) { btn2.click(); return { success: true }; }
    return { success: false, error: 'ChatGPT send button not found or disabled' };
  }

  // ====== GEMINI ======
  let sendBtn = findSendButton();
  if (sendBtn) {
    if (sendBtn.disabled || sendBtn.hasAttribute('disabled')) {
      console.log('[BatchGen] Send button disabled, waiting...');
      await sleep(1500);
      sendBtn = findSendButton();
    }
    sendBtn.click();
    sendBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return { success: true, method: 'button' };
  }

  // Fallback: Enter key
  const field = findInputField();
  if (field) {
    console.log('[GeminiBatch] No send button, trying Enter key');
    field.el.focus();
    field.el.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
    }));
    await sleep(300);
    field.el.dispatchEvent(new KeyboardEvent('keyup', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
    }));
    return { success: true, method: 'enter' };
  }

  return { success: false, error: 'No send button or input field found' };
}

async function handleWaitForImages(message) {
  const timeout = message.timeout || 120000;
  const start = Date.now();
  const initialCount = findGeneratedImages(false).length;

  console.log('[GeminiBatch] Waiting for images, initial count:', initialCount);

  // 1. Wait for loading to start (shortened to 5s check)
  let loadingStarted = false;
  for (let i = 0; i < 15; i++) {
    if (isLoading()) {
      loadingStarted = true;
      console.log('[GeminiBatch] Loading started');
      break;
    }
    // Check if images appeared immediately without explicit "loading" state
    if (findGeneratedImages(false).length > initialCount) {
      console.log('[GeminiBatch] Images appeared immediately');
      break;
    }
    await sleep(400);
  }

  // 2. Wait for loading to finish OR images to appear
  while (Date.now() - start < timeout) {
    await sleep(1000); 

    const currentImages = findGeneratedImages(false);
    const loading = isLoading();

    // SUCCESS: New images found! (Don't care about loading state if they are here)
    if (currentImages.length > initialCount) {
      // Small wait for rendering
      await sleep(1500);
      console.log('[GeminiBatch] SUCCESS: New images found');
      break;
    }

    // ERROR check: If loading finished but no images, check for refusal text
    if (!loading && loadingStarted) {
      await sleep(1000); // Wait for refusal text to settle
      if (isErrorTurn()) {
        return { success: false, error: 'Gemini refused to generate images (Policy/Error)' };
      }
      // If no refusal, wait a bit more for rendering just in case
      await sleep(2000);
      if (findGeneratedImages(false).length > initialCount) break;
      
      // If still nothing after wait, it's a real failure
      return { success: false, error: 'Loading finished but no new images appeared' };
    }

    // Timeout safety for active generation
    if (!loading && !loadingStarted && Date.now() - start > 10000) {
      // If we haven't seen loading or images for 10s, something went wrong (send failed?)
      return { success: false, error: 'Generation timeout (Loading never started)' };
    }
  }

  const finalImages = findGeneratedImages(true);
  const newCount = finalImages.length - initialCount;
  
  if (finalImages.length > 0 && newCount > 0) {
    return { success: true, imageCount: newCount };
  }
  
  if (finalImages.length > 0) {
    // Fallback: if we have images but newCount <= 0, maybe count was wrong. 
    // If we've reached this far after wait, we can assume success unless error detected.
    return { success: true, imageCount: 1 }; 
  }

  return { success: false, error: 'No generated images found' };
}

async function handleDownloadImage(message) {
  const images = findGeneratedImages();
  const idx = message.imageIndex || 0;
  const img = images[images.length - 1 - idx];

  if (!img) {
    return { success: false, error: `Image ${idx} not found (total: ${images.length})` };
  }

  const src = img.src || img.currentSrc || '';
  console.log('[BatchGen] Downloading image src:', src.substring(0, 80));

  // ====== CHATGPT ======
  if (PLATFORM === 'chatgpt') {
    // Step 1: Hover over image to reveal ChatGPT's native download button
    img.scrollIntoView({ behavior: 'smooth', block: 'center' });
    img.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    img.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    // Also hover parent containers (button is usually a sibling overlay)
    img.parentElement?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    img.parentElement?.parentElement?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await sleep(600);

    // Step 2: Find and click the native download button
    const dlBtn = document.querySelector('button[aria-label="Download this image"]');
    if (dlBtn) {
      console.log('[BatchGen] ChatGPT: clicking native download button');
      dlBtn.click();
      await sleep(500);
      return { success: true, method: 'chatgpt-button' };
    }

    // Step 3: Fallback — direct URL via chrome.downloads (no CORS)
    console.log('[BatchGen] ChatGPT: native button not found, using direct URL');
    if (src.startsWith('http')) {
      return new Promise(resolve => {
        chrome.runtime.sendMessage({
          action: 'downloadDirect', url: src, filename: message.filename
        }, response => resolve(response || { success: false, error: 'No response' }));
      });
    }
    if (src.startsWith('blob:')) {
      return new Promise(resolve => {
        chrome.runtime.sendMessage({
          action: 'downloadImage', url: src, filename: message.filename
        }, response => resolve(response || { success: false, error: 'No response' }));
      });
    }
    return { success: false, error: 'ChatGPT: no valid image src found' };
  }

  // ====== GEMINI ======
  // METHOD 1: chrome.downloads direct URL (Most reliable now with host permissions)
  if (src && src.startsWith('http')) {
    console.log('[BatchGen] Gemini: trying direct download via background');
    const directOk = await new Promise(resolve => {
      chrome.runtime.sendMessage({
        action: 'downloadDirect',
        url: src,
        filename: message.filename
      }, response => resolve(response?.success));
    });
    if (directOk) return { success: true, method: 'direct-url' };
  }

  // METHOD 2: Click Gemini's build-in download button (Fallback)
  const downloaded = await tryGeminiDownloadButton(img, message.filename);
  if (downloaded) return { success: true, method: 'gemini-button' };

  // METHOD 3: blob URL
  if (src && src.startsWith('blob:')) {
    return new Promise(resolve => {
      chrome.runtime.sendMessage({
        action: 'downloadImage',
        url: src,
        filename: message.filename
      }, response => resolve(response || { success: false, error: 'No response' }));
    });
  }

  // METHOD 4: force-click invisible link (last resort for blob/data URLs)
  try {
    const dataUrl = src.startsWith('data:') ? src : await imageToDataUrl(img);
    const link = document.body.appendChild(document.createElement('a'));
    link.href = dataUrl;
    link.download = message.filename;
    link.click();
    setTimeout(() => link.remove(), 100);
    return { success: true, method: 'invisible-link' };
  } catch (e) {
    return { success: false, error: 'All download methods failed: ' + e.message };
  }
}

// Try clicking Gemini's built-in download button on the image element
async function tryGeminiDownloadButton(imgEl, filename) {
  try {
    // Reveal the download button
    imgEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    imgEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    imgEl.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await sleep(400);

    // Look for download button inside the parent container of the image
    const container = imgEl.closest('.image-container, .model-response, model-response, .response-container')
      || imgEl.parentElement?.parentElement;

    if (!container) return false;

    // Direct search for the button with aria-label containing "download"
    const dlBtn = container.querySelector('button[aria-label*="download" i]')
      || container.querySelector('button[mattooltip*="download" i]')
      || container.querySelector('button[data-tooltip*="download" i]')
      || container.querySelector('[class*="download"] button')
      || container.parentElement?.querySelector('button[aria-label*="download" i]');

    if (dlBtn && isVisible(dlBtn)) {
      console.log('[GeminiBatch] Found download button, clicking with events...');
      // Realistic click sequence
      dlBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      dlBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      dlBtn.click();
      await sleep(1000); // Give it time to trigger
      return true;
    }
    return false;
  } catch (e) {
    console.warn('[GeminiBatch] Download button click failed:', e.message);
    return false;
  }
}

// ========== STARTUP CHECK ==========
setTimeout(() => {
  const f = findInputField();
  console.log('[GeminiBatch] Input field:', f ? `✓ (${f.type}, ${f.el.tagName})` : '✗ not found yet');
  const s = findSendButton();
  console.log('[GeminiBatch] Send button:', s ? '✓' : '✗ not found yet');
}, 3000);
