require("dotenv").config({ quiet: true });

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const http = require("http");
const WebSocket = require("ws");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 0;
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
const BASE_PATH = normalizeBasePath(process.env.BASE_PATH || "/share-image");
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const CURRENT_STATE_FILE = path.join(UPLOAD_DIR, "current.json");

function normalizeBasePath(value) {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}`;
}

function pathsFor(route) {
  if (!BASE_PATH) {
    return [route];
  }
  return [route, `${BASE_PATH}${route === "/" ? "" : route}`];
}

function pathForRequest(req, route) {
  if (BASE_PATH && req.path.startsWith(BASE_PATH)) {
    return `${BASE_PATH}${route}`;
  }
  return route;
}

function urlForRequest(req, route) {
  const [pathname, query = ""] = route.split("?");
  return `${pathForRequest(req, pathname)}${query ? `?${query}` : ""}`;
}

function isApiPath(pathname) {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname === "/latest" ||
    (BASE_PATH &&
      (pathname.startsWith(`${BASE_PATH}/api/`) ||
        pathname === `${BASE_PATH}/latest`))
  );
}

// Ensure uploads directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function removeLatestFiles() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    return;
  }

  fs.readdirSync(UPLOAD_DIR).forEach((filename) => {
    if (filename.startsWith("latest.")) {
      fs.unlinkSync(path.join(UPLOAD_DIR, filename));
    }
  });
}

function setCurrentFilename(filename) {
  fs.writeFileSync(
    CURRENT_STATE_FILE,
    JSON.stringify({ filename, updatedAt: Date.now() }),
  );
}

function getCurrentFilename() {
  try {
    const state = JSON.parse(fs.readFileSync(CURRENT_STATE_FILE, "utf8"));
    if (
      state &&
      state.filename &&
      !state.filename.includes("..") &&
      !state.filename.includes("/") &&
      fs.existsSync(path.join(UPLOAD_DIR, state.filename))
    ) {
      return state.filename;
    }
  } catch (error) {
    return null;
  }

  return null;
}

function clearCurrentFilename() {
  if (fs.existsSync(CURRENT_STATE_FILE)) {
    fs.unlinkSync(CURRENT_STATE_FILE);
  }
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    // Store with timestamp for gallery
    const timestampedName = `${timestamp}${ext}`;
    // Also store as latest for receiver
    const latestName = `latest${ext}`;

    // Store the file with timestamp
    req.timestampedFilename = timestampedName;
    req.latestFilename = latestName;
    cb(null, timestampedName);
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB max
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed (JPEG, PNG, GIF, WebP)"));
    }
  },
});

// Middleware for parsing JSON
app.use(express.json());

// Allow configured PWA installs to upload from another HTTPS origin.
app.use((req, res, next) => {
  if (isApiPath(req.path)) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.get(pathsFor("/"), (req, res) => {
  console.log(
    `Redirecting request for ${req.path} to ${pathForRequest(req, "/sender")}`,
  );
  res.redirect(pathForRequest(req, "/sender"));
});

// Route handlers for /sender and /receiver (without .html extension)
app.get(pathsFor("/sender"), (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "sender.html"));
});

app.get(pathsFor("/receiver"), (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "receiver.html"));
});

app.get(pathsFor("/settings"), (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "settings.html"));
});

app.get(pathsFor("/share-target"), (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "share-target.html"));
});

// Serve static files from public directory
if (BASE_PATH) {
  app.use(BASE_PATH, express.static(PUBLIC_DIR));
}
app.use(express.static(PUBLIC_DIR));

// WebSocket connection handling
const clients = new Set();
const receivers = new Set();

function broadcastReceiverStatus() {
  const receiverCount = receivers.size;
  const statusMessage = {
    type: "receiverStatus",
    receiverCount: receiverCount,
    hasReceivers: receiverCount > 0,
  };
  broadcast(statusMessage);
}

function getReceiverStatusPayload() {
  const receiverCount = receivers.size;
  return {
    receiverCount,
    hasReceivers: receiverCount > 0,
  };
}

wss.on("connection", (ws) => {
  clients.add(ws);
  let isReceiver = false;

  // Wait for client to identify itself
  ws.on("message", (message) => {
    try {
      const data = JSON.parse(message);
      if (data.type === "identify") {
        if (data.role === "receiver") {
          isReceiver = true;
          receivers.add(ws);
          console.log("Receiver connected. Total receivers:", receivers.size);
          broadcastReceiverStatus();
        } else if (data.role === "sender") {
          // Send current receiver status to sender
          ws.send(
            JSON.stringify({
              type: "receiverStatus",
              receiverCount: receivers.size,
              hasReceivers: receivers.size > 0,
            }),
          );
        }
      }
    } catch (error) {
      // Not a JSON message, ignore
    }
  });

  ws.on("close", () => {
    clients.delete(ws);
    if (isReceiver) {
      receivers.delete(ws);
      console.log("Receiver disconnected. Total receivers:", receivers.size);
      broadcastReceiverStatus();
    } else {
      console.log("Client disconnected. Total clients:", clients.size);
    }
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error);
  });
});

// Broadcast to all connected clients
function broadcast(data) {
  const message = JSON.stringify(data);
  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

function publishUploadedImage(req, res, options = {}) {
  if (!req.file) {
    if (options.redirectOnError) {
      return res.redirect(
        303,
        `${pathForRequest(req, "/share-target")}?error=no-image`,
      );
    }
    return res.status(400).json({ error: "No image file provided" });
  }

  try {
    // Copy the uploaded file to latest.<ext>
    const timestampedPath = path.join(UPLOAD_DIR, req.timestampedFilename);
    const latestPath = path.join(UPLOAD_DIR, req.latestFilename);
    removeLatestFiles();
    fs.copyFileSync(timestampedPath, latestPath);
    setCurrentFilename(req.timestampedFilename);

    const imageUrl = urlForRequest(req, `/latest?ts=${Date.now()}`);
    const galleryUrl = urlForRequest(
      req,
      `/api/images/${req.timestampedFilename}`,
    );

    // Broadcast to all connected clients
    broadcast({
      type: "newImage",
      url: imageUrl,
      filename: req.timestampedFilename,
      timestamp: Date.now(),
    });

    if (options.redirectOnSuccess) {
      return res.redirect(303, pathForRequest(req, "/sender"));
    }

    res.json({
      success: true,
      url: imageUrl,
      galleryUrl: galleryUrl,
      filename: req.timestampedFilename,
    });
  } catch (error) {
    console.error("Upload error:", error);
    if (options.redirectOnError) {
      return res.redirect(
        303,
        `${pathForRequest(req, "/share-target")}?error=upload-failed`,
      );
    }
    res.status(500).json({ error: "Failed to process upload" });
  }
}

// Upload endpoint
app.post(pathsFor("/api/upload"), upload.single("image"), (req, res) => {
  publishUploadedImage(req, res);
});

app.get(pathsFor("/api/receiver-status"), (req, res) => {
  res.json(getReceiverStatusPayload());
});

app.get(pathsFor("/api/current-image"), (req, res) => {
  const filename = getCurrentFilename();
  res.json({
    filename,
    hasImage: Boolean(filename),
    url: filename ? urlForRequest(req, `/api/images/${filename}`) : null,
  });
});

app.post(pathsFor("/api/clear-latest"), (req, res) => {
  try {
    removeLatestFiles();
    clearCurrentFilename();

    broadcast({
      type: "clearImage",
      timestamp: Date.now(),
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error clearing latest image:", error);
    res.status(500).json({ error: "Failed to clear shared image" });
  }
});

// Fallback for direct Android share-target POSTs when the service worker is not active.
app.post(pathsFor("/share-target"), upload.single("image"), (req, res) => {
  publishUploadedImage(req, res, {
    redirectOnSuccess: true,
    redirectOnError: true,
  });
});

// Serve latest image with cache busting
app.get(pathsFor("/latest"), (req, res) => {
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) {
      return res.status(500).send("Error reading uploads directory");
    }

    const latestFile = files.find((f) => f.startsWith("latest."));
    if (!latestFile) {
      return res.status(404).send("No image available");
    }

    const filePath = path.join(UPLOAD_DIR, latestFile);
    res.sendFile(filePath);
  });
});

// Get list of all uploaded images for gallery
app.get(pathsFor("/api/images"), (req, res) => {
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) {
      return res.status(500).json({ error: "Error reading uploads directory" });
    }

    // Filter out latest files and sort by timestamp (newest first)
    const imageFiles = files
      .filter(
        (f) =>
          !f.startsWith("latest.") && /\.(jpg|jpeg|png|gif|webp)$/i.test(f),
      )
      .sort((a, b) => {
        const timestampA = parseInt(a.split(".")[0]);
        const timestampB = parseInt(b.split(".")[0]);
        return timestampB - timestampA;
      })
      .map((filename) => ({
        filename,
        url: urlForRequest(req, `/api/images/${filename}`),
        timestamp: parseInt(filename.split(".")[0]),
      }));

    res.json(imageFiles);
  });
});

// Serve individual gallery images
app.get(pathsFor("/api/images/:filename"), (req, res) => {
  const filename = req.params.filename;
  // Security: prevent directory traversal
  if (filename.includes("..") || filename.includes("/")) {
    return res.status(400).send("Invalid filename");
  }

  const filePath = path.join(UPLOAD_DIR, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).send("Image not found");
  }

  res.sendFile(filePath);
});

// Set an existing image as the latest
app.post(pathsFor("/api/set-latest"), (req, res) => {
  const { filename } = req.body;

  if (!filename) {
    return res.status(400).json({ error: "Filename is required" });
  }

  // Security: prevent directory traversal
  if (filename.includes("..") || filename.includes("/")) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const sourcePath = path.join(UPLOAD_DIR, filename);

  if (!fs.existsSync(sourcePath)) {
    return res.status(404).json({ error: "Image not found" });
  }

  try {
    const ext = path.extname(filename);
    const latestName = `latest${ext}`;
    const latestPath = path.join(UPLOAD_DIR, latestName);

    // Copy the selected image to latest
    removeLatestFiles();
    fs.copyFileSync(sourcePath, latestPath);
    setCurrentFilename(filename);

    const imageUrl = urlForRequest(req, `/latest?ts=${Date.now()}`);

    // Broadcast to all connected clients
    broadcast({
      type: "newImage",
      url: imageUrl,
      filename,
      timestamp: Date.now(),
    });

    res.json({
      success: true,
      url: imageUrl,
    });
  } catch (error) {
    console.error("Error setting latest image:", error);
    res.status(500).json({ error: "Failed to set image as latest" });
  }
});

// Start server
server.listen(PORT, "0.0.0.0", () => {
  const address = server.address();
  const selectedPort = address && address.port ? address.port : PORT;
  const appBase = BASE_PATH || "";
  console.log(`Server running on http://0.0.0.0:${selectedPort}`);
  console.log(`Access from other devices: http://<your-ip>:${selectedPort}`);
  console.log(`Sender: http://<your-ip>:${selectedPort}${appBase}/sender`);
  console.log(`Receiver: http://<your-ip>:${selectedPort}${appBase}/receiver`);
});
