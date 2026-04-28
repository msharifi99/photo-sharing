(function () {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    const scriptUrl = window.SharePhotoConfig
      ? window.SharePhotoConfig.appPath("/service-worker.js")
      : "service-worker.js";

    navigator.serviceWorker.register(scriptUrl).catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
})();
