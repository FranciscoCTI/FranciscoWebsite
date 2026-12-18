import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, MarkerF, OverlayView, useJsApiLoader } from '@react-google-maps/api';
import { Box, Button, Flex, HStack, Text, VStack } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, setPrototypeLanguage } from '../i18n';
import { PrototypeCadMapStyle } from './MapStyles.js';

const createHouseMarkerIcon = (isOwn, isActive) => {
    const fill = isOwn ? '#3b82f6' : '#facc15';
    const stroke = isActive ? '#ffffff' : '#060807';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><polygon points="20,4 36,18 32,18 32,35 8,35 8,18 4,18" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="miter"/><rect x="16" y="22" width="8" height="13" fill="#060807"/></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const DEFAULT_CENTER = {
    lat: -36.829550693894596,
    lng: -73.03672092503368
};

const PrototypeProjectMap = ({
    location = null,
    houseName = 'MY HOUSE',
    volumesCount = 0,
    totalFootprint = 0,
    houses = [],
    selectedHouseId = null,
    activeUserId = null,
    canCreateOwnProject = false,
    canAddProjects = false,
    canRemoveCurrentProject = false,
    savedCameraRef = null,
    clerkUserName = null,
    clerkLabel = null,
    saveStatus = 'IDLE',
    loading = false,
    saving = false,
    onSelectHouse,
    onLocationChange,
    onCreateAdminProject,
    onRemoveCurrentProject,
    onOpenBuilder
}) => {
    const { t, i18n } = useTranslation();
    const activeLang = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2);
    const { isLoaded } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    });

    const [map, setMap] = useState(null);
    const [showInfo, setShowInfo] = useState(true);
    const [isAddingProject, setIsAddingProject] = useState(false);
    const hasInitialFitRef = useRef(false);

    // Render all saved projects with a valid location; distinguish the signed-in user's own project
    const markers = useMemo(() => {
        const list = Array.isArray(houses) ? houses : [];
        const rendered = list
            .filter((h) => Array.isArray(h.location?.coordinates) && h.location.coordinates.length === 2)
            .map((h) => {
                const isSelected = h._id === selectedHouseId;
                const isOwn = Boolean(activeUserId && h.userId === activeUserId);
                const vols = isSelected ? volumesCount : (Array.isArray(h.volumes) ? h.volumes.length : 0);
                const area = isSelected
                    ? totalFootprint
                    : (Array.isArray(h.volumes)
                        ? h.volumes.reduce((sum, v) => sum + (v.baseArea ?? (v.width || 0) * (v.depth || 0)), 0)
                        : 0);
                return {
                    id: h._id,
                    house: h,
                    isOwn,
                    name: isSelected ? houseName : (h.name || 'MY HOUSE'),
                    position: isSelected && location
                        ? location
                        : { lat: h.location.coordinates[1], lng: h.location.coordinates[0] },
                    volumesCount: vols,
                    totalFootprint: area,
                    ownerId: h.userId,
                    ownerName: h.userName || (isOwn && clerkUserName ? clerkUserName : h.userId)
                };
            });

        // If user just placed a new unsaved pin before it exists in houses list
        if (location && !selectedHouseId && !rendered.some((m) => m.isOwn)) {
            rendered.push({
                id: 'new-own-house',
                house: null,
                isOwn: true,
                name: houseName,
                position: location,
                volumesCount,
                totalFootprint,
                ownerId: activeUserId,
                ownerName: clerkUserName || activeUserId
            });
        }
        return rendered;
    }, [houses, selectedHouseId, activeUserId, clerkUserName, houseName, location, volumesCount, totalFootprint]);

    const ownHouse = useMemo(() => {
        if (!activeUserId) return null;
        return houses.find((h) => h.userId === activeUserId) || null;
    }, [houses, activeUserId]);

    const ownLocation = useMemo(() => {
        if (ownHouse && ownHouse._id === selectedHouseId && location) return location;
        if (Array.isArray(ownHouse?.location?.coordinates) && ownHouse.location.coordinates.length === 2) {
            return { lat: ownHouse.location.coordinates[1], lng: ownHouse.location.coordinates[0] };
        }
        if (!ownHouse && location && canCreateOwnProject) return location;
        return null;
    }, [ownHouse, selectedHouseId, location, canCreateOwnProject]);

    const initialCenterRef = useRef(
        savedCameraRef?.current?.center || ownLocation || location || markers[0]?.position || DEFAULT_CENTER
    );
    const initialZoomRef = useRef(
        savedCameraRef?.current?.zoom ?? (ownLocation ? 16 : 13)
    );

    const saveCurrentCamera = useCallback((mapInstance) => {
        if (!mapInstance || !savedCameraRef) return;
        const c = mapInstance.getCenter();
        if (c) {
            savedCameraRef.current = {
                center: { lat: c.lat(), lng: c.lng() },
                zoom: mapInstance.getZoom()
            };
        }
    }, [savedCameraRef]);

    const onLoad = useCallback((mapInstance) => {
        setMap(mapInstance);
    }, []);

    const onUnmount = useCallback(() => {
        setMap(null);
        hasInitialFitRef.current = false;
    }, []);

    // Restore last camera if returning from 3D builder; otherwise center on initial load only
    useEffect(() => {
        if (!map || hasInitialFitRef.current) return;
        if (savedCameraRef?.current) {
            map.setCenter(savedCameraRef.current.center);
            if (typeof savedCameraRef.current.zoom === 'number') {
                map.setZoom(savedCameraRef.current.zoom);
            }
            hasInitialFitRef.current = true;
            return;
        }
        if (ownLocation) {
            map.panTo(ownLocation);
            if ((map.getZoom() || 0) < 15) {
                map.setZoom(16);
            }
            hasInitialFitRef.current = true;
            return;
        }
        if (markers.length > 1 && window.google?.maps?.LatLngBounds) {
            const bounds = new window.google.maps.LatLngBounds();
            markers.forEach((m) => bounds.extend(m.position));
            map.fitBounds(bounds, 60);
            hasInitialFitRef.current = true;
            return;
        }
        if (markers.length === 1) {
            map.panTo(markers[0].position);
            map.setZoom(16);
            hasInitialFitRef.current = true;
        }
    }, [map, savedCameraRef, ownLocation, markers]);

    const handleMapClick = (e) => {
        if (!e?.latLng) return;
        if (canAddProjects && isAddingProject) {
            hasInitialFitRef.current = true;
            onCreateAdminProject?.({
                lat: e.latLng.lat(),
                lng: e.latLng.lng()
            });
            setIsAddingProject(false);
            setShowInfo(true);
            return;
        }
        if (ownLocation || !canCreateOwnProject) return;
        hasInitialFitRef.current = true;
        const nextLoc = {
            lat: e.latLng.lat(),
            lng: e.latLng.lng()
        };
        onLocationChange?.(nextLoc, null);
        setShowInfo(true);
    };

    const handleMarkerDragEnd = (e, markerItem) => {
        if (!markerItem.isOwn || !e?.latLng) return;
        const nextLoc = {
            lat: e.latLng.lat(),
            lng: e.latLng.lng()
        };
        onLocationChange?.(nextLoc, markerItem.house);
        setShowInfo(true);
    };

    const handleCenterOnProject = () => {
        if (!map || !ownLocation) return;
        if (ownHouse && ownHouse._id !== selectedHouseId) {
            onSelectHouse?.(ownHouse);
        }
        map.panTo(ownLocation);
        map.setZoom(16);
        setShowInfo(true);
    };

    const activeMarkerId = selectedHouseId || markers.find((m) => m.isOwn)?.id || markers[0]?.id;

    return (
        <Box w="100%" h="100%" minH="inherit" position="relative" bg="black" fontFamily="monospace">
            {isLoaded ? (
                <GoogleMap
                    mapContainerStyle={{ width: '100%', height: '100%' }}
                    center={initialCenterRef.current}
                    zoom={initialZoomRef.current}
                    onLoad={onLoad}
                    onUnmount={onUnmount}
                    onIdle={() => saveCurrentCamera(map)}
                    onClick={handleMapClick}
                    options={{
                        disableDoubleClickZoom: true,
                        scrollwheel: true,
                        streetViewControl: false,
                        mapTypeControl: false,
                        clickableIcons: false,
                        disableDefaultUI: true,
                        styles: PrototypeCadMapStyle
                    }}
                >
                    {markers.map((m) => {
                        const isActive = m.id === activeMarkerId;
                        return (
                            <MarkerF
                                key={m.id}
                                position={m.position}
                                draggable={m.isOwn}
                                zIndex={m.isOwn ? 200 : isActive ? 100 : 1}
                                icon={{
                                    url: createHouseMarkerIcon(m.isOwn, isActive),
                                    scaledSize: { width: isActive ? 42 : 34, height: isActive ? 42 : 34 }
                                }}
                                onClick={() => {
                                    if (m.house) onSelectHouse?.(m.house);
                                    setShowInfo(true);
                                    if (map) {
                                        map.panTo(m.position);
                                    }
                                }}
                                onDragEnd={(e) => handleMarkerDragEnd(e, m)}
                            >
                                {showInfo && isActive && (
                                    <OverlayView
                                        position={m.position}
                                        mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                                    >
                                        <Box
                                            onClick={(e) => e.stopPropagation()}
                                            transform="translate(-50%, -125%)"
                                            bg="black"
                                            border="2px solid"
                                            borderColor={m.isOwn ? 'blue.400' : 'yellow'}
                                            p={{ base: 2, md: 3 }}
                                            minW={{ base: '195px', sm: '230px' }}
                                            maxW="calc(100vw - 32px)"
                                            fontFamily="monospace"
                                            boxShadow="dark-lg"
                                        >
                                            <HStack justify="space-between" mb={1} spacing={2}>
                                                <Text
                                                    fontSize="xs"
                                                    fontWeight="bold"
                                                    color={m.isOwn ? 'blue.300' : 'yellow'}
                                                    letterSpacing="widest"
                                                    isTruncated
                                                >
                                                    {(m.name || 'MY HOUSE').toUpperCase()}
                                                </Text>
                                                <Text
                                                    fontSize="10px"
                                                    color="yellow"
                                                    cursor="pointer"
                                                    flexShrink={0}
                                                    onClick={() => setShowInfo(false)}
                                                >
                                                    [X]
                                                </Text>
                                            </HStack>

                                            <VStack align="stretch" spacing={1} mb={2.5} fontSize="11px">
                                                {m.ownerName && (
                                                    <Text fontSize="10px" color={m.isOwn ? 'blue.300' : 'whiteAlpha.700'} isTruncated>
                                                        {t('map.owner', { name: m.ownerName })}
                                                    </Text>
                                                )}
                                                <Text color="green.400">
                                                    {t('map.lat', { val: m.position.lat.toFixed(6) })}
                                                </Text>
                                                <Text color="green.400">
                                                    {t('map.lng', { val: m.position.lng.toFixed(6) })}
                                                </Text>
                                                <Text color="whiteAlpha.800">
                                                    {t('map.solidsArea', { count: m.volumesCount, area: m.totalFootprint.toFixed(2) })}
                                                </Text>
                                            </VStack>
                                            <Button
                                                w="100%"
                                                size="xs"
                                                borderRadius="none"
                                                fontFamily="monospace"
                                                fontWeight="bold"
                                                letterSpacing="wider"
                                                bg={m.isOwn ? 'blue.400' : 'yellow'}
                                                color="black"
                                                _hover={{ bg: m.isOwn ? 'blue.300' : 'green.300', color: 'black' }}
                                                onClick={() => {
                                                    saveCurrentCamera(map);
                                                    if (m.house) onSelectHouse?.(m.house);
                                                    onOpenBuilder?.();
                                                }}
                                            >
                                                {t('map.openBuilder')}
                                            </Button>
                                        </Box>
                                    </OverlayView>
                                )}
                            </MarkerF>
                        );
                    })}
                </GoogleMap>
            ) : (
                <Flex w="100%" h="100%" align="center" justify="center">
                    <Text color="yellow" fontSize="sm" letterSpacing="widest">
                        {t('map.loading')}
                    </Text>
                </Flex>
            )}

            {/* Top-left Clerk User, DB Status & Go To House HUD */}
            <VStack
                position="absolute"
                top={{ base: 2, md: 3 }}
                left={{ base: 2, md: 4 }}
                maxW={{ base: 'calc(100% - 125px)', sm: 'none' }}
                align="flex-start"
                spacing={1}
                zIndex={10}
                pointerEvents="auto"
                bg="blackAlpha.800"
                border="1px solid"
                borderColor="yellow"
                px={{ base: 2, md: 3 }}
                py={{ base: 1.5, md: 2 }}
            >
                {clerkLabel && (
                    <Text fontSize="xs" letterSpacing="wider" color="yellow">
                        {clerkLabel}
                    </Text>
                )}
                <Text
                    fontSize="10px"
                    letterSpacing="wider"
                    color={saveStatus === 'ERROR' ? 'red.400' : saveStatus === 'SYNCED' ? 'green.300' : 'yellow'}
                >
                    {loading ? t('db.loading') : saving ? t('db.saving') : t(`db.${saveStatus.toLowerCase()}`, { defaultValue: `DB: ${saveStatus}` })}
                </Text>
                {ownLocation && (
                    <Button
                        size="xs"
                        mt={1}
                        w="100%"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        bg="black"
                        color="blue.300"
                        border="1px solid"
                        borderColor="blue.400"
                        _hover={{ bg: 'blue.400', color: 'black' }}
                        onClick={handleCenterOnProject}
                    >
                        {t('map.goToHouse')}
                    </Button>
                )}
                {canAddProjects && (
                    <Button
                        size="xs"
                        mt={1}
                        w="100%"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        letterSpacing="wider"
                        bg={isAddingProject ? 'green.400' : 'yellow'}
                        color="black"
                        border="1px solid"
                        borderColor={isAddingProject ? 'green.400' : 'yellow'}
                        _hover={{ bg: isAddingProject ? 'green.300' : 'yellow.300', color: 'black' }}
                        onClick={() => setIsAddingProject((prev) => !prev)}
                    >
                        {isAddingProject ? t("map.cancelAdd") : t("map.addProject")}
                    </Button>
                )}
                {canRemoveCurrentProject && (
                    <Button
                        size="xs"
                        mt={1}
                        w="100%"
                        borderRadius="none"
                        fontFamily="monospace"
                        fontWeight="bold"
                        letterSpacing="wider"
                        bg="black"
                        color="red.400"
                        border="1px solid"
                        borderColor="red.400"
                        _hover={{ bg: 'red.500', color: 'black' }}
                        onClick={onRemoveCurrentProject}
                    >
                        {t('map.removeProject')}
                    </Button>
                )}
            </VStack>

            {/* Top-right Language Switcher */}
            <HStack
                position="absolute"
                top={{ base: 2, md: 3 }}
                right={{ base: 2, md: 4 }}
                spacing={0}
                zIndex={10}
                bg="blackAlpha.800"
                border="1px solid"
                borderColor="yellow"
            >
                {SUPPORTED_LANGUAGES.map((lng, idx) => {
                    const isSelected = activeLang === lng.code;
                    return (
                        <Button
                            key={lng.code}
                            size="xs"
                            borderRadius="none"
                            fontFamily="monospace"
                            fontWeight="bold"
                            bg={isSelected ? 'yellow' : 'black'}
                            color={isSelected ? 'black' : 'yellow'}
                            borderLeft={idx > 0 ? '1px solid' : 'none'}
                            borderColor="yellow"
                            _hover={{ bg: isSelected ? 'yellow' : 'gray.900' }}
                            onClick={() => setPrototypeLanguage(lng.code)}
                        >
                            {lng.label}
                        </Button>
                    );
                })}
            </HStack>

            {/* Bottom-left prompt when placing a new project */}
            {((canAddProjects && isAddingProject) || (!ownLocation && canCreateOwnProject)) && (
                <HStack
                    position="absolute"
                    bottom={{ base: 14, md: 16 }}
                    left={{ base: 2, md: 4 }}
                    right={{ base: 2, md: 'auto' }}
                    maxW={{ base: 'calc(100vw - 16px)', md: '460px' }}
                    spacing={2}
                    zIndex={10}
                    bg="blackAlpha.800"
                    border="1px solid"
                    borderColor="yellow"
                    p={{ base: 2, md: 2.5 }}
                    flexWrap="wrap"
                >
                    <Text fontSize="11px" color="yellow" letterSpacing="wider">
                        {canAddProjects && isAddingProject ? t('map.clickToPlaceNew') : t('map.clickToSet')}
                    </Text>
                </HStack>
            )}
        </Box>
    );
};

export default PrototypeProjectMap;
