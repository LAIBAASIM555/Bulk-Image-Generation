# 🎨 Gemini Batch Image Generator

A Chrome Extension that automates batch image generation on [Gemini](https://gemini.google.com/app). Add a list of prompts, upload a reference image, set your style — and the extension sends each prompt to Gemini automatically and downloads the generated images.

---

## 📁 File Structure

```
Image Gen/
├── manifest.json       # Extension config
├── background.js       # Service worker (downloads, panel opener)
├── panel.html          # Side panel UI
├── panel.css           # Side panel styles
├── panel.js            # Side panel logic
├── content.js          # Gemini page DOM automation
├── create-icons.js     # Script to generate icon files
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

---

## 🚀 How to Install

1. Open Chrome → go to `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select the `Image Gen` folder
5. Pin the extension from the toolbar

---

## 🔧 How to Use

### Setup
1. Open **[gemini.google.com/app](https://gemini.google.com/app)** in a Chrome tab
2. Click the extension icon → the **side panel** opens

### Control Tab
| Step | What to do |
|------|-----------|
| 1 | Enter prompts — **one per line** in the text box, or import a `.txt` file |
| 2 | Upload a **reference image** (drag & drop or click) — used for character consistency |
| 3 | Click **"Start Auto"** to begin — the extension types each prompt into Gemini and downloads the result |

### Settings Tab
| Setting | Description |
|---------|-------------|
| **Global Instructions** | Added to every prompt (e.g. `transparent background, no shadow`) |
| **Style Preset** | Applied to every prompt (e.g. `flat cartoon, minimal shading`) |
| **Background** | Transparent / White / Original |
| **Aspect Ratio** | 16:9 / 9:16 / 1:1 |
| **Character Name** | Added to every prompt. Use `{character}` in your prompts as a placeholder |
| **Delay** | Wait time between prompts (default: 15 seconds) |
| **File Prefix** | Prefix for downloaded image filenames (e.g. `nova_` → `nova_001.png`) |

### Manual Mode (📋 Compose & Copy)
If automation doesn't work, use **Manual Mode**:
1. Fill in your prompts + settings
2. Click **"📋 Compose & Copy Prompts"**
3. Each fully-composed prompt appears with a **Copy** button
4. Open Gemini → attach your reference image → paste the prompt → send!

---

## 💡 Example Prompt Setup

**Character Name:** `Nova`

**Global Instructions:**
```
transparent background, no shadow, same character, isolated subject
```

**Style:**
```
flat cartoon, minimal shading, clean bold lines
```

**Prompts:**
```
Nova standing proudly with arms crossed
Nova running fast through a city street
Nova holding a glowing trophy above her head
Nova waving hello with a big smile
```

**Result:** The extension composes and sends:
> *"PNG format with fully transparent background... Character: Nova. Use the attached reference image as the character... Nova standing proudly with arms crossed. flat cartoon, minimal shading, clean bold lines. 16:9 wide landscape composition."*

---

## 📂 Downloaded Images

Images are saved to:
```
Downloads/GeminiBatch/
├── nova_001.png
├── nova_002.png
├── nova_003.png
...
```

---

## 🧪 Finding Correct DOM Selectors

If automation stops working (Gemini updated their UI), run this in Chrome DevTools Console (`F12`) while on Gemini:

```javascript
console.clear();
const editables = document.querySelectorAll('[contenteditable="true"]');
editables.forEach((el, i) => {
  const r = el.getBoundingClientRect();
  console.log(`INPUT [${i}] tag=${el.tagName} class="${el.className.substring(0,80)}" w=${Math.round(r.width)} h=${Math.round(r.height)}`);
});
document.querySelectorAll('button').forEach((btn, i) => {
  const lbl = btn.getAttribute('aria-label') || '';
  const icon = btn.querySelector('mat-icon,.material-icons');
  const iconTxt = icon ? icon.textContent.trim() : '';
  if (lbl.toLowerCase().includes('send') || iconTxt === 'send' || iconTxt === 'arrow_upward') {
    console.log(`SEND [${i}] aria-label="${lbl}" icon="${iconTxt}" class="${btn.className.substring(0,60)}"`);
  }
});
```

Update `content.js` selectors (`findInputField`, `findSendButton`) with the results.

---

## ⚠️ Known Limitations

- **Transparent background** — Gemini doesn't guarantee true PNG transparency. The prompt is as explicit as possible, but results vary with the model.
- **Reference image** — Uploaded via clipboard paste into Gemini's editor. Works best with PNG images.
- **Gemini UI changes** — If Gemini restructures their page, DOM selectors in `content.js` may need updating.
- **Rate limits** — Keep delay at 10–20 seconds to avoid hitting Gemini usage limits.

---

## 🛠️ Permissions Used

| Permission | Why |
|-----------|-----|
| `activeTab` | Access the Gemini tab |
| `sidePanel` | Show the extension side panel |
| `downloads` | Auto-download generated images |
| `scripting` | Run content scripts on Gemini |
| `clipboardWrite` | Paste reference image into Gemini editor |
| `host_permissions: gemini.google.com` | Access Gemini page DOM |

---

*Built for automating character-consistent batch image generation on Gemini.*
