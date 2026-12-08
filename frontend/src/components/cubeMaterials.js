import * as THREE from 'three';

// Cache generated textures so each canvas texture is only created once
const textureCache = {};

// ----------------------------------------------------
// 1. PROCEDURAL ARCHITECTURAL CANVAS GENERATORS (512x512)
// ----------------------------------------------------

function createBrickCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // Mortar background (recessed cement)
    cCtx.fillStyle = '#d6d1c7';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 3500; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(90, 85, 80, 0.25)' : 'rgba(255, 255, 255, 0.4)';
        cCtx.fillRect(x, y, 1.5, 1.5);
    }

    // Bump background (recessed mortar = dark)
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, size, size);

    // 12 courses high, 4 bricks wide per course (25cm x ~8.3cm real scale)
    const rows = 12;
    const rowHeight = size / rows;
    const mortarGap = 6;
    const brickH = rowHeight - mortarGap;
    const brickW = size / 4;

    const brickPalettes = [
        '#b4422e', '#c14e38', '#a83a26', '#ba4631',
        '#c7543e', '#9e3422', '#af3e2a', '#bd4b35'
    ];

    for (let r = 0; r < rows; r++) {
        const y = r * rowHeight + mortarGap / 2;
        const offset = (r % 2) * (brickW / 2);
        for (let x = -brickW; x < size + brickW; x += brickW) {
            const bx = x + offset + mortarGap / 2;
            const bw = brickW - mortarGap;

            const baseColor = brickPalettes[Math.floor(Math.random() * brickPalettes.length)];
            cCtx.fillStyle = baseColor;
            cCtx.fillRect(bx, y, bw, brickH);

            // Shading/bevel at edges for 3D depth
            const grad = cCtx.createLinearGradient(bx, y, bx, y + brickH);
            grad.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
            grad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
            cCtx.fillStyle = grad;
            cCtx.fillRect(bx, y, bw, brickH);

            // Fine clay firing speckles
            for (let s = 0; s < 45; s++) {
                const sx = bx + Math.random() * bw;
                const sy = y + Math.random() * brickH;
                cCtx.fillStyle = Math.random() > 0.4 ? 'rgba(50, 20, 10, 0.22)' : 'rgba(240, 180, 150, 0.32)';
                cCtx.fillRect(sx, sy, 2, 2);
            }

            // Bump map: raised brick with bevel
            bCtx.fillStyle = '#e8e8e8';
            bCtx.fillRect(bx, y, bw, brickH);

            const bGrad = bCtx.createLinearGradient(bx, y, bx, y + brickH);
            bGrad.addColorStop(0, '#ffffff');
            bGrad.addColorStop(0.2, '#eeeeee');
            bGrad.addColorStop(0.8, '#eeeeee');
            bGrad.addColorStop(1, '#c8c8c8');
            bCtx.fillStyle = bGrad;
            bCtx.fillRect(bx, y, bw, brickH);
        }
    }

    return { colorCanvas, bumpCanvas };
}

function createWoodCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // 4 vertical timber planks (25cm wide each at 1m scale)
    const planks = 4;
    const plankW = size / planks;

    const plankTones = [
        { base: '#b07242', fiber1: '#8a5327', fiber2: '#c98a58' },
        { base: '#bd804f', fiber1: '#945c30', fiber2: '#d49864' },
        { base: '#a86a3b', fiber1: '#824b22', fiber2: '#be7e4b' },
        { base: '#b87947', fiber1: '#8d562b', fiber2: '#cb8e5c' }
    ];

    for (let p = 0; p < planks; p++) {
        const px = p * plankW;
        const tone = plankTones[p % plankTones.length];

        cCtx.fillStyle = tone.base;
        cCtx.fillRect(px, 0, plankW, size);

        bCtx.fillStyle = '#d0d0d0';
        bCtx.fillRect(px, 0, plankW, size);

        // Natural wavy wood grain fibers
        const grainCount = 35;
        const centerX = px + plankW * (0.3 + 0.4 * Math.sin(p * 2.3));
        for (let g = 0; g < grainCount; g++) {
            const dark = g % 2 === 0;
            const alpha = 0.08 + Math.random() * 0.12;

            cCtx.strokeStyle = dark ? tone.fiber1 : tone.fiber2;
            cCtx.globalAlpha = alpha;
            cCtx.lineWidth = 1.8 + Math.random() * 2.5;

            bCtx.strokeStyle = dark ? '#a0a0a0' : '#f0f0f0';
            bCtx.globalAlpha = alpha * 0.8;
            bCtx.lineWidth = cCtx.lineWidth;

            cCtx.beginPath();
            bCtx.beginPath();
            for (let y = 0; y <= size; y += 8) {
                const wave = Math.sin(y * 0.03 + p) * 12 + Math.cos(y * 0.012) * 6;
                const x = centerX + wave + (Math.random() - 0.5) * 2;
                if (y === 0) {
                    cCtx.moveTo(x, y);
                    bCtx.moveTo(x, y);
                } else {
                    cCtx.lineTo(x, y);
                    bCtx.lineTo(x, y);
                }
            }
            cCtx.stroke();
            bCtx.stroke();
        }
        cCtx.globalAlpha = 1.0;
        bCtx.globalAlpha = 1.0;

        // Wood micro-pores
        for (let i = 0; i < 450; i++) {
            const x = px + Math.random() * plankW;
            const y = Math.random() * size;
            cCtx.fillStyle = 'rgba(60, 30, 10, 0.2)';
            cCtx.fillRect(x, y, 1, 3.5);
        }

        // Plank joint groove (shadow on right side of plank)
        cCtx.fillStyle = 'rgba(40, 20, 10, 0.65)';
        cCtx.fillRect(px + plankW - 3, 0, 3, size);

        bCtx.fillStyle = '#383838';
        bCtx.fillRect(px + plankW - 3, 0, 3, size);
    }

    return { colorCanvas, bumpCanvas };
}

function createStoneCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // 2 blocks wide x 3 blocks high (50cm x 33cm per block at 1m scale)
    const cols = 2;
    const rows = 3;
    const blockW = size / cols;
    const blockH = size / rows;
    const jointGap = 4;

    cCtx.fillStyle = '#5c6064';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#282828';
    bCtx.fillRect(0, 0, size, size);

    const stoneShades = ['#9ea4aa', '#91979d', '#868c92', '#a6acb2', '#949a9f', '#8d9399'];

    for (let r = 0; r < rows; r++) {
        const y = r * blockH + jointGap / 2;
        const bh = blockH - jointGap;
        const offset = (r % 2) * (blockW / 2);

        for (let c = -1; c <= cols; c++) {
            const bx = c * blockW + offset + jointGap / 2;
            const bw = blockW - jointGap;

            const shade = stoneShades[(r * 2 + c + 10) % stoneShades.length];
            cCtx.fillStyle = shade;
            cCtx.fillRect(bx, y, bw, bh);

            bCtx.fillStyle = '#d8d8d8';
            bCtx.fillRect(bx, y, bw, bh);

            // Subtle stone marbling / clefts
            for (let v = 0; v < 8; v++) {
                const vy = y + Math.random() * bh;
                cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(50, 55, 60, 0.12)';
                cCtx.fillRect(bx, vy, bw, 3 + Math.random() * 5);
            }

            // Mineral crystals (quartz & mica)
            for (let i = 0; i < 600; i++) {
                const fx = bx + Math.random() * bw;
                const fy = y + Math.random() * bh;
                const quartz = Math.random() > 0.4;
                cCtx.fillStyle = quartz ? 'rgba(240, 245, 250, 0.45)' : 'rgba(40, 45, 50, 0.35)';
                cCtx.fillRect(fx, fy, 1.8, 1.8);

                bCtx.fillStyle = quartz ? '#ffffff' : '#909090';
                bCtx.fillRect(fx, fy, 1.8, 1.8);
            }

            // Block edge bevel shading
            const edgeGrad = cCtx.createLinearGradient(bx, y, bx, y + bh);
            edgeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
            edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
            cCtx.fillStyle = edgeGrad;
            cCtx.fillRect(bx, y, bw, bh);
        }
    }

    return { colorCanvas, bumpCanvas };
}

function createEarthCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // 8 natural Rammed Earth compaction layers (estratos de compactación)
    const layers = 8;
    const layerH = size / layers;

    const layerTones = [
        '#784c31', '#8d5e3e', '#663e25', '#986a49',
        '#7d5236', '#5c351e', '#8a5c3d', '#72462c'
    ];

    for (let l = 0; l < layers; l++) {
        const yStart = l * layerH;
        const color = layerTones[l % layerTones.length];

        cCtx.fillStyle = color;
        bCtx.fillStyle = l % 2 === 0 ? '#cccccc' : '#e0e0e0';

        cCtx.beginPath();
        bCtx.beginPath();
        cCtx.moveTo(0, yStart);
        bCtx.moveTo(0, yStart);

        for (let x = 0; x <= size; x += 16) {
            const wave = Math.sin(x * 0.02 + l * 1.5) * 8 + Math.cos(x * 0.04) * 4;
            cCtx.lineTo(x, yStart + wave);
            bCtx.lineTo(x, yStart + wave);
        }
        cCtx.lineTo(size, yStart + layerH + 10);
        bCtx.lineTo(size, yStart + layerH + 10);
        cCtx.lineTo(0, yStart + layerH + 10);
        bCtx.lineTo(0, yStart + layerH + 10);
        cCtx.closePath();
        bCtx.closePath();
        cCtx.fill();
        bCtx.fill();

        // Horizontal compaction micro-streaks
        for (let s = 0; s < 14; s++) {
            const sy = yStart + Math.random() * layerH;
            const dark = Math.random() > 0.5;
            cCtx.fillStyle = dark ? 'rgba(50, 30, 15, 0.16)' : 'rgba(230, 200, 170, 0.12)';
            cCtx.fillRect(0, sy, size, 2 + Math.random() * 4);
        }
    }

    // Granular soil flecks and mineral pebbles
    for (let i = 0; i < 4000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = Math.random() * 2.2 + 0.5;
        const dark = Math.random() > 0.4;
        cCtx.fillStyle = dark ? 'rgba(40, 25, 12, 0.4)' : 'rgba(235, 215, 190, 0.45)';
        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = dark ? '#707070' : '#ffffff';
        bCtx.beginPath();
        bCtx.arc(x, y, r, 0, Math.PI * 2);
        bCtx.fill();
    }

    return { colorCanvas, bumpCanvas };
}

function createSteelCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // Polished industrial steel base
    cCtx.fillStyle = '#b6c0cb';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#d0d0d0';
    bCtx.fillRect(0, 0, size, size);

    // Directional brushed hairline strokes
    for (let y = 0; y < size; y++) {
        const rand = (Math.random() - 0.5) * 0.16;
        const streak = Math.sin(y * 1.8) * 0.05 + rand;

        cCtx.fillStyle = streak > 0
            ? `rgba(255, 255, 255, ${streak * 1.8})`
            : `rgba(60, 75, 90, ${-streak * 1.5})`;
        cCtx.fillRect(0, y, size, 1);

        bCtx.fillStyle = streak > 0
            ? `rgba(255, 255, 255, ${streak * 1.2})`
            : `rgba(0, 0, 0, ${-streak * 1.2})`;
        bCtx.fillRect(0, y, size, 1);
    }

    // Modular cladding panel perimeter reveal seam (1m panel)
    cCtx.strokeStyle = 'rgba(50, 60, 70, 0.5)';
    cCtx.lineWidth = 3;
    cCtx.strokeRect(1, 1, size - 2, size - 2);

    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 3;
    bCtx.strokeRect(1, 1, size - 2, size - 2);

    // Corner rivet fasteners
    const rivetOffsets = [24, size - 24];
    for (let rx of rivetOffsets) {
        for (let ry of rivetOffsets) {
            cCtx.fillStyle = 'rgba(70, 80, 95, 0.7)';
            cCtx.beginPath();
            cCtx.arc(rx, ry, 5, 0, Math.PI * 2);
            cCtx.fill();

            cCtx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            cCtx.beginPath();
            cCtx.arc(rx - 1, ry - 1, 2, 0, Math.PI * 2);
            cCtx.fill();

            bCtx.fillStyle = '#404040';
            bCtx.beginPath();
            bCtx.arc(rx, ry, 5, 0, Math.PI * 2);
            bCtx.fill();
        }
    }

    return { colorCanvas, bumpCanvas };
}

function createGrassCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // Lighter fresh meadow green base
    cCtx.fillStyle = '#5a8f49';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Soft organic lawn tonal patches
    for (let i = 0; i < 40; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 35 + Math.random() * 65;
        const grad = cCtx.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, Math.random() > 0.5 ? 'rgba(116, 168, 88, 0.28)' : 'rgba(72, 118, 58, 0.25)');
        grad.addColorStop(1, 'rgba(90, 143, 73, 0)');
        cCtx.fillStyle = grad;
        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 2);
        cCtx.fill();
    }

    // Subtle fine grass blade strokes
    for (let i = 0; i < 4500; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const len = 3 + Math.random() * 5;
        const angle = (Math.random() - 0.5) * 0.6;
        const light = Math.random() > 0.45;

        cCtx.strokeStyle = light ? 'rgba(162, 212, 128, 0.30)' : 'rgba(58, 96, 46, 0.26)';
        cCtx.lineWidth = 1.1;
        cCtx.beginPath();
        cCtx.moveTo(x, y);
        cCtx.lineTo(x + Math.sin(angle) * len, y - Math.cos(angle) * len);
        cCtx.stroke();

        bCtx.strokeStyle = light ? 'rgba(220, 220, 220, 0.35)' : 'rgba(60, 60, 60, 0.35)';
        bCtx.lineWidth = 1.1;
        bCtx.beginPath();
        bCtx.moveTo(x, y);
        bCtx.lineTo(x + Math.sin(angle) * len, y - Math.cos(angle) * len);
        bCtx.stroke();
    }

    return { colorCanvas, bumpCanvas };
}

function createConcreteCanvases() {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // Plain poured concrete base
    cCtx.fillStyle = '#b4b6b8';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle cement mottling patches
    for (let i = 0; i < 180; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const rad = 18 + Math.random() * 45;
        const grad = cCtx.createRadialGradient(x, y, 2, x, y, rad);
        const shade = Math.random() > 0.5 ? 'rgba(220, 222, 225, 0.08)' : 'rgba(120, 124, 128, 0.08)';
        grad.addColorStop(0, shade);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cCtx.fillStyle = grad;
        cCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Fine sand/aggregate speckle & micro-pores
    for (let i = 0; i < 8000; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const light = Math.random() > 0.5;
        cCtx.fillStyle = light ? 'rgba(235, 237, 240, 0.16)' : 'rgba(85, 88, 92, 0.16)';
        cCtx.fillRect(x, y, 1.5, 1.5);
        bCtx.fillStyle = light ? 'rgba(180, 180, 180, 0.25)' : 'rgba(90, 90, 90, 0.25)';
        bCtx.fillRect(x, y, 1.5, 1.5);
    }

    return { colorCanvas, bumpCanvas };
}

// ----------------------------------------------------
// 2. TEXTURE RETRIEVAL & CACHING
// ----------------------------------------------------

export function getTexturePair(type) {
    if (typeof document === 'undefined') return { map: null, bumpMap: null };
    const key = (type || 'stone').toLowerCase();
    if (textureCache[key]) return textureCache[key];

    let canvases = null;
    if (key === 'stone') canvases = createStoneCanvases();
    else if (key === 'brick') canvases = createBrickCanvases();
    else if (key === 'wood') canvases = createWoodCanvases();
    else if (key === 'earth') canvases = createEarthCanvases();
    else if (key === 'steel') canvases = createSteelCanvases();
    else if (key === 'grass') canvases = createGrassCanvases();
    else if (key === 'concrete') canvases = createConcreteCanvases();

    if (!canvases) return { map: null, bumpMap: null };

    const map = new THREE.CanvasTexture(canvases.colorCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(canvases.bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;

    const pair = { map, bumpMap };
    textureCache[key] = pair;
    return pair;
}

// ----------------------------------------------------
// 3. MATERIAL PROFILES & PRESETS
// ----------------------------------------------------

export const MATERIAL_PROFILES = {
    concrete: {
        id: 'concrete',
        textureId: 'concrete',
        label: 'CONCRETE',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.88,
        metalness: 0.05,
        bumpScale: 0.04
    },
    confined_masonry: {
        id: 'confined_masonry',
        textureId: 'concrete',
        label: 'CONFINED MASONRY',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.88,
        metalness: 0.05,
        bumpScale: 0.04
    },
    drywall: {
        id: 'drywall',
        textureId: null,
        solidColor: 0xffffff,
        label: 'DRYWALL',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.85,
        metalness: 0.0,
        bumpScale: 0.0
    },
    light_steel: {
        id: 'light_steel',
        textureId: 'steel',
        label: 'LIGHTSTEEL',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.28,
        metalness: 0.85,
        bumpScale: 0.015
    },
    industrial_steel: {
        id: 'industrial_steel',
        textureId: 'steel',
        label: 'INDUSTRIAL STEEL',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.18,
        metalness: 0.94,
        bumpScale: 0.015
    },
    traditional_brick: {
        id: 'traditional_brick',
        textureId: 'brick',
        label: 'TRADITIONAL BRICK',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.84,
        metalness: 0.0,
        bumpScale: 0.07
    },
    rammed_earth: {
        id: 'rammed_earth',
        textureId: 'earth',
        label: 'RAMMED EARTH',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.96,
        metalness: 0.0,
        bumpScale: 0.06
    },
    stone: {
        id: 'stone',
        label: 'STONE',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.88,
        metalness: 0.05,
        bumpScale: 0.04
    },
    brick: {
        id: 'brick',
        label: 'BRICK',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.82,
        metalness: 0.0,
        bumpScale: 0.07
    },
    wood: {
        id: 'wood',
        label: 'WOOD',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.52,
        metalness: 0.0,
        bumpScale: 0.035
    },
    earth: {
        id: 'earth',
        label: 'EARTH',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.96,
        metalness: 0.0,
        bumpScale: 0.06
    },
    steel: {
        id: 'steel',
        label: 'STEEL',
        unitSize: { x: 1.0, y: 1.0 },
        roughness: 0.20,
        metalness: 0.92,
        bumpScale: 0.015
    },
    grass: {
        id: 'grass',
        label: 'GRASS',
        unitSize: { x: 2.0, y: 2.0 },
        roughness: 0.92,
        metalness: 0.0,
        bumpScale: 0.025
    }
};

export function getMaterialProfile(type) {
    const key = (type || 'stone').toLowerCase();
    return MATERIAL_PROFILES[key] || MATERIAL_PROFILES.stone;
}

export function createFaceMaterial(type = 'stone') {
    const profile = getMaterialProfile(type);
    const isSolid = profile.solidColor !== undefined;
    const { map, bumpMap } = isSolid
        ? { map: null, bumpMap: null }
        : getTexturePair(profile.textureId || profile.id);

    return new THREE.MeshStandardMaterial({
        color: isSolid ? profile.solidColor : 0xffffff,
        roughness: profile.roughness,
        metalness: profile.metalness,
        map: map || null,
        bumpMap: bumpMap || null,
        bumpScale: profile.bumpScale
    });
}

export function applyMaterialProfile(material, type = 'stone') {
    if (!material) return;
    const profile = getMaterialProfile(type);
    const isSolid = profile.solidColor !== undefined;
    const { map, bumpMap } = isSolid
        ? { map: null, bumpMap: null }
        : getTexturePair(profile.textureId || profile.id);

    material.color.set(isSolid ? profile.solidColor : 0xffffff);
    material.roughness = profile.roughness;
    material.metalness = profile.metalness;
    material.map = map || null;
    material.bumpMap = bumpMap || null;
    material.bumpScale = profile.bumpScale;
    material.needsUpdate = true;
}

// ----------------------------------------------------
// 4. WORLD-SPACE UV SCALING (ELEMENT SIZE INVARIANT TO VOLUME)
// ----------------------------------------------------
// Ensures that 1 texture repetition corresponds to EXACTLY unitSize in meters,
// so bricks, planks, stones, rammed earth, and steel NEVER stretch when the cube is resized.
export function updateGeometryWorldUVs(geometry, scale, unitSize = { x: 1.0, y: 1.0 }) {
    if (!geometry || !geometry.attributes.position || !geometry.attributes.uv) return;

    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;

    const sx = scale ? scale.x : 1;
    const sy = scale ? scale.y : 1;
    const sz = scale ? scale.z : 1;

    const uScale = unitSize.x || 1.0;
    const vScale = unitSize.y || 1.0;

    // Face 0: +X (Right face) -> plane in Z and Y
    for (let i = 0; i < 4; i++) {
        const wz = pos.getZ(i) * sz;
        const wy = pos.getY(i) * sy;
        uv.setXY(i, -wz / uScale, wy / vScale);
    }

    // Face 1: -X (Left face) -> plane in Z and Y
    for (let i = 4; i < 8; i++) {
        const wz = pos.getZ(i) * sz;
        const wy = pos.getY(i) * sy;
        uv.setXY(i, wz / uScale, wy / vScale);
    }

    // Face 2: +Y (Top face) -> plane in X and Z
    for (let i = 8; i < 12; i++) {
        const wx = pos.getX(i) * sx;
        const wz = pos.getZ(i) * sz;
        uv.setXY(i, wx / uScale, -wz / vScale);
    }

    // Face 3: -Y (Bottom face) -> plane in X and Z
    for (let i = 12; i < 16; i++) {
        const wx = pos.getX(i) * sx;
        const wz = pos.getZ(i) * sz;
        uv.setXY(i, wx / uScale, wz / vScale);
    }

    // Face 4: +Z (Front face) -> plane in X and Y
    for (let i = 16; i < 20; i++) {
        const wx = pos.getX(i) * sx;
        const wy = pos.getY(i) * sy;
        uv.setXY(i, wx / uScale, wy / vScale);
    }

    // Face 5: -Z (Back face) -> plane in X and Y
    for (let i = 20; i < 24; i++) {
        const wx = pos.getX(i) * sx;
        const wy = pos.getY(i) * sy;
        uv.setXY(i, -wx / uScale, wy / vScale);
    }

    uv.needsUpdate = true;
}
