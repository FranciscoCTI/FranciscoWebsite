import React, { useState } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Select,
    Button
} from '@chakra-ui/react';
import SimpleCubeViewer from '../components/SimpleCubeViewer';

const PrototypePage = () => {
    const [levels, setLevels] = useState([
        { id: 'level-1', name: 'LEVEL 1', elevation: 0 },
        { id: 'level-2', name: 'LEVEL 2', elevation: 4 }
    ]);
    const [selectedLevelId, setSelectedLevelId] = useState('level-1');

    const [volumes, setVolumes] = useState([
        {
            id: 'vol-1',
            levelId: 'level-1',
            name: 'VOLUME 1',
            materialType: 'stone',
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
    ]);
    const [selectedId, setSelectedId] = useState('vol-1');
    const [moveMode, setMoveMode] = useState(false);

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

        // Place new level at the highest top Y of solids on the current highest level
        let nextElevation = highestLevel.elevation + 4;
        if (highestLevelVolumes.length > 0) {
            nextElevation = Math.max(
                ...highestLevelVolumes.map((v) =>
                    v.maxY !== undefined ? v.maxY : (v.baseY ?? highestLevel.elevation) + (v.height || 4)
                )
            );
        }

        const newLevel = {
            id: newLevelId,
            name: `LEVEL ${nextLevelNum}`,
            elevation: nextElevation
        };

        setLevels((prev) => [...prev, newLevel]);
        setSelectedLevelId(newLevelId);
        setSelectedId(null);
    };

    // Add a new distinct volume on the currently selected level
    const handleAddVolume = () => {
        const nextNum = volumes.length > 0
            ? Math.max(...volumes.map((v) => {
                const num = parseInt(v.id.replace('vol-', ''), 10);
                return isNaN(num) ? 0 : num;
            })) + 1
            : 1;

        const newId = `vol-${nextNum}`;

        // Compute safe X position with 4m clearance beyond the rightmost solid on the current level
        let newPosX = 0;
        if (levelVolumes.length > 0) {
            let maxRight = -Infinity;
            levelVolumes.forEach((v) => {
                const rightEdge = v.maxX !== undefined ? v.maxX : (v.posX || 0) + (v.width || 4) / 2;
                if (rightEdge > maxRight) maxRight = rightEdge;
            });
            newPosX = Math.ceil(maxRight) + 4 + 2; // 4m gap + half of initial 4m cube width
        }

        const baseY = selectedLevel.elevation;
        const materialOptions = ['stone', 'brick', 'wood', 'earth', 'steel'];
        const chosenMaterial = materialOptions[(nextNum - 1) % materialOptions.length];

        const newVol = {
            id: newId,
            levelId: selectedLevelId,
            name: `VOLUME ${nextNum}`,
            materialType: chosenMaterial,
            posX: newPosX,
            posZ: 0,
            baseY,
            maxX: newPosX + 2,
            maxY: baseY + 4,
            width: 4,
            height: 4,
            depth: 4,
            volume: 64,
            baseArea: 16
        };

        setVolumes((prev) => [...prev, newVol]);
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

    // Select volume from 3D viewer (and sync active level if clicked solid belongs to another level)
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

    // Update dimensions, position, and metrics when stretched or moved
    const handleStatsUpdate = ({ id, width, height, depth, maxX, maxY, posX, posZ, volume, baseArea }) => {
        setVolumes((prev) =>
            prev.map((v) => {
                if (v.id === id) {
                    return {
                        ...v,
                        ...(width !== undefined ? { width } : {}),
                        ...(height !== undefined ? { height } : {}),
                        ...(depth !== undefined ? { depth } : {}),
                        ...(maxX !== undefined ? { maxX } : {}),
                        ...(maxY !== undefined ? { maxY } : {}),
                        ...(posX !== undefined ? { posX } : {}),
                        ...(posZ !== undefined ? { posZ } : {}),
                        ...(volume !== undefined ? { volume } : {}),
                        ...(baseArea !== undefined ? { baseArea } : {})
                    };
                }
                return v;
            })
        );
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
            {/* 3D Viewer Canvas with Multi-Level & Multi-Volume Support */}
            <Box flex="1" h="100%" position="relative" overflow="hidden" bg="black">
                <SimpleCubeViewer
                    volumes={volumes}
                    selectedId={selectedId}
                    activeLevelElevation={selectedLevel.elevation}
                    moveMode={moveMode}
                    onSelectVolume={handleSelectFromViewer}
                    onStatsUpdate={handleStatsUpdate}
                />
            </Box>

            {/* 80s Terminal Sidebar */}
            <Box
                w={{ base: '100%', md: '300px', lg: '320px' }}
                h="100%"
                bg="black"
                borderLeft="2px solid"
                borderColor="yellow"
                p={5}
                fontFamily="monospace"
                zIndex={20}
                overflowY="auto"
            >
                <VStack spacing={4} align="stretch">
                    {/* Level Selector & Add Level Above Highest */}
                    <Box
                        p={4}
                        bg="black"
                        border="1px solid"
                        borderColor="yellow"
                    >
                        <Text
                            fontSize="sm"
                            color="yellow"
                            fontWeight="bold"
                            letterSpacing="widest"
                            mb={2}
                        >
                            LEVEL
                        </Text>
                        <Select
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
                            fontSize="sm"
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
                                    {`${lvl.name} (+${lvl.elevation.toFixed(0)}m)`}
                                </option>
                            ))}
                        </Select>
                        <Button
                            w="100%"
                            size="sm"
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

                    {/* Volume Management & Selector (for Current Level) */}
                    <Box
                        p={4}
                        bg="black"
                        border="1px solid"
                        borderColor="yellow"
                    >
                        <Text
                            fontSize="sm"
                            color="yellow"
                            fontWeight="bold"
                            letterSpacing="widest"
                            mb={3}
                        >
                            VOLUMES ({levelVolumes.length})
                        </Text>

                        {/* Volume Selection Pills for Current Level */}
                        {levelVolumes.length > 0 ? (
                            <Flex wrap="wrap" gap={2} mb={3}>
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
                            <Text fontSize="xs" color="gray.500" mb={3}>
                                NO VOLUMES ON LEVEL
                            </Text>
                        )}

                        {/* Action Buttons */}
                        <HStack spacing={2}>
                            <Button
                                flex="1"
                                size="sm"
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
                                size="sm"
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
                            size="sm"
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
                            {moveMode ? 'MOVE MODE: ON' : 'MOVE MODE: OFF'}
                        </Button>
                    </Box>

                    {/* Material Selector for Selected Volume */}
                    <Box
                        p={4}
                        bg="black"
                        border="1px solid"
                        borderColor="yellow"
                    >
                        <Text
                            fontSize="sm"
                            color="yellow"
                            fontWeight="bold"
                            letterSpacing="widest"
                            mb={2}
                        >
                            MATERIAL
                        </Text>
                        <Select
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
                            fontSize="md"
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

                    {/* Selected Volume & Footprint (compact half-size, shown only when a solid is selected) */}
                    {selectedVolume && (
                        <HStack spacing={2} align="stretch">
                            <Box
                                flex="1"
                                p={2}
                                bg="black"
                                border="1px solid"
                                borderColor="green.400"
                            >
                                <Text
                                    fontSize="10px"
                                    color="yellow"
                                    fontWeight="bold"
                                    letterSpacing="wider"
                                    mb={0.5}
                                    noOfLines={1}
                                >
                                    SELECTED VOLUME
                                </Text>
                                <Text
                                    fontSize="md"
                                    fontWeight="bold"
                                    color="green.400"
                                    letterSpacing="wider"
                                >
                                    {`${selectedVolume.volume.toFixed(2)} m³`}
                                </Text>
                            </Box>

                            <Box
                                flex="1"
                                p={2}
                                bg="black"
                                border="1px solid"
                                borderColor="green.400"
                            >
                                <Text
                                    fontSize="10px"
                                    color="yellow"
                                    fontWeight="bold"
                                    letterSpacing="wider"
                                    mb={0.5}
                                    noOfLines={1}
                                >
                                    SELECTED FOOTPRINT
                                </Text>
                                <Text
                                    fontSize="md"
                                    fontWeight="bold"
                                    color="green.400"
                                    letterSpacing="wider"
                                >
                                    {`${selectedVolume.baseArea.toFixed(2)} m²`}
                                </Text>
                            </Box>
                        </HStack>
                    )}

                    {/* Total Volume (Sum of all solids - always shown) */}
                    <Box
                        p={4}
                        bg="black"
                        border="1px solid"
                        borderColor="yellow"
                    >
                        <Text
                            fontSize="sm"
                            color="yellow"
                            fontWeight="bold"
                            letterSpacing="widest"
                            mb={1}
                        >
                            TOTAL VOLUME
                        </Text>
                        <Text
                            fontSize="2xl"
                            fontWeight="bold"
                            color="green.400"
                            letterSpacing="wider"
                        >
                            {`${totalVolumeSum.toFixed(2)} m³`}
                        </Text>
                    </Box>

                    {/* Total Base Footprint Area (Sum of all solids - always shown) */}
                    <Box
                        p={4}
                        bg="black"
                        border="1px solid"
                        borderColor="yellow"
                    >
                        <Text
                            fontSize="sm"
                            color="yellow"
                            fontWeight="bold"
                            letterSpacing="widest"
                            mb={1}
                        >
                            BASE FOOTPRINT AREA
                        </Text>
                        <Text
                            fontSize="2xl"
                            fontWeight="bold"
                            color="green.400"
                            letterSpacing="wider"
                        >
                            {`${totalFootprintSum.toFixed(2)} m²`}
                        </Text>
                    </Box>
                </VStack>
            </Box>
        </Flex>
    );
};

export default PrototypePage;
