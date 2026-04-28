# Photo Sharing - LAN Image Relay

A simple web application for sharing images across devices on the same local network. One device can upload images (sender), and another device automatically displays them (receiver).

## Features

- **Sender Page**: Upload images with drag & drop support and view upload history
- **Receiver Page**: Automatically displays the latest uploaded image in real-time
- **Settings Page**: Configure which server the sender uploads to and the receiver listens to
- **WebSocket Updates**: Instant image updates without page refresh
- **Local Network**: Works on any device connected to the same WiFi/LAN

## Installation

1. Install dependencies:
```bash
npm install
```

## Running the Server

### Development Mode (with auto-reload):
```bash
npm run dev
```

### Production Mode:
```bash
npm start
```

The server binds to `0.0.0.0` to accept connections from other devices on your local network. By default it uses a random available port and prints the selected port on startup. To use a fixed port, set `PORT`:

```bash
PORT=3000 npm start
```

The app also works when served below `/share-image`, which is useful for path-based tunnels. You can override that prefix with `BASE_PATH`:

```bash
BASE_PATH=/my-photo-app PORT=3000 npm start
```

## Homeserver Deployment

This repo includes a systemd-based deployment bundle for Linux homeservers. It installs the app into `/opt/share-photo`, keeps runtime config in `/etc/share-photo.env`, and enables a `share-photo.service` that restarts on crashes and starts after reboot.

Prerequisites on the homeserver:

```bash
sudo apt install nodejs npm rsync
```

You can either copy the project directory or build a release archive:

```bash
npm run package:release
```

The archive will be created at `dist/share-photo.tar.gz`.

### 1. Copy the project to the homeserver

From your development machine:

```bash
rsync -a --delete \
  --exclude node_modules \
  --exclude uploads \
  --exclude .env \
  ./ your-user@YOUR_HOMESERVER:/tmp/share-photo/
```

Or copy and unpack the release archive:

```bash
scp dist/share-photo.tar.gz your-user@YOUR_HOMESERVER:/tmp/
ssh your-user@YOUR_HOMESERVER
rm -rf /tmp/share-photo
mkdir -p /tmp/share-photo
tar -xzf /tmp/share-photo.tar.gz -C /tmp/share-photo
```

### 2. Install as a boot service

On the homeserver:

```bash
cd /tmp/share-photo
./scripts/install-homeserver.sh
```

The default service config is:

```env
PORT=59834
BASE_PATH=/share-image
NODE_ENV=production
```

Edit it here if needed:

```bash
sudo nano /etc/share-photo.env
sudo systemctl restart share-photo.service
```

### 3. Add nginx proxying

Use the snippet in `deploy/nginx-share-image.conf` inside your nginx server block:

```nginx
location = /share-image {
    return 301 /share-image/;
}

location /share-image/ {
    proxy_pass http://127.0.0.1:59834;

    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;

    proxy_read_timeout 3600;
    proxy_send_timeout 3600;
}
```

Then reload nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

### 4. Operate the service

```bash
sudo systemctl status share-photo.service
sudo journalctl -u share-photo.service -f
sudo systemctl restart share-photo.service
```

### 5. Update later

Copy the new project files to the homeserver again, then run:

```bash
cd /tmp/share-photo
./scripts/update-homeserver.sh
```

## Accessing from Other Devices

1. Find your computer's local IP address:
   - **macOS/Linux**: Run `ifconfig` or `ip addr` and look for your WiFi/Ethernet interface
   - **Windows**: Run `ipconfig` and look for IPv4 Address
   - Example: `192.168.1.100`

2. On any device connected to the same network:
   - **Sender**: Open `http://YOUR_IP_ADDRESS:PRINTED_PORT/sender` or `http://YOUR_IP_ADDRESS:PRINTED_PORT/share-image/sender`
   - **Receiver**: Open `http://YOUR_IP_ADDRESS:PRINTED_PORT/receiver` or `http://YOUR_IP_ADDRESS:PRINTED_PORT/share-image/receiver`

## Usage

1. Open the receiver page on the device that should display images
2. Open the sender page on the device from which you want to upload images
3. Select or drag & drop an image on the sender page
4. The image will automatically appear on the receiver page

## Project Structure

```
photo-sharing/
├── server/
│   └── index.js          # Express server with WebSocket support
├── public/
│   ├── sender.html       # Sender page UI
│   ├── sender.js         # Sender page logic
│   ├── receiver.html     # Receiver page UI
│   ├── receiver.js       # Receiver page logic
│   └── styles.css        # Shared styles
├── uploads/              # Stored images (created automatically)
├── package.json
└── README.md
```
