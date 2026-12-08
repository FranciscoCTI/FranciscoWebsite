import * as THREE from 'three';

// ----------------------------------------------------
// Revit-Style 3D Shape Handle (Push/Pull Grip Gizmo)
// ----------------------------------------------------
export function createGripHelper(scene) {
    const group = new THREE.Group();
    const handleColor = 0x0078D4; // Revit signature shape-handle blue

    const mat = new THREE.MeshBasicMaterial({
        color: handleColor,
        depthTest: false,
        transparent: true,
        opacity: 0.95
    });

    // Outward-pointing arrow cone
    const coneOut = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 16), mat);
    coneOut.position.y = 0.65;
    coneOut.renderOrder = 9999;

    // Inward-pointing arrow cone
    const coneIn = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 16), mat);
    coneIn.position.y = -0.65;
    coneIn.rotation.x = Math.PI;
    coneIn.renderOrder = 9999;

    // Central grip anchor sphere
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), mat);
    sphere.renderOrder = 9999;

    // Connecting shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 16), mat);
    shaft.renderOrder = 9999;

    group.add(coneOut, coneIn, sphere, shaft);
    group.renderOrder = 9999;
    group.visible = false;

    // Ensure grip helper never intercepts raycasting clicks
    group.raycast = () => { };
    group.traverse((child) => {
        child.raycast = () => { };
    });

    scene.add(group);
    return group;
}

export function ensureMultiMaterial(mesh) {
    if (Array.isArray(mesh.material)) return;
    const baseMat = mesh.material;
    const groupCount =
        mesh.geometry.groups && mesh.geometry.groups.length > 0
            ? mesh.geometry.groups.length
            : 6;
    mesh.material = Array.from({ length: groupCount }, () => baseMat.clone());
}

// Directional resize cursors
export function getCursorForAxis(axis) {
    if (axis === 'x') return 'ew-resize';
    if (axis === 'y') return 'ns-resize';
    return 'nwse-resize';
}

// Helper to calculate face center point, normal, and dominant axis
export function getFaceInfo(object, face) {
    object.geometry.computeBoundingBox();
    const box = object.geometry.boundingBox;
    const localNormal = face.normal;

    let axis = 'x';
    const absX = Math.abs(localNormal.x);
    const absY = Math.abs(localNormal.y);
    const absZ = Math.abs(localNormal.z);

    if (absX >= absY && absX >= absZ) axis = 'x';
    else if (absY >= absX && absY >= absZ) axis = 'y';
    else axis = 'z';

    const localCenter = new THREE.Vector3();
    if (axis === 'x') {
        localCenter.x = localNormal.x > 0 ? box.max.x : box.min.x;
        localCenter.y = (box.min.y + box.max.y) / 2;
        localCenter.z = (box.min.z + box.max.z) / 2;
    } else if (axis === 'y') {
        localCenter.x = (box.min.x + box.max.x) / 2;
        localCenter.y = localNormal.y > 0 ? box.max.y : box.min.y;
        localCenter.z = (box.min.z + box.max.z) / 2;
    } else {
        localCenter.x = (box.min.x + box.max.x) / 2;
        localCenter.y = (box.min.y + box.max.y) / 2;
        localCenter.z = localNormal.z > 0 ? box.max.z : box.min.z;
    }

    const worldCenter = localCenter.clone().applyMatrix4(object.matrixWorld);
    const worldNormal = localNormal.clone().transformDirection(object.matrixWorld).normalize();

    return { worldCenter, worldNormal, axis, localNormal };
}

// Create Stretchable Box
export function createStretchableBox(
    scene,
    pos = { x: 27, y: 3, z: -28 },
    scale = { x: 6, y: 6, z: 6 },
    color = 0xdc143c,
    name = 'STRETCH_BOX'
) {
    // Multi-material with 6 materials (one for each face: +X, -X, +Y, -Y, +Z, -Z)
    const materials = Array.from({ length: 6 }, () =>
        new THREE.MeshPhongMaterial({ color: color, shininess: 30 })
    );

    const box = new THREE.Mesh(new THREE.BoxGeometry(), materials);
    box.position.set(pos.x, pos.y, pos.z);
    box.scale.set(scale.x, scale.y, scale.z);
    box.castShadow = true;
    box.receiveShadow = true;
    box.userData.draggable = true;
    box.userData.name = name;

    scene.add(box);
    return box;
}

// Create Stretchable Cylinder
export function createStretchableCylinder(
    scene,
    pos = { x: 38, y: 3.5, z: -6 },
    radius = 2.5,
    height = 7,
    color = 0x8b5cf6,
    name = 'STRETCH_CYLINDER'
) {
    // Multi-material for cylinder (side tube, top cap, bottom cap)
    const materials = Array.from({ length: 3 }, () =>
        new THREE.MeshPhongMaterial({ color: color, shininess: 30 })
    );

    const cylinder = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 32),
        materials
    );
    cylinder.position.set(pos.x, pos.y, pos.z);
    cylinder.castShadow = true;
    cylinder.receiveShadow = true;
    cylinder.userData.draggable = true;
    cylinder.userData.name = name;

    scene.add(cylinder);
    return cylinder;
}

// ----------------------------------------------------
// Controller for Solid Face Grabbing & Stretching
// ----------------------------------------------------
export function createFaceStretchController({
    scene,
    camera,
    renderer,
    controls,
    onGeometryChange,
    snapStep = 0,
    minSize = 0.1,
    getObstacles = null,
    getContainmentBounds = null,
    getOuterBounds = null,
    canStretchMesh = null
}) {
    const selectionColor = 0x2563eb;
    const gripHelper = createGripHelper(scene);

    const raycaster = new THREE.Raycaster();
    const dragPlane = new THREE.Plane();

    let draggable = null;
    let selectedElementColor = null;
    let selectedElementEmissive = null;
    let selectedMaterialIndex = null;
    let selectedFaceNormal = null;
    let selectedFaceLocalNormal = null;
    let selectedAxis = null;
    let selectedFaceInitialCoord = 0;
    let selectedFaceOppositeCoord = 0;
    let initialHitPoint = new THREE.Vector3();
    let initialPositions = null;

    function setCursor(cursor) {
        if (renderer && renderer.domElement) {
            renderer.domElement.style.cursor = cursor;
        }
    }

    function updateGripPosition() {
        if (!draggable || !selectedFaceLocalNormal || !selectedAxis) return;
        const box = draggable.geometry.boundingBox;
        const localCenter = new THREE.Vector3();

        if (selectedAxis === 'x') {
            localCenter.x = selectedFaceLocalNormal.x > 0 ? box.max.x : box.min.x;
            localCenter.y = (box.min.y + box.max.y) / 2;
            localCenter.z = (box.min.z + box.max.z) / 2;
        } else if (selectedAxis === 'y') {
            localCenter.x = (box.min.x + box.max.x) / 2;
            localCenter.y = selectedFaceLocalNormal.y > 0 ? box.max.y : box.min.y;
            localCenter.z = (box.min.z + box.max.z) / 2;
        } else {
            localCenter.x = (box.min.x + box.max.x) / 2;
            localCenter.y = (box.min.y + box.max.y) / 2;
            localCenter.z = selectedFaceLocalNormal.z > 0 ? box.max.z : box.min.z;
        }

        draggable.updateMatrixWorld();
        gripHelper.position.copy(localCenter.applyMatrix4(draggable.matrixWorld));
    }

    function getMeshWorldAABB(mesh) {
        mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox;
        return {
            x: { min: mesh.position.x + b.min.x * mesh.scale.x, max: mesh.position.x + b.max.x * mesh.scale.x },
            y: { min: mesh.position.y + b.min.y * mesh.scale.y, max: mesh.position.y + b.max.y * mesh.scale.y },
            z: { min: mesh.position.z + b.min.z * mesh.scale.z, max: mesh.position.z + b.max.z * mesh.scale.z }
        };
    }

    function overlapsPerpendicular(boxA, boxB, axis, eps = 1e-4) {
        for (const ax of ['x', 'y', 'z']) {
            if (ax === axis) continue;
            if (boxA[ax].max <= boxB[ax].min + eps || boxA[ax].min >= boxB[ax].max - eps) {
                return false;
            }
        }
        return true;
    }

    // Prevent the moving face from crossing into any other obstacle volume
    function getCollisionMaxWorldSpan(axisScale, outwardDir) {
        if (!getObstacles) return Infinity;
        const obstacles = getObstacles(draggable, selectedAxis);
        if (!obstacles || obstacles.length === 0) return Infinity;

        const eps = 1e-4;
        const dragBox = getMeshWorldAABB(draggable);
        const initialFaceWorld = draggable.position[selectedAxis] + selectedFaceInitialCoord * axisScale;
        const oppositeWorld = draggable.position[selectedAxis] + selectedFaceOppositeCoord * axisScale;

        let maxSpan = Infinity;
        for (const obsMesh of obstacles) {
            if (!obsMesh || !obsMesh.geometry) continue;
            const obsBox = getMeshWorldAABB(obsMesh);
            if (!overlapsPerpendicular(dragBox, obsBox, selectedAxis, eps)) continue;

            if (outwardDir > 0) {
                if (obsBox[selectedAxis].min >= initialFaceWorld - eps) {
                    maxSpan = Math.min(maxSpan, obsBox[selectedAxis].min - oppositeWorld);
                }
            } else {
                if (obsBox[selectedAxis].max <= initialFaceWorld + eps) {
                    maxSpan = Math.min(maxSpan, oppositeWorld - obsBox[selectedAxis].max);
                }
            }
        }
        return maxSpan;
    }

    function getContainmentMinWorldSpan(axisScale, outwardDir) {
        if (!getContainmentBounds) return minSize;
        const bounds = getContainmentBounds(draggable);
        if (!bounds || !bounds[selectedAxis]) return minSize;

        const oppositeWorld = draggable.position[selectedAxis] + selectedFaceOppositeCoord * axisScale;
        if (outwardDir > 0) {
            return Math.max(minSize, bounds[selectedAxis].max - oppositeWorld);
        }
        return Math.max(minSize, oppositeWorld - bounds[selectedAxis].min);
    }

    // Prevent a solid from stretching outside an enclosing outer boundary (e.g. Site)
    function getOuterMaxWorldSpan(axisScale, outwardDir) {
        if (!getOuterBounds) return Infinity;
        const bounds = getOuterBounds(draggable, selectedAxis);
        if (!bounds || !bounds[selectedAxis]) return Infinity;

        const oppositeWorld = draggable.position[selectedAxis] + selectedFaceOppositeCoord * axisScale;
        if (outwardDir > 0) {
            return Math.max(minSize, bounds[selectedAxis].max - oppositeWorld);
        }
        return Math.max(minSize, oppositeWorld - bounds[selectedAxis].min);
    }

    function resizeFace1(mouseVec) {
        if (!draggable || !selectedFaceNormal || !selectedAxis) return;

        raycaster.setFromCamera(mouseVec, camera);

        const hitPoint = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

        const worldDelta = new THREE.Vector3().subVectors(hitPoint, initialHitPoint);

        // Transform world drag delta into local mesh coordinates
        const invRotation = draggable.quaternion.clone().invert();
        const localDeltaVec = worldDelta.applyQuaternion(invRotation);
        const axisScale = draggable.scale[selectedAxis] || 1;
        const outwardDir = selectedFaceLocalNormal[selectedAxis] > 0 ? 1 : -1;
        const maxCollisionSpan = Math.min(
            getCollisionMaxWorldSpan(axisScale, outwardDir),
            getOuterMaxWorldSpan(axisScale, outwardDir)
        );
        const minContainSpan = getContainmentMinWorldSpan(axisScale, outwardDir);

        let snappedTargetCoord = null;
        if (snapStep > 0) {
            const initialWorldSpan = Math.abs(selectedFaceInitialCoord - selectedFaceOppositeCoord) * axisScale;
            const outwardWorldDelta = localDeltaVec[selectedAxis] * outwardDir;
            const rawWorldSpan = initialWorldSpan + outwardWorldDelta;
            let snappedWorldSpan = Math.round(rawWorldSpan / snapStep) * snapStep;
            if (maxCollisionSpan < Infinity) {
                const maxSnapped = Math.floor((maxCollisionSpan + 1e-4) / snapStep) * snapStep;
                snappedWorldSpan = Math.min(snappedWorldSpan, maxSnapped);
            }
            const minSnapped = Math.ceil((minContainSpan - 1e-4) / snapStep) * snapStep;
            snappedWorldSpan = Math.max(minSize, minSnapped, snappedWorldSpan);
            snappedTargetCoord = selectedFaceOppositeCoord + outwardDir * (snappedWorldSpan / axisScale);
        }

        const localDelta = localDeltaVec[selectedAxis] / axisScale;
        const axisIndex = selectedAxis === 'x' ? 0 : (selectedAxis === 'y' ? 1 : 2);
        const positions = draggable.geometry.attributes.position;
        let geometryChanged = false;

        for (let i = 0; i < positions.count; i++) {
            const originalCoord = initialPositions[i * 3 + axisIndex];

            // Is this vertex on the selected face?
            if (Math.abs(originalCoord - selectedFaceInitialCoord) < 0.001) {
                let targetCoord;
                if (snappedTargetCoord !== null) {
                    targetCoord = snappedTargetCoord;
                } else {
                    targetCoord = originalCoord + localDelta;
                    const maxLocalSpan = maxCollisionSpan < Infinity ? maxCollisionSpan / axisScale : Infinity;
                    if (outwardDir > 0) {
                        targetCoord = Math.max(selectedFaceOppositeCoord + minSize, targetCoord);
                        if (maxLocalSpan < Infinity) {
                            targetCoord = Math.min(selectedFaceOppositeCoord + maxLocalSpan, targetCoord);
                        }
                    } else {
                        targetCoord = Math.min(selectedFaceOppositeCoord - minSize, targetCoord);
                        if (maxLocalSpan < Infinity) {
                            targetCoord = Math.max(selectedFaceOppositeCoord - maxLocalSpan, targetCoord);
                        }
                    }
                }

                const currentCoord =
                    selectedAxis === 'x'
                        ? positions.getX(i)
                        : selectedAxis === 'y'
                            ? positions.getY(i)
                            : positions.getZ(i);

                if (Math.abs(currentCoord - targetCoord) > 1e-6) {
                    geometryChanged = true;
                    if (selectedAxis === 'x') {
                        positions.setX(i, targetCoord);
                    } else if (selectedAxis === 'y') {
                        positions.setY(i, targetCoord);
                    } else if (selectedAxis === 'z') {
                        positions.setZ(i, targetCoord);
                    }
                }
            }
        }

        if (!geometryChanged) return;

        positions.needsUpdate = true;
        draggable.geometry.computeBoundingBox();
        draggable.geometry.computeBoundingSphere();

        // Keep the Revit shape handle pinned to the moving face
        updateGripPosition();

        if (onGeometryChange) {
            onGeometryChange(draggable);
        }
    }

    function dropDraggable(mouseVec = null) {
        if (!draggable) return;

        const droppedMesh = draggable;

        // Revert face color back to original
        if (Array.isArray(draggable.material) && selectedMaterialIndex !== null) {
            const mat = draggable.material[selectedMaterialIndex];
            mat.color.set(selectedElementColor);
            if (mat.emissive && selectedElementEmissive !== null) {
                mat.emissive.set(selectedElementEmissive);
            }
        } else if (draggable.material && selectedElementColor !== null) {
            draggable.material.color.set(selectedElementColor);
            if (draggable.material.emissive && selectedElementEmissive !== null) {
                draggable.material.emissive.set(selectedElementEmissive);
            }
        }

        selectedElementColor = null;
        selectedElementEmissive = null;
        selectedMaterialIndex = null;
        draggable = null;
        selectedFaceNormal = null;
        selectedFaceLocalNormal = null;
        selectedAxis = null;
        initialPositions = null;

        if (controls) controls.enabled = true;

        if (mouseVec) {
            const hit = findBestHandleHit(mouseVec);
            if (hit) {
                const info = getFaceInfo(hit.object, hit.face);
                gripHelper.position.copy(info.worldCenter);
                gripHelper.quaternion.setFromUnitVectors(
                    new THREE.Vector3(0, 1, 0),
                    info.worldNormal
                );
                gripHelper.visible = true;
                setCursor(getCursorForAxis(info.axis));
                return;
            }
        }

        gripHelper.visible = false;
        setCursor('default');

        if (onGeometryChange && droppedMesh) {
            onGeometryChange(droppedMesh);
        }
    }

    function startDragging(hit, mouseVec) {
        draggable = hit.object;

        if (!draggable.userData.isSite) {
            ensureMultiMaterial(draggable);

            selectedMaterialIndex =
                hit.face.materialIndex !== undefined ? hit.face.materialIndex : null;

            if (selectedMaterialIndex !== null && Array.isArray(draggable.material)) {
                const mat = draggable.material[selectedMaterialIndex];
                selectedElementColor = mat.color.getHex();
                mat.color.set(selectionColor);
                if (mat.emissive) {
                    selectedElementEmissive = mat.emissive.getHex();
                    mat.emissive.set(0x1d4ed8);
                }
            } else if (draggable.material && draggable.material.color) {
                selectedElementColor = draggable.material.color.getHex();
                draggable.material.color.set(selectionColor);
                if (draggable.material.emissive) {
                    selectedElementEmissive = draggable.material.emissive.getHex();
                    draggable.material.emissive.set(0x1d4ed8);
                }
            }
        } else {
            selectedMaterialIndex = null;
            selectedElementColor = null;
            selectedElementEmissive = null;
        }

        const info = getFaceInfo(draggable, hit.face);
        selectedFaceLocalNormal = info.localNormal.clone();
        selectedFaceNormal = info.worldNormal.clone();
        selectedAxis = info.axis;

        gripHelper.position.copy(info.worldCenter);
        gripHelper.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            info.worldNormal
        );
        gripHelper.visible = true;
        setCursor(getCursorForAxis(selectedAxis));

        draggable.geometry.computeBoundingBox();
        const box = draggable.geometry.boundingBox;

        selectedFaceInitialCoord =
            selectedFaceLocalNormal[selectedAxis] > 0
                ? box.max[selectedAxis]
                : box.min[selectedAxis];
        selectedFaceOppositeCoord =
            selectedFaceLocalNormal[selectedAxis] > 0
                ? box.min[selectedAxis]
                : box.max[selectedAxis];

        initialPositions = draggable.geometry.attributes.position.array.slice();

        if (selectedAxis === 'y') {
            const cameraDir = new THREE.Vector3();
            camera.getWorldDirection(cameraDir);
            cameraDir.y = 0;
            cameraDir.normalize();
            dragPlane.setFromNormalAndCoplanarPoint(cameraDir, hit.point);
        } else {
            dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), hit.point);
        }

        initialHitPoint = new THREE.Vector3();
        raycaster.setFromCamera(mouseVec, camera);
        if (!raycaster.ray.intersectPlane(dragPlane, initialHitPoint)) {
            initialHitPoint.copy(hit.point);
        }

        // Disable orbit controls while actively resizing a face
        if (controls) controls.enabled = false;
        return true;
    }

    function isSolidFaceDraggable(hit) {
        if (!hit || !hit.object.visible || !hit.object.userData.draggable || !hit.face) {
            return false;
        }
        if (hit.object.userData.isSite) return false;
        if (canStretchMesh && !canStretchMesh(hit.object)) return false;
        return true;
    }

    // Detect hover/click near any of the 4 border segment midpoints of the flat Site plane,
    // regardless of camera angle.
    function findSiteBorderHit(mouseVec) {
        const siteMesh = scene.children.find(
            (obj) => obj.visible && obj.userData && obj.userData.isSite && obj.userData.draggable
        );
        if (!siteMesh || !siteMesh.geometry) return null;

        raycaster.setFromCamera(mouseVec, camera);
        const sitePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -siteMesh.position.y);
        const planeHit = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(sitePlane, planeHit)) return null;

        siteMesh.geometry.computeBoundingBox();
        const b = siteMesh.geometry.boundingBox;
        const minX = siteMesh.position.x + b.min.x * siteMesh.scale.x;
        const maxX = siteMesh.position.x + b.max.x * siteMesh.scale.x;
        const minZ = siteMesh.position.z + b.min.z * siteMesh.scale.z;
        const maxZ = siteMesh.position.z + b.max.z * siteMesh.scale.z;
        const midX = (minX + maxX) / 2;
        const midZ = (minZ + maxZ) / 2;
        const y = siteMesh.position.y;

        const borders = [
            { center: new THREE.Vector3(maxX, y, midZ), normal: new THREE.Vector3(1, 0, 0) },
            { center: new THREE.Vector3(minX, y, midZ), normal: new THREE.Vector3(-1, 0, 0) },
            { center: new THREE.Vector3(midX, y, maxZ), normal: new THREE.Vector3(0, 0, 1) },
            { center: new THREE.Vector3(midX, y, minZ), normal: new THREE.Vector3(0, 0, -1) }
        ];

        const HOVER_RADIUS = 2.4;
        let closest = null;
        let closestDist = Infinity;
        for (const border of borders) {
            const dist = planeHit.distanceTo(border.center);
            if (dist <= HOVER_RADIUS && dist < closestDist) {
                closestDist = dist;
                closest = border;
            }
        }

        if (!closest) return null;

        return {
            object: siteMesh,
            point: planeHit,
            face: { normal: closest.normal, materialIndex: null }
        };
    }

    function findBestHandleHit(mouseVec) {
        raycaster.setFromCamera(mouseVec, camera);
        const found = raycaster.intersectObjects(scene.children, true);
        const solidHit = found.find(isSolidFaceDraggable);
        if (solidHit) return solidHit;

        return findSiteBorderHit(mouseVec);
    }

    function handlePointerDown(mouseVec) {
        const hit = findBestHandleHit(mouseVec);
        if (hit) {
            return startDragging(hit, mouseVec);
        }

        return false;
    }

    function handlePointerMove(mouseVec) {
        if (draggable !== null) {
            setCursor(getCursorForAxis(selectedAxis));
            resizeFace1(mouseVec);
        } else {
            const hit = findBestHandleHit(mouseVec);
            if (hit) {
                const info = getFaceInfo(hit.object, hit.face);
                gripHelper.position.copy(info.worldCenter);
                gripHelper.quaternion.setFromUnitVectors(
                    new THREE.Vector3(0, 1, 0),
                    info.worldNormal
                );
                gripHelper.visible = true;
                setCursor(getCursorForAxis(info.axis));
            } else {
                gripHelper.visible = false;
                setCursor('default');
            }
        }
    }

    function handlePointerUp(mouseVec = null) {
        if (draggable !== null) {
            dropDraggable(mouseVec);
            return true;
        }
        return false;
    }

    function handleClick(mouseVec) {
        // If we are currently stretching a face, dropping it consumes the click
        if (draggable !== null) {
            dropDraggable(mouseVec);
            return true;
        }

        return handlePointerDown(mouseVec);
    }

    function handleMouseOut() {
        if (!draggable) {
            gripHelper.visible = false;
            setCursor('default');
        }
    }

    function isDragging() {
        return draggable !== null;
    }

    function dispose() {
        if (draggable) dropDraggable();
        if (gripHelper && gripHelper.parent) {
            gripHelper.parent.remove(gripHelper);
        }
    }

    return {
        gripHelper,
        handleClick,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        handleMouseMove: handlePointerMove,
        handleMouseOut,
        isDragging,
        getActiveMesh: () => draggable,
        dropDraggable,
        dispose
    };

}
