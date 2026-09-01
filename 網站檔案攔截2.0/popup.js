let currentTabId = null;
const panelCurrent = document.getElementById('panelCurrent'); // 將作為唯一的媒體列表面板
const extInput = document.getElementById('extInput');
const btnAddExt = document.getElementById('btnAddExt');
const extTagsContainer = document.getElementById('extTagsContainer');
const searchInput = document.getElementById('searchInput');

let renderedPaths = new Set();

function formatSize(bytes) {
  if (!bytes || bytes === 0) return "未知大小";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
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

// 提取網址本身的副檔名特徵
function getUrlExt(url) {
  if (!url) return "";
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname.toLowerCase();
    
    const parts = pathname.split('/');
    const lastPart = parts[parts.length - 1];
    if (lastPart.includes('.')) {
      return lastPart.split('.').pop();
    }
    return "";
  } catch(e) {
    return "";
  }
}

// 建立單個媒體卡片
function createMediaCard(item, currentTabTitle) {
  const card = document.createElement('div');
  card.className = 'media-card';
  card.dataset.url = item.url ? item.url.toLowerCase() : "";
  
  const finalTitle = (!item.title || item.title === "未命名網頁" || item.title === "動態串流媒體") 
    ? (currentTabTitle || "Bloxd.io Game Files - Crazy Games") 
    : item.title;
    
  card.dataset.title = finalTitle.toLowerCase();
  
  const fileExt = getUrlExt(item.url);
  card.dataset.fileExt = fileExt;

  let typeStr = "";
  if (item.type) {
    typeStr = Array.isArray(item.type) ? String(item.type).toLowerCase() : String(item.type).toLowerCase();
  }

  const urlLower = item.url ? item.url.toLowerCase() : "";
  const isVideo = typeStr.includes("video") || urlLower.match(/\.(webm|mp4)(\?.*)?$/i);
  const isImage = typeStr.includes("image") || urlLower.match(/\.(png|jpg|jpeg|gif|ico)(\?.*)?$/i);

  let mediaTag = "";
  if (isVideo) {
    mediaTag = `<video controls src="${item.url}" style="width: 100%; max-height: 150px; margin: 8px 0 12px 0; background: #000; border-radius: 4px;"></video>`;
  } else if (isImage) {
    mediaTag = `
      <div style="margin: 8px 0 12px 0; text-align: center; background: #f1f5f9; padding: 10px; border-radius: 6px; border: 1px dashed #cbd5e1;">
        <img src="${item.url}" style="max-width: 100%; max-height: 120px; object-fit: contain; border-radius: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);" />
      </div>`;
  } else if (typeStr.includes("audio") || urlLower.match(/\.(mp3|m4a|wav|aac)(\?.*)?$/i)) {
    mediaTag = `<audio controls src="${item.url}" style="width: 100%; height: 32px; margin: 8px 0 12px 0; filter: sepia(0.1);"></audio>`;
  } else {
    mediaTag = `<div style="margin: 4px 0;"></div>`;
  }

  const displayExt = fileExt ? fileExt.toUpperCase() : (item.ext ? String(item.ext).toUpperCase() : 'FILE');

  card.innerHTML = `
    <div class="title">${finalTitle}</div>
    <div class="meta">類型: <b>${displayExt}</b> | 大小: <b>${formatSize(item.size)}</b></div>
    <div class="url-box">${item.url}</div>
    <div style="text-align: center;">${mediaTag}</div>
    <div class="actions">
      <button class="btn btn-copy" data-url="${item.url}">📋 複製網址</button>
      <a class="btn btn-play" href="${item.url}" target="_blank">▶️ 新視窗播放</a>
      <button class="btn btn-down" data-url="${item.url}" data-title="${finalTitle}.${displayExt.toLowerCase()}">📥 下載</button>
    </div>
  `;

  card.querySelector('.btn-copy').addEventListener('click', (e) => {
    navigator.clipboard.writeText(e.target.dataset.url);
    alert('網址已複製！');
  });

  card.querySelector('.btn-down').addEventListener('click', (e) => {
    let cleanTitle = e.target.dataset.title.replace(/[\\/:*?"<>|]/g, "_");
    chrome.downloads.download({
      url: e.target.dataset.url,
      filename: "MyCatcher_Downloads/" + cleanTitle,
      conflictAction: "uniquify"
    });
  });

  return card;
}

// 主邏輯：不分頁面，通通加載到同一個列表
function loadData(forceRefresh = false) {
  chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
    if (!tabs || tabs.length === 0) return;
    currentTabId = tabs[0].id; // 修正原本 tabs.id 的 bug (tabs 是一個陣列)
    const currentTabTitle = tabs[0].title || "";

    if (forceRefresh) {
      renderedPaths.clear();
      panelCurrent.innerHTML = "";
    }

    chrome.storage.local.get(["MyMediaData", "MyExtensions"], (res) => {
      const allData = res.MyMediaData || {};
      const allowedExts = res.MyExtensions || [];
      
      const allItems = [];

      // 直接把所有分頁的資料撈出來，不做分流
      for (let tid in allData) {
        allData[tid].forEach(item => {
          const fileExt = getUrlExt(item.url);
          if (allowedExts.length > 0 && !allowedExts.includes(fileExt) && fileExt !== "") return;
          
          allItems.push(item);
        });
      }

      // 渲染單一面板
      renderPanelHelper(panelCurrent, allItems, currentTabTitle);
      
      applyFilters();
    });
  });
}

function renderPanelHelper(targetPanel, items, currentTabTitle) {
  if (items.length === 0) {
    targetPanel.innerHTML = '<div class="empty-tip">目前沒有嗅探到符合設定的特定檔案...</div>';
  } else {
    const emptyTip = targetPanel.querySelector('.empty-tip');
    if (emptyTip) emptyTip.remove();

    items.forEach(item => {
      const itemPath = getCleanPath(item.url); 
      if (!renderedPaths.has(itemPath)) {
        renderedPaths.add(itemPath);
        const card = createMediaCard(item, currentTabTitle);
        targetPanel.insertBefore(card, targetPanel.firstChild);
      }
    });
  }
}

// 搜尋與副檔名篩選
function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  
  chrome.storage.local.get({ MyExtensions: [] }, (res) => {
    const allowedExts = res.MyExtensions;
    const cards = document.querySelectorAll('.media-card');
    
    cards.forEach(card => {
      const title = card.dataset.title || "";
      const url = card.dataset.url || "";
      const cardExt = card.dataset.fileExt || "";
      
      const matchesSearch = title.includes(query) || url.includes(query);
      const matchesExt = allowedExts.includes(cardExt) || cardExt === "";

      if (matchesSearch && matchesExt) {
        card.classList.remove('search-hide');
      } else {
        card.classList.add('search-hide');
      }
    });
  });
}

searchInput.addEventListener('input', applyFilters);

// 管理與渲染頂部副檔名標籤
function renderExtTags() {
  chrome.storage.local.get({ MyExtensions: [] }, (res) => {
    extTagsContainer.innerHTML = "<b>目前攔截清單：</b>";
    res.MyExtensions.forEach(ext => {
      const tag = document.createElement('span');
      tag.className = 'ext-tag';
      tag.innerHTML = `.${ext} <span class="ext-del" data-ext="${ext}">×</span>`;
      
      tag.querySelector('.ext-del').addEventListener('click', (e) => {
        const targetExt = e.target.dataset.ext;
        const updatedExts = res.MyExtensions.filter(item => item !== targetExt);
        chrome.storage.local.set({ MyExtensions: updatedExts }, () => {
          renderExtTags();
          loadData(true); 
        });
      });
      extTagsContainer.appendChild(tag);
    });
  });
}

// 點擊 [+] 新增副檔名
btnAddExt.addEventListener('click', () => {
  const newExt = extInput.value.trim().toLowerCase().replace('.', ''); 
  if (!newExt) return;

  chrome.storage.local.get({ MyExtensions: [] }, (res) => {
    let exts = res.MyExtensions;
    if (!exts.includes(newExt)) {
      exts.push(newExt);
      chrome.storage.local.set({ MyExtensions: exts }, () => {
        extInput.value = ""; 
        renderExtTags(); 
        loadData(true); 
      });
    } else {
      alert('此副檔名已經在清單中囉！');
    }
  });
});

extInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') btnAddExt.click();
});

// 初始化載入
loadData(true);
renderExtTags();

// 每 1 秒動態無損檢查新網址追加
setInterval(() => loadData(false), 1000);

// 一鍵刪除控制事件 (因為不分頁了，將兩個按鈕功能合併為清空全部)
const btnClearCurrent = document.getElementById('btnClearCurrent');
if (btnClearCurrent) {
  btnClearCurrent.addEventListener('click', () => {
    if (confirm('確定要清空所有紀錄嗎？')) {
      chrome.storage.local.set({ MyMediaData: {} }, () => {
        chrome.action.setBadgeText({ text: "" });
        loadData(true);
      });
    }
  });
}

// 一鍵刪除控制事件：直接綁定畫面上的 btnClearAll
const btnClearAll = document.getElementById('btnClearAll');
if (btnClearAll) {
  btnClearAll.addEventListener('click', () => {
    if (confirm('確定要清空所有紀錄嗎？')) {
      chrome.storage.local.set({ MyMediaData: {} }, () => {
        chrome.action.setBadgeText({ text: "" });
        loadData(true); 
      });
    }
  });
}
