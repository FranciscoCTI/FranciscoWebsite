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
    const [volumes, setVolumes] = useState([
        {
            id: 'vol-1',
            name: 'VOLUME 1',
            materialType: 'stone',
            posX: 0,
            posZ: 0,
            width: 4,
            height: 4,
            depth: 4,
            volume: 64,
            baseArea: 16
        }
    ]);
    const [selectedId, setSelectedId] = useState('vol-1');

    const selectedVolume = volumes.find((v) => v.id === selectedId) || null;

    // Add a new distinct volume
    const handleAddVolume = () => {
        const nextNum = volumes.length > 0
            ? Math.max(...volumes.map((v) => {
                const num = parseInt(v.id.replace('vol-', ''), 10);
                return isNaN(num) ? 0 : num;
            })) + 1
            : 1;

        const newId = `vol-${nextNum}`;

        // Compute safe X position with 4m clearance to avoid overlap
        let maxX = -4;
        volumes.forEach((v) => {
            const rightEdge = (v.posX || 0) + (v.width || 4);
            if (rightEdge > maxX) maxX = rightEdge;
        });
        const newPosX = maxX + 4;

        // Cycle through materials for variety: stone, brick, wood, earth, steel
        const materialOptions = ['stone', 'brick', 'wood', 'earth', 'steel'];
        const chosenMaterial = materialOptions[(nextNum - 1) % materialOptions.length];

        const newVol = {
            id: newId,
            name: `VOLUME ${nextNum}`,
            materialType: chosenMaterial,
            posX: newPosX,
            posZ: 0,
            width: 4,
            height: 4,
            depth: 4,
            volume: 64,
            baseArea: 16
        };

        setVolumes((prev) => [...prev, newVol]);
        setSelectedId(newId);
    };

    // Remove the currently selected volume
    const handleRemoveSelected = () => {
        if (!selectedId) return;

        setVolumes((prev) => {
            const remaining = prev.filter((v) => v.id !== selectedId);
            if (remaining.length > 0) {
                setSelectedId(remaining[0].id);
            } else {
                setSelectedId(null);
            }
            return remaining;
        });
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

    // Update dimensions and metrics when face is stretched
    const handleStatsUpdate = ({ id, width, height, depth, volume, baseArea }) => {
        setVolumes((prev) =>
            prev.map((v) => {
                if (v.id === id) {
                    return { ...v, width, height, depth, volume, baseArea };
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
            {/* 3D Viewer Canvas with Multi-Volume Support */}
            <Box flex="1" h="100%" position="relative" overflow="hidden" bg="black">
                <SimpleCubeViewer
                    volumes={volumes}
                    selectedId={selectedId}
                    onSelectVolume={(id) => setSelectedId(id)}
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
                <VStack spacing={5} align="stretch">
                    {/* Volume Management & Selector */}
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
                            VOLUMES ({volumes.length})
                        </Text>

                        {/* Volume Selection Pills */}
                        {volumes.length > 0 ? (
                            <Flex wrap="wrap" gap={2} mb={3}>
                                {volumes.map((vol, idx) => {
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
                                NO VOLUMES IN SCENE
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
                                isDisabled={!selectedId}
                                _hover={{
                                    bg: 'red.500',
                                    color: 'black'
                                }}
                                onClick={handleRemoveSelected}
                            >
                                - REMOVE
                            </Button>
                        </HStack>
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

                    {/* Total Volume for Selected Volume */}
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
                            {selectedVolume ? `${selectedVolume.volume.toFixed(2)} m³` : '-- m³'}
                        </Text>
                    </Box>

                    {/* Base Footprint Area for Selected Volume */}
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
                            {selectedVolume ? `${selectedVolume.baseArea.toFixed(2)} m²` : '-- m²'}
                        </Text>
                    </Box>
                </VStack>
            </Box>
        </Flex>
    );
};

export default PrototypePage;
