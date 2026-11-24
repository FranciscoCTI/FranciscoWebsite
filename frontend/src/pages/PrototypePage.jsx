import React, { useState } from 'react';
import {
    Box,
    Flex,
    VStack,
    Text,
    Select
} from '@chakra-ui/react';
import SimpleCubeViewer from '../components/SimpleCubeViewer';

const PrototypePage = () => {
    const [material, setMaterial] = useState('stone');
    const [stats, setStats] = useState({
        volume: 64,
        baseArea: 16
    });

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
            {/* 3D Viewer Canvas with Solid Face Grabbing */}
            <Box flex="1" h="100%" position="relative" overflow="hidden" bg="black">
                <SimpleCubeViewer
                    cubeSize={{ width: 4, height: 4, depth: 4 }}
                    materialType={material}
                    onStatsUpdate={({ volume, baseArea }) => {
                        setStats({ volume, baseArea });
                    }}
                />
            </Box>

            {/* 80s Terminal Sidebar */}
            <Box
                w={{ base: '100%', md: '280px', lg: '300px' }}
                h="100%"
                bg="black"
                borderLeft="2px solid"
                borderColor="yellow"
                p={6}
                fontFamily="monospace"
                zIndex={20}
            >
                <VStack spacing={6} align="stretch">
                    <Box
                        p={5}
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
                            MATERIAL
                        </Text>
                        <Select
                            value={material}
                            onChange={(e) => setMaterial(e.target.value)}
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

                    <Box
                        p={5}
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
                            TOTAL VOLUME
                        </Text>
                        <Text
                            fontSize="3xl"
                            fontWeight="bold"
                            color="green.400"
                            letterSpacing="wider"
                        >
                            {stats.volume.toFixed(2)} m³
                        </Text>
                    </Box>

                    <Box
                        p={5}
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
                            BASE FOOTPRINT AREA
                        </Text>
                        <Text
                            fontSize="3xl"
                            fontWeight="bold"
                            color="green.400"
                            letterSpacing="wider"
                        >
                            {stats.baseArea.toFixed(2)} m²
                        </Text>
                    </Box>
                </VStack>
            </Box>
        </Flex>
    );
};

export default PrototypePage;
