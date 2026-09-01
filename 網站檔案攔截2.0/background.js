// 全域快取
let cacheData = {};

// 初始化：設定預設要攔截的副檔名
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["MyExtensions"], (res) => {
    if (!res.MyExtensions) {
      // 預設幫你填好常用的影音跟一些圖片檔
      chrome.storage.local.set({ MyExtensions: ["mp3", "m4a", "wav", "mp4", "webm"] });
    }
  });
  chrome.storage.local.set({ MyMediaData: {} });
});

// 當前分頁關閉時清理快取
chrome.tabs.onRemoved.addListener((tabId) => {
  delete cacheData[tabId];
  chrome.storage.local.set({ MyMediaData: cacheData });
});

// 監聽網頁本身刷新事件
if (chrome.webNavigation && chrome.webNavigation.onBeforeNavigate) {
  chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId === 0 && details.tabId > 0) {
      cacheData[details.tabId] = [];
      chrome.storage.local.set({ MyMediaData: cacheData });
      chrome.action.setBadgeText({ text: "", tabId: details.tabId });
    }
  });
}

function getCleanPath(url) {
  if (!url) return "";
  try {
    const urlObj = new URL(url);
    return urlObj.pathname + urlObj.search;
  } catch (e) {
    return url;
  }
}

// 方法 A：網頁網路請求攔截
chrome.webRequest.onResponseStarted.addListener(
  function(details) {
    if (details.tabId <= 0) return;
    const url = details.url;

    // 讀取使用者自訂的擴充功能副檔名清單進行動態比對
    chrome.storage.local.get({ MyExtensions: [] }, (res) => {
      const allowedExts = res.MyExtensions;
      if (allowedExts.length === 0) return;

      // 組裝動態正規表示式，例如：\.(mp3|png|pdf)(\?.*)?$
      const regexPattern = new RegExp(`\\.(${allowedExts.join("|")})(\\?.*)?$`, "i");

      if (url.match(regexPattern)) {
        let type = "unknown";
        let size = 0;
        
        if (details.responseHeaders) {
          details.responseHeaders.forEach(h => {
            if (h.name.toLowerCase() === 'content-type') type = h.value.split(';');
            if (h.name.toLowerCase() === 'content-length') size = parseInt(h.value) || 0;
          });
        }

        chrome.tabs.get(details.tabId, (tab) => {
          if (chrome.runtime.lastError || !tab) return;
          
          let ext = "file";
          try {
            const match = url.match(/\.([a-zA-Z0-9]+)(\?.*)?$/);
            if (match) ext = match[1].toLowerCase();
          } catch(e) {}

          saveMedia(details.tabId, {
            url: url,
            title: tab.title || "未命名網頁",
            type: type,
            size: size,
            ext: ext,
            sourceUrl: tab.url || ""
          });
        });
      }
    });
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

// 方法 B：動態 Hook 媒體流
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "forwardHookMedia" && sender.tab) {
    let ext = "media";
    if (message.data && message.data.mime) {
      try {
        ext = message.data.mime.split('/') || "media";
      } catch(e) {}
    }
    
    saveMedia(sender.tab.id, {
      url: message.data.url,
      title: sender.tab.title || "動態串流媒體",
      type: message.data.mime ? message.data.mime : "MediaSource Stream",
      size: 0,
      ext: ext,
      sourceUrl: sender.tab.url || ""
    });
  }
});

function saveMedia(tabId, info) {
  cacheData[tabId] = cacheData[tabId] || [];
  
  const targetPath = getCleanPath(info.url);
  const duplicateIndex = cacheData[tabId].findIndex(item => getCleanPath(item.url) === targetPath);
  
  if (duplicateIndex !== -1) {
    cacheData[tabId][duplicateIndex] = info;
  } else {
    cacheData[tabId].push(info);
  }

  chrome.storage.local.set({ MyMediaData: cacheData });

  chrome.action.setBadgeText({
    text: cacheData[tabId].length.toString(),
    tabId: tabId
  });
}
