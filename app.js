// State
let img = null;
let imgX = 0;
let imgY = 0;
let imgScale = 1;
let isDragging = false;
let startX = 0;
let startY = 0;
let currentGridSize = 16;
let canvasSize = 1000;
let isMosaicApplied = false;

// DOM Elements
const uploadOverlay = document.getElementById('upload-overlay');
const fileInput = document.getElementById('file-input');
const canvas = document.getElementById('main-canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const zoomSlider = document.getElementById('zoom-slider');
const resolutionSelect = document.getElementById('resolution-select');
const presetBtns = document.querySelectorAll('.preset-btn');
const customGridInput = document.getElementById('custom-grid-input');
const applyBtn = document.getElementById('apply-btn');
const resetBtn = document.getElementById('reset-btn');
const downloadBtn = document.getElementById('download-btn');
const canvasWrapper = document.getElementById('canvas-wrapper');

// Initialization
function initCanvas() {
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    draw();
}

// Draw logic
function draw() {
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Draw background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!img) return;

    ctx.save();
    
    // Center the image, offset by drag amount, then scale
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    
    ctx.translate(centerX + imgX, centerY + imgY);
    ctx.scale(imgScale, imgScale);
    
    // Draw image centered at 0,0
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    
    ctx.restore();
}

// Upload Handling
uploadOverlay.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (event) => {
            img = new Image();
            img.onload = () => {
                // Reset state
                imgX = 0;
                imgY = 0;
                
                // Calculate initial scale to cover the canvas
                const scaleX = canvasSize / img.width;
                const scaleY = canvasSize / img.height;
                imgScale = Math.max(scaleX, scaleY);
                
                // Update slider min/max based on initial scale
                zoomSlider.min = imgScale * 0.1;
                zoomSlider.max = imgScale * 5;
                zoomSlider.value = imgScale;

                isMosaicApplied = false;
                uploadOverlay.classList.add('hidden');
                resetBtn.disabled = false;
                applyBtn.disabled = false;
                downloadBtn.disabled = true;
                
                draw();
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }
});

// Drag and Panning using Pointer Events
canvasWrapper.addEventListener('pointerdown', (e) => {
    if (!img) return;
    if (isMosaicApplied) {
        isMosaicApplied = false;
        downloadBtn.disabled = true;
        draw();
    }
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    canvasWrapper.setPointerCapture(e.pointerId);
});

canvasWrapper.addEventListener('pointermove', (e) => {
    if (!isDragging || !img) return;
    
    // Calculate delta in client coordinates
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    // Map visual drag delta to canvas resolution delta
    const ratioX = canvas.width / canvas.clientWidth;
    const ratioY = canvas.height / canvas.clientHeight;

    imgX += dx * ratioX;
    imgY += dy * ratioY;
    
    startX = e.clientX;
    startY = e.clientY;
    
    draw();
});

canvasWrapper.addEventListener('pointerup', (e) => {
    isDragging = false;
    canvasWrapper.releasePointerCapture(e.pointerId);
});

canvasWrapper.addEventListener('pointerleave', () => {
    isDragging = false;
});

// Zoom Handling
zoomSlider.addEventListener('input', (e) => {
    if (!img) return;
    if (isMosaicApplied) {
        isMosaicApplied = false;
        downloadBtn.disabled = true;
    }
    imgScale = parseFloat(e.target.value);
    draw();
});

// Settings Handlers
resolutionSelect.addEventListener('change', (e) => {
    canvasSize = parseInt(e.target.value);
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    
    if (img) {
        // Recalculate minimum scale to ensure image covers canvas if desired
        const scaleX = canvasSize / img.width;
        const scaleY = canvasSize / img.height;
        const minScale = Math.max(scaleX, scaleY);
        if (imgScale < minScale) {
            imgScale = minScale;
            zoomSlider.value = imgScale;
        }
        if (isMosaicApplied) {
            isMosaicApplied = false;
            downloadBtn.disabled = true;
        }
        draw();
    }
});

presetBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        presetBtns.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        currentGridSize = parseInt(e.target.dataset.grid);
        customGridInput.value = '';
    });
});

customGridInput.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    if (val > 0) {
        presetBtns.forEach(b => b.classList.remove('active'));
        currentGridSize = val;
    }
});

// Mosaic Algorithm Application
applyBtn.addEventListener('click', () => {
    if (!img) return;
    
    // Ensure the current image state is accurately drawn
    draw();
    
    const w = canvas.width;
    const h = canvas.height;
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    
    const gridRows = currentGridSize;
    const gridCols = currentGridSize;
    
    const blockWidth = w / gridCols;
    const blockHeight = h / gridRows;
    
    // Clear canvas before drawing the mosaic
    ctx.clearRect(0, 0, w, h);
    
    for (let row = 0; row < gridRows; row++) {
        for (let col = 0; col < gridCols; col++) {
            const startX = Math.floor(col * blockWidth);
            const startY = Math.floor(row * blockHeight);
            const endX = Math.floor((col + 1) * blockWidth);
            const endY = Math.floor((row + 1) * blockHeight);
            
            let r = 0, g = 0, b = 0, count = 0;
            
            // Sum pixels for this block
            for (let y = startY; y < endY; y++) {
                for (let x = startX; x < endX; x++) {
                    if (x < w && y < h) {
                        const index = (y * w + x) * 4;
                        // Avoid transparent pixels or treat them differently (here treating as white background if drawn)
                        r += data[index];
                        g += data[index + 1];
                        b += data[index + 2];
                        count++;
                    }
                }
            }
            
            if (count > 0) {
                r = Math.round(r / count);
                g = Math.round(g / count);
                b = Math.round(b / count);
                
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                // Draw slightly larger to avoid anti-aliasing gaps between blocks
                ctx.fillRect(startX, startY, Math.ceil(blockWidth) + 1, Math.ceil(blockHeight) + 1);
            }
        }
    }
    
    isMosaicApplied = true;
    downloadBtn.disabled = false;
});

// Reset Image to Original State
resetBtn.addEventListener('click', () => {
    if (!img) return;
    isMosaicApplied = false;
    
    const scaleX = canvasSize / img.width;
    const scaleY = canvasSize / img.height;
    imgScale = Math.max(scaleX, scaleY);
    zoomSlider.value = imgScale;
    
    imgX = 0;
    imgY = 0;
    
    downloadBtn.disabled = true;
    applyBtn.disabled = false;
    
    draw();
});

// Download Action
downloadBtn.addEventListener('click', () => {
    if (!isMosaicApplied) return;
    
    const dataURL = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = `mosaic-${currentGridSize}x${currentGridSize}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

// Start
initCanvas();
