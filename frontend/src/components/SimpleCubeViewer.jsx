import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { Box } from '@chakra-ui/react';
import { createFaceStretchController } from './faceStretching';
import { createFaceMaterial, applyMaterialProfile, updateGeometryWorldUVs, getMaterialProfile } from './cubeMaterials';
import { createRulerSystem } from './rulerHelper';

const INIT_SIZE = 4; // default initial dimensions (4m x 4m x 4m)

const SimpleCubeViewer = ({
    volumes = [],
    selectedId = null,
    onSelectVolume,
    onStatsUpdate
}) => {
    const containerRef = useRef(null);

    // Persistent Three.js scene references
    const sceneRef = useRef(null);
    const cameraRef = useRef(null);
    const rendererRef = useRef(null);
    const controlsRef = useRef(null);
    const faceControllerRef = useRef(null);
    const rulerSystemRef = useRef(null);
    const animFrameRef = useRef(null);

    // Map of live mesh objects keyed by volume id: { [id]: { mesh, materials, wireframe, edgesMat } }
    const meshMapRef = useRef({});

    // Keep props mirrored in refs for event callbacks
    const volumesRef = useRef(volumes);
    volumesRef.current = volumes;
    const selectedIdRef = useRef(selectedId);
    selectedIdRef.current = selectedId;
    const onSelectRef = useRef(onSelectVolume);
    onSelectRef.current = onSelectVolume;
    const onStatsRef = useRef(onStatsUpdate);
    onStatsRef.current = onStatsUpdate;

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

        // 2. Camera
        const camera = new THREE.PerspectiveCamera(45, cw / ch, 0.1, 1000);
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

        // 5. 80s Vector Grid
        const grid = new THREE.GridHelper(100, 100, 0xffff00, 0x1a472a);
        grid.position.y = 0;
        scene.add(grid);

        // 6. Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
        scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
        dirLight.position.set(20, 30, 25);
        dirLight.castShadow = true;
        scene.add(dirLight);

        const fillLight = new THREE.DirectionalLight(0xffff55, 0.6);
        fillLight.position.set(-20, 15, -20);
        scene.add(fillLight);

        // 7. Height & Z-Axis Ruler System
        const rulerSystem = createRulerSystem(scene);
        rulerSystemRef.current = rulerSystem;

        // 8. Face-Stretch Controller
        const faceController = createFaceStretchController({
            scene,
            camera,
            renderer,
            controls,
            onGeometryChange: (mesh) => {
                const id = mesh.userData.volumeId;
                mesh.geometry.computeBoundingBox();
                const box = mesh.geometry.boundingBox;
                const mw = (box.max.x - box.min.x) * mesh.scale.x;
                const mh = (box.max.y - box.min.y) * mesh.scale.y;
                const md = (box.max.z - box.min.z) * mesh.scale.z;

                // Sync wireframe edges
                const entry = meshMapRef.current[id];
                if (entry) {
                    entry.wireframe.geometry.dispose();
                    entry.wireframe.geometry = new THREE.EdgesGeometry(mesh.geometry);
                }

                // Ruler tracks the selected volume
                if (id === selectedIdRef.current) {
                    rulerSystemRef.current?.update(mesh);
                }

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

        const onPointerDown = (event) => {
            if (event.button !== 0) return;
            const isInside = getCanvasMouse(event, mouse);
            if (!isInside) return;

            // Volume Selection: Raycast against volume meshes
            raycaster.setFromCamera(mouse, camera);
            const meshList = Object.values(meshMapRef.current).map((entry) => entry.mesh);
            const hits = raycaster.intersectObjects(meshList, true);
            const volumeHit = hits.find(
                (h) => h.object.userData && h.object.userData.volumeId
            );

            if (volumeHit) {
                const clickedId = volumeHit.object.userData.volumeId;
                if (clickedId !== selectedIdRef.current) {
                    onSelectRef.current?.(clickedId);
                }
            }

            // Face stretching interaction
            faceController.handlePointerDown(mouse);
        };

        const onPointerMove = (event) => {
            const isInside = getCanvasMouse(event, mouse);
            if (!isInside && !faceController.isDragging()) {
                faceController.handleMouseOut();
                return;
            }
            faceController.handlePointerMove(mouse);
        };

        const onPointerUp = (event) => {
            if (event.button !== 0) return;
            if (faceController.isDragging()) {
                getCanvasMouse(event, mouse);
                faceController.handlePointerUp(mouse);
            }
        };

        const onPointerOut = (event) => {
            if (!event.relatedTarget && !faceController.isDragging()) {
                faceController.handleMouseOut();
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
            faceController.dispose();
            controls.dispose();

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

            mesh.scale.set(w, h, d);
            mesh.position.set(vol.posX ?? 0, h / 2, vol.posZ ?? 0);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.draggable = true;
            mesh.userData.volumeId = vol.id;
            mesh.userData.materialType = matType;

            // Initial world-space UV mapping
            updateGeometryWorldUVs(geom, mesh.scale, profile.unitSize);

            // 80s CAD vector wireframe outline
            const edgesGeom = new THREE.EdgesGeometry(geom);
            const edgesMat = new THREE.LineBasicMaterial({
                color: vol.id === selectedIdRef.current ? 0xff9900 : 0xfacc15,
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
                volume: w * h * d,
                baseArea: w * d
            });
        });

        // 3. Update material on existing volumes if changed in state
        volumes.forEach((vol) => {
            const entry = meshMapRef.current[vol.id];
            if (!entry) return;

            if (entry.mesh.userData.materialType !== vol.materialType) {
                entry.mesh.userData.materialType = vol.materialType;
                const profile = getMaterialProfile(vol.materialType);
                entry.materials.forEach((mat) => applyMaterialProfile(mat, vol.materialType));
                updateGeometryWorldUVs(entry.mesh.geometry, entry.mesh.scale, profile.unitSize);
            }
        });
    }, [volumes]);

    // ----------------------------------------------------------------
    // EFFECT 3: Selection Highlight (Amber / Orange) & Ruler Target
    // ----------------------------------------------------------------
    useEffect(() => {
        Object.entries(meshMapRef.current).forEach(([id, entry]) => {
            const isSelected = id === selectedId;

            // Wireframe: Selected is bright electric amber (0xff9900), unselected is yellow (0xfacc15)
            entry.edgesMat.color.set(isSelected ? 0xff9900 : 0xfacc15);
            entry.edgesMat.needsUpdate = true;

            // Material emissive glow on all faces of the selected volume
            entry.materials.forEach((mat) => {
                if (isSelected) {
                    mat.emissive.set(0xff8800);
                    mat.emissiveIntensity = 0.22;
                } else {
                    mat.emissive.set(0x000000);
                    mat.emissiveIntensity = 0;
                }
                mat.needsUpdate = true;
            });
        });

        // Ruler targets the selected volume
        if (selectedId && meshMapRef.current[selectedId]) {
            if (rulerSystemRef.current) {
                rulerSystemRef.current.group.visible = true;
                rulerSystemRef.current.update(meshMapRef.current[selectedId].mesh);
            }
        } else {
            if (rulerSystemRef.current) {
                rulerSystemRef.current.group.visible = false;
            }
        }
    }, [selectedId]);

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
