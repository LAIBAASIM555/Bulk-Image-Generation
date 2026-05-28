// Open side panel when extension icon clicked
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ tabId: tab.id });
});

// Listen for download requests from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "downloadImage") {
    // Fetch the image blob from the URL
    fetch(message.url)
      .then(response => response.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result;
          chrome.downloads.download({
            url: dataUrl,
            filename: `GeminiBatch/${message.filename}`,
            saveAs: false
          }, (downloadId) => {
            if (chrome.runtime.lastError) {
              console.error("Download error:", chrome.runtime.lastError.message);
              sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
              sendResponse({ success: true, downloadId: downloadId });
            }
          });
        };
        reader.readAsDataURL(blob);
      })
      .catch(err => {
        console.error("Fetch error:", err);
        sendResponse({ success: false, error: err.message });
      });

    return true; // Keep message channel open for async response
  }

  if (message.action === "downloadFromDataUrl") {
    chrome.downloads.download({
      url: message.dataUrl,
      filename: `GeminiBatch/${message.filename}`,
      saveAs: false
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true, downloadId: downloadId });
      }
    });
    return true;
  }

  // Direct URL download — NO fetch, bypasses CORS entirely
  if (message.action === "downloadDirect") {
    console.log('[BatchGen] Background: starting direct download for', message.url.substring(0, 50));
    chrome.downloads.download({
      url: message.url,
      filename: `GeminiBatch/${message.filename}`,
      saveAs: false
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        const err = chrome.runtime.lastError.message;
        console.warn('[BatchGen] Background: direct download failed, trying fetch fallback:', err);
        // Direct download failed — fall back to fetch+blob
        fetch(message.url)
          .then(r => r.blob())
          .then(blob => {
            const reader = new FileReader();
            reader.onloadend = () => {
              chrome.downloads.download({
                url: reader.result,
                filename: `GeminiBatch/${message.filename}`,
                saveAs: false
              }, id => {
                const ok = !chrome.runtime.lastError;
                console.log('[BatchGen] Background: fetch fallback result:', ok ? 'success' : 'failed');
                sendResponse({ success: ok, downloadId: id, error: chrome.runtime.lastError?.message });
              });
            };
            reader.readAsDataURL(blob);
          })
          .catch(err => {
            console.error('[BatchGen] Background: fetch fallback error:', err.message);
            sendResponse({ success: false, error: err.message });
          });
      } else {
        console.log('[BatchGen] Background: direct download success, id:', downloadId);
        sendResponse({ success: true, downloadId });
      }
    });
    return true;
  }

  // Legacy support for DOWNLOAD_IMAGE message type
  if (message.type === "DOWNLOAD_IMAGE") {
    fetch(message.url)
      .then(r => r.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onloadend = () => {
          chrome.downloads.download({
            url: reader.result,
            filename: `GeminiBatch/${message.filename}`,
            saveAs: false
          }, (downloadId) => {
            sendResponse({ success: !chrome.runtime.lastError, downloadId });
          });
        };
        reader.readAsDataURL(blob);
      })
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});
