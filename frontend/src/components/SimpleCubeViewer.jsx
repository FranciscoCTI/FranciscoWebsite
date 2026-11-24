import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { Box } from '@chakra-ui/react';
import { createFaceStretchController } from './faceStretching';
import { createFaceMaterial, applyMaterialProfile, updateGeometryWorldUVs, getMaterialProfile } from './cubeMaterials';
import { createRulerSystem } from './rulerHelper';

const SimpleCubeViewer = ({
    cubeSize = { width: 4, height: 4, depth: 4 },
    materialType = 'stone',
    onStatsUpdate
}) => {
    const containerRef = useRef(null);
    const cubeMeshRef = useRef(null);
    const materialTypeRef = useRef(materialType);
    materialTypeRef.current = materialType;

    // React to dynamic material changes from dropdown
    useEffect(() => {
        if (!cubeMeshRef.current) return;
        const cube = cubeMeshRef.current;
        if (Array.isArray(cube.material)) {
            cube.material.forEach((mat) => {
                applyMaterialProfile(mat, materialType);
            });
        }
        // Re-apply world UVs with the new material's unit size
        const profile = getMaterialProfile(materialType);
        updateGeometryWorldUVs(cube.geometry, cube.scale, profile.unitSize);
    }, [materialType]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        // 1. Scene - 80s retro black
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x000000);

        // 2. Camera
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        camera.position.set(10, 8, 12);
        camera.lookAt(0, cubeSize.height / 2, 0);

        // 3. Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);

        // 4. Controls
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controls.target.set(0, cubeSize.height / 2, 0);

        // 5. 80s Vector Grid (Yellow axes + dark green grid lines)
        const gridHelper = new THREE.GridHelper(40, 40, 0xffff00, 0x1a472a);
        gridHelper.position.y = 0;
        scene.add(gridHelper);

        // 6. Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
        dirLight.position.set(15, 25, 20);
        dirLight.castShadow = true;
        scene.add(dirLight);

        const fillLight = new THREE.DirectionalLight(0xffff55, 0.6);
        fillLight.position.set(-15, 10, -15);
        scene.add(fillLight);

        // 7. Multi-Material Stretchable Cube with selected material
        const materials = Array.from({ length: 6 }, () =>
            createFaceMaterial(materialTypeRef.current)
        );

        const cubeGeometry = new THREE.BoxGeometry();
        const cube = new THREE.Mesh(cubeGeometry, materials);
        cube.scale.set(cubeSize.width, cubeSize.height, cubeSize.depth);
        cube.position.set(0, cubeSize.height / 2, 0);
        cube.castShadow = true;
        cube.receiveShadow = true;
        cube.userData.draggable = true;
        cube.userData.name = 'PROTOTYPE_CUBE';
        cubeMeshRef.current = cube;

        // Initial world-space UV mapping so elements are real-world sized from the start
        const initProfile = getMaterialProfile(materialTypeRef.current);
        updateGeometryWorldUVs(cubeGeometry, cube.scale, initProfile.unitSize);

        // 80s CAD vector wireframe outline (yellow for clear contrast on all materials)
        const edgesGeometry = new THREE.EdgesGeometry(cubeGeometry);
        const edgesMaterial = new THREE.LineBasicMaterial({
            color: 0xfacc15,
            linewidth: 2
        });
        const wireframeEdges = new THREE.LineSegments(edgesGeometry, edgesMaterial);
        cube.add(wireframeEdges);

        scene.add(cube);

        // 8. Retro 80s Yellow Ruler System (Height / Z-axis in meters)
        const rulerSystem = createRulerSystem(scene);
        rulerSystem.update(cube);

        // 9. Face Grabbing & Stretching Controller
        const faceController = createFaceStretchController({
            scene,
            camera,
            renderer,
            controls,
            onGeometryChange: (mesh) => {
                mesh.geometry.computeBoundingBox();
                const box = mesh.geometry.boundingBox;
                const w = (box.max.x - box.min.x) * mesh.scale.x;
                const h = (box.max.y - box.min.y) * mesh.scale.y;
                const d = (box.max.z - box.min.z) * mesh.scale.z;

                // Sync wireframe edges with stretched geometry
                wireframeEdges.geometry.dispose();
                wireframeEdges.geometry = new THREE.EdgesGeometry(mesh.geometry);

                // Update world-space UVs so texture elements stay real-world sized after stretch
                const profile = getMaterialProfile(materialTypeRef.current);
                updateGeometryWorldUVs(mesh.geometry, mesh.scale, profile.unitSize);

                // Sync yellow ruler and meter measurements in real time
                rulerSystem.update(mesh);

                if (onStatsUpdate) {
                    onStatsUpdate({
                        width: w,
                        height: h,
                        depth: d,
                        volume: w * h * d,
                        baseArea: w * d
                    });
                }
            }
        });

        // 10. Pointer Event Handlers for Face Grabbing
        const canvas = renderer.domElement;
        const mouse = new THREE.Vector2();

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

            // Only starts dragging if clicked on a draggable face (and pauses OrbitControls)
            faceController.handlePointerDown(mouse);
        };

        const onPointerMove = (event) => {
            const isInside = getCanvasMouse(event, mouse);

            if (!isInside && !faceController.isDragging()) {
                faceController.handleMouseOut();
                return;
            }

            // Stretches face while button is held; shows hover grip when button is not held
            faceController.handlePointerMove(mouse);
        };

        const onPointerUp = (event) => {
            if (event.button !== 0) return;
            // Stops stretching immediately when left button is released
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

        // 11. Animation Loop
        let animationFrameId;
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);

            controls.update();
            renderer.render(scene, camera);
        };
        animate();

        // 12. Resize Handling via ResizeObserver
        const handleResize = () => {
            if (!container) return;
            const newWidth = container.clientWidth;
            const newHeight = container.clientHeight;
            if (newWidth === 0 || newHeight === 0) return;

            camera.aspect = newWidth / newHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(newWidth, newHeight);
        };

        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);
        window.addEventListener('resize', handleResize);

        // 13. Cleanup
        return () => {
            cancelAnimationFrame(animationFrameId);
            resizeObserver.disconnect();
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('mouseout', onPointerOut);
            rulerSystem.dispose();
            faceController.dispose();
            controls.dispose();
            cubeGeometry.dispose();
            materials.forEach((m) => m.dispose());
            edgesGeometry.dispose();
            edgesMaterial.dispose();
            cubeMeshRef.current = null;
            if (container && renderer.domElement) {
                container.removeChild(renderer.domElement);
            }
            renderer.dispose();
        };
    }, [cubeSize.width, cubeSize.height, cubeSize.depth]);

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
