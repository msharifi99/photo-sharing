const uploadArea = document.getElementById("uploadArea");
const fileInput = document.getElementById("fileInput");
const uploadStatus = document.getElementById("uploadStatus");
const statusMessage = document.getElementById("statusMessage");
const progressBar = document.getElementById("progressBar");
const progressFill = document.getElementById("progressFill");
const previewSection = document.getElementById("previewSection");
const previewImage = document.getElementById("previewImage");
const galleryGrid = document.getElementById("galleryGrid");
const clearSharedButton = document.getElementById("clearSharedButton");
const connectionStatus = document.getElementById("connectionStatus");
const statusIndicator = document.getElementById("statusIndicator");
const statusText = document.getElementById("statusText");

let ws = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let websocketGeneration = 0;
let receiverStatusPollTimer = null;
let currentSharedFilename = null;
const maxReconnectAttempts = 5;
const reconnectDelay = 3000;
const receiverStatusPollDelay = 5000;

// Upload area click handler
uploadArea.addEventListener("click", () => {
  fileInput.click();
});

// Drag and drop handlers
uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("drag-over");
});

uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("drag-over");
});

uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("drag-over");

  const files = e.dataTransfer.files;
  if (files.length > 0) {
    handleFile(files[0]);
  }
});

// File input change handler
fileInput.addEventListener("change", (e) => {
  if (e.target.files.length > 0) {
    handleFile(e.target.files[0]);
  }
});

clearSharedButton.addEventListener("click", () => {
  clearSharedImage();
});

// Handle file upload
function handleFile(file) {
  // Validate file type
  if (!file.type.startsWith("image/")) {
    showStatus("Please select an image file", "error");
    return;
  }

  // Show preview
  const reader = new FileReader();
  reader.onload = (e) => {
    previewImage.src = e.target.result;
    previewSection.style.display = "block";
  };
  reader.readAsDataURL(file);

  // Upload file
  uploadFile(file);
}

// Upload file to server
function uploadFile(file) {
  const formData = new FormData();
  formData.append("image", file);

  showStatus("Uploading...", "uploading");
  progressBar.style.display = "block";
  progressFill.style.width = "0%";

  // Simulate progress (since we can't track real upload progress easily)
  let progress = 0;
  const progressInterval = setInterval(() => {
    progress += 10;
    if (progress <= 90) {
      progressFill.style.width = progress + "%";
    }
  }, 100);

  fetch(window.SharePhotoConfig.getUploadEndpoint("/api/upload"), {
    method: "POST",
    body: formData,
  })
    .then((response) => response.json())
    .then((data) => {
      clearInterval(progressInterval);
      progressFill.style.width = "100%";

      if (data.success) {
        currentSharedFilename = data.filename || null;
        updateClearSharedButton();
        showStatus("Upload successful!", "success");
        setTimeout(() => {
          uploadStatus.style.display = "none";
        }, 2000);
        loadGallery();
      } else {
        showStatus(
          "Upload failed: " + (data.error || "Unknown error"),
          "error"
        );
      }
    })
    .catch((error) => {
      clearInterval(progressInterval);
      showStatus("Upload failed: " + error.message, "error");
    })
    .finally(() => {
      setTimeout(() => {
        progressBar.style.display = "none";
        progressFill.style.width = "0%";
      }, 2000);
    });
}

// Show status message
function showStatus(message, type) {
  statusMessage.textContent = message;
  statusMessage.className = "status-message " + type;
  uploadStatus.style.display = "block";
}

// Load gallery images
function loadGallery() {
  if (!galleryGrid) {
    console.error("Gallery grid element not found");
    return;
  }

  Promise.all([fetchCurrentSharedImage(), fetchGalleryImages()])
    .then(([, images]) => {
      if (images.length === 0) {
        galleryGrid.innerHTML =
          '<p class="empty-state">No images uploaded yet</p>';
        updateClearSharedButton();
        return;
      }

      galleryGrid.innerHTML = images
        .map(
          (image) => {
            const imageUrl = window.SharePhotoConfig.resolveServerUrl(image.url);
            const isCurrent = image.filename === currentSharedFilename;
            return `
                <div class="gallery-item${isCurrent ? " is-current" : ""}" data-image-url="${imageUrl}" data-filename="${image.filename}">
                    <img src="${imageUrl}" alt="Uploaded image" loading="lazy">
                    <div class="gallery-item-info">
                        <span class="gallery-timestamp">${formatTimestamp(
                          image.timestamp
                        )}</span>
                        ${isCurrent ? '<span class="current-badge">Sharing</span>' : ""}
                    </div>
                </div>
            `;
          }
        )
        .join("");

      // Add click handlers to gallery items
      const galleryItems = galleryGrid.querySelectorAll(".gallery-item");
      galleryItems.forEach((item) => {
        item.addEventListener("click", () => {
          const imageUrl = item.getAttribute("data-image-url");
          const filename = item.getAttribute("data-filename");
          if (filename === currentSharedFilename) {
            clearSharedImage();
          } else {
            redisplayImage(imageUrl, filename);
          }
        });
      });
      updateClearSharedButton();
    })
    .catch((error) => {
      console.error("Error loading gallery:", error);
      galleryGrid.innerHTML =
        '<p class="empty-state">Error loading gallery. Please refresh the page.</p>';
    });
}

function fetchGalleryImages() {
  return fetch(window.SharePhotoConfig.getServerEndpoint("/api/images")).then(
    (response) => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    },
  );
}

function fetchCurrentSharedImage() {
  return fetch(window.SharePhotoConfig.getServerEndpoint("/api/current-image"), {
    cache: "no-store",
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    })
    .then((data) => {
      currentSharedFilename = data.filename || null;
      updateClearSharedButton();
      return data;
    });
}

function updateClearSharedButton() {
  clearSharedButton.disabled = !currentSharedFilename;
}

// Format timestamp
function formatTimestamp(timestamp) {
  const date = new Date(timestamp);
  return date.toLocaleString();
}

// Load latest image for preview
function loadLatestImage() {
  fetchCurrentSharedImage()
    .then((current) => {
      if (!current.hasImage) {
        previewSection.style.display = "none";
        previewImage.removeAttribute("src");
        return;
      }

      const url = `${window.SharePhotoConfig.getServerEndpoint("/latest")}?ts=${Date.now()}`;
      previewImage.src = url;
      previewImage.onload = () => {
        previewSection.style.display = "block";
      };
      previewImage.onerror = () => {
        console.log("No latest image available or failed to load");
      };
    })
    .catch((error) => {
      console.log("No latest image available");
    });
}

// Redisplay an image from the gallery
function redisplayImage(imageUrl, filename) {
  // Show in preview
  previewImage.src = `${window.SharePhotoConfig.resolveServerUrl(imageUrl)}?ts=${Date.now()}`;
  previewSection.style.display = "block";

  // Set as latest image on server and broadcast to receivers
  fetch(window.SharePhotoConfig.getServerEndpoint("/api/set-latest"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ filename: filename }),
  })
    .then((response) => response.json())
    .then((data) => {
      if (data.success) {
        currentSharedFilename = filename;
        updateClearSharedButton();
        loadGallery();
      }
    })
    .catch((error) => {
      console.error("Error setting image as latest:", error);
    });
}

function clearSharedImage() {
  fetch(window.SharePhotoConfig.getServerEndpoint("/api/clear-latest"), {
    method: "POST",
  })
    .then((response) => response.json())
    .then((data) => {
      if (!data.success) {
        throw new Error(data.error || "Failed to clear shared image");
      }
      currentSharedFilename = null;
      updateClearSharedButton();
      previewSection.style.display = "none";
      previewImage.removeAttribute("src");
      loadGallery();
    })
    .catch((error) => {
      console.error("Error clearing shared image:", error);
      showStatus("Failed to clear shared image: " + error.message, "error");
    });
}

// WebSocket connection for receiver status
function getWebSocketUrl() {
  return window.SharePhotoConfig.getServerWebSocketUrl();
}

function connectWebSocket() {
  const generation = ++websocketGeneration;
  const wsUrl = getWebSocketUrl();
  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    if (generation !== websocketGeneration) {
      return;
    }
    console.log("WebSocket connected");
    reconnectAttempts = 0;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    // Identify as sender
    ws.send(JSON.stringify({ type: "identify", role: "sender" }));
    pollReceiverStatus();
  };

  ws.onmessage = (event) => {
    if (generation !== websocketGeneration) {
      return;
    }
    try {
      const data = JSON.parse(event.data);
      if (data.type === "receiverStatus") {
        applyReceiverStatus(data);
      }
    } catch (error) {
      console.error("Error parsing WebSocket message:", error);
    }
  };

  ws.onerror = (error) => {
    if (generation !== websocketGeneration) {
      return;
    }
    console.error("WebSocket error:", error);
  };

  ws.onclose = () => {
    if (generation !== websocketGeneration) {
      return;
    }
    console.log("WebSocket disconnected");

    // Attempt to reconnect
    if (reconnectAttempts < maxReconnectAttempts) {
      reconnectAttempts++;
      updateReceiverStatus("connecting", "Checking receiver status...");
      reconnectTimer = setTimeout(() => {
        console.log(`Reconnecting... (attempt ${reconnectAttempts})`);
        connectWebSocket();
      }, reconnectDelay);
    } else {
      updateReceiverStatus(
        "error",
        "Connection lost. Please refresh the page."
      );
    }
  };
}

function applyReceiverStatus(data) {
  if (data.hasReceivers) {
    const countText =
      data.receiverCount === 1
        ? "1 receiver connected"
        : `${data.receiverCount} receivers connected`;
    updateReceiverStatus("connected", countText);
  } else {
    updateReceiverStatus("disconnected", "No receiver connected");
  }
}

function pollReceiverStatus() {
  fetch(window.SharePhotoConfig.getServerEndpoint("/api/receiver-status"), {
    cache: "no-store",
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    })
    .then(applyReceiverStatus)
    .catch((error) => {
      console.error("Error checking receiver status:", error);
      if (!statusIndicator.classList.contains("connected")) {
        updateReceiverStatus("connecting", "Checking receiver status...");
      }
    });
}

function startReceiverStatusPolling() {
  pollReceiverStatus();
  if (receiverStatusPollTimer) {
    clearInterval(receiverStatusPollTimer);
  }
  receiverStatusPollTimer = setInterval(
    pollReceiverStatus,
    receiverStatusPollDelay,
  );
}

function updateReceiverStatus(status, text) {
  statusIndicator.className = "status-indicator " + status;
  statusText.textContent = text;
}

// Initialize on page load
// Since script is at bottom of body, DOM is already ready, but use DOMContentLoaded for safety
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize);
} else {
  initialize();
}

function initialize() {
  loadGallery();
  loadLatestImage();
  startReceiverStatusPolling();
  connectWebSocket();
}
