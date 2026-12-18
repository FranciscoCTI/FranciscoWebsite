import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Select,
    Button,
    Input,
    Checkbox
} from '@chakra-ui/react';
import { useUser } from '@clerk/clerk-react';
import { useTranslation } from 'react-i18next';
import { detectGeoLanguage, SUPPORTED_LANGUAGES, setPrototypeLanguage } from '../i18n';
import SimpleCubeViewer from '../components/SimpleCubeViewer';
import CadPieChart from '../components/CadPieChart';
import PrototypeProjectMap from '../components/PrototypeProjectMap';
import PrototypeFeedback from '../components/PrototypeFeedback';
import { useHouseStore } from '../store/house';

const DEFAULT_LEVELS = [
    { id: 'level-1', name: 'LEVEL 1', elevation: 0, height: 4, visible: true },
    { id: 'level-2', name: 'LEVEL 2', elevation: 4, height: 4, visible: true }
];

const DEFAULT_VOLUMES = [
    {
        id: 'vol-1',
        levelId: 'level-1',
        name: 'VOLUME 1',
        materialType: 'concrete',
        use: 'living',
        posX: 0,
        posZ: 0,
        baseY: 0,
        maxX: 2,
        maxY: 4,
        width: 4,
        height: 4,
        depth: 4,
        volume: 64,
        baseArea: 16
    }
];

const LEGACY_CONSTRUCTION_MAP = {
    stone: 'concrete',
    brick: 'traditional_brick',
    wood: 'drywall',
    earth: 'rammed_earth',
    steel: 'industrial_steel'
};

const normalizeConstructionType = (type) => LEGACY_CONSTRUCTION_MAP[type] || type || 'concrete';

const CONSTRUCTION_OPTIONS = [
    { value: 'concrete', label: 'CONCRETE' },
    { value: 'confined_masonry', label: 'CONFINED MASONRY' },
    { value: 'drywall', label: 'DRYWALL' },
    { value: 'light_steel', label: 'LIGHTSTEEL' },
    { value: 'industrial_steel', label: 'INDUSTRIAL STEEL' },
    { value: 'traditional_brick', label: 'TRADITIONAL BRICK' },
    { value: 'rammed_earth', label: 'RAMMED EARTH' }
];

const USE_OPTIONS = ['living', 'dining', 'bedroom', 'office', 'bathroom', 'playroom', 'kitchen', 'circulation', 'storage'];

const DEFAULT_SITE = {
    id: 'site-1',
    visible: true,
    width: 24,
    depth: 24,
    area: 576,
    posX: 0,
    posZ: 0,
    frontSide: 'south'
};

const PrototypePage = () => {
    const { t, i18n } = useTranslation();
    const activeLang = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2);
    const { user, isLoaded } = useUser();

    useEffect(() => {
        detectGeoLanguage();
    }, []);
    const activeUserId = user?.id || 'default-user';
    const isSignedIn = Boolean(isLoaded && user?.id);
    const userEmail = user?.primaryEmailAddress?.emailAddress?.toLowerCase() || '';
    const isAdmin = isLoaded && userEmail === 'franciscofcch@gmail.com';
    const canAddMultipleProjects = isAdmin || (isLoaded && !isSignedIn);
    const clerkUserName = isLoaded && user
        ? (user.fullName || user.firstName || user.username || user.primaryEmailAddress?.emailAddress || null)
        : null;
    const { houses, currentHouse, setCurrentHouse, fetchHouses, createHouse, saveHouse, removeHouse, loading, saving } = useHouseStore();
    const hasLoadedFromDbRef = useRef(false);
    const isHydratingRef = useRef(false);
    const [saveStatus, setSaveStatus] = useState('IDLE');
    const [viewMode, setViewMode] = useState('map');
    const mapCameraRef = useRef(null);
    const [houseName, setHouseName] = useState('My House');
    const [projectLocation, setProjectLocation] = useState(null);
    const [levels, setLevels] = useState(DEFAULT_LEVELS);
    const levelsRef = useRef(levels);
    levelsRef.current = levels;
    const [selectedLevelId, setSelectedLevelId] = useState('level-1');

    const [volumes, setVolumes] = useState(DEFAULT_VOLUMES);
    const volumesRef = useRef(volumes);
    volumesRef.current = volumes;
    const [selectedId, setSelectedId] = useState('vol-1');
    const [moveMode, setMoveMode] = useState(false);
    const [activeTab, setActiveTab] = useState('house');
    const [site, setSite] = useState(DEFAULT_SITE);

    const hydrateFromDoc = useCallback((doc) => {
        isHydratingRef.current = true;
        setCurrentHouse(doc || null);
        if (doc) {
            setHouseName(doc.name || 'My House');
            if (Array.isArray(doc.levels) && doc.levels.length > 0) {
                setLevels(doc.levels);
                setSelectedLevelId(doc.levels[0].id);
            } else {
                setLevels(DEFAULT_LEVELS);
                setSelectedLevelId('level-1');
            }
            if (Array.isArray(doc.volumes)) {
                setVolumes(doc.volumes);
                setSelectedId(doc.volumes[0]?.id || null);
            } else {
                setVolumes(DEFAULT_VOLUMES);
                setSelectedId('vol-1');
            }
            setSite(doc.site ? { ...DEFAULT_SITE, ...doc.site } : DEFAULT_SITE);
            if (Array.isArray(doc.location?.coordinates) && doc.location.coordinates.length === 2) {
                setProjectLocation({ lat: doc.location.coordinates[1], lng: doc.location.coordinates[0] });
            } else {
                setProjectLocation(null);
            }
            setSaveStatus('SYNCED');
        } else {
            setHouseName('My House');
            setLevels(DEFAULT_LEVELS);
            setSelectedLevelId('level-1');
            setVolumes(DEFAULT_VOLUMES);
            setSelectedId('vol-1');
            setSite(DEFAULT_SITE);
            setProjectLocation(null);
            setSaveStatus('IDLE');
        }
    }, [setCurrentHouse]);

    const isOwnProject = !currentHouse || currentHouse.userId === activeUserId;


    const isReadOnly = !isOwnProject;

    // Load all saved house projects from MongoDB so everyone can view them
    useEffect(() => {
        if (!isLoaded) return;
        let active = true;
        hasLoadedFromDbRef.current = false;

        const loadHouse = async () => {
            const res = await fetchHouses();
            if (!active) return;
            const list = res?.datum || [];
            const ownDoc = list.find((h) => h.userId === activeUserId) || null;
            const doc = ownDoc || list[0] || null;
            hydrateFromDoc(doc);
            hasLoadedFromDbRef.current = true;
        };
        loadHouse();
        return () => { active = false; };
    }, [isLoaded, isSignedIn, activeUserId, fetchHouses, hydrateFromDoc]);

    // Auto-save only when editing the signed-in user's own project
    useEffect(() => {
        if (!isLoaded || !hasLoadedFromDbRef.current || isReadOnly) return;
        if (isHydratingRef.current) {
            isHydratingRef.current = false;
            return;
        }
        setSaveStatus('UNSAVED');
        const timer = setTimeout(async () => {
            const locationPayload = projectLocation
                ? { location: { type: 'Point', coordinates: [projectLocation.lng, projectLocation.lat] } }
                : {};
            const res = await saveHouse({
                userId: activeUserId,
                userName: clerkUserName || '',
                name: houseName.trim() || 'My House',
                levels,
                volumes,
                site,
                ...locationPayload
            });
            setSaveStatus(res?.success ? 'SYNCED' : 'ERROR');
        }, 800);
        return () => clearTimeout(timer);
    }, [isLoaded, isReadOnly, activeUserId, clerkUserName, houseName, levels, volumes, site, projectLocation, saveHouse]);

    const handleManualSave = async () => {
        if (!isLoaded || isReadOnly) return;
        const locationPayload = projectLocation
            ? { location: { type: 'Point', coordinates: [projectLocation.lng, projectLocation.lat] } }
            : {};
        const res = await saveHouse({
            userId: activeUserId,
            userName: clerkUserName || '',
            name: houseName.trim() || 'My House',
            levels,
            volumes,
            site,
            ...locationPayload
        });
        setSaveStatus(res?.success ? 'SYNCED' : 'ERROR');
    };

    const handleSelectHouseOnMap = (doc) => {
        if (!doc || doc._id === currentHouse?._id) return;
        hydrateFromDoc(doc);
    };

    const handleMapLocationChange = (loc, targetHouse) => {
        if (!targetHouse) {

            hydrateFromDoc(null);
            isHydratingRef.current = false;
            setProjectLocation(loc);
            return;
        }
        if (targetHouse.userId !== activeUserId) return;
        if (targetHouse._id !== currentHouse?._id) {
            hydrateFromDoc(targetHouse);
            isHydratingRef.current = false;
        }
        setProjectLocation(loc);
    };

    const handleCreateAdminProject = async (loc) => {
        if (!canAddMultipleProjects || !loc) return;
        const nextIndex = houses.filter((h) => h.userId === activeUserId).length + 1;
        const res = await createHouse({
            userId: activeUserId,
            userName: clerkUserName || '',
            name: `Project ${nextIndex}`,
            levels: DEFAULT_LEVELS,
            volumes: DEFAULT_VOLUMES,
            site: DEFAULT_SITE,
            location: { type: 'Point', coordinates: [loc.lng, loc.lat] }
        });
        if (res?.success && res.data) {
            hydrateFromDoc(res.data);
        } else {
            setSaveStatus('ERROR');
        }
    };

    const canRemoveCurrentProject = Boolean(currentHouse?._id && (isAdmin || isOwnProject));

    const handleRemoveCurrentProject = async () => {
        if (!canRemoveCurrentProject || !currentHouse?._id) return;
        const res = await removeHouse(currentHouse._id);
        if (res?.success) {
            const nextDoc = useHouseStore.getState().currentHouse || null;
            hydrateFromDoc(nextDoc);
        } else {
            setSaveStatus('ERROR');
        }
    };

    // Toggle Move Mode with the Space bar
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.code !== 'Space' || e.repeat) return;
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;

            if (isReadOnly) return;
            e.preventDefault();
            setMoveMode((prev) => !prev);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isReadOnly]);

    const selectedLevel = levels.find((l) => l.id === selectedLevelId) || levels[0];
    const levelVolumes = volumes.filter((v) => v.levelId === selectedLevelId);
    const highestLevel = levels[levels.length - 1];
    const highestLevelVolumes = volumes.filter((v) => v.levelId === highestLevel.id);
    const canAddLevel = highestLevelVolumes.length > 0;

    const selectedVolume = volumes.find((v) => v.id === selectedId) || null;
    const selectedOnCurrentLevel = levelVolumes.some((v) => v.id === selectedId);
    const totalVolumeSum = volumes.reduce((sum, v) => sum + (v.volume || 0), 0);
    const totalFootprintSum = volumes.reduce((sum, v) => sum + (v.baseArea || 0), 0);

    // Switch active level (only one level selected at a time)
    const handleSelectLevel = (nextLevelId) => {
        setSelectedLevelId(nextLevelId);
        const firstOnLevel = volumes.find((v) => v.levelId === nextLevelId);
        setSelectedId(firstOnLevel ? firstOnLevel.id : null);
    };

    // Add a new level above the highest one (only allowed if highest level has >= 1 solid)
    const handleAddLevel = () => {
        if (!canAddLevel) return;

        const nextLevelNum = levels.length + 1;
        const newLevelId = `level-${nextLevelNum}`;
        const nextElevation = highestLevel.elevation + highestLevel.height;

        const newLevel = {
            id: newLevelId,
            name: `LEVEL ${nextLevelNum}`,
            elevation: nextElevation,
            height: 4,
            visible: true
        };

        setLevels((prev) => [...prev, newLevel]);
        setSelectedLevelId(newLevelId);
        setSelectedId(null);
    };

    const handleToggleLevelVisibility = (levelId) => {
        const target = levels.find((l) => l.id === levelId);
        const nextVisible = !(target?.visible !== false);
        setLevels((prev) =>
            prev.map((l) => (l.id === levelId ? { ...l, visible: nextVisible } : l))
        );
        if (!nextVisible && selectedVolume?.levelId === levelId) {
            setSelectedId(null);
        }
    };

    // Add a new distinct volume inside the Site bounds; if current level is full, place on the next floor up
    const handleAddVolume = () => {
        const nextNum = volumes.length > 0
            ? Math.max(...volumes.map((v) => {
                const num = parseInt(v.id.replace('vol-', ''), 10);
                return isNaN(num) ? 0 : num;
            })) + 1
            : 1;

        const newId = `vol-${nextNum}`;

        const siteW = site.width || 24;
        const siteD = site.depth || 24;
        const siteCenterX = site.posX ?? 0;
        const siteCenterZ = site.posZ ?? 0;
        const siteBounds = {
            minX: siteCenterX - siteW / 2,
            maxX: siteCenterX + siteW / 2,
            minZ: siteCenterZ - siteD / 2,
            maxZ: siteCenterZ + siteD / 2,
            centerX: siteCenterX,
            centerZ: siteCenterZ
        };

        const snapHalf = (v) => Math.round(v * 2) / 2;
        const solidW = Math.max(0.5, Math.min(4, Math.floor(siteW * 2) / 2));
        const solidD = Math.max(0.5, Math.min(4, Math.floor(siteD * 2) / 2));
        const halfW = solidW / 2;
        const halfD = solidD / 2;

        const findFreeSpotOnLevel = (lvlVols) => {
            const minCx = Math.ceil((siteBounds.minX + halfW - 1e-4) * 2) / 2;
            const maxCx = Math.floor((siteBounds.maxX - halfW + 1e-4) * 2) / 2;
            const minCz = Math.ceil((siteBounds.minZ + halfD - 1e-4) * 2) / 2;
            const maxCz = Math.floor((siteBounds.maxZ - halfD + 1e-4) * 2) / 2;
            if (minCx > maxCx || minCz > maxCz) return null;

            const clamp = (val, lo, hi) => Math.max(lo, Math.min(hi, val));
            const prefZ = clamp(snapHalf(siteBounds.centerZ), minCz, maxCz);

            if (lvlVols.length === 0) {
                return {
                    posX: clamp(snapHalf(siteBounds.centerX), minCx, maxCx),
                    posZ: prefZ
                };
            }

            const fits = (cx, cz, pad) => {
                const cMinX = cx - halfW - pad;
                const cMaxX = cx + halfW + pad;
                const cMinZ = cz - halfD - pad;
                const cMaxZ = cz + halfD + pad;

                for (const v of lvlVols) {
                    const vw = v.width || 4;
                    const vd = v.depth || 4;
                    const vx = v.posX ?? 0;
                    const vz = v.posZ ?? 0;
                    const vMinX = vx - vw / 2;
                    const vMaxX = vx + vw / 2;
                    const vMinZ = vz - vd / 2;
                    const vMaxZ = vz + vd / 2;

                    const overlapsX = cMinX < vMaxX - 1e-4 && cMaxX > vMinX + 1e-4;
                    const overlapsZ = cMinZ < vMaxZ - 1e-4 && cMaxZ > vMinZ + 1e-4;
                    if (overlapsX && overlapsZ) return false;
                }
                return true;
            };

            // Try classic rightward placement with 4m clearance first if it stays inside the Site
            let maxRight = -Infinity;
            lvlVols.forEach((v) => {
                const rightEdge = v.maxX !== undefined ? v.maxX : (v.posX || 0) + (v.width || 4) / 2;
                if (rightEdge > maxRight) maxRight = rightEdge;
            });
            const rightX = Math.ceil(maxRight * 2) / 2 + 4 + halfW;
            if (rightX >= minCx && rightX <= maxCx && fits(rightX, prefZ, 0)) {
                return { posX: rightX, posZ: prefZ };
            }

            // Otherwise search 1m-snapped positions inside the Site, closest to Site center first
            const candidates = [];
            for (let cx = minCx; cx <= maxCx + 1e-4; cx = snapHalf(cx + 0.5)) {
                for (let cz = minCz; cz <= maxCz + 1e-4; cz = snapHalf(cz + 0.5)) {
                    const distSq = (cx - siteBounds.centerX) ** 2 + (cz - siteBounds.centerZ) ** 2;
                    candidates.push({ cx, cz, distSq });
                }
            }
            candidates.sort((a, b) => a.distSq - b.distSq);

            for (const pad of [1, 0]) {
                for (const c of candidates) {
                    if (fits(c.cx, c.cz, pad)) {
                        return { posX: c.cx, posZ: c.cz };
                    }
                }
            }
            return null;
        };

        const startIdx = Math.max(0, levels.findIndex((l) => l.id === selectedLevelId));
        let targetLevel = null;
        let spot = null;

        for (let i = startIdx; i < levels.length; i++) {
            const lvl = levels[i];
            const lvlVols = volumes.filter((v) => v.levelId === lvl.id);
            const candidateSpot = findFreeSpotOnLevel(lvlVols);
            if (candidateSpot) {
                targetLevel = lvl;
                spot = candidateSpot;
                break;
            }
        }

        // If all existing levels from current upward are full, create a new floor up
        if (!targetLevel) {
            const nextLevelNum = levels.length + 1;
            const newLevelId = `level-${nextLevelNum}`;
            const nextElevation = highestLevel.elevation + highestLevel.height;
            targetLevel = {
                id: newLevelId,
                name: `LEVEL ${nextLevelNum}`,
                elevation: nextElevation,
                height: 4,
                visible: true
            };
            spot = findFreeSpotOnLevel([]);
            setLevels((prev) => [...prev, targetLevel]);
        }

        if (!spot) return;

        const baseY = targetLevel.elevation;
        const levelHeight = targetLevel.height || 4;
        const materialOptions = ['concrete', 'confined_masonry', 'drywall', 'light_steel', 'industrial_steel', 'traditional_brick', 'rammed_earth'];
        const chosenMaterial = materialOptions[(nextNum - 1) % materialOptions.length];

        const newVol = {
            id: newId,
            levelId: targetLevel.id,
            name: `VOLUME ${nextNum}`,
            materialType: chosenMaterial,
            use: 'living',
            posX: spot.posX,
            posZ: spot.posZ,
            baseY,
            maxX: spot.posX + halfW,
            maxY: baseY + levelHeight,
            width: solidW,
            height: levelHeight,
            depth: solidD,
            volume: solidW * levelHeight * solidD,
            baseArea: solidW * solidD
        };

        setVolumes((prev) => [...prev, newVol]);
        setSelectedLevelId(targetLevel.id);
        setSelectedId(newId);
    };

    // Remove the currently selected volume (on current level)
    const handleRemoveSelected = () => {
        if (isReadOnly) return;
        if (!selectedId || !selectedOnCurrentLevel) return;

        setVolumes((prev) => {
            const remaining = prev.filter((v) => v.id !== selectedId);
            const nextOnLevel = remaining.find((v) => v.levelId === selectedLevelId);
            setSelectedId(nextOnLevel ? nextOnLevel.id : null);
            return remaining;
        });
    };

    // Select solid from 3D viewer (and sync active level if clicked solid belongs to another level)
    const handleSelectFromViewer = (id, levelId) => {
        if (!id) {
            setSelectedId(null);
            return;
        }
        if (levelId && levelId !== selectedLevelId) {
            setSelectedLevelId(levelId);
        }
        setSelectedId(id);
    };

    // Change material for the currently selected volume
    const handleMaterialChange = (newMaterial) => {
        if (!selectedId) return;

        setVolumes((prev) =>
            prev.map((v) => {
                if (v.id === selectedId) {
                    return { ...v, materialType: newMaterial };
                }
                return v;
            })
        );
    };

    // Change room/space use for the currently selected volume
    const handleUseChange = (newUse) => {
        if (!selectedId) return;

        setVolumes((prev) =>
            prev.map((v) => {
                if (v.id === selectedId) {
                    return { ...v, use: newUse };
                }
                return v;
            })
        );
    };

    // Update dimensions, position, and metrics when stretched or moved.
    // If height changes on any solid, update that level's height, all sibling solids on the level,
    // and shift all upper levels' elevations accordingly.
    const handleStatsUpdate = ({ id, width, height, depth, maxX, maxY, posX, posZ, volume, baseArea }) => {
        const targetVol = volumesRef.current.find((v) => v.id === id);
        if (!targetVol) return;

        const targetLevel = levelsRef.current.find((l) => l.id === targetVol.levelId);
        const heightChanged =
            height !== undefined && targetLevel && Math.abs(height - targetLevel.height) > 1e-4;

        let nextLevels = levelsRef.current;
        if (heightChanged) {
            let runningElevation = 0;
            nextLevels = levelsRef.current.map((lvl) => {
                const updatedHeight = lvl.id === targetLevel.id ? height : lvl.height;
                const updatedLvl = {
                    ...lvl,
                    elevation: runningElevation,
                    height: updatedHeight
                };
                runningElevation += updatedHeight;
                return updatedLvl;
            });
            setLevels(nextLevels);
        }

        const levelById = Object.fromEntries(nextLevels.map((l) => [l.id, l]));

        setVolumes((prev) =>
            prev.map((v) => {
                const lvl = levelById[v.levelId];
                const lvlBaseY = lvl ? lvl.elevation : (v.baseY ?? 0);
                const lvlHeight = lvl ? lvl.height : (v.height || 4);

                if (v.id === id) {
                    const nextW = width !== undefined ? width : v.width;
                    const nextD = depth !== undefined ? depth : v.depth;
                    return {
                        ...v,
                        ...(width !== undefined ? { width: nextW } : {}),
                        ...(depth !== undefined ? { depth: nextD } : {}),
                        ...(maxX !== undefined ? { maxX } : {}),
                        ...(posX !== undefined ? { posX } : {}),
                        ...(posZ !== undefined ? { posZ } : {}),
                        ...(baseArea !== undefined ? { baseArea } : {}),
                        baseY: lvlBaseY,
                        height: lvlHeight,
                        maxY: lvlBaseY + lvlHeight,
                        volume: nextW * lvlHeight * nextD
                    };
                }

                if (heightChanged) {
                    return {
                        ...v,
                        baseY: lvlBaseY,
                        height: lvlHeight,
                        maxY: lvlBaseY + lvlHeight,
                        volume: v.width * lvlHeight * v.depth
                    };
                }

                return v;
            })
        );
    };

    const handleSiteUpdate = ({ width, depth, area, posX, posZ }) => {
        setSite((prev) => ({
            ...prev,
            ...(width !== undefined ? { width } : {}),
            ...(depth !== undefined ? { depth } : {}),
            ...(area !== undefined ? { area } : {}),
            ...(posX !== undefined ? { posX } : {}),
            ...(posZ !== undefined ? { posZ } : {})
        }));
    };

    const clerkLabel = isLoaded
        ? (clerkUserName ? `${t('user.prefix')}: ${clerkUserName.toUpperCase()}` : t('user.signInPrompt'))
        : null;

    const defaultFeedbackEmail = isLoaded && user ? (user.primaryEmailAddress?.emailAddress || '') : '';

    if (viewMode === 'map') {
        return (
            <Box position="relative" w="100%" h={{ base: "calc(100dvh - 88px)", md: "calc(100vh - 120px)" }} minH={{ base: "280px", md: "360px" }}>
                <PrototypeProjectMap
                    location={projectLocation}
                    houseName={houseName}
                    onHouseNameChange={setHouseName}
                    volumesCount={volumes.length}
                    totalFootprint={totalFootprintSum}
                    houses={houses}
                    selectedHouseId={currentHouse?._id || null}
                    activeUserId={activeUserId}
                    canCreateOwnProject={isLoaded}
                    canAddProjects={canAddMultipleProjects}
                    canRemoveCurrentProject={canRemoveCurrentProject}
                    savedCameraRef={mapCameraRef}
                    onCreateAdminProject={handleCreateAdminProject}
                    onRemoveCurrentProject={handleRemoveCurrentProject}
                    clerkUserName={clerkUserName}
                    clerkLabel={clerkLabel}
                    saveStatus={saveStatus}
                    loading={loading}
                    saving={saving}
                    onSelectHouse={handleSelectHouseOnMap}
                    onLocationChange={handleMapLocationChange}
                    onOpenBuilder={() => setViewMode('builder')}
                />
                <PrototypeFeedback
                    defaultName={clerkUserName || ''}
                    defaultEmail={defaultFeedbackEmail}
                />
            </Box>
        );
    }

    return (
        <Flex
            direction={{ base: 'column', md: 'row' }}
            w="100%"
            h={{ base: 'calc(100dvh - 88px)', md: 'calc(100vh - 120px)' }}
            minH={{ base: '420px', md: '360px' }}
            position="relative"
            overflow="hidden"
            bg="black"
            fontFamily="monospace"
        >
            {/* 3D Viewer Canvas with Multi-Level, Multi-Volume & Site Support */}
            <Box
                flex={{ base: 'none', md: '1' }}
                w="100%"
                h={{ base: '46%', md: '100%' }}
                minH={{ base: '200px', md: 'auto' }}
                position="relative"
                overflow="hidden"
                bg="black"
            >
                {isLoaded && (
                    <Text
                        position="absolute"
                        top={{ base: 2, md: 3 }}
                        left={{ base: 2.5, md: 4 }}
                        maxW={{ base: 'calc(100% - 20px)', md: 'none' }}
                        isTruncated
                        zIndex={10}
                        pointerEvents="none"
                        fontFamily="monospace"
                        fontSize="xs"
                        letterSpacing="wider"
                        color="yellow"
                        opacity={0.7}
                    >
                        {clerkLabel}
                    </Text>
                )}
                {isReadOnly && (
                    <Box
                        position="absolute"
                        top={{ base: 2, md: 3 }}
                        right={{ base: 2.5, md: 4 }}
                        zIndex={15}
                        bg="blackAlpha.800"
                        border="1px solid"
                        borderColor="orange.300"
                        px={2.5}
                        py={1}
                        pointerEvents="none"
                    >
                        <Text fontSize="xs" fontWeight="bold" color="orange.300" letterSpacing="wider">
                            {t('map.viewerOnly')}
                        </Text>
                    </Box>
                )}
                <SimpleCubeViewer
                    volumes={volumes}
                    levels={levels}
                    site={site}
                    selectedId={selectedId}
                    activeLevelElevation={selectedLevel.elevation}
                    moveMode={moveMode}
                    readOnly={isReadOnly}
                    onSelectVolume={handleSelectFromViewer}
                    onStatsUpdate={handleStatsUpdate}
                    onSiteUpdate={handleSiteUpdate}
                />
                <PrototypeFeedback
                    defaultName={clerkUserName || ''}
                    defaultEmail={defaultFeedbackEmail}
                />
            </Box>

            {/* 80s Terminal Sidebar with House & Solid Tabs */}
            <Box
                w={{ base: '100%', md: '280px', lg: '320px' }}
                h={{ base: '54%', md: '100%' }}
                minH={0}
                bg="black"
                borderLeft={{ base: 'none', md: '2px solid' }}
                borderTop={{ base: '2px solid', md: 'none' }}
                borderColor="yellow"
                p={{ base: 2.5, md: 4 }}
                fontFamily="monospace"
                zIndex={20}
                overflowY="hidden"
                display="flex"
                flexDirection="column"
            >
                {/* Back to Map Navigation */}
                <Button
                    w="100%"
                    size={{ base: 'sm', md: 'md' }}
                    mb={{ base: 2, md: 3 }}
                    flexShrink={0}
                    borderRadius="none"
                    fontFamily="monospace"
                    fontWeight="bold"
                    fontSize="sm"
                    letterSpacing="widest"
                    bg="cyan.400"
                    color="black"
                    border="1px solid"
                    borderColor="cyan.400"
                    _hover={{ bg: 'cyan.300', color: 'black' }}
                    onClick={() => setViewMode('map')}
                >
                    {t('nav.backToMap')}
                </Button>

                {/* MongoDB Persistence Status, Language Switcher & Manual Save */}
                <HStack justify="space-between" mb={3} flexShrink={0} spacing={1.5}>
                    <Text
                        fontSize="10px"
                        color={saveStatus === 'ERROR' ? 'red.400' : saveStatus === 'SYNCED' ? 'green.300' : 'yellow'}
                        letterSpacing="wider"
                        isTruncated
                    >
                        {loading ? t('db.loading') : saving ? t('db.saving') : t(`db.${saveStatus.toLowerCase()}`, { defaultValue: `DB: ${saveStatus}` })}
                    </Text>
                    <HStack spacing={1.5} flexShrink={0}>
                        <HStack spacing={0} border="1px solid" borderColor="yellow">
                            {SUPPORTED_LANGUAGES.map((lng, idx) => {
                                const isSel = activeLang === lng.code;
                                return (
                                    <Button
                                        key={lng.code}
                                        size="xs"
                                        px={1.5}
                                        minW="auto"
                                        fontSize="10px"
                                        borderRadius="none"
                                        fontFamily="monospace"
                                        fontWeight="bold"
                                        bg={isSel ? 'yellow' : 'black'}
                                        color={isSel ? 'black' : 'yellow'}
                                        borderLeft={idx > 0 ? '1px solid' : 'none'}
                                        borderColor="yellow"
                                        _hover={{ bg: isSel ? 'yellow' : 'gray.900' }}
                                        onClick={() => setPrototypeLanguage(lng.code)}
                                    >
                                        {lng.label}
                                    </Button>
                                );
                            })}
                        </HStack>
                        <Button
                            size="xs"
                            borderRadius="none"
                            fontFamily="monospace"
                            fontWeight="bold"
                            bg="black"
                            color="yellow"
                            border="1px solid"
                            borderColor="yellow"
                            _hover={{ bg: 'yellow', color: 'black' }}
                            isLoading={saving}
                            isDisabled={isReadOnly}
                            onClick={handleManualSave}
                        >
                            {t('db.save')}
                        </Button>
                    </HStack>
                </HStack>

                {/* Tab Switcher */}
                <HStack spacing={0} mb={3} flexShrink={0}>
                    {[
                        { key: 'house', label: t('tabs.house') },
                        { key: 'solid', label: t('tabs.solid') },
                        { key: 'site', label: t('tabs.site') },
                        { key: 'stats', label: t('tabs.stats') }
                    ].map((tab, idx) => (
                        <Button
                            key={tab.key}
                            flex="1"
                            size="xs"
                            py={2}
                            px={1}
                            fontSize="10px"
                            borderRadius="none"
                            fontFamily="monospace"
                            fontWeight="bold"
                            letterSpacing="wider"
                            bg={activeTab === tab.key ? 'yellow' : 'black'}
                            color={activeTab === tab.key ? 'black' : 'yellow'}
                            border="1px solid"
                            borderColor="yellow"
                            borderLeft={idx === 0 ? '1px solid' : 'none'}
                            _hover={{ bg: activeTab === tab.key ? 'yellow' : 'gray.900' }}
                            onClick={() => setActiveTab(tab.key)}
                        >
                            {tab.label}
                        </Button>
                    ))}
                </HStack>

                {/* HOUSE TAB */}
                {activeTab === 'house' && (
                    <VStack spacing={3} align="stretch" flex="1" minH={0} overflowY="auto" pr={0.5}>
                        {/* Project Name */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                {t('house.projectName')}
                            </Text>
                            <Input
                                size="sm"
                                value={houseName}
                                isReadOnly={isReadOnly}
                                onChange={(e) => !isReadOnly && setHouseName(e.target.value)}
                                placeholder="My House"
                                bg="black"
                                color="green.400"
                                borderColor="yellow"
                                focusBorderColor="green.400"
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                fontSize="xs"
                            />
                        </Box>
                        {/* Level Selector & Add Level Above Highest */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                {t('house.level')}
                            </Text>
                            <Select
                                size="sm"
                                value={selectedLevelId}
                                onChange={(e) => handleSelectLevel(e.target.value)}
                                bg="black"
                                color="green.400"
                                borderColor="yellow"
                                focusBorderColor="green.400"
                                iconColor="yellow"
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                fontSize="xs"
                                cursor="pointer"
                                mb={2}
                                _hover={{ borderColor: 'green.400' }}
                                sx={{
                                    '> option': {
                                        bg: 'black',
                                        color: 'green.400',
                                        fontFamily: 'monospace'
                                    }
                                }}
                            >
                                {levels.map((lvl) => (
                                    <option key={lvl.id} value={lvl.id}>
                                        {`${lvl.name} (+${lvl.elevation.toFixed(0)}m | H:${lvl.height.toFixed(0)}m)`}
                                    </option>
                                ))}
                            </Select>
                            <VStack spacing={1} align="stretch" mb={2.5} maxH="120px" overflowY="auto">
                                {levels.map((lvl) => {
                                    const isVis = lvl.visible !== false;
                                    const isActive = lvl.id === selectedLevelId;
                                    return (
                                        <HStack
                                            key={lvl.id}
                                            justify="space-between"
                                            px={2}
                                            py={1}
                                            bg={isActive ? 'whiteAlpha.100' : 'black'}
                                            border="1px solid"
                                            borderColor={isActive ? 'green.400' : 'whiteAlpha.200'}
                                        >
                                            <Text
                                                fontSize="11px"
                                                color={isVis ? (isActive ? 'green.400' : 'yellow') : 'whiteAlpha.400'}
                                                letterSpacing="wider"
                                                cursor="pointer"
                                                onClick={() => handleSelectLevel(lvl.id)}
                                                flex="1"
                                            >
                                                {lvl.name}
                                            </Text>
                                            <Checkbox
                                                size="sm"
                                                colorScheme="green"
                                                borderColor="yellow"
                                                isChecked={isVis}
                                                onChange={() => handleToggleLevelVisibility(lvl.id)}
                                            />
                                        </HStack>
                                    );
                                })}
                            </VStack>
                            <Button
                                w="100%"
                                size="xs"
                                py={3}
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                bg="black"
                                color="yellow"
                                border="1px solid"
                                borderColor="yellow"
                                isDisabled={isReadOnly || !canAddLevel}
                                _hover={{
                                    bg: 'yellow',
                                    color: 'black'
                                }}
                                onClick={handleAddLevel}
                            >
                                {t('house.addLevel')}
                            </Button>
                        </Box>

                        {/* Volume Management & Move Mode (for Current Level) */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={2}
                            >
                                VOLUMES ({levelVolumes.length})
                            </Text>

                            {levelVolumes.length > 0 ? (
                                <Flex wrap="wrap" gap={1.5} mb={2}>
                                    {levelVolumes.map((vol, idx) => {
                                        const isSelected = vol.id === selectedId;
                                        return (
                                            <Button
                                                key={vol.id}
                                                size="xs"
                                                borderRadius="none"
                                                fontFamily="monospace"
                                                fontWeight="bold"
                                                letterSpacing="wider"
                                                bg={isSelected ? 'yellow' : 'black'}
                                                color={isSelected ? 'black' : 'yellow'}
                                                border="1px solid"
                                                borderColor="yellow"
                                                _hover={{
                                                    bg: isSelected ? 'yellow' : 'gray.900'
                                                }}
                                                onClick={() => setSelectedId(vol.id)}
                                            >
                                                VOL {idx + 1}
                                            </Button>
                                        );
                                    })}
                                </Flex>
                            ) : (
                                <Text fontSize="xs" color="gray.500" mb={2}>
                                    NO VOLUMES ON LEVEL
                                </Text>
                            )}

                            <HStack spacing={2}>
                                <Button
                                    flex="1"
                                    size="xs"
                                    py={3}
                                    borderRadius="none"
                                    fontFamily="monospace"
                                    fontWeight="bold"
                                    letterSpacing="wider"
                                    bg="black"
                                    color="yellow"
                                    border="1px solid"
                                    borderColor="yellow"
                                    _hover={{
                                        bg: 'yellow',
                                        color: 'black'
                                    }}
                                    isDisabled={isReadOnly}
                                onClick={handleAddVolume}
                                >
                                    + ADD
                                </Button>
                                <Button
                                    flex="1"
                                    size="xs"
                                    py={3}
                                    borderRadius="none"
                                    fontFamily="monospace"
                                    fontWeight="bold"
                                    letterSpacing="wider"
                                    bg="black"
                                    color="red.400"
                                    border="1px solid"
                                    borderColor="red.400"
                                    isDisabled={isReadOnly || !selectedOnCurrentLevel}
                                    _hover={{
                                        bg: 'red.500',
                                        color: 'black'
                                    }}
                                    onClick={handleRemoveSelected}
                                >
                                    - REMOVE
                                </Button>
                            </HStack>

                            <Button
                                w="100%"
                                mt={2}
                                size="xs"
                                py={3}
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                bg={moveMode ? 'green.400' : 'black'}
                                color={moveMode ? 'black' : 'yellow'}
                                border="1px solid"
                                borderColor={moveMode ? 'green.400' : 'yellow'}
                                _hover={{
                                    bg: moveMode ? 'green.300' : 'gray.900'
                                }}
                                isDisabled={isReadOnly}
                                onClick={() => !isReadOnly && setMoveMode((prev) => !prev)}
                            >
                                {moveMode ? 'MOVE MODE: ON [SPACE]' : 'MOVE MODE: OFF [SPACE]'}
                            </Button>
                        </Box>

                        {/* Total Volume (Sum of all solids - always shown) */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('house.totalVolume')}
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {`${totalVolumeSum.toFixed(2)} m³`}
                            </Text>
                        </Box>

                        {/* Total Base Footprint Area (Sum of all solids - always shown) */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                BASE FOOTPRINT AREA
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {`${totalFootprintSum.toFixed(2)} m²`}
                            </Text>
                        </Box>
                    </VStack>
                )}

                {/* SOLID TAB */}
                {activeTab === 'solid' && (
                    <VStack spacing={3} align="stretch" flex="1" minH={0} overflowY="auto" pr={0.5}>
                        {/* Material Selector for Selected Volume */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                {t('solid.constructionType')}
                            </Text>
                            <Select
                                size="sm"
                                value={selectedVolume ? normalizeConstructionType(selectedVolume.materialType) : ''}
                                onChange={(e) => handleMaterialChange(e.target.value)}
                                isDisabled={isReadOnly || !selectedVolume}
                                bg="black"
                                color="green.400"
                                borderColor="yellow"
                                focusBorderColor="green.400"
                                iconColor="yellow"
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                fontSize="xs"
                                cursor="pointer"
                                _hover={{ borderColor: 'green.400' }}
                                sx={{
                                    '> option': {
                                        bg: 'black',
                                        color: 'green.400',
                                        fontFamily: 'monospace'
                                    }
                                }}
                            >
                                {CONSTRUCTION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {t(`solid.construction.${opt.value}`, { defaultValue: opt.label })}
                                    </option>
                                ))}




                            </Select>
                        </Box>

                        {/* Use Selector for Selected Volume */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                {t('solid.use')}
                            </Text>
                            <Select
                                size="sm"
                                value={selectedVolume ? (selectedVolume.use || 'living') : ''}
                                onChange={(e) => handleUseChange(e.target.value)}
                                isDisabled={isReadOnly || !selectedVolume}
                                bg="black"
                                color="green.400"
                                borderColor="yellow"
                                focusBorderColor="green.400"
                                iconColor="yellow"
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                fontSize="xs"
                                cursor="pointer"
                                _hover={{ borderColor: 'green.400' }}
                                sx={{
                                    '> option': {
                                        bg: 'black',
                                        color: 'green.400',
                                        fontFamily: 'monospace'
                                    }
                                }}
                            >
                                {USE_OPTIONS.map((useKey) => (
                                    <option key={useKey} value={useKey}>
                                        {t(`solid.uses.${useKey}`, { defaultValue: useKey.toUpperCase() })}
                                    </option>
                                ))}
                            </Select>
                        </Box>

                        {/* Selected Volume */}
                        <Box
                            p={3}
                            bg="black"
                            border="1px solid"
                            borderColor={selectedVolume ? 'green.400' : 'yellow'}
                        >
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('solid.selectedVolume')}
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {selectedVolume ? `${selectedVolume.volume.toFixed(2)} m³` : '0.00 m³'}
                            </Text>
                        </Box>

                        {/* Selected Footprint */}
                        <Box
                            p={3}
                            bg="black"
                            border="1px solid"
                            borderColor={selectedVolume ? 'green.400' : 'yellow'}
                        >
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('solid.selectedFootprint')}
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {selectedVolume ? `${selectedVolume.baseArea.toFixed(2)} m²` : '0.00 m²'}
                            </Text>
                        </Box>
                    </VStack>
                )}

                {/* SITE TAB */}
                {activeTab === 'site' && (
                    <VStack spacing={3} align="stretch" flex="1" minH={0} overflowY="auto" pr={0.5}>
                        {/* Show / Hide Site Toggle */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Button
                                w="100%"
                                size="xs"
                                py={3.5}
                                borderRadius="none"
                                fontFamily="monospace"
                                fontWeight="bold"
                                letterSpacing="wider"
                                bg={site.visible ? 'green.400' : 'black'}
                                color={site.visible ? 'black' : 'yellow'}
                                border="1px solid"
                                borderColor={site.visible ? 'green.400' : 'yellow'}
                                _hover={{
                                    bg: site.visible ? 'green.300' : 'gray.900'
                                }}
                                onClick={() => setSite((prev) => ({ ...prev, visible: !prev.visible }))}
                            >
                                {site.visible ? t('site.visible') : t('site.hidden')}
                            </Button>
                        </Box>

                        {/* Site Size */}
                        <Box
                            p={3.5}
                            bg="black"
                            border="1px solid"
                            borderColor="yellow"
                        >
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('site.size')}
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {`${site.width.toFixed(2)} m × ${site.depth.toFixed(2)} m`}
                            </Text>
                        </Box>

                        {/* Site Area */}
                        <Box
                            p={3.5}
                            bg="black"
                            border="1px solid"
                            borderColor="yellow"
                        >
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('site.area')}
                            </Text>
                            <Text
                                fontSize="2xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {`${site.area.toFixed(2)} m²`}
                            </Text>
                        </Box>

                        {/* Front Side Selector (1m wood fence side vs 2m concrete walls on other 3 sides) */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={2}
                            >
                                {t('site.frontSide')}
                            </Text>
                            <Flex wrap="wrap" gap={1.5}>
                                {[
                                    { key: 'south', label: t('site.sides.south') },
                                    { key: 'north', label: t('site.sides.north') },
                                    { key: 'east', label: t('site.sides.east') },
                                    { key: 'west', label: t('site.sides.west') }
                                ].map((opt) => {
                                    const isActive = (site.frontSide || 'south') === opt.key;
                                    return (
                                        <Button
                                            key={opt.key}
                                            flex="1 1 45%"
                                            size="xs"
                                            borderRadius="none"
                                            fontFamily="monospace"
                                            fontWeight="bold"
                                            letterSpacing="wider"
                                            bg={isActive ? 'yellow' : 'black'}
                                            color={isActive ? 'black' : 'yellow'}
                                            border="1px solid"
                                            borderColor="yellow"
                                            _hover={{ bg: isActive ? 'yellow' : 'gray.900' }}
                                            isDisabled={isReadOnly}
                                            onClick={() => !isReadOnly && setSite((prev) => ({ ...prev, frontSide: opt.key }))}
                                        >
                                            {opt.label}
                                        </Button>
                                    );
                                })}
                            </Flex>
                        </Box>
                    </VStack>
                )}
                {/* STATS TAB */}
                {activeTab === 'stats' && (
                    <VStack spacing={3} align="stretch" flex="1" overflowY="auto" pr={0.5}>
                        {/* Overall Footprint Area */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={0.5}
                            >
                                {t('house.totalFootprint')}
                            </Text>
                            <Text
                                fontSize="xl"
                                fontWeight="bold"
                                color="green.400"
                                letterSpacing="wider"
                            >
                                {`${totalFootprintSum.toFixed(2)} m²`}
                            </Text>
                        </Box>

                        {/* Footprint Area by Use */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={2}
                            >
                                {t('stats.byUse')}
                            </Text>
                            <CadPieChart
                                noDataText={t('stats.noData')}
                                items={USE_OPTIONS.map((useKey) => ({
                                    key: useKey,
                                    label: t(`solid.uses.${useKey}`, { defaultValue: useKey.toUpperCase() }),
                                    value: volumes.reduce((sum, v) => {
                                        if ((v.use || 'living') !== useKey) return sum;
                                        return sum + (v.baseArea ?? (v.width || 0) * (v.depth || 0));
                                    }, 0)
                                }))}
                            />
                        </Box>

                        {/* Footprint Area by Level */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={2}
                            >
                                {t('stats.byLevel')}
                            </Text>
                            <CadPieChart
                                noDataText={t('stats.noData')}
                                items={levels.map((lvl) => ({
                                    key: lvl.id,
                                    label: lvl.name,
                                    value: volumes.reduce((sum, v) => {
                                        if (v.levelId !== lvl.id) return sum;
                                        return sum + (v.baseArea ?? (v.width || 0) * (v.depth || 0));
                                    }, 0)
                                }))}
                            />
                        </Box>

                        {/* Footprint Area by Construction Type */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={2}
                            >
                                {t('stats.byConstruction')}
                            </Text>
                            <CadPieChart
                                noDataText={t('stats.noData')}
                                items={CONSTRUCTION_OPTIONS.map((opt) => ({
                                    key: opt.value,
                                    label: t(`solid.construction.${opt.value}`, { defaultValue: opt.label }),
                                    value: volumes.reduce((sum, v) => {
                                        if (normalizeConstructionType(v.materialType) !== opt.value) return sum;
                                        return sum + (v.baseArea ?? (v.width || 0) * (v.depth || 0));
                                    }, 0)
                                }))}
                            />
                        </Box>
                    </VStack>
                )}
            </Box>
        </Flex>
    );
};

export default PrototypePage;
