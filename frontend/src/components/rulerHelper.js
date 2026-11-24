import * as THREE from 'three';

// Create a billboard text sprite with crisp monospace font
export function createTextSprite(text, { color = '#ffff00', bg = null, fontSize = 40, scale = 0.45 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    }

    ctx.font = `bold ${fontSize}px monospace`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale * (canvas.width / canvas.height), scale, 1);
    sprite.renderOrder = 9999;
    return sprite;
}

// Build the full retro 80s yellow ruler system
export function createRulerSystem(scene) {
    const group = new THREE.Group();
    group.name = 'RULER_SYSTEM';

    const yellowColor = 0xffff00;
    const maxRulerHeight = 16;
    const maxZRange = 16;

    // Line material matching the yellow center line
    const rulerLineMat = new THREE.LineBasicMaterial({
        color: yellowColor,
        linewidth: 2,
        depthTest: false
    });

    // ----------------------------------------------------
    // 1. Z-AXIS GROUND RULER (Along the yellow center line)
    // ----------------------------------------------------
    const zGroundGroup = new THREE.Group();
    zGroundGroup.name = 'Z_GROUND_RULER';

    const zTickPositions = [];
    for (let z = -maxZRange; z <= maxZRange; z++) {
        if (z === 0) continue;
        const isMajor = z % 5 === 0;
        const tickLen = isMajor ? 0.4 : 0.2;

        // Tick mark perpendicular to Z (along X axis)
        zTickPositions.push(-tickLen, 0.02, z);
        zTickPositions.push(tickLen, 0.02, z);

        // Labels at 1m intervals (or major intervals)
        if (Math.abs(z) <= 12) {
            const zLabel = createTextSprite(`${z}m`, {
                color: '#ffff00',
                fontSize: 34,
                scale: 0.35
            });
            zLabel.position.set(0.65, 0.05, z);
            zGroundGroup.add(zLabel);
        }
    }

    const zTickGeom = new THREE.BufferGeometry();
    zTickGeom.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(zTickPositions, 3)
    );
    const zTickLines = new THREE.LineSegments(zTickGeom, rulerLineMat);
    zTickLines.renderOrder = 9990;
    zGroundGroup.add(zTickLines);

    // Axis label at end of Z line
    const zAxisTag = createTextSprite('Z (m)', {
        color: '#ffff00',
        bg: '#000000',
        fontSize: 36,
        scale: 0.5
    });
    zAxisTag.position.set(0, 0.15, maxZRange + 1);
    zGroundGroup.add(zAxisTag);

    group.add(zGroundGroup);

    // ----------------------------------------------------
    // 2. VERTICAL HEIGHT RULER (Elevation in Z / Y-axis)
    // ----------------------------------------------------
    const heightGroup = new THREE.Group();
    heightGroup.name = 'HEIGHT_RULER';

    // Static staff lines: main vertical bar + tick marks
    const staffPositions = [];
    // Main vertical pole
    staffPositions.push(0, 0, 0);
    staffPositions.push(0, maxRulerHeight, 0);

    // Ticks every 0.5m and 1.0m — no numeric labels, tag is enough
    for (let y = 0; y <= maxRulerHeight; y += 0.5) {
        const isWhole = Number.isInteger(y);
        const tickLen = isWhole ? 0.35 : 0.18;

        // Tick pointing towards the cube
        staffPositions.push(0, y, 0);
        staffPositions.push(tickLen, y, 0);
    }

    const staffGeom = new THREE.BufferGeometry();
    staffGeom.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(staffPositions, 3)
    );
    const staffLines = new THREE.LineSegments(staffGeom, rulerLineMat);
    staffLines.renderOrder = 9990;
    heightGroup.add(staffLines);

    // "HEIGHT (Z)" header tag at top of ruler
    const heightTitleTag = createTextSprite('HEIGHT (m)', {
        color: '#ffff00',
        bg: '#000000',
        fontSize: 34,
        scale: 0.5
    });
    heightTitleTag.position.set(0, maxRulerHeight + 0.6, 0);
    heightGroup.add(heightTitleTag);

    // ----------------------------------------------------
    // 3. DYNAMIC CUBE HEIGHT INDICATOR (live tick + label only — no reference lines)
    // ----------------------------------------------------
    const dynamicIndicatorGeom = new THREE.BufferGeometry();
    const dynamicIndicatorPositions = new Float32Array(2 * 3); // 1 line: height tick on ruler
    dynamicIndicatorGeom.setAttribute(
        'position',
        new THREE.BufferAttribute(dynamicIndicatorPositions, 3)
    );
    const dynamicIndicatorLines = new THREE.LineSegments(
        dynamicIndicatorGeom,
        new THREE.LineBasicMaterial({
            color: 0x4ade80, // Terminal green accent for active measure
            linewidth: 2,
            depthTest: false
        })
    );
    dynamicIndicatorLines.renderOrder = 9995;
    heightGroup.add(dynamicIndicatorLines);

    // Live measurement readout sprite
    const liveReadoutCanvas = document.createElement('canvas');
    liveReadoutCanvas.width = 192;
    liveReadoutCanvas.height = 64;
    const liveReadoutCtx = liveReadoutCanvas.getContext('2d');
    const liveReadoutTexture = new THREE.CanvasTexture(liveReadoutCanvas);
    liveReadoutTexture.minFilter = THREE.LinearFilter;
    const liveReadoutSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: liveReadoutTexture,
            transparent: true,
            depthTest: false
        })
    );
    liveReadoutSprite.scale.set(0.55 * (192 / 64), 0.55, 1);
    liveReadoutSprite.renderOrder = 9999;
    heightGroup.add(liveReadoutSprite);

    group.add(heightGroup);

    // Prevent any ruler elements from intercepting raycasts
    group.raycast = () => {};
    group.traverse((child) => {
        child.raycast = () => {};
    });

    scene.add(group);

    // ----------------------------------------------------
    // UPDATE FUNCTION: Call whenever cube geometry stretches
    // ----------------------------------------------------
    function update(cubeMesh) {
        if (!cubeMesh || !cubeMesh.geometry) return;

        cubeMesh.geometry.computeBoundingBox();
        const box = cubeMesh.geometry.boundingBox;
        const h = (box.max.y - box.min.y) * cubeMesh.scale.y;

        // Compute ACTUAL world-space edges from mesh position + scaled bounding box.
        // Face-stretching moves geometry vertices asymmetrically so we cannot assume
        // the cube stays centered; we must derive the edges explicitly.
        const worldLeftEdge  = cubeMesh.position.x + box.min.x * cubeMesh.scale.x;
        const worldFrontEdge = cubeMesh.position.z + box.max.z * cubeMesh.scale.z;

        const MIN_CLEARANCE = 5;

        // Ruler always at least MIN_CLEARANCE outside the actual left & front faces
        const rulerX = worldLeftEdge  - MIN_CLEARANCE;
        const rulerZ = worldFrontEdge + MIN_CLEARANCE;

        heightGroup.position.set(rulerX, 0, rulerZ);

        // Update live readout text on canvas
        liveReadoutCtx.clearRect(0, 0, 192, 64);
        liveReadoutCtx.fillStyle = '#000000';
        liveReadoutCtx.fillRect(0, 0, 192, 64);
        liveReadoutCtx.strokeStyle = '#ffff00';
        liveReadoutCtx.lineWidth = 2;
        liveReadoutCtx.strokeRect(1, 1, 190, 62);
        liveReadoutCtx.font = 'bold 36px monospace';
        liveReadoutCtx.fillStyle = '#4ade80'; // 80s terminal green
        liveReadoutCtx.textAlign = 'center';
        liveReadoutCtx.textBaseline = 'middle';
        liveReadoutCtx.fillText(`${h.toFixed(2)}m`, 96, 32);
        liveReadoutTexture.needsUpdate = true;

        // Position readout sprite alongside the ruler at current height
        liveReadoutSprite.position.set(-0.7, h, 0);

        // Update dynamic height tick on ruler at current height
        const pos = dynamicIndicatorPositions;
        pos[0] = -0.15;
        pos[1] = h;
        pos[2] = 0;
        pos[3] = 0.35;
        pos[4] = h;
        pos[5] = 0;

        dynamicIndicatorGeom.attributes.position.needsUpdate = true;
    }

    function dispose() {
        if (group.parent) {
            group.parent.remove(group);
        }
        rulerLineMat.dispose();
        zTickGeom.dispose();
        staffGeom.dispose();
        dynamicIndicatorGeom.dispose();
        liveReadoutTexture.dispose();
        group.traverse((child) => {
            if (child.material) {
                if (child.material.map) child.material.map.dispose();
                child.material.dispose();
            }
            if (child.geometry) child.geometry.dispose();
        });
    }

    return {
        group,
        update,
        dispose
    };
}
