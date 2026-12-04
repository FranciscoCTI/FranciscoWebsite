import React, { useState, useRef, useEffect } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Select,
    Button
} from '@chakra-ui/react';
import { useUser } from '@clerk/clerk-react';
import SimpleCubeViewer from '../components/SimpleCubeViewer';
import { useHouseStore } from '../store/house';

const DEFAULT_LEVELS = [
    { id: 'level-1', name: 'LEVEL 1', elevation: 0, height: 4 },
    { id: 'level-2', name: 'LEVEL 2', elevation: 4, height: 4 }
];

const DEFAULT_VOLUMES = [
    {
        id: 'vol-1',
        levelId: 'level-1',
        name: 'VOLUME 1',
        materialType: 'stone',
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

const DEFAULT_SITE = {
    id: 'site-1',
    visible: true,
    width: 24,
    depth: 24,
    area: 576,
    posX: 0,
    posZ: 0
};

const PrototypePage = () => {
    const { user, isLoaded } = useUser();
    const activeUserId = user?.id || 'default-user';
    const clerkUserName = isLoaded && user
        ? (user.fullName || user.firstName || user.username || user.primaryEmailAddress?.emailAddress || null)
        : null;
    const { fetchHouses, saveHouse, loading, saving } = useHouseStore();
    const hasLoadedFromDbRef = useRef(false);
    const isHydratingRef = useRef(false);
    const [saveStatus, setSaveStatus] = useState('IDLE');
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

    // Load saved house configuration for the signed-in Clerk user from MongoDB
    useEffect(() => {
        if (!isLoaded) return;
        let active = true;
        hasLoadedFromDbRef.current = false;

        const loadHouse = async () => {
            const res = await fetchHouses(activeUserId);
            if (!active) return;
            const doc = res?.datum?.[0];
            isHydratingRef.current = true;
            if (doc) {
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
                setSaveStatus('SYNCED');
            } else {
                setLevels(DEFAULT_LEVELS);
                setSelectedLevelId('level-1');
                setVolumes(DEFAULT_VOLUMES);
                setSelectedId('vol-1');
                setSite(DEFAULT_SITE);
                setSaveStatus('IDLE');
            }
            hasLoadedFromDbRef.current = true;
        };
        loadHouse();
        return () => { active = false; };
    }, [isLoaded, activeUserId, fetchHouses]);

    // Auto-save full house configuration (levels, solids, site) to MongoDB
    useEffect(() => {
        if (!isLoaded || !hasLoadedFromDbRef.current) return;
        if (isHydratingRef.current) {
            isHydratingRef.current = false;
            return;
        }
        setSaveStatus('UNSAVED');
        const timer = setTimeout(async () => {
            const res = await saveHouse({ userId: activeUserId, levels, volumes, site });
            setSaveStatus(res?.success ? 'SYNCED' : 'ERROR');
        }, 800);
        return () => clearTimeout(timer);
    }, [isLoaded, activeUserId, levels, volumes, site, saveHouse]);

    const handleManualSave = async () => {
        if (!isLoaded) return;
        const res = await saveHouse({ userId: activeUserId, levels, volumes, site });
        setSaveStatus(res?.success ? 'SYNCED' : 'ERROR');
    };

    // Toggle Move Mode with the Space bar
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.code !== 'Space' || e.repeat) return;
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;

            e.preventDefault();
            setMoveMode((prev) => !prev);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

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
            height: 4
        };

        setLevels((prev) => [...prev, newLevel]);
        setSelectedLevelId(newLevelId);
        setSelectedId(null);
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

        const solidW = Math.max(1, Math.min(4, Math.floor(siteW)));
        const solidD = Math.max(1, Math.min(4, Math.floor(siteD)));
        const halfW = solidW / 2;
        const halfD = solidD / 2;

        const findFreeSpotOnLevel = (lvlVols) => {
            const minCx = Math.ceil(siteBounds.minX + halfW - 1e-4);
            const maxCx = Math.floor(siteBounds.maxX - halfW + 1e-4);
            const minCz = Math.ceil(siteBounds.minZ + halfD - 1e-4);
            const maxCz = Math.floor(siteBounds.maxZ - halfD + 1e-4);
            if (minCx > maxCx || minCz > maxCz) return null;

            const clamp = (val, lo, hi) => Math.max(lo, Math.min(hi, val));
            const prefZ = clamp(Math.round(siteBounds.centerZ), minCz, maxCz);

            if (lvlVols.length === 0) {
                return {
                    posX: clamp(Math.round(siteBounds.centerX), minCx, maxCx),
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
            const rightX = Math.ceil(maxRight) + 4 + halfW;
            if (rightX >= minCx && rightX <= maxCx && fits(rightX, prefZ, 0)) {
                return { posX: rightX, posZ: prefZ };
            }

            // Otherwise search 1m-snapped positions inside the Site, closest to Site center first
            const candidates = [];
            for (let cx = minCx; cx <= maxCx; cx++) {
                for (let cz = minCz; cz <= maxCz; cz++) {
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
                height: 4
            };
            spot = findFreeSpotOnLevel([]);
            setLevels((prev) => [...prev, targetLevel]);
        }

        if (!spot) return;

        const baseY = targetLevel.elevation;
        const levelHeight = targetLevel.height || 4;
        const materialOptions = ['stone', 'brick', 'wood', 'earth', 'steel'];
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

    return (
        <Flex
            direction={{ base: 'column', md: 'row' }}
            w="100%"
            h="calc(100vh - 120px)"
            minH="500px"
            position="relative"
            overflow="hidden"
            bg="black"
            fontFamily="monospace"
        >
            {/* 3D Viewer Canvas with Multi-Level, Multi-Volume & Site Support */}
            <Box flex="1" h="100%" position="relative" overflow="hidden" bg="black">
                {isLoaded && (
                    <Text
                        position="absolute"
                        top={3}
                        left={4}
                        zIndex={10}
                        pointerEvents="none"
                        fontFamily="monospace"
                        fontSize="xs"
                        letterSpacing="wider"
                        color="yellow"
                        opacity={0.7}
                    >
                        {clerkUserName ? `USER: ${clerkUserName.toUpperCase()}` : 'Sign in to save your work'}
                    </Text>
                )}
                <SimpleCubeViewer
                    volumes={volumes}
                    site={site}
                    selectedId={selectedId}
                    activeLevelElevation={selectedLevel.elevation}
                    moveMode={moveMode}
                    onSelectVolume={handleSelectFromViewer}
                    onStatsUpdate={handleStatsUpdate}
                    onSiteUpdate={handleSiteUpdate}
                />
            </Box>

            {/* 80s Terminal Sidebar with House & Solid Tabs */}
            <Box
                w={{ base: '100%', md: '300px', lg: '320px' }}
                h="100%"
                bg="black"
                borderLeft="2px solid"
                borderColor="yellow"
                p={4}
                fontFamily="monospace"
                zIndex={20}
                overflowY="hidden"
                display="flex"
                flexDirection="column"
            >
                {/* MongoDB Persistence Status & Manual Save */}
                <HStack justify="space-between" mb={3} flexShrink={0}>
                    <Text
                        fontSize="10px"
                        color={saveStatus === 'ERROR' ? 'red.400' : saveStatus === 'SYNCED' ? 'green.300' : 'yellow'}
                        letterSpacing="wider"
                    >
                        {loading ? 'DB: LOADING...' : saving ? 'DB: SAVING...' : `DB: ${saveStatus}`}
                    </Text>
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
                        onClick={handleManualSave}
                    >
                        SAVE
                    </Button>
                </HStack>

                {/* Tab Switcher */}
                <HStack spacing={0} mb={3} flexShrink={0}>
                    <Button
                        flex="1"
                        size="sm"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        letterSpacing="widest"
                        bg={activeTab === 'house' ? 'yellow' : 'black'}
                        color={activeTab === 'house' ? 'black' : 'yellow'}
                        border="1px solid"
                        borderColor="yellow"
                        _hover={{ bg: activeTab === 'house' ? 'yellow' : 'gray.900' }}
                        onClick={() => setActiveTab('house')}
                    >
                        HOUSE
                    </Button>
                    <Button
                        flex="1"
                        size="sm"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        letterSpacing="widest"
                        bg={activeTab === 'solid' ? 'yellow' : 'black'}
                        color={activeTab === 'solid' ? 'black' : 'yellow'}
                        border="1px solid"
                        borderColor="yellow"
                        borderLeft="none"
                        _hover={{ bg: activeTab === 'solid' ? 'yellow' : 'gray.900' }}
                        onClick={() => setActiveTab('solid')}
                    >
                        SOLID
                    </Button>
                    <Button
                        flex="1"
                        size="sm"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        letterSpacing="widest"
                        bg={activeTab === 'site' ? 'yellow' : 'black'}
                        color={activeTab === 'site' ? 'black' : 'yellow'}
                        border="1px solid"
                        borderColor="yellow"
                        borderLeft="none"
                        _hover={{ bg: activeTab === 'site' ? 'yellow' : 'gray.900' }}
                        onClick={() => setActiveTab('site')}
                    >
                        SITE
                    </Button>
                </HStack>

                {/* HOUSE TAB */}
                {activeTab === 'house' && (
                    <VStack spacing={3} align="stretch" flex="1">
                        {/* Level Selector & Add Level Above Highest */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                LEVEL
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
                                isDisabled={!canAddLevel}
                                _hover={{
                                    bg: 'yellow',
                                    color: 'black'
                                }}
                                onClick={handleAddLevel}
                            >
                                + ADD LEVEL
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
                                    isDisabled={!selectedOnCurrentLevel}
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
                                onClick={() => setMoveMode((prev) => !prev)}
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
                                TOTAL VOLUME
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
                    <VStack spacing={3} align="stretch" flex="1">
                        {/* Material Selector for Selected Volume */}
                        <Box p={3} bg="black" border="1px solid" borderColor="yellow">
                            <Text
                                fontSize="xs"
                                color="yellow"
                                fontWeight="bold"
                                letterSpacing="widest"
                                mb={1.5}
                            >
                                MATERIAL
                            </Text>
                            <Select
                                size="sm"
                                value={selectedVolume ? selectedVolume.materialType : ''}
                                onChange={(e) => handleMaterialChange(e.target.value)}
                                isDisabled={!selectedVolume}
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
                                <option value="stone">STONE</option>
                                <option value="brick">BRICK</option>
                                <option value="wood">WOOD</option>
                                <option value="earth">EARTH</option>
                                <option value="steel">STEEL</option>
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
                                USE
                            </Text>
                            <Select
                                size="sm"
                                value={selectedVolume ? (selectedVolume.use || 'living') : ''}
                                onChange={(e) => handleUseChange(e.target.value)}
                                isDisabled={!selectedVolume}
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
                                <option value="living">LIVING</option>
                                <option value="dining">DINING</option>
                                <option value="bedroom">BEDROOM</option>
                                <option value="office">OFFICE</option>
                                <option value="bathroom">BATHROOM</option>
                                <option value="playroom">PLAYROOM</option>
                                <option value="kitchen">KITCHEN</option>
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
                                SELECTED VOLUME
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
                                SELECTED FOOTPRINT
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
                    <VStack spacing={3} align="stretch" flex="1">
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
                                {site.visible ? 'SITE: VISIBLE' : 'SITE: HIDDEN'}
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
                                SITE SIZE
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
                                SITE AREA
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
                    </VStack>
                )}
            </Box>
        </Flex>
    );
};

export default PrototypePage;
