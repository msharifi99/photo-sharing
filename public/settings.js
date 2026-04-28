const serverUrlInput = document.getElementById("serverUrl");
const defaultUrl = document.getElementById("defaultUrl");
const saveButton = document.getElementById("saveButton");
const resetButton = document.getElementById("resetButton");
const settingsStatus = document.getElementById("settingsStatus");

function loadSettings() {
  const configuredUrl = window.SharePhotoConfig.getConfiguredServerUrl();
  serverUrlInput.value = configuredUrl;
  defaultUrl.textContent = `Default: ${window.location.origin}${window.SharePhotoConfig.getBasePath()}`;
}

function showSettingsStatus(message, type) {
  settingsStatus.textContent = message;
  settingsStatus.className = `settings-status ${type}`;
}

saveButton.addEventListener("click", () => {
  const rawValue = serverUrlInput.value.trim();

  if (!rawValue) {
    window.SharePhotoConfig.clearConfiguredServerUrl();
    showSettingsStatus("Using installed origin for sending and receiving.", "success");
    loadSettings();
    return;
  }

  const savedUrl = window.SharePhotoConfig.setConfiguredServerUrl(rawValue);
  if (!savedUrl) {
    showSettingsStatus("Enter a valid HTTP or HTTPS URL.", "error");
    return;
  }

  serverUrlInput.value = savedUrl;
  showSettingsStatus("Settings saved.", "success");
});

resetButton.addEventListener("click", () => {
  window.SharePhotoConfig.clearConfiguredServerUrl();
  showSettingsStatus("Using installed origin for sending and receiving.", "success");
  loadSettings();
});

loadSettings();
