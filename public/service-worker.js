const SHARE_CACHE = "share-photo-targets-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith(handleShareTarget(event.request));
  }
});

async function handleShareTarget(request) {
  try {
    const formData = await request.formData();
    const sharedFile = formData.getAll("image").find(isFileLike);

    if (!sharedFile) {
      return redirectToShareTarget("error=no-image");
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const cache = await caches.open(SHARE_CACHE);
    const contentType = sharedFile.type || "application/octet-stream";
    const filename = sharedFile.name || filenameFromType(contentType);

    await cache.put(
      `/shared-image/${id}`,
      new Response(sharedFile, {
        headers: {
          "Content-Type": contentType,
        },
      })
    );

    await cache.put(
      `/shared-image/${id}/metadata`,
      new Response(
        JSON.stringify({
          filename,
          type: contentType,
          size: sharedFile.size || 0,
        }),
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      )
    );

    return redirectToShareTarget(`id=${encodeURIComponent(id)}`);
  } catch (error) {
    return redirectToShareTarget("error=read-failed");
  }
}

function redirectToShareTarget(query) {
  const basePath = self.registration.scope
    ? new URL(self.registration.scope).pathname.replace(/\/$/, "")
    : "";
  const url = new URL(`${basePath}/share-target?${query}`, self.location.origin);
  return Response.redirect(url.href, 303);
}

function isFileLike(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.arrayBuffer === "function" &&
    typeof value.type === "string"
  );
}

function filenameFromType(type) {
  const extension = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
  }[type] || "bin";

  return `shared-image.${extension}`;
}
