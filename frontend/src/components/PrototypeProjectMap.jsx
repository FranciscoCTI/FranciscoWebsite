import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, MarkerF, OverlayView, useJsApiLoader } from '@react-google-maps/api';
import { Box, Button, Flex, HStack, Text, VStack } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, setPrototypeLanguage } from '../i18n';
import { PrototypeCadMapStyle } from './MapStyles.js';

const createHouseMarkerIcon = (isActive) => {
    const stroke = isActive ? '#4ade80' : '#060807';
    const doorFill = '#060807';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><polygon points="20,4 36,18 32,18 32,35 8,35 8,18 4,18" fill="#facc15" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="miter"/><rect x="16" y="22" width="8" height="13" fill="${doorFill}"/></svg>`;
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
    isMasterUser = false,
    clerkUserName = null,
    clerkLabel = null,
    saveStatus = 'IDLE',
    loading = false,
    saving = false,
    onSelectHouse,
    onLocationChange,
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
    const hasInitialFitRef = useRef(false);

    // Build list of renderable markers: all projects for master user, or single active project
    const markers = useMemo(() => {
        if (isMasterUser && houses.length > 0) {
            return houses
                .filter((h) => Array.isArray(h.location?.coordinates) && h.location.coordinates.length === 2)
                .map((h) => {
                    const isSelected = h._id === selectedHouseId;
                    const vols = isSelected ? volumesCount : (Array.isArray(h.volumes) ? h.volumes.length : 0);
                    const area = isSelected
                        ? totalFootprint
                        : (Array.isArray(h.volumes)
                            ? h.volumes.reduce((sum, v) => sum + (v.baseArea ?? (v.width || 0) * (v.depth || 0)), 0)
                            : 0);
                    return {
                        id: h._id,
                        house: h,
                        name: isSelected ? houseName : (h.name || 'MY HOUSE'),
                        position: isSelected && location
                            ? location
                            : { lat: h.location.coordinates[1], lng: h.location.coordinates[0] },
                        volumesCount: vols,
                        totalFootprint: area,
                        ownerId: h.userId,
                        ownerName: h.userName || (h.userId === activeUserId && clerkUserName ? clerkUserName : h.userId)
                    };
                });
        }
        if (location) {
            return [{
                id: selectedHouseId || 'active-house',
                house: null,
                name: houseName,
                position: location,
                volumesCount,
                totalFootprint,
                ownerId: null,
                ownerName: clerkUserName || null
            }];
        }
        return [];
    }, [isMasterUser, houses, selectedHouseId, houseName, location, volumesCount, totalFootprint]);

    const mapCenter = useMemo(() => location || markers[0]?.position || DEFAULT_CENTER, [location, markers]);

    const onLoad = useCallback((mapInstance) => {
        setMap(mapInstance);
    }, []);

    const onUnmount = useCallback(() => {
        setMap(null);
        hasInitialFitRef.current = false;
    }, []);

    // Center precisely on project (or fit all projects for master user on initial load)
    useEffect(() => {
        if (!map || hasInitialFitRef.current) return;
        if (isMasterUser && markers.length > 1 && window.google?.maps?.LatLngBounds) {
            const bounds = new window.google.maps.LatLngBounds();
            markers.forEach((m) => bounds.extend(m.position));
            map.fitBounds(bounds, 60);
            hasInitialFitRef.current = true;
            return;
        }
        if (location) {
            map.panTo(location);
            if ((map.getZoom() || 0) < 15) {
                map.setZoom(16);
            }
            hasInitialFitRef.current = true;
        }
    }, [map, isMasterUser, markers, location]);

    const handleMapClick = (e) => {
        if (location || !e?.latLng) return;
        const nextLoc = {
            lat: e.latLng.lat(),
            lng: e.latLng.lng()
        };
        onLocationChange?.(nextLoc, null);
        setShowInfo(true);
    };

    const handleMarkerDragEnd = (e, markerItem) => {
        if (!e?.latLng) return;
        const nextLoc = {
            lat: e.latLng.lat(),
            lng: e.latLng.lng()
        };
        onLocationChange?.(nextLoc, markerItem.house);
        setShowInfo(true);
    };

    const ownHouse = useMemo(() => {
        if (!isMasterUser || !activeUserId) return null;
        return houses.find((h) => h.userId === activeUserId) || null;
    }, [isMasterUser, houses, activeUserId]);

    const ownLocation = useMemo(() => {
        if (!isMasterUser) return location;
        if (ownHouse && ownHouse._id === selectedHouseId && location) return location;
        if (Array.isArray(ownHouse?.location?.coordinates) && ownHouse.location.coordinates.length === 2) {
            return { lat: ownHouse.location.coordinates[1], lng: ownHouse.location.coordinates[0] };
        }
        return null;
    }, [isMasterUser, ownHouse, selectedHouseId, location]);

    const handleCenterOnProject = () => {
        if (!map || !ownLocation) return;
        if (ownHouse && ownHouse._id !== selectedHouseId) {
            onSelectHouse?.(ownHouse);
        }
        map.panTo(ownLocation);
        map.setZoom(16);
        setShowInfo(true);
    };

    const activeMarkerId = selectedHouseId || markers[0]?.id;

    return (
        <Box w="100%" h="100%" minH="inherit" position="relative" bg="black" fontFamily="monospace">
            {isLoaded ? (
                <GoogleMap
                    mapContainerStyle={{ width: '100%', height: '100%' }}
                    center={mapCenter}
                    zoom={location ? 16 : 13}
                    onLoad={onLoad}
                    onUnmount={onUnmount}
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
                                draggable={true}
                                icon={{
                                    url: createHouseMarkerIcon(isActive),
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
                                            borderColor="yellow"
                                            p={{ base: 2, md: 3 }}
                                            minW={{ base: '195px', sm: '230px' }}
                                            maxW="calc(100vw - 32px)"
                                            fontFamily="monospace"
                                            boxShadow="dark-lg"
                                        >
                                            <HStack justify="space-between" mb={1.5} spacing={2}>
                                                <Text
                                                    fontSize="xs"
                                                    fontWeight="bold"
                                                    color="yellow"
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
                                                <Text color="green.400">
                                                    {t('map.lat', { val: m.position.lat.toFixed(6) })}
                                                </Text>
                                                <Text color="green.400">
                                                    {t('map.lng', { val: m.position.lng.toFixed(6) })}
                                                </Text>
                                                <Text color="whiteAlpha.800">
                                                    {t('map.solidsArea', { count: m.volumesCount, area: m.totalFootprint.toFixed(2) })}
                                                </Text>
                                                {isMasterUser && m.ownerName && (
                                                    <Text fontSize="10px" color="whiteAlpha.600" isTruncated>
                                                        {t('map.owner', { name: m.ownerName })}
                                                    </Text>
                                                )}
                                            </VStack>
                                            <Button
                                                w="100%"
                                                size="xs"
                                                borderRadius="none"
                                                fontFamily="monospace"
                                                fontWeight="bold"
                                                letterSpacing="wider"
                                                bg="yellow"
                                                color="black"
                                                _hover={{ bg: 'green.400', color: 'black' }}
                                                onClick={() => {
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
                {isMasterUser && (
                    <Text fontSize="10px" letterSpacing="wider" color="green.400" fontWeight="bold">
                        {t('map.masterView', { count: houses.length })}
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
                        color="yellow"
                        border="1px solid"
                        borderColor="yellow"
                        _hover={{ bg: 'yellow', color: 'black' }}
                        onClick={handleCenterOnProject}
                    >
                        {t('map.goToHouse')}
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

            {/* Bottom-left prompt only when no project location is set yet */}
            {!location && !isMasterUser && (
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
                        {t('map.clickToSet')}
                    </Text>
                </HStack>
            )}
        </Box>
    );
};

export default PrototypeProjectMap;
