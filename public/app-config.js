(function () {
  const STORAGE_KEY = "sharePhotoServerUrl";
  const ROUTE_NAMES = [
    "sender",
    "receiver",
    "settings",
    "share-target",
    "manifest.webmanifest",
    "service-worker.js",
    "styles.css",
    "sender.js",
    "receiver.js",
    "settings.js",
    "share-target.js",
    "app-config.js",
    "pwa.js",
  ];

  function getBasePath() {
    const segments = window.location.pathname.split("/").filter(Boolean);
    const lastSegment = segments[segments.length - 1] || "";

    if (ROUTE_NAMES.includes(lastSegment)) {
      segments.pop();
    }

    return segments.length ? `/${segments.join("/")}` : "";
  }

  function appPath(path) {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const basePath = getBasePath();
    if (basePath && normalizedPath.startsWith(`${basePath}/`)) {
      return normalizedPath;
    }
    return `${basePath}${normalizedPath}`;
  }

  function normalizeServerUrl(value) {
    const trimmed = (value || "").trim();
    if (!trimmed) {
      return "";
    }

    try {
      const url = new URL(trimmed);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "";
      }

      const segments = url.pathname.split("/").filter(Boolean);
      const lastSegment = segments[segments.length - 1] || "";
      if (ROUTE_NAMES.includes(lastSegment)) {
        segments.pop();
      }

      const basePath = segments.length ? `/${segments.join("/")}` : getBasePath();
      return `${url.origin}${basePath}`;
    } catch (error) {
      return "";
    }
  }

  function getConfiguredServerUrl() {
    return normalizeServerUrl(localStorage.getItem(STORAGE_KEY));
  }

  function getUploadServerUrl() {
    return getServerUrl();
  }

  function getServerUrl() {
    return getConfiguredServerUrl() || `${window.location.origin}${getBasePath()}`;
  }

  function getServerEndpoint(path) {
    const configuredUrl = getConfiguredServerUrl();
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    if (configuredUrl) {
      const serverUrl = new URL(configuredUrl);
      const serverBasePath = serverUrl.pathname.replace(/\/+$/, "");
      const pathAlreadyIncludesBase =
        serverBasePath &&
        (normalizedPath === serverBasePath ||
          normalizedPath.startsWith(`${serverBasePath}/`));

      return pathAlreadyIncludesBase
        ? `${serverUrl.origin}${normalizedPath}`
        : `${configuredUrl}${normalizedPath}`;
    }
    return appPath(normalizedPath);
  }

  function getUploadEndpoint(path) {
    return getServerEndpoint(path);
  }

  function resolveServerUrl(path) {
    if (!path) {
      return getServerUrl();
    }

    try {
      return new URL(path).href;
    } catch (error) {
      return getServerEndpoint(path);
    }
  }

  function getServerWebSocketUrl() {
    const serverUrl = new URL(getServerUrl());
    serverUrl.protocol = serverUrl.protocol === "https:" ? "wss:" : "ws:";
    serverUrl.search = "";
    serverUrl.hash = "";
    serverUrl.pathname = `${serverUrl.pathname.replace(/\/+$/, "")}/ws`;
    return serverUrl.href;
  }

  function setConfiguredServerUrl(value) {
    const normalized = normalizeServerUrl(value);
    if (!normalized) {
      localStorage.removeItem(STORAGE_KEY);
      return "";
    }
    localStorage.setItem(STORAGE_KEY, normalized);
    return normalized;
  }

  function clearConfiguredServerUrl() {
    localStorage.removeItem(STORAGE_KEY);
  }

  window.SharePhotoConfig = {
    STORAGE_KEY,
    normalizeServerUrl,
    getBasePath,
    appPath,
    getConfiguredServerUrl,
    getServerUrl,
    getServerEndpoint,
    resolveServerUrl,
    getServerWebSocketUrl,
    getUploadServerUrl,
    getUploadEndpoint,
    setConfiguredServerUrl,
    clearConfiguredServerUrl,
  };
})();
