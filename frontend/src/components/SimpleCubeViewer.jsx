import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { Box } from '@chakra-ui/react';
import { createFaceStretchController } from './faceStretching';
import { createFaceMaterial, applyMaterialProfile, updateGeometryWorldUVs, getMaterialProfile } from './cubeMaterials';
import { createRulerSystem } from './rulerHelper';

const INIT_SIZE = 4; // default initial dimensions (4m x 4m x 4m)
const UNSELECTED_EDGE_COLOR = 0xfacc15; // 80s CAD yellow
const SELECTED_HIGHLIGHT_COLOR = 0x00ff66; // Bright neon green for building solids
const SITE_HIGHLIGHT_COLOR = 0x38bdf8; // Sky cyan-blue for Site selection bounding box

function createSelectionHighlight(scene) {
    const group = new THREE.Group();
    group.name = 'VOLUME_SELECTION_HIGHLIGHT';
    group.visible = false;

    // 1. Translucent neon glow shell wrapping all 6 faces
    const shellGeom = new THREE.BoxGeometry(1, 1, 1);
    const shellMat = new THREE.MeshBasicMaterial({
        color: SELECTED_HIGHLIGHT_COLOR,
        transparent: true,
        opacity: 0.22,
        depthWrite: false
    });
    const shellMesh = new THREE.Mesh(shellGeom, shellMat);
    shellMesh.renderOrder = 5;
    group.add(shellMesh);

    // 2. Floating outer wireframe bounding cage
    const cageSourceGeom = new THREE.BoxGeometry(1, 1, 1);
    const cageEdgesGeom = new THREE.EdgesGeometry(cageSourceGeom);
    cageSourceGeom.dispose();
    const cageMat = new THREE.LineBasicMaterial({
        color: SELECTED_HIGHLIGHT_COLOR
    });
    const outerCage = new THREE.LineSegments(cageEdgesGeom, cageMat);
    outerCage.renderOrder = 10;
    group.add(outerCage);

    // 3. Crisp white 3D corner brackets around the outer cage (24 segments = 48 vertices)
    const bracketPositions = new Float32Array(24 * 2 * 3);
    const bracketGeom = new THREE.BufferGeometry();
    bracketGeom.setAttribute('position', new THREE.BufferAttribute(bracketPositions, 3));
    const bracketMat = new THREE.LineBasicMaterial({
        color: 0xffffff
    });
    const cornerBrackets = new THREE.LineSegments(bracketGeom, bracketMat);
    cornerBrackets.renderOrder = 11;
    group.add(cornerBrackets);

    // Ensure highlight geometry never blocks pointer picking or face grabbing
    group.raycast = () => {};
    group.traverse((child) => {
        child.raycast = () => {};
    });

    scene.add(group);

    function update(mesh, color = SELECTED_HIGHLIGHT_COLOR) {
        if (!mesh || !mesh.geometry) {
            group.visible = false;
            return;
        }

        shellMat.color.set(color);
        cageMat.color.set(color);

        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox;
        const minX = mesh.position.x + box.min.x * mesh.scale.x;
        const maxX = mesh.position.x + box.max.x * mesh.scale.x;
        const minY = mesh.position.y + box.min.y * mesh.scale.y;
        const maxY = mesh.position.y + box.max.y * mesh.scale.y;
        const minZ = mesh.position.z + box.min.z * mesh.scale.z;
        const maxZ = mesh.position.z + box.max.z * mesh.scale.z;

        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const cz = (minZ + maxZ) / 2;
        const w = maxX - minX;
        const h = maxY - minY;
        const d = maxZ - minZ;

        // Glow shell hugs faces slightly outside to prevent z-fighting
        shellMesh.position.set(cx, cy, cz);
        shellMesh.scale.set(w + 0.04, h + 0.04, d + 0.04);

        // Outer cage floats 0.18m outside the cube on every face
        const pad = 0.18;
        outerCage.position.set(cx, cy, cz);
        outerCage.scale.set(w + pad * 2, h + pad * 2, d + pad * 2);

        // Corner brackets sit at 0.28m clearance with fixed-proportion arms
        const bPad = 0.28;
        const arm = Math.min(0.85, Math.min(w, Math.max(h, 0.5), d) * 0.35);
        const xs = [minX - bPad, maxX + bPad];
        const ys = [minY - bPad, maxY + bPad];
        const zs = [minZ - bPad, maxZ + bPad];

        let idx = 0;
        for (let xi = 0; xi < 2; xi++) {
            const x = xs[xi];
            const dx = xi === 0 ? arm : -arm;
            for (let yi = 0; yi < 2; yi++) {
                const y = ys[yi];
                const dy = yi === 0 ? arm : -arm;
                for (let zi = 0; zi < 2; zi++) {
                    const z = zs[zi];
                    const dz = zi === 0 ? arm : -arm;

                    bracketPositions[idx++] = x; bracketPositions[idx++] = y; bracketPositions[idx++] = z;
                    bracketPositions[idx++] = x + dx; bracketPositions[idx++] = y; bracketPositions[idx++] = z;

                    bracketPositions[idx++] = x; bracketPositions[idx++] = y; bracketPositions[idx++] = z;
                    bracketPositions[idx++] = x; bracketPositions[idx++] = y + dy; bracketPositions[idx++] = z;

                    bracketPositions[idx++] = x; bracketPositions[idx++] = y; bracketPositions[idx++] = z;
                    bracketPositions[idx++] = x; bracketPositions[idx++] = y; bracketPositions[idx++] = z + dz;
                }
            }
        }
        bracketGeom.attributes.position.needsUpdate = true;
        bracketGeom.computeBoundingSphere();

        group.visible = true;
    }

    function hide() {
        group.visible = false;
    }

    function dispose() {
        if (group.parent) group.parent.remove(group);
        shellGeom.dispose();
        shellMat.dispose();
        cageEdgesGeom.dispose();
        cageMat.dispose();
        bracketGeom.dispose();
        bracketMat.dispose();
    }

    return { update, hide, dispose };
}

function updatePlaneWorldUVs(geometry, scale, unitSize = { x: 2.0, y: 2.0 }) {
    if (!geometry || !geometry.attributes.position || !geometry.attributes.uv) return;
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const sx = scale ? scale.x : 1;
    const sz = scale ? scale.z : 1;
    const uScale = unitSize.x || 2.0;
    const vScale = unitSize.y || 2.0;
    for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) * sx) / uScale, (-pos.getZ(i) * sz) / vScale);
    }
    uv.needsUpdate = true;
}

function updateShadowBounds(dirLight, meshes) {
    if (!dirLight || !meshes || meshes.length === 0) return;

    let minX = Infinity, maxX = -Infinity;
    let maxY = 4;
    let minZ = Infinity, maxZ = -Infinity;

    for (const mesh of meshes) {
        if (!mesh || !mesh.geometry) continue;
        mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox;
        minX = Math.min(minX, mesh.position.x + b.min.x * mesh.scale.x);
        maxX = Math.max(maxX, mesh.position.x + b.max.x * mesh.scale.x);
        maxY = Math.max(maxY, mesh.position.y + b.max.y * mesh.scale.y);
        minZ = Math.min(minZ, mesh.position.z + b.min.z * mesh.scale.z);
        maxZ = Math.max(maxZ, mesh.position.z + b.max.z * mesh.scale.z);
    }

    if (!Number.isFinite(minX)) return;

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const halfSpan = Math.max((maxX - minX) / 2, (maxZ - minZ) / 2, maxY);
    const radius = Math.max(35, halfSpan + 15);

    dirLight.target.position.set(cx, 0, cz);
    dirLight.target.updateMatrixWorld();
    dirLight.position.set(cx + radius * 0.8, radius * 1.25, cz + radius * 0.9);

    const cam = dirLight.shadow.camera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = 1;
    cam.far = radius * 4;
    cam.updateProjectionMatrix();
}

function syncMeshVerticalBounds(entry, targetBaseY, targetHeight, materialType) {
    if (!entry || !entry.mesh) return false;
    const mesh = entry.mesh;
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox;
    const curMinY = mesh.position.y + b.min.y * mesh.scale.y;
    const curMaxY = mesh.position.y + b.max.y * mesh.scale.y;
    const targetMaxY = targetBaseY + targetHeight;

    if (Math.abs(curMinY - targetBaseY) <= 1e-4 && Math.abs(curMaxY - targetMaxY) <= 1e-4) {
        return false;
    }

    const midY = (b.min.y + b.max.y) / 2;
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
        positions.setY(i, positions.getY(i) >= midY ? 0.5 : -0.5);
    }
    positions.needsUpdate = true;
    mesh.scale.y = targetHeight;
    mesh.position.y = targetBaseY + targetHeight / 2;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();

    entry.wireframe.geometry.dispose();
    entry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);

    const profile = getMaterialProfile(materialType || 'stone');
    updateGeometryWorldUVs(mesh.geometry, mesh.scale, profile.unitSize);
    return true;
}

function syncMeshHorizontalBounds(entry, targetPosX, targetPosZ, targetWidth, targetDepth, materialType) {
    if (!entry || !entry.mesh) return false;
    const mesh = entry.mesh;
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox;
    const curMinX = mesh.position.x + b.min.x * mesh.scale.x;
    const curMaxX = mesh.position.x + b.max.x * mesh.scale.x;
    const curMinZ = mesh.position.z + b.min.z * mesh.scale.z;
    const curMaxZ = mesh.position.z + b.max.z * mesh.scale.z;
    const curWidth = curMaxX - curMinX;
    const curDepth = curMaxZ - curMinZ;
    const curPosX = (curMinX + curMaxX) / 2;
    const curPosZ = (curMinZ + curMaxZ) / 2;

    if (
        Math.abs(curPosX - targetPosX) <= 1e-4 &&
        Math.abs(curPosZ - targetPosZ) <= 1e-4 &&
        Math.abs(curWidth - targetWidth) <= 1e-4 &&
        Math.abs(curDepth - targetDepth) <= 1e-4
    ) {
        return false;
    }

    const midX = (b.min.x + b.max.x) / 2;
    const midZ = (b.min.z + b.max.z) / 2;
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
        positions.setX(i, positions.getX(i) >= midX ? 0.5 : -0.5);
        positions.setZ(i, positions.getZ(i) >= midZ ? 0.5 : -0.5);
    }
    positions.needsUpdate = true;
    mesh.scale.x = targetWidth;
    mesh.scale.z = targetDepth;
    mesh.position.x = targetPosX;
    mesh.position.z = targetPosZ;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();

    entry.wireframe.geometry.dispose();
    entry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);

    const profile = getMaterialProfile(materialType || 'stone');
    updateGeometryWorldUVs(mesh.geometry, mesh.scale, profile.unitSize);
    return true;
}

function clearGroupGeometries(group) {
    while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        if (child.geometry) child.geometry.dispose();
    }
}

// Build simple 2m precast concrete walls with posts @ 2m on 3 sides and a 1m wood fence on the front
function rebuildSiteDivisions(siteEntry, frontSide = 'south') {
    if (!siteEntry || !siteEntry.mesh || !siteEntry.divisions) return;
    const { mesh: siteMesh, divisions } = siteEntry;
    const { group, concreteMat, woodMat } = divisions;

    clearGroupGeometries(group);
    group.visible = !!siteMesh.visible;
    if (!group.visible) return;

    siteMesh.geometry.computeBoundingBox();
    const b = siteMesh.geometry.boundingBox;
    const minX = siteMesh.position.x + b.min.x * siteMesh.scale.x;
    const maxX = siteMesh.position.x + b.max.x * siteMesh.scale.x;
    const minZ = siteMesh.position.z + b.min.z * siteMesh.scale.z;
    const maxZ = siteMesh.position.z + b.max.z * siteMesh.scale.z;
    const baseY = siteMesh.position.y;
    const spanX = Math.max(0.5, maxX - minX);
    const spanZ = Math.max(0.5, maxZ - minZ);
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;

    const addBox = (w, h, d, x, y, z, mat) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        box.position.set(x, y, z);
        box.castShadow = true;
        box.receiveShadow = true;
        box.raycast = () => {};
        group.add(box);
    };

    const getPostOffsets = (length) => {
        const offsets = [];
        for (let t = 0; t < length - 0.2; t += 2) {
            offsets.push(t);
        }
        offsets.push(length);
        return offsets;
    };

    const sides = [
        { key: 'south', alongX: true, fixedCoord: maxZ, length: spanX, start: minX, mid: midX },
        { key: 'north', alongX: true, fixedCoord: minZ, length: spanX, start: minX, mid: midX },
        { key: 'east', alongX: false, fixedCoord: maxX, length: spanZ, start: minZ, mid: midZ },
        { key: 'west', alongX: false, fixedCoord: minX, length: spanZ, start: minZ, mid: midZ }
    ];

    for (const side of sides) {
        const isFront = side.key === frontSide;
        const postOffsets = getPostOffsets(side.length);

        if (isFront) {
            // 1m height wood fence: 3 horizontal rails + wood posts @ 2m
            const railHeights = [0.28, 0.58, 0.88];
            for (const ry of railHeights) {
                if (side.alongX) {
                    addBox(side.length, 0.1, 0.06, side.mid, baseY + ry, side.fixedCoord, woodMat);
                } else {
                    addBox(0.06, 0.1, side.length, side.fixedCoord, baseY + ry, side.mid, woodMat);
                }
            }
            for (const off of postOffsets) {
                const px = side.alongX ? side.start + off : side.fixedCoord;
                const pz = side.alongX ? side.fixedCoord : side.start + off;
                addBox(0.12, 1.0, 0.12, px, baseY + 0.5, pz, woodMat);
            }
        } else {
            // Precast concrete boundary wall (2m tall) with concrete posts @ 2m
            if (side.alongX) {
                addBox(side.length, 2.0, 0.12, side.mid, baseY + 1.0, side.fixedCoord, concreteMat);
            } else {
                addBox(0.12, 2.0, side.length, side.fixedCoord, baseY + 1.0, side.mid, concreteMat);
            }
            for (const off of postOffsets) {
                const px = side.alongX ? side.start + off : side.fixedCoord;
                const pz = side.alongX ? side.fixedCoord : side.start + off;
                addBox(0.22, 2.15, 0.22, px, baseY + 1.075, pz, concreteMat);
            }
        }
    }
}

const SimpleCubeViewer = ({
    volumes = [],
    levels = [],
    site = null,
    selectedId = null,
    activeLevelElevation = 0,
    moveMode = false,
    readOnly = false,
    onSelectVolume,
    onStatsUpdate,
    onSiteUpdate
}) => {
    const containerRef = useRef(null);

    // Persistent Three.js scene references
    const sceneRef = useRef(null);
    const cameraRef = useRef(null);
    const rendererRef = useRef(null);
    const controlsRef = useRef(null);
    const faceControllerRef = useRef(null);
    const rulerSystemRef = useRef(null);
    const selectionHighlightRef = useRef(null);
    const levelGridRef = useRef(null);
    const siteEntryRef = useRef(null);
    const dirLightRef = useRef(null);
    const animFrameRef = useRef(null);

    // Map of live mesh objects keyed by volume id: { [id]: { mesh, materials, wireframe, edgesMat } }
    const meshMapRef = useRef({});

    // Keep props mirrored in refs for event callbacks
    const volumesRef = useRef(volumes);
    volumesRef.current = volumes;
    const siteRef = useRef(site);
    siteRef.current = site;
    const selectedIdRef = useRef(selectedId);
    selectedIdRef.current = selectedId;
    const moveModeRef = useRef(moveMode);
    moveModeRef.current = moveMode;
    const readOnlyRef = useRef(readOnly);
    readOnlyRef.current = readOnly;
    const onSelectRef = useRef(onSelectVolume);
    onSelectRef.current = onSelectVolume;
    const onStatsRef = useRef(onStatsUpdate);
    onStatsRef.current = onStatsUpdate;
    const onSiteUpdateRef = useRef(onSiteUpdate);
    onSiteUpdateRef.current = onSiteUpdate;

    // Sync Site visibility, size, and position
    useEffect(() => {
        const siteEntry = siteEntryRef.current;
        if (!siteEntry || !site) return;
        const mesh = siteEntry.mesh;
        mesh.visible = !!site.visible;
        if (!site.visible && selectedIdRef.current === site.id) {
            onSelectRef.current?.(null);
        }

        const activeDraggedMesh = faceControllerRef.current?.getActiveMesh?.();
        if (mesh !== activeDraggedMesh) {
            const targetW = site.width || 24;
            const targetD = site.depth || 24;
            const targetX = site.posX ?? 0;
            const targetZ = site.posZ ?? 0;

            mesh.geometry.computeBoundingBox();
            const b = mesh.geometry.boundingBox;
            const curW = (b.max.x - b.min.x) * mesh.scale.x;
            const curD = (b.max.z - b.min.z) * mesh.scale.z;
            const curX = mesh.position.x + ((b.min.x + b.max.x) / 2) * mesh.scale.x;
            const curZ = mesh.position.z + ((b.min.z + b.max.z) / 2) * mesh.scale.z;

            if (
                Math.abs(curW - targetW) > 1e-4 ||
                Math.abs(curD - targetD) > 1e-4 ||
                Math.abs(curX - targetX) > 1e-4 ||
                Math.abs(curZ - targetZ) > 1e-4
            ) {
                const midX = (b.min.x + b.max.x) / 2;
                const midZ = (b.min.z + b.max.z) / 2;
                const positions = mesh.geometry.attributes.position;
                for (let i = 0; i < positions.count; i++) {
                    positions.setX(i, positions.getX(i) >= midX ? 0.5 : -0.5);
                    positions.setZ(i, positions.getZ(i) >= midZ ? 0.5 : -0.5);
                }
                positions.needsUpdate = true;
                mesh.scale.set(targetW, 1, targetD);
                mesh.position.set(targetX, -0.05, targetZ);
                mesh.geometry.computeBoundingBox();
                mesh.geometry.computeBoundingSphere();
                siteEntry.wireframe.geometry.dispose();
                siteEntry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);
                updatePlaneWorldUVs(mesh.geometry, mesh.scale, getMaterialProfile('grass').unitSize);
            }
        }

        rebuildSiteDivisions(siteEntry, site.frontSide || 'south');

        const extentMeshes = Object.values(meshMapRef.current).map((e) => e.mesh).filter((m) => m.visible);
        if (mesh.visible) extentMeshes.push(mesh);
        rulerSystemRef.current?.updateExtent(extentMeshes);
        updateShadowBounds(dirLightRef.current, extentMeshes);
    }, [site?.visible, site?.id, site?.width, site?.depth, site?.posX, site?.posZ, site?.frontSide]);

    // Move X/Z axis + numbers to the active level's base, and show subtle elevated grid when > 0
    useEffect(() => {
        rulerSystemRef.current?.setAxisElevation(activeLevelElevation);

        const levelGrid = levelGridRef.current;
        if (!levelGrid) return;
        if (activeLevelElevation > 0) {
            levelGrid.position.y = activeLevelElevation + 0.005;
            levelGrid.visible = true;
        } else {
            levelGrid.visible = false;
        }
    }, [activeLevelElevation]);

    // Clear face grip gizmo and reset cursor when toggling move mode
    useEffect(() => {
        if (moveMode) {
            faceControllerRef.current?.dropDraggable?.();
            faceControllerRef.current?.handleMouseOut?.();
        }
        if (rendererRef.current?.domElement) {
            rendererRef.current.domElement.style.cursor = 'default';
        }
    }, [moveMode, readOnly]);

    // ----------------------------------------------------------------
    // EFFECT 1: Scene Bootstrap (Mount / Unmount)
    // ----------------------------------------------------------------
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const cw = container.clientWidth || window.innerWidth;
        const ch = container.clientHeight || window.innerHeight;

        // 1. Scene
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x000000);
        sceneRef.current = scene;

        // 2. Camera (near=0.5 improves depth-buffer precision and eliminates z-fighting)
        const camera = new THREE.PerspectiveCamera(45, cw / ch, 0.5, 1000);
        camera.position.set(16, 12, 22);
        camera.lookAt(0, 2, 0);
        cameraRef.current = camera;

        // 3. Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.setSize(cw, ch);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        // 4. Controls
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controls.target.set(0, 2, 0);
        controlsRef.current = controls;

        // 5. 80s Vector Grid (at -0.03 m to avoid glitching with y = 0 solid bases and -0.05 m site)
        const grid = new THREE.GridHelper(100, 100, 0x1a472a, 0x1a472a);
        grid.position.y = -0.03;
        scene.add(grid);

        const levelGrid = new THREE.GridHelper(60, 60, 0x14532d, 0x14532d);
        levelGrid.material.transparent = true;
        levelGrid.material.opacity = 0.35;
        levelGrid.raycast = () => {};
        levelGrid.visible = activeLevelElevation > 0;
        levelGrid.position.y = activeLevelElevation + 0.005;
        scene.add(levelGrid);
        levelGridRef.current = levelGrid;

        // 6. Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
        scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
        dirLight.position.set(28, 44, 32);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.set(2048, 2048);
        dirLight.shadow.bias = -0.0005;
        dirLight.shadow.normalBias = 0.02;
        dirLight.shadow.camera.left = -35;
        dirLight.shadow.camera.right = 35;
        dirLight.shadow.camera.top = 35;
        dirLight.shadow.camera.bottom = -35;
        dirLight.shadow.camera.near = 1;
        dirLight.shadow.camera.far = 160;
        dirLight.shadow.camera.updateProjectionMatrix();
        scene.add(dirLight);
        scene.add(dirLight.target);
        dirLightRef.current = dirLight;

        const fillLight = new THREE.DirectionalLight(0xffff55, 0.6);
        fillLight.position.set(-20, 15, -20);
        scene.add(fillLight);

        // 7. Site Entity (flat plane without volume, positioned at -0.05 m)
        const initSite = siteRef.current || { id: 'site-1', visible: true, width: 24, depth: 24 };
        const siteMat = createFaceMaterial('grass');
        siteMat.side = THREE.DoubleSide;
        const siteMats = [siteMat];
        const siteGeom = new THREE.PlaneGeometry(1, 1);
        siteGeom.rotateX(-Math.PI / 2);
        const siteMesh = new THREE.Mesh(siteGeom, siteMat);
        siteMesh.scale.set(initSite.width || 24, 1, initSite.depth || 24);
        siteMesh.position.set(initSite.posX ?? 0, -0.05, initSite.posZ ?? 0);
        siteMesh.receiveShadow = true;
        siteMesh.visible = !!initSite.visible;
        siteMesh.userData.draggable = true;
        siteMesh.userData.volumeId = initSite.id;
        siteMesh.userData.isSite = true;
        const grassProfile = getMaterialProfile('grass');
        updatePlaneWorldUVs(siteGeom, siteMesh.scale, grassProfile.unitSize);

        const siteEdgesGeom = new THREE.EdgesGeometry(siteGeom);
        const siteEdgesMat = new THREE.LineBasicMaterial({ color: 0x65a30d, linewidth: 2 });
        const siteWireframe = new THREE.LineSegments(siteEdgesGeom, siteEdgesMat);
        siteMesh.add(siteWireframe);
        scene.add(siteMesh);
        const divisionsGroup = new THREE.Group();
        divisionsGroup.name = 'SITE_DIVISIONS';
        divisionsGroup.raycast = () => {};
        scene.add(divisionsGroup);
        const divConcreteMat = createFaceMaterial('concrete');
        const divWoodMat = createFaceMaterial('wood');

        siteEntryRef.current = {
            mesh: siteMesh,
            materials: siteMats,
            wireframe: siteWireframe,
            edgesMat: siteEdgesMat,
            divisions: {
                group: divisionsGroup,
                concreteMat: divConcreteMat,
                woodMat: divWoodMat
            }
        };
        rebuildSiteDivisions(siteEntryRef.current, initSite.frontSide || 'south');

        // 7b. Height & Z-Axis Ruler System & Volume Selection Highlight
        const rulerSystem = createRulerSystem(scene);
        rulerSystem.setAxisElevation(activeLevelElevation);
        rulerSystemRef.current = rulerSystem;

        const selectionHighlight = createSelectionHighlight(scene);
        selectionHighlightRef.current = selectionHighlight;

        // 8. Face-Stretch Controller (1m snap step, 1m minimum size, obstacle collision enabled)
        const faceController = createFaceStretchController({
            scene,
            camera,
            renderer,
            controls,
            snapStep: 0.5,
            minSize: 0.5,
            canStretchMesh: (mesh) => mesh?.userData?.volumeId === selectedIdRef.current,
            getObstacles: (activeMesh, axis) => {
                // Site sits below ground and never collides with building solids;
                // Vertical (Y) stretch modifies the entire level height and shifts upper levels.
                if (activeMesh?.userData?.isSite || axis === 'y') return [];
                return Object.values(meshMapRef.current)
                    .map((entry) => entry.mesh)
                    .filter((m) => m !== activeMesh);
            },
            getContainmentBounds: (activeMesh) => {
                // Site cannot shrink smaller than the bounding box of all building solids
                if (!activeMesh?.userData?.isSite) return null;
                const solidMeshes = Object.values(meshMapRef.current).map((e) => e.mesh);
                if (solidMeshes.length === 0) return null;

                let minX = Infinity, maxX = -Infinity;
                let minZ = Infinity, maxZ = -Infinity;
                for (const m of solidMeshes) {
                    m.geometry.computeBoundingBox();
                    const b = m.geometry.boundingBox;
                    minX = Math.min(minX, m.position.x + b.min.x * m.scale.x);
                    maxX = Math.max(maxX, m.position.x + b.max.x * m.scale.x);
                    minZ = Math.min(minZ, m.position.z + b.min.z * m.scale.z);
                    maxZ = Math.max(maxZ, m.position.z + b.max.z * m.scale.z);
                }
                return {
                    x: { min: minX, max: maxX },
                    z: { min: minZ, max: maxZ }
                };
            },
            getOuterBounds: (activeMesh, axis) => {
                // Building solids cannot stretch horizontally outside the Site bounds
                if (activeMesh?.userData?.isSite || axis === 'y') return null;
                const siteMesh = siteEntryRef.current?.mesh;
                if (!siteMesh) return null;
                const b = getWorldBoxAt(siteMesh, siteMesh.position.x, siteMesh.position.z);
                return {
                    x: { min: b.minX, max: b.maxX },
                    z: { min: b.minZ, max: b.maxZ }
                };
            },
            onGeometryChange: (mesh) => {
                const id = mesh.userData.volumeId;
                mesh.geometry.computeBoundingBox();
                const box = mesh.geometry.boundingBox;
                const mw = (box.max.x - box.min.x) * mesh.scale.x;
                const mh = (box.max.y - box.min.y) * mesh.scale.y;
                const md = (box.max.z - box.min.z) * mesh.scale.z;
                const centerX = mesh.position.x + ((box.min.x + box.max.x) / 2) * mesh.scale.x;
                const centerZ = mesh.position.z + ((box.min.z + box.max.z) / 2) * mesh.scale.z;
                const maxX = mesh.position.x + box.max.x * mesh.scale.x;
                const maxY = mesh.position.y + box.max.y * mesh.scale.y;

                const extentMeshes = Object.values(meshMapRef.current).map((e) => e.mesh).filter((m) => m.visible);
                if (siteEntryRef.current?.mesh?.visible) {
                    extentMeshes.push(siteEntryRef.current.mesh);
                }

                // Handle Site lateral resizing
                if (mesh.userData.isSite) {
                    const sEntry = siteEntryRef.current;
                    if (sEntry) {
                        sEntry.wireframe.geometry.dispose();
                        sEntry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);
                        rebuildSiteDivisions(sEntry, siteRef.current?.frontSide || 'south');
                    }
                    if (id === selectedIdRef.current) {
                        selectionHighlightRef.current?.update(mesh, SITE_HIGHLIGHT_COLOR);
                    }
                    rulerSystemRef.current?.updateExtent(extentMeshes);
                    updateShadowBounds(dirLightRef.current, extentMeshes);
                    updatePlaneWorldUVs(mesh.geometry, mesh.scale, getMaterialProfile('grass').unitSize);
                    onSiteUpdateRef.current?.({
                        width: mw,
                        depth: md,
                        area: mw * md,
                        posX: centerX,
                        posZ: centerZ
                    });
                    return;
                }

                // Sync wireframe edges
                const entry = meshMapRef.current[id];
                if (entry) {
                    entry.wireframe.geometry.dispose();
                    entry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);
                }

                // Ruler and selection highlight track the selected volume
                if (id === selectedIdRef.current) {
                    rulerSystemRef.current?.update(mesh);
                    selectionHighlightRef.current?.update(mesh);
                }
                rulerSystemRef.current?.updateExtent(extentMeshes);
                updateShadowBounds(dirLightRef.current, extentMeshes);

                // Keep UVs world-scale so material elements never distort
                const vol = volumesRef.current.find((v) => v.id === id);
                if (vol) {
                    const profile = getMaterialProfile(vol.materialType);
                    updateGeometryWorldUVs(mesh.geometry, mesh.scale, profile.unitSize);
                }

                if (onStatsRef.current) {
                    onStatsRef.current({
                        id,
                        width: mw,
                        height: mh,
                        depth: md,
                        posX: centerX,
                        posZ: centerZ,
                        maxX,
                        maxY,
                        volume: mw * mh * md,
                        baseArea: mw * md
                    });
                }
            }
        });
        faceControllerRef.current = faceController;

        // 9. Pointer Event Handlers
        const canvas = renderer.domElement;
        const mouse = new THREE.Vector2();
        const raycaster = new THREE.Raycaster();
        const movePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        let emptyClickStart = null;
        let moveDrag = null;

        const getWorldBoxAt = (mesh, posX, posZ) => {
            mesh.geometry.computeBoundingBox();
            const b = mesh.geometry.boundingBox;
            return {
                minX: posX + b.min.x * mesh.scale.x,
                maxX: posX + b.max.x * mesh.scale.x,
                minY: mesh.position.y + b.min.y * mesh.scale.y,
                maxY: mesh.position.y + b.max.y * mesh.scale.y,
                minZ: posZ + b.min.z * mesh.scale.z,
                maxZ: posZ + b.max.z * mesh.scale.z
            };
        };

        const aabbOverlaps = (a, b, eps = 1e-4) =>
            a.minX < b.maxX - eps && a.maxX > b.minX + eps &&
            a.minY < b.maxY - eps && a.maxY > b.minY + eps &&
            a.minZ < b.maxZ - eps && a.maxZ > b.minZ + eps;

        const getCanvasMouse = (event, target) => {
            const rect = canvas.getBoundingClientRect();
            target.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            target.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            return (
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom
            );
        };

        // Pickable building solids only (Site is non-selectable, modified only via border handles)
        const getPickableMeshes = () =>
            Object.values(meshMapRef.current)
                .map((entry) => entry.mesh)
                .filter((m) => m.visible);

        const getExtentMeshes = () => {
            const list = getPickableMeshes();
            if (siteEntryRef.current?.mesh?.visible) {
                list.push(siteEntryRef.current.mesh);
            }
            return list;
        };

        const onPointerDown = (event) => {
            if (event.button !== 0) return;
            const isInside = getCanvasMouse(event, mouse);
            if (!isInside) {
                emptyClickStart = null;
                return;
            }

            // Volume / Site Selection: Raycast against visible meshes
            raycaster.setFromCamera(mouse, camera);
            const meshList = getPickableMeshes();
            const hits = raycaster.intersectObjects(meshList, false);
            const volumeHit = hits.find(
                (h) => h.object.visible && h.object.userData && h.object.userData.volumeId
            );

            if (volumeHit) {
                emptyClickStart = null;
                const clickedId = volumeHit.object.userData.volumeId;
                const clickedLevelId = volumeHit.object.userData.levelId;
                if (clickedId !== selectedIdRef.current) {
                    onSelectRef.current?.(clickedId, clickedLevelId);
                    return;
                }

                // In Move Mode, grabbing a volume/site initiates lateral X/Z displacement
                if (readOnlyRef.current) {
                if (!isInside) {
                    canvas.style.cursor = 'default';
                    return;
                }
                raycaster.setFromCamera(mouse, camera);
                const hits = raycaster.intersectObjects(getPickableMeshes(), false);
                canvas.style.cursor = hits.length > 0 ? 'pointer' : 'default';
                return;
            }

            if (moveModeRef.current) {
                    const hitMesh = volumeHit.object;
                    if (hitMesh) {
                        movePlane.setFromNormalAndCoplanarPoint(
                            new THREE.Vector3(0, 1, 0),
                            volumeHit.point
                        );
                        moveDrag = {
                            id: clickedId,
                            mesh: hitMesh,
                            startPosX: hitMesh.position.x,
                            startPosZ: hitMesh.position.z,
                            startHitPoint: volumeHit.point.clone()
                        };
                        controls.enabled = false;
                        canvas.style.cursor = 'grabbing';
                    }
                    return;
                }
            } else {
                // Track empty-space press so a clean click (without camera orbit drag) unselects all
                emptyClickStart = { x: event.clientX, y: event.clientY };
            }

            if (!moveModeRef.current && !readOnlyRef.current) {
                // Face stretching interaction
                faceController.handlePointerDown(mouse);
            }
        };

        const onPointerMove = (event) => {
            const isInside = getCanvasMouse(event, mouse);

            if (readOnlyRef.current) {
                if (!isInside) {
                    canvas.style.cursor = 'default';
                    return;
                }
                raycaster.setFromCamera(mouse, camera);
                const hits = raycaster.intersectObjects(getPickableMeshes(), false);
                canvas.style.cursor = hits.length > 0 ? 'pointer' : 'default';
                return;
            }

            if (moveModeRef.current) {
                if (moveDrag) {
                    raycaster.setFromCamera(mouse, camera);
                    const planeHit = new THREE.Vector3();
                    if (raycaster.ray.intersectPlane(movePlane, planeHit)) {
                        const snapHalf = (v) => Math.round(v * 2) / 2;
                        const targetX = snapHalf(moveDrag.startPosX + (planeHit.x - moveDrag.startHitPoint.x));
                        const targetZ = snapHalf(moveDrag.startPosZ + (planeHit.z - moveDrag.startHitPoint.z));

                        const obstacles = moveDrag.mesh.userData.isSite
                            ? []
                            : Object.values(meshMapRef.current)
                                .map((e) => e.mesh)
                                .filter((m) => m !== moveDrag.mesh)
                                .map((m) => getWorldBoxAt(m, m.position.x, m.position.z));

                        const siteMesh = siteEntryRef.current?.mesh;
                        const siteBox = !moveDrag.mesh.userData.isSite && siteMesh
                            ? getWorldBoxAt(siteMesh, siteMesh.position.x, siteMesh.position.z)
                            : null;
                        const eps = 1e-4;
                        const isInsideSite = (box) =>
                            !siteBox || (
                                box.minX >= siteBox.minX - eps &&
                                box.maxX <= siteBox.maxX + eps &&
                                box.minZ >= siteBox.minZ - eps &&
                                box.maxZ <= siteBox.maxZ + eps
                            );

                        let curX = moveDrag.mesh.position.x;
                        let curZ = moveDrag.mesh.position.z;

                        // Step 1m at a time on X and Z independently for collision-safe sliding
                        const stepX = targetX > curX ? 0.5 : -0.5;
                        while (Math.abs(targetX - curX) >= 0.25) {
                            const nextX = snapHalf(curX + stepX);
                            const testBox = getWorldBoxAt(moveDrag.mesh, nextX, curZ);
                            if (!isInsideSite(testBox) || obstacles.some((obs) => aabbOverlaps(testBox, obs))) break;
                            curX = nextX;
                        }

                        const stepZ = targetZ > curZ ? 0.5 : -0.5;
                        while (Math.abs(targetZ - curZ) >= 0.25) {
                            const nextZ = snapHalf(curZ + stepZ);
                            const testBox = getWorldBoxAt(moveDrag.mesh, curX, nextZ);
                            if (!isInsideSite(testBox) || obstacles.some((obs) => aabbOverlaps(testBox, obs))) break;
                            curZ = nextZ;
                        }

                        if (curX !== moveDrag.mesh.position.x || curZ !== moveDrag.mesh.position.z) {
                            moveDrag.mesh.position.x = curX;
                            moveDrag.mesh.position.z = curZ;
                            selectionHighlightRef.current?.update(
                                moveDrag.mesh,
                                moveDrag.mesh.userData.isSite ? SITE_HIGHLIGHT_COLOR : SELECTED_HIGHLIGHT_COLOR
                            );
                            if (!moveDrag.mesh.userData.isSite) {
                                rulerSystemRef.current?.update(moveDrag.mesh);
                            }
                            const extMeshes = getExtentMeshes();
                            rulerSystemRef.current?.updateExtent(extMeshes);
                            updateShadowBounds(dirLightRef.current, extMeshes);
                        }
                    }
                    return;
                }

                if (!isInside) {
                    canvas.style.cursor = 'default';
                    return;
                }

                raycaster.setFromCamera(mouse, camera);
                const hits = raycaster.intersectObjects(getPickableMeshes(), false);
                canvas.style.cursor = hits.length > 0 ? (hits[0]?.object?.userData?.volumeId === selectedIdRef.current ? 'grab' : 'pointer') : 'default';
                return;
            }

            if (!isInside && !faceController.isDragging()) {
                faceController.handleMouseOut();
                return;
            }
            faceController.handlePointerMove(mouse);
        };

        const onPointerUp = (event) => {
            if (event.button !== 0) return;

            if (moveDrag) {
                const { id, mesh } = moveDrag;
                moveDrag = null;
                controls.enabled = true;

                if (!mesh.userData.isSite) {
                    mesh.geometry.computeBoundingBox();
                    const b = mesh.geometry.boundingBox;
                    const centerX = mesh.position.x + ((b.min.x + b.max.x) / 2) * mesh.scale.x;
                    const centerZ = mesh.position.z + ((b.min.z + b.max.z) / 2) * mesh.scale.z;
                    const maxX = mesh.position.x + b.max.x * mesh.scale.x;
                    onStatsRef.current?.({
                        id,
                        posX: centerX,
                        posZ: centerZ,
                        maxX
                    });
                }

                if (getCanvasMouse(event, mouse)) {
                    raycaster.setFromCamera(mouse, camera);
                    const hits = raycaster.intersectObjects(getPickableMeshes(), false);
                    canvas.style.cursor = hits.length > 0 ? (hits[0]?.object?.userData?.volumeId === selectedIdRef.current ? 'grab' : 'pointer') : 'default';
                } else {
                    canvas.style.cursor = 'default';
                }
                return;
            }

            if (faceController.isDragging()) {
                emptyClickStart = null;
                const droppedMesh = faceController.getActiveMesh();
                getCanvasMouse(event, mouse);
                faceController.handlePointerUp(mouse);

                // Normalize vertical bounds to [baseY, baseY + height] in case -Y face was dragged
                const droppedId = droppedMesh?.userData?.volumeId;
                const droppedVol = droppedId ? volumesRef.current.find((v) => v.id === droppedId) : null;
                const droppedEntry = droppedId ? meshMapRef.current[droppedId] : null;
                if (droppedVol && droppedEntry) {
                    const normalized = syncMeshVerticalBounds(
                        droppedEntry,
                        droppedVol.baseY ?? 0,
                        droppedVol.height || INIT_SIZE,
                        droppedVol.materialType
                    );
                    if (normalized && droppedId === selectedIdRef.current) {
                        rulerSystemRef.current?.update(droppedEntry.mesh);
                        selectionHighlightRef.current?.update(droppedEntry.mesh);
                    }
                }
                return;
            }

            if (emptyClickStart) {
                const movedDist = Math.hypot(
                    event.clientX - emptyClickStart.x,
                    event.clientY - emptyClickStart.y
                );
                emptyClickStart = null;
                if (movedDist < 5 && getCanvasMouse(event, mouse)) {
                    onSelectRef.current?.(null);
                }
            }
        };

        const onPointerOut = (event) => {
            if (!event.relatedTarget && !faceController.isDragging() && !moveDrag) {
                faceController.handleMouseOut();
                canvas.style.cursor = 'default';
            }
        };

        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('mouseout', onPointerOut);

        // 10. Animation Loop
        const animate = () => {
            animFrameRef.current = requestAnimationFrame(animate);
            controls.update();
            rulerSystem.updateZoomLOD(camera, controls.target, renderer.domElement.clientHeight);
            renderer.render(scene, camera);
        };
        animate();

        // 11. Resize Observer
        const handleResize = () => {
            if (!container) return;
            const nw = container.clientWidth;
            const nh = container.clientHeight;
            if (nw === 0 || nh === 0) return;
            camera.aspect = nw / nh;
            camera.updateProjectionMatrix();
            renderer.setSize(nw, nh);
        };
        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);
        window.addEventListener('resize', handleResize);

        // 12. Cleanup
        return () => {
            cancelAnimationFrame(animFrameRef.current);
            resizeObserver.disconnect();
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('mouseout', onPointerOut);
            rulerSystem.dispose();
            selectionHighlight.dispose();
            faceController.dispose();
            controls.dispose();
            scene.remove(levelGrid);
            levelGrid.geometry.dispose();
            levelGrid.material.dispose();

            if (siteEntryRef.current) {
                const s = siteEntryRef.current;
                if (s.divisions) {
                    clearGroupGeometries(s.divisions.group);
                    s.divisions.concreteMat.dispose();
                    s.divisions.woodMat.dispose();
                    scene.remove(s.divisions.group);
                }
                s.mesh.geometry.dispose();
                s.wireframe.geometry.dispose();
                s.edgesMat.dispose();
                s.materials.forEach((m) => m.dispose());
                scene.remove(s.mesh);
                siteEntryRef.current = null;
            }

            Object.values(meshMapRef.current).forEach(({ mesh, materials, wireframe, edgesMat }) => {
                mesh.geometry.dispose();
                wireframe.geometry.dispose();
                edgesMat.dispose();
                materials.forEach((m) => m.dispose());
                scene.remove(mesh);
            });
            meshMapRef.current = {};

            if (container && renderer.domElement.parentNode === container) {
                container.removeChild(renderer.domElement);
            }
            renderer.dispose();
            sceneRef.current = null;
            cameraRef.current = null;
            rendererRef.current = null;
            controlsRef.current = null;
            faceControllerRef.current = null;
            rulerSystemRef.current = null;
            selectionHighlightRef.current = null;
            levelGridRef.current = null;
            dirLightRef.current = null;
        };
    }, []);

    // ----------------------------------------------------------------
    // EFFECT 2: Synchronize Three.js Meshes with `volumes` State
    // ----------------------------------------------------------------
    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) return;

        const currentIds = new Set(Object.keys(meshMapRef.current));
        const nextIds = new Set(volumes.map((v) => v.id));
        const levelVisibility = Object.fromEntries(levels.map((l) => [l.id, l.visible !== false]));

        // 1. Remove deleted volumes
        for (const id of currentIds) {
            if (!nextIds.has(id)) {
                const entry = meshMapRef.current[id];
                if (entry) {
                    entry.wireframe.geometry.dispose();
                    entry.edgesMat.dispose();
                    entry.mesh.geometry.dispose();
                    entry.materials.forEach((m) => m.dispose());
                    scene.remove(entry.mesh);
                    delete meshMapRef.current[id];
                }
            }
        }

        // 2. Add new volumes
        volumes.forEach((vol) => {
            if (meshMapRef.current[vol.id]) return; // already in scene

            const matType = vol.materialType || 'stone';
            const profile = getMaterialProfile(matType);
            const faceMaterials = Array.from({ length: 6 }, () => createFaceMaterial(matType));

            const geom = new THREE.BoxGeometry();
            const mesh = new THREE.Mesh(geom, faceMaterials);
            const w = vol.width || INIT_SIZE;
            const h = vol.height || INIT_SIZE;
            const d = vol.depth || INIT_SIZE;
            const baseY = vol.baseY ?? 0;

            mesh.scale.set(w, h, d);
            mesh.position.set(vol.posX ?? 0, baseY + h / 2, vol.posZ ?? 0);
            mesh.visible = levelVisibility[vol.levelId] !== false;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.draggable = true;
            mesh.userData.volumeId = vol.id;
            mesh.userData.levelId = vol.levelId;
            mesh.userData.materialType = matType;

            // Initial world-space UV mapping
            updateGeometryWorldUVs(geom, mesh.scale, profile.unitSize);

            // 80s CAD vector wireframe outline
            const edgesGeom = new THREE.EdgesGeometry(geom);
            const edgesMat = new THREE.LineBasicMaterial({
                color: vol.id === selectedIdRef.current ? SELECTED_HIGHLIGHT_COLOR : UNSELECTED_EDGE_COLOR,
                linewidth: 2
            });
            const wireframe = new THREE.LineSegments(edgesGeom, edgesMat);
            mesh.add(wireframe);

            scene.add(mesh);
            meshMapRef.current[vol.id] = { mesh, materials: faceMaterials, wireframe, edgesMat };

            // Fire initial stats
            onStatsRef.current?.({
                id: vol.id,
                width: w,
                height: h,
                depth: d,
                maxX: (vol.posX ?? 0) + w / 2,
                maxY: baseY + h,
                volume: w * h * d,
                baseArea: w * d
            });
        });

        // 3. Update material and level-synced vertical bounds on existing volumes
        const activeDraggedMesh = faceControllerRef.current?.getActiveMesh?.();
        volumes.forEach((vol) => {
            const entry = meshMapRef.current[vol.id];
            if (!entry) return;

            entry.mesh.visible = levelVisibility[vol.levelId] !== false;

            if (entry.mesh.userData.materialType !== vol.materialType) {
                entry.mesh.userData.materialType = vol.materialType;
                const profile = getMaterialProfile(vol.materialType);
                entry.materials.forEach((mat) => applyMaterialProfile(mat, vol.materialType));
                updateGeometryWorldUVs(entry.mesh.geometry, entry.mesh.scale, profile.unitSize);
            }

            // Keep sibling solids on the same level, upper-level solids, and DB-hydrated bounds synced
            if (entry.mesh !== activeDraggedMesh) {
                syncMeshVerticalBounds(
                    entry,
                    vol.baseY ?? 0,
                    vol.height || INIT_SIZE,
                    vol.materialType
                );
                syncMeshHorizontalBounds(
                    entry,
                    vol.posX ?? 0,
                    vol.posZ ?? 0,
                    vol.width || INIT_SIZE,
                    vol.depth || INIT_SIZE,
                    vol.materialType
                );
            }
        });

        // Extend X/Z ground rulers and directional shadow frustum to cover all volumes
        const extentMeshes = Object.values(meshMapRef.current).map((e) => e.mesh).filter((m) => m.visible);
        if (siteEntryRef.current?.mesh?.visible) {
            extentMeshes.push(siteEntryRef.current.mesh);
        }
        rulerSystemRef.current?.updateExtent(extentMeshes);
        updateShadowBounds(dirLightRef.current, extentMeshes);
    }, [volumes, levels]);

    // ----------------------------------------------------------------
    // EFFECT 3: Selection Highlight (Neon Green Shell + Outer Cage) & Ruler Target
    // ----------------------------------------------------------------
    useEffect(() => {
        Object.entries(meshMapRef.current).forEach(([id, entry]) => {
            const isSelected = id === selectedId;

            // Wireframe edges: Selected is bright neon green, unselected is CAD yellow
            entry.edgesMat.color.set(isSelected ? SELECTED_HIGHLIGHT_COLOR : UNSELECTED_EDGE_COLOR);
            entry.edgesMat.needsUpdate = true;
        });

        // Position selection glow shell + outer cage + brackets & height ruler on the selected solid
        const selectedEntry = selectedId ? meshMapRef.current[selectedId] : null;
        if (selectedEntry && selectedEntry.mesh.visible) {
            selectionHighlightRef.current?.update(selectedEntry.mesh, SELECTED_HIGHLIGHT_COLOR);
            if (rulerSystemRef.current) {
                rulerSystemRef.current.setHeightVisible(true);
                rulerSystemRef.current.update(selectedEntry.mesh);
            }
        } else {
            selectionHighlightRef.current?.hide();
            if (rulerSystemRef.current) {
                rulerSystemRef.current.setHeightVisible(false);
            }
        }
    }, [selectedId, volumes, levels]);

    return (
        <Box
            ref={containerRef}
            w="100%"
            h="100%"
            position="relative"
            overflow="hidden"
            bg="black"
        />
    );
};

export default SimpleCubeViewer;
