const SHARE_CACHE = "share-photo-targets-v1";

const shareTitle = document.getElementById("shareTitle");
const shareMessage = document.getElementById("shareMessage");
const shareActions = document.getElementById("shareActions");
const retryButton = document.getElementById("retryButton");
const shareSpinner = document.getElementById("shareSpinner");

let currentFile = null;
let currentMetadata = null;
let currentShareId = null;

function setShareState(title, message, isError) {
  shareTitle.textContent = title;
  shareMessage.textContent = message;
  shareActions.hidden = !isError;
  shareSpinner.style.display = isError ? "none" : "block";
}

async function loadSharedImage(id) {
  const cache = await caches.open(SHARE_CACHE);
  const imageResponse = await cache.match(`/shared-image/${id}`);
  const metadataResponse = await cache.match(`/shared-image/${id}/metadata`);

  if (!imageResponse) {
    throw new Error("No shared image found.");
  }

  const blob = await imageResponse.blob();
  let metadata = {
    filename: "shared-image",
    type: blob.type || "application/octet-stream",
  };

  if (metadataResponse) {
    metadata = {
      ...metadata,
      ...(await metadataResponse.json()),
    };
  }

  currentFile = blob;
  currentMetadata = metadata;
}

async function clearSharedImage(id) {
  const cache = await caches.open(SHARE_CACHE);
  await cache.delete(`/shared-image/${id}`);
  await cache.delete(`/shared-image/${id}/metadata`);
}

async function uploadSharedImage() {
  const formData = new FormData();
  formData.append("image", currentFile, currentMetadata.filename || "shared-image");

  const response = await fetch(window.SharePhotoConfig.getUploadEndpoint("/api/upload"), {
    method: "POST",
    body: formData,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success) {
    throw new Error((payload && payload.error) || "Upload failed.");
  }
}

function finishQuietly() {
  setShareState("Sent", "Photo uploaded.", false);
  window.close();
  setTimeout(() => {
    window.location.replace(window.SharePhotoConfig.appPath("/sender"));
  }, 700);
}

function showFailure(error) {
  setShareState("Could not send", error.message || "Upload failed.", true);
}

async function startShareUpload() {
  try {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");
    currentShareId = params.get("id");

    if (error) {
      throw new Error("No image was received from Android.");
    }

    if (!currentShareId) {
      throw new Error("No shared image was found.");
    }

    setShareState("Sending...", "Uploading shared photo.", false);
    await loadSharedImage(currentShareId);
    await uploadSharedImage();
    await clearSharedImage(currentShareId);
    finishQuietly();
  } catch (error) {
    showFailure(error);
  }
}

retryButton.addEventListener("click", async () => {
  if (!currentFile && currentShareId) {
    try {
      await loadSharedImage(currentShareId);
    } catch (error) {
      showFailure(error);
      return;
    }
  }

  try {
    setShareState("Sending...", "Uploading shared photo.", false);
    await uploadSharedImage();
    if (currentShareId) {
      await clearSharedImage(currentShareId);
    }
    finishQuietly();
  } catch (error) {
    showFailure(error);
  }
});

startShareUpload();
