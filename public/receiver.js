const imageDisplay = document.getElementById('imageDisplay');
const waitingState = document.getElementById('waitingState');
const waitingTitle = document.getElementById('waitingTitle');
const waitingMessage = document.getElementById('waitingMessage');
const displayImage = document.getElementById('displayImage');
const connectionStatus = document.getElementById('connectionStatus');
const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');

let ws = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let websocketGeneration = 0;
let imageLoadGeneration = 0;
let currentImageFilename = null;
const maxReconnectAttempts = 5;
const reconnectDelay = 3000;

// Determine WebSocket URL
function getWebSocketUrl() {
    return window.SharePhotoConfig.getServerWebSocketUrl();
}

// Connect to WebSocket
function connect() {
    const generation = ++websocketGeneration;
    const wsUrl = getWebSocketUrl();
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        if (generation !== websocketGeneration) {
            return;
        }
        console.log('WebSocket connected');
        reconnectAttempts = 0;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        updateConnectionStatus('connected', 'Connected');
        // Identify as receiver
        ws.send(JSON.stringify({ type: 'identify', role: 'receiver' }));
    };

    ws.onmessage = (event) => {
        if (generation !== websocketGeneration) {
            return;
        }
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'newImage') {
                currentImageFilename = data.filename || currentImageFilename;
                displayNewImage(data.url);
            } else if (data.type === 'clearImage') {
                clearDisplayedImage();
            }
        } catch (error) {
            console.error('Error parsing WebSocket message:', error);
        }
    };

    ws.onerror = (error) => {
        if (generation !== websocketGeneration) {
            return;
        }
        console.error('WebSocket error:', error);
    };

    ws.onclose = () => {
        if (generation !== websocketGeneration) {
            return;
        }
        console.log('WebSocket disconnected');
        
        // Attempt to reconnect
        if (reconnectAttempts < maxReconnectAttempts) {
            reconnectAttempts++;
            updateConnectionStatus('connecting', 'Reconnecting...');
            reconnectTimer = setTimeout(() => {
                console.log(`Reconnecting... (attempt ${reconnectAttempts})`);
                connect();
            }, reconnectDelay);
        } else {
            updateConnectionStatus('error', 'Connection lost. Please refresh the page.');
        }
    };
}

function showWaitingState(title, message) {
    waitingTitle.textContent = title;
    waitingMessage.textContent = message;
    displayImage.removeAttribute('src');
    displayImage.style.display = 'none';
    imageDisplay.classList.remove('has-image');
    waitingState.style.display = 'flex';
}

function clearDisplayedImage() {
    imageLoadGeneration++;
    currentImageFilename = null;
    showWaitingState(
        'No image has been shared',
        'Images shared from the sender will appear here automatically'
    );
    if (ws && ws.readyState === WebSocket.OPEN) {
        updateConnectionStatus('connected', 'Connected');
    }
}

// Update connection status UI
function updateConnectionStatus(status, text) {
    statusIndicator.className = 'status-indicator ' + status;
    statusText.textContent = text;
}

// Display new image
function displayNewImage(url) {
    const loadGeneration = ++imageLoadGeneration;
    // Add cache busting timestamp if not already present
    const prefixedUrl = window.SharePhotoConfig.resolveServerUrl(url);
    const imageUrl = prefixedUrl.includes('?') ? prefixedUrl : `${prefixedUrl}?ts=${Date.now()}`;
    
    displayImage.onload = () => {
        if (loadGeneration !== imageLoadGeneration) {
            return;
        }
        waitingState.style.display = 'none';
        displayImage.style.display = 'block';
        imageDisplay.classList.add('has-image');
        if (ws && ws.readyState === WebSocket.OPEN) {
            updateConnectionStatus('connected', 'Connected');
        }
    };
    
    displayImage.onerror = () => {
        if (loadGeneration !== imageLoadGeneration) {
            return;
        }
        console.error('Failed to load image:', imageUrl);
        if (displayImage.style.display !== 'block') {
            updateConnectionStatus('error', 'Failed to load image');
        }
    };

    displayImage.src = imageUrl;
}

function fetchCurrentImage() {
    return fetch(window.SharePhotoConfig.getServerEndpoint('/api/current-image'), {
        cache: 'no-store',
    })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        });
}

function applyCurrentImage(current) {
    if (current.hasImage) {
        if (current.filename !== currentImageFilename || displayImage.style.display !== 'block') {
            currentImageFilename = current.filename;
            displayNewImage(`${window.SharePhotoConfig.getServerEndpoint('/latest')}?ts=${Date.now()}`);
        }
    } else if (currentImageFilename || displayImage.style.display === 'block') {
        clearDisplayedImage();
    }
}

function loadInitialImage() {
    fetchCurrentImage()
        .then(applyCurrentImage)
        .catch(error => {
            console.log('No initial image available', error);
            clearDisplayedImage();
        });
}

// Initialize
connect();
loadInitialImage();
