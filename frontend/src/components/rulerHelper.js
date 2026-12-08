import * as THREE from 'three';

const ZOOM_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
const MIN_LABEL_SPACING_PX = 58; // Minimum screen pixels between adjacent axis labels

// Build a screen-constant billboard sprite using a provided CanvasTexture
function makeSpriteFromTexture(texture, width, height, scale) {
    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: true, // Occluded when behind solid volumes
        sizeAttenuation: false // Constant screen size regardless of camera zoom
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale * (width / height), scale, 1);
    return sprite;
}

// Standalone helper kept for external compatibility
export function createTextSprite(text, { color = '#ffff00', bg = null, fontSize = 42, scale = 0.024 } = {}) {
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
    return makeSpriteFromTexture(texture, canvas.width, canvas.height, scale);
}

// Build the full retro 80s yellow ruler system
export function createRulerSystem(scene) {
    const group = new THREE.Group();
    group.name = 'RULER_SYSTEM';

    const yellowColor = 0xffff00;
    const maxRulerHeight = 16;

    // Cache CanvasTextures for axis labels so zoom LOD transitions are instant
    const labelTextureCache = new Map();
    function getCachedLabelTexture(text, { color = '#ffff00', bg = null, fontSize = 40 } = {}) {
        const key = `${text}|${color}|${bg || ''}|${fontSize}`;
        if (labelTextureCache.has(key)) return labelTextureCache.get(key);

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
        labelTextureCache.set(key, texture);
        return texture;
    }

    // Line material matching the yellow center line (depthTest: true so lines stay behind volumes)
    const rulerLineMat = new THREE.LineBasicMaterial({
        color: yellowColor,
        linewidth: 2,
        depthTest: true
    });

    // ----------------------------------------------------
    // 1. DYNAMIC X & Z GROUND RULERS (Adaptive Extent & Zoom LOD)
    // ----------------------------------------------------
    const zGroundGroup = new THREE.Group();
    zGroundGroup.name = 'Z_GROUND_RULER';
    const xGroundGroup = new THREE.Group();
    xGroundGroup.name = 'X_GROUND_RULER';
    group.add(zGroundGroup);
    group.add(xGroundGroup);

    let currentRange = 16;
    let targetVolumeRange = 16;
    let currentStep = 1;
    let zTickGeom = null;
    let xTickGeom = null;

    function clearAxisGroup(axisGroup) {
        while (axisGroup.children.length > 0) {
            const child = axisGroup.children[0];
            axisGroup.remove(child);
            if (child.isSprite && child.material) {
                child.material.dispose(); // Keep cached CanvasTexture intact
            }
        }
    }

    function rebuildAxisRulers(range, step) {
        clearAxisGroup(zGroundGroup);
        clearAxisGroup(xGroundGroup);
        if (zTickGeom) { zTickGeom.dispose(); zTickGeom = null; }
        if (xTickGeom) { xTickGeom.dispose(); xTickGeom = null; }

        const snappedRange = Math.max(step, Math.ceil(range / step) * step);
        const zTickPositions = [];
        const xTickPositions = [];

        // Extend yellow center axis lines across the full ruler range
        zTickPositions.push(0, 0.02, -snappedRange, 0, 0.02, snappedRange);
        xTickPositions.push(-snappedRange, 0.02, 0, snappedRange, 0.02, 0);

        for (let val = -snappedRange; val <= snappedRange; val += step) {
            if (val === 0) continue;

            const isMajor = val % (step * 5) === 0 || val % (step * 2) === 0;
            const tickLen = isMajor ? 0.65 : 0.25;

            // Z tick mark perpendicular to Z (along X)
            zTickPositions.push(-tickLen, 0.02, val, tickLen, 0.02, val);
            const zTex = getCachedLabelTexture(`${val}m`, { color: '#ffff00', fontSize: 40 });
            const zLabel = makeSpriteFromTexture(zTex, 160, 64, 0.024);
            zLabel.position.set(0.65, 0.05, val);
            zLabel.raycast = () => { };
            zGroundGroup.add(zLabel);

            // X tick mark perpendicular to X (along Z)
            xTickPositions.push(val, 0.02, -tickLen, val, 0.02, tickLen);
            const xTex = getCachedLabelTexture(`${val}m`, { color: '#ffff00', fontSize: 40 });
            const xLabel = makeSpriteFromTexture(xTex, 160, 64, 0.024);
            xLabel.position.set(val, 0.05, 0.65);
            xLabel.raycast = () => { };
            xGroundGroup.add(xLabel);
        }

        zTickGeom = new THREE.BufferGeometry();
        zTickGeom.setAttribute('position', new THREE.Float32BufferAttribute(zTickPositions, 3));
        const zTickLines = new THREE.LineSegments(zTickGeom, rulerLineMat);
        zTickLines.renderOrder = 9990;
        zTickLines.raycast = () => { };
        zGroundGroup.add(zTickLines);

        xTickGeom = new THREE.BufferGeometry();
        xTickGeom.setAttribute('position', new THREE.Float32BufferAttribute(xTickPositions, 3));
        const xTickLines = new THREE.LineSegments(xTickGeom, rulerLineMat);
        xTickLines.renderOrder = 9990;
        xTickLines.raycast = () => { };
        xGroundGroup.add(xTickLines);

        // Axis tags at positive ends (AEC convention: horizontal Y, vertical Z)
        const zTagTex = getCachedLabelTexture('Y (m)', { color: '#ffff00', bg: '#000000', fontSize: 38 });
        const zAxisTag = makeSpriteFromTexture(zTagTex, 160, 64, 0.032);
        zAxisTag.position.set(0, 0.15, snappedRange + Math.max(1, step * 0.5));
        zAxisTag.raycast = () => { };
        zGroundGroup.add(zAxisTag);

        const xTagTex = getCachedLabelTexture('X (m)', { color: '#ffff00', bg: '#000000', fontSize: 38 });
        const xAxisTag = makeSpriteFromTexture(xTagTex, 160, 64, 0.032);
        xAxisTag.position.set(snappedRange + Math.max(1, step * 0.5), 0.15, 0);
        xAxisTag.raycast = () => { };
        xGroundGroup.add(xAxisTag);

        currentRange = range;
        currentStep = step;
    }

    // Build initial rulers
    rebuildAxisRulers(currentRange, currentStep);

    // ----------------------------------------------------
    // 2. VERTICAL HEIGHT RULER (Elevation in Z / Y-axis)
    // ----------------------------------------------------
    const heightGroup = new THREE.Group();
    heightGroup.name = 'HEIGHT_RULER';

    let currentMaxHeight = maxRulerHeight;
    let staffGeom = null;
    let staffLines = null;

    function buildHeightStaff(targetMaxH) {
        if (staffLines) {
            heightGroup.remove(staffLines);
        }
        if (staffGeom) {
            staffGeom.dispose();
        }
        const staffPositions = [];
        staffPositions.push(0, 0, 0);
        staffPositions.push(0, targetMaxH, 0);

        for (let y = 0; y <= targetMaxH; y += 0.5) {
            const isWhole = Number.isInteger(y);
            const tickLen = isWhole ? 0.35 : 0.18;
            staffPositions.push(0, y, 0);
            staffPositions.push(tickLen, y, 0);
        }

        staffGeom = new THREE.BufferGeometry();
        staffGeom.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(staffPositions, 3)
        );
        staffLines = new THREE.LineSegments(staffGeom, rulerLineMat);
        heightGroup.add(staffLines);
        currentMaxHeight = targetMaxH;
    }

    buildHeightStaff(maxRulerHeight);

    const heightTitleTex = getCachedLabelTexture('Z (m)', {
        color: '#ffff00',
        bg: '#000000',
        fontSize: 36
    });
    const heightTitleTag = makeSpriteFromTexture(heightTitleTex, 160, 64, 0.032);
    heightTitleTag.material.depthTest = false;
    heightTitleTag.material.depthWrite = false;
    heightTitleTag.renderOrder = 9998;
    heightTitleTag.position.set(0, currentMaxHeight + 0.6, 0);
    heightGroup.add(heightTitleTag);

    // ----------------------------------------------------
    // 3. DYNAMIC CUBE HEIGHT INDICATOR (live tick + label)
    // ----------------------------------------------------
    const dynamicIndicatorGeom = new THREE.BufferGeometry();
    const dynamicIndicatorPositions = new Float32Array(2 * 3);
    dynamicIndicatorGeom.setAttribute(
        'position',
        new THREE.BufferAttribute(dynamicIndicatorPositions, 3)
    );
    const dynamicIndicatorLines = new THREE.LineSegments(
        dynamicIndicatorGeom,
        new THREE.LineBasicMaterial({
            color: 0x4ade80,
            linewidth: 2,
            depthTest: true
        })
    );
    heightGroup.add(dynamicIndicatorLines);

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
            depthTest: false,
            depthWrite: false,
            sizeAttenuation: false
        })
    );
    liveReadoutSprite.scale.set(0.034 * (192 / 64), 0.034, 1);
    liveReadoutSprite.renderOrder = 9998;
    heightGroup.add(liveReadoutSprite);

    group.add(heightGroup);

    // Prevent any ruler elements from intercepting raycasts
    group.raycast = () => { };
    group.traverse((child) => {
        child.raycast = () => { };
    });

    scene.add(group);

    // ----------------------------------------------------
    // UPDATE FUNCTIONS
    // ----------------------------------------------------

    // Extend ground rulers to reach at least the farthest volume in the scene
    function updateExtent(meshes) {
        let maxCoord = 14;
        if (meshes) {
            for (const mesh of meshes) {
                if (!mesh || !mesh.geometry) continue;
                mesh.geometry.computeBoundingBox();
                const b = mesh.geometry.boundingBox;
                const minX = Math.abs(mesh.position.x + b.min.x * mesh.scale.x);
                const maxX = Math.abs(mesh.position.x + b.max.x * mesh.scale.x);
                const minZ = Math.abs(mesh.position.z + b.min.z * mesh.scale.z);
                const maxZ = Math.abs(mesh.position.z + b.max.z * mesh.scale.z);
                maxCoord = Math.max(maxCoord, minX, maxX, minZ, maxZ);
            }
        }
        targetVolumeRange = Math.max(16, Math.ceil(maxCoord) + 2);
        if (targetVolumeRange !== currentRange) {
            rebuildAxisRulers(targetVolumeRange, currentStep);
        }
    }

    // Pick 1 / 2 / 5 / 10 / 20 / 50 / 100... step based on camera distance & screen density
    function updateZoomLOD(camera, target, viewportHeightPx) {
        if (!camera || !viewportHeightPx) return;
        const distance = Math.max(1, camera.position.distanceTo(target || new THREE.Vector3()));
        const visibleWorldHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const pixelsPerMeter = viewportHeightPx / Math.max(0.1, visibleWorldHeight);
        const minStepNeeded = MIN_LABEL_SPACING_PX / Math.max(0.01, pixelsPerMeter);

        let nextStep = ZOOM_STEPS[ZOOM_STEPS.length - 1];
        for (const s of ZOOM_STEPS) {
            if (s >= minStepNeeded) {
                nextStep = s;
                break;
            }
        }

        if (nextStep !== currentStep || targetVolumeRange !== currentRange) {
            rebuildAxisRulers(targetVolumeRange, nextStep);
        }
    }

    function update(cubeMesh) {
        if (!cubeMesh || !cubeMesh.geometry) return;

        cubeMesh.geometry.computeBoundingBox();
        const box = cubeMesh.geometry.boundingBox;
        const worldTopY = cubeMesh.position.y + box.max.y * cubeMesh.scale.y;

        if (worldTopY > currentMaxHeight - 2) {
            buildHeightStaff(Math.ceil(worldTopY) + 4);
            heightTitleTag.position.set(0, currentMaxHeight + 0.6, 0);
        }

        const worldLeftEdge = cubeMesh.position.x + box.min.x * cubeMesh.scale.x;
        const worldFrontEdge = cubeMesh.position.z + box.max.z * cubeMesh.scale.z;

        const MIN_CLEARANCE = 5;
        const rulerX = worldLeftEdge - MIN_CLEARANCE;
        const rulerZ = worldFrontEdge + MIN_CLEARANCE;

        heightGroup.position.set(rulerX, 0, rulerZ);

        liveReadoutCtx.clearRect(0, 0, 192, 64);
        liveReadoutCtx.fillStyle = '#000000';
        liveReadoutCtx.fillRect(0, 0, 192, 64);
        liveReadoutCtx.strokeStyle = '#ffff00';
        liveReadoutCtx.lineWidth = 2;
        liveReadoutCtx.strokeRect(1, 1, 190, 62);
        liveReadoutCtx.font = 'bold 36px monospace';
        liveReadoutCtx.fillStyle = '#4ade80';
        liveReadoutCtx.textAlign = 'center';
        liveReadoutCtx.textBaseline = 'middle';
        liveReadoutCtx.fillText(`${worldTopY.toFixed(2)}m`, 96, 32);
        liveReadoutTexture.needsUpdate = true;

        liveReadoutSprite.position.set(-0.7, worldTopY, 0);

        const pos = dynamicIndicatorPositions;
        pos[0] = -0.15;
        pos[1] = worldTopY;
        pos[2] = 0;
        pos[3] = 0.35;
        pos[4] = worldTopY;
        pos[5] = 0;

        dynamicIndicatorGeom.attributes.position.needsUpdate = true;
    }

    function setHeightVisible(visible) {
        heightGroup.visible = !!visible;
    }

    // Move X and Z center axis lines + numbers to the selected level's base elevation
    function setAxisElevation(elevation = 0) {
        const y = Number.isFinite(elevation) ? elevation : 0;
        zGroundGroup.position.y = y;
        xGroundGroup.position.y = y;
    }

    function dispose() {
        if (group.parent) {
            group.parent.remove(group);
        }
        clearAxisGroup(zGroundGroup);
        clearAxisGroup(xGroundGroup);
        if (zTickGeom) zTickGeom.dispose();
        if (xTickGeom) xTickGeom.dispose();
        rulerLineMat.dispose();
        staffGeom.dispose();
        dynamicIndicatorGeom.dispose();
        liveReadoutTexture.dispose();
        for (const tex of labelTextureCache.values()) {
            tex.dispose();
        }
        labelTextureCache.clear();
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
        updateExtent,
        updateZoomLOD,
        setHeightVisible,
        setAxisElevation,
        dispose
    };
}
