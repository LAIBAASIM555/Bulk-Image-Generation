// ============================================================
// panel.js — Batch Image Generator (Gemini + ChatGPT)
// ============================================================

// ---- PLATFORM STATE ----
let currentPlatform = 'gemini'; // 'gemini' | 'chatgpt'

const URLS = {
  gemini:  'https://gemini.google.com/gem/d616276c95aa/cbaa3a44fee4e718',
  chatgpt: 'https://chatgpt.com/g/g-p-699c675bf1bc8191b77301f74541db06-image-generation'
};

// Platform tabs
document.querySelectorAll('.ptab').forEach(btn => {
  btn.addEventListener('click', () => {
    currentPlatform = btn.dataset.platform;
    document.querySelectorAll('.ptab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const isGemini = currentPlatform === 'gemini';
    document.getElementById('geminiBlock').style.display  = isGemini ? 'block' : 'none';
    document.getElementById('chatgptBlock').style.display = isGemini ? 'none'  : 'block';
    document.getElementById('extraSettings').style.display = (isGemini && !gemModeEl.checked) ? 'block' : 'none';

    // Update open tab button
    const openBtn = document.getElementById('openTabBtn');
    openBtn.href = URLS[currentPlatform];
    openBtn.textContent = isGemini ? 'Open Gem ↗' : 'Open GPT ↗';
  });
});

// ---- GEM MODE ----
const gemModeEl   = document.getElementById('gemMode');
const gemHintEl   = document.getElementById('gemModeHint');
const extraSetEl  = document.getElementById('extraSettings');

gemModeEl.addEventListener('change', () => {
  const on = gemModeEl.checked;
  extraSetEl.style.display  = on ? 'none' : 'block';
  gemHintEl.textContent = on
    ? '✓ Gem already has style & background — only prompt text will be sent'
    : '⚙ Full prompt mode — style, background & aspect ratio will be added';
  gemHintEl.style.borderColor = on ? 'rgba(34,197,94,.15)' : 'rgba(245,158,11,.2)';
  gemHintEl.style.background  = on ? 'rgba(34,197,94,.06)' : 'rgba(245,158,11,.06)';
  gemHintEl.style.color       = on ? 'var(--txt2)' : 'var(--amber)';
});

// ---- IMPORT .TXT ----
document.getElementById('promptFile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const reader = new FileReader();
  reader.onload = ev => {
    // Preserve blank lines — getPrompts() uses blank-line splitting
    document.getElementById('promptsInput').value = ev.target.result;
    updateCount();
  };
  reader.readAsText(f);
  e.target.value = '';
});

// ---- PROMPT COUNT ----
const promptsInput = document.getElementById('promptsInput');
promptsInput.addEventListener('input', updateCount);
function updateCount() {
  const n = getPrompts().length;
  document.getElementById('promptCount').textContent = `${n} prompt${n !== 1 ? 's' : ''}`;
}
function getPrompts() {
  // Split by blank lines — each block (may span multiple lines) = one prompt
  return promptsInput.value
    .split(/\n[ \t]*\n/)
    .map(block => block.trim())
    .filter(Boolean);
}
document.getElementById('btnClearPrompts').addEventListener('click', () => {
  promptsInput.value = ''; updateCount();
});

// ---- BUILD PROMPT ----
function buildPrompt(raw) {
  const globalInst = document.getElementById('globalInstructions').value.trim();

  // ====== CHATGPT MODE ======
  if (currentPlatform === 'chatgpt') {
    const parts = [];
    if (globalInst) parts.push(globalInst);
    parts.push(raw);
    let prompt = parts.join('. ');
    if (!prompt.toLowerCase().startsWith('generate')) {
      prompt = 'Generate ' + prompt;
    }
    return prompt;
  }


  // ====== GEMINI MODE ======
  const gemMode   = gemModeEl.checked;

  if (gemMode) {
    // Gem Mode: ONLY global instructions + raw prompt
    const parts = [];
    if (globalInst) parts.push(globalInst);
    parts.push(raw);
    return parts.join('. ');
  }

  // Full Mode: add all settings
  const parts = [];
  const bg       = document.getElementById('bgOption').value;
  const style    = document.getElementById('styleInput').value.trim();
  const charName = document.getElementById('charName').value.trim();
  const ar       = document.getElementById('aspectRatio').value;

  if (bg === 'transparent') parts.push('transparent PNG background, no background, isolated subject only');
  else if (bg === 'white')  parts.push('plain solid white background');

  if (charName) parts.push(`Character: ${charName}`);
  if (globalInst) parts.push(globalInst);

  let prompt = raw;
  if (charName) prompt = prompt.replace(/\{character\}/gi, charName).replace(/\{char\}/gi, charName);
  parts.push(prompt);

  if (style) parts.push(style);

  const arMap = { '16:9': '16:9 landscape', '9:16': '9:16 portrait', '1:1': '1:1 square' };
  if (arMap[ar]) parts.push(arMap[ar]);

  return parts.join('. ');
}

// ---- STATE ----
let isRunning = false, isPaused = false, currentIndex = 0, prompts = [], imgCounter = 0;

// ---- ADD PROMPT TO QUEUE ----
function addToQueue(rawPrompt) {
  const full = buildPrompt(rawPrompt);
  prompts.push(rawPrompt);  // add raw prompt, buildPrompt runs when processed
  updateUI();
  setStatus(`➕ Added to queue (${prompts.length - currentIndex} remaining)`, 'running');
  setTimeout(() => setStatus(isRunning ? '● Running...' : '● Ready', isRunning ? 'running' : 'ready'), 2000);
}

// ---- UI UPDATE ----
function updateUI() {
  const total = prompts.length;
  document.getElementById('btnStart').disabled  = isRunning;
  document.getElementById('btnPause').disabled  = !isRunning || isPaused;
  document.getElementById('btnResume').disabled = !isPaused;
  document.getElementById('btnStop').disabled   = !isRunning && !isPaused;
  document.getElementById('progressText').textContent = `${currentIndex} / ${total}`;
  const pct = total > 0 ? (currentIndex / total) * 100 : 0;
  document.getElementById('progressBar').style.width = pct + '%';
}
function setStatus(text, type = 'ready') {
  const el = document.getElementById('statusText');
  el.textContent = text; el.className = 'status-' + type;
}

// ---- GET TARGET TAB (Gemini or ChatGPT) ----
async function getTargetTab() {
  if (currentPlatform === 'chatgpt') {
    const tabs = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
    if (tabs.length > 0) return tabs[0];
    throw new Error('No ChatGPT tab! Open the ChatGPT image GPT first.');
  }
  // Gemini
  const gemTabs = await chrome.tabs.query({ url: 'https://gemini.google.com/gem/*' });
  if (gemTabs.length > 0) return gemTabs[0];
  const appTabs = await chrome.tabs.query({ url: 'https://gemini.google.com/app*' });
  if (appTabs.length > 0) return appTabs[0];
  const any = await chrome.tabs.query({ url: 'https://gemini.google.com/*' });
  if (any.length > 0) return any[0];
  throw new Error('No Gemini tab found! Open the Nova Gem first.');
}

// ---- SEND TO CONTENT SCRIPT (with auto-inject) ----
async function sendToContent(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, response => {
      if (chrome.runtime.lastError) {
        const err = chrome.runtime.lastError.message;
        if (err.includes('Receiving end') || err.includes('Could not establish')) {
          // Auto-inject content.js
          chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }, () => {
            if (chrome.runtime.lastError) {
              reject(new Error('Injection failed: ' + chrome.runtime.lastError.message)); return;
            }
            setTimeout(() => {
              chrome.tabs.sendMessage(tabId, message, r2 => {
                if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
                else resolve(r2);
              });
            }, 1500);
          });
        } else {
          reject(new Error(err));
        }
      } else {
        resolve(response);
      }
    });
  });
}

// ---- MAIN BATCH PROCESS ----
async function processPrompts() {
  const delay  = parseInt(document.getElementById('delayInput').value) || 15;
  const prefix = document.getElementById('filePrefix').value || 'nova_';

  let tab;
  try { tab = await getTargetTab(); }
  catch (err) { setStatus('❌ ' + err.message, 'error'); isRunning = false; updateUI(); return; }

  const tabLabel = tab.url.includes('chatgpt.com') ? 'ChatGPT' : tab.url.includes('/gem/') ? 'Nova Gem' : 'Gemini';
  setStatus(`Using ${tabLabel} tab`, 'running');

  while (currentIndex < prompts.length && isRunning) {
    if (isPaused) {
      setStatus('⏸ Paused', 'paused');
      await new Promise(r => { const t = setInterval(() => { if (!isPaused || !isRunning) { clearInterval(t); r(); } }, 400); });
      if (!isRunning) break;
    }

    const raw = prompts[currentIndex].trim();
    if (!raw) { currentIndex++; updateUI(); continue; }

    const full = buildPrompt(raw);
    setStatus(`⚡ ${currentIndex + 1}/${prompts.length}`, 'running');

    try {
      // Type prompt + paste reference image
    await sendToContent(tab.id, { action: 'typePrompt', prompt: full });
      await new Promise(r => setTimeout(r, 800));

      // Click send
      const sent = await sendToContent(tab.id, { action: 'clickSend' });
      if (!sent?.success) throw new Error(sent?.error || 'Send failed');

      // Wait for image
      setStatus(`⏳ Generating ${currentIndex + 1}/${prompts.length}...`, 'running');
      const result = await sendToContent(tab.id, { action: 'waitForImages', timeout: 120000 });
      if (!result?.success) throw new Error(result?.error || 'No image generated');

      // Download
      setStatus(`📥 Downloading ${currentIndex + 1}/${prompts.length}...`, 'running');
      imgCounter++;
      const currentPrefix = document.getElementById('filePrefix').value || 'nova_';
      const filename = `${currentPrefix}${imgCounter}.png`;
      const dlResult = await sendToContent(tab.id, { action: 'downloadImage', imageIndex: 0, filename });

      if (dlResult?.success) {
        const method = dlResult.method ? ` (${dlResult.method})` : '';
        setStatus(`✅ Done ${currentIndex + 1}/${prompts.length}${method}`, 'done');
      } else {
        console.warn('[BatchGen] Download failed:', dlResult?.error);
        setStatus(`⚠️ Download failed (#${currentIndex + 1})`, 'error');
        await sleep(1500); // Let user see the error
      }

      currentIndex++;
      updateUI();

      if (currentIndex < prompts.length && isRunning) {
        setStatus(`⏱ Waiting ${delay}s...`, 'running');
        await new Promise(r => setTimeout(r, delay * 1000));
      }
    } catch (err) {
      console.error('[BatchGen] Prompt error:', err);
      setStatus(`❌ Error: ${err.message.substring(0, 40)}`, 'error');
      currentIndex++;
      updateUI();
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  if (currentIndex >= prompts.length) setStatus('✓ All done!', 'done');
  else setStatus('■ Stopped', 'ready');
  isRunning = false; isPaused = false; updateUI();
}

// ---- BUTTON HANDLERS ----
document.getElementById('btnStart').addEventListener('click', () => {
  const lines = getPrompts();
  if (!lines.length) { setStatus('⚠ No prompts!', 'error'); return; }
  prompts = lines; currentIndex = 0; imgCounter = 0;
  isRunning = true; isPaused = false;
  setStatus('● Starting...', 'running'); updateUI();
  processPrompts();
});
document.getElementById('btnPause').addEventListener('click', () => {
  isPaused = true; setStatus('⏸ Pausing...', 'paused'); updateUI();
});
document.getElementById('btnResume').addEventListener('click', () => {
  isPaused = false; setStatus('● Running...', 'running'); updateUI();
});
document.getElementById('btnStop').addEventListener('click', () => {
  isRunning = false; isPaused = false; setStatus('■ Stopped', 'ready'); updateUI();
});

// ---- VIEW PROMPTS ----
document.getElementById('btnViewPrompts').addEventListener('click', () => {
  const lines = getPrompts();
  if (!lines.length) { setStatus('⚠ No prompts!', 'error'); return; }

  const section = document.getElementById('composedSection');
  const list    = document.getElementById('composedList');
  list.innerHTML = '';

  lines.forEach((raw, i) => {
    const card = document.createElement('div');
    card.className = 'c-item';
    // Show raw prompt (multi-line preserved), display line breaks as visual newlines
    const displayText = raw.replace(/\n/g, '<br>');
    card.innerHTML = `
      <div class="c-num">PROMPT ${i + 1} / ${lines.length}</div>
      <div class="c-text">${displayText}</div>
      <button class="c-copy" data-raw="${encodeURIComponent(raw)}">🔄 Add to Queue</button>`;
    list.appendChild(card);
  });

  // Add to Queue button — pushes raw prompt to prompts array end
  list.querySelectorAll('.c-copy').forEach(btn => {
    btn.addEventListener('click', () => {
      const raw = decodeURIComponent(btn.dataset.raw);
      addToQueue(raw);
      btn.textContent = '✓ Added!';
      btn.style.background = 'rgba(34,197,94,.2)';
      btn.style.borderColor = 'rgba(34,197,94,.4)';
      setTimeout(() => {
        btn.textContent = '🔄 Add to Queue';
        btn.style.background = '';
        btn.style.borderColor = '';
      }, 2000);
    });
  });

  section.style.display = 'block';
  section.scrollIntoView({ behavior: 'smooth' });
});

// ---- INIT ----
updateCount();
updateUI();
