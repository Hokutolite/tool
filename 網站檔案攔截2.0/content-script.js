(function() {
  if (!window.MediaSource || window.MyCatcherInjected) return;
  window.MyCatcherInjected = true;

  console.log("【核心 Hook】媒體資源監聽已成功啟動...");

  // 1. 劫持與代理底層 addSourceBuffer 方法
  window.MediaSource.prototype.addSourceBuffer = new Proxy(window.MediaSource.prototype.addSourceBuffer, {
    apply: function(target, thisArg, argumentsList) {
      const mimeType = argumentsList[0] || "unknown"; 
      const currentUrl = window.location.href;

      // 將捕獲到的媒體資訊，透過 window 通訊管道安全地拋出
      window.postMessage({
        action: "myCatcherAddMedia",
        url: currentUrl,
        mime: mimeType,
        title: document.title
      }, "*");

      return Reflect.apply(target, thisArg, argumentsList);
    }
  });

  // 2. 在網頁端（MAIN世界）接收剛剛 postMessage 丟出來的訊息，並安全轉發給擴充功能背景
  window.addEventListener("message", (event) => {
    if (event.data && event.data.action === "myCatcherAddMedia") {
      try {
        // 使用 runtime.sendMessage 把訊息安全送到 background.js
        chrome.runtime.sendMessage({ action: "forwardHookMedia", data: event.data });
      } catch (e) {
        // 防止擴充功能重新載入時上下文失效報錯
      }
    }
  });
})();
