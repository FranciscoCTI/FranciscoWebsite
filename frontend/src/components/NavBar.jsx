import React from 'react'
import {
    Box,
    Container,
    Flex,
    Text,
    HStack,
    VStack,
    Button,
    IconButton,
    Collapse,
    SimpleGrid,
    useColorMode,
    useDisclosure
} from '@chakra-ui/react'
import { Link } from 'react-router-dom';
import { IoMoon, IoMenu, IoClose } from 'react-icons/io5';
import { LuSun } from 'react-icons/lu';
import { SignedIn, SignedOut, UserButton, SignInButton } from "@clerk/clerk-react";

const NAV_LINKS = [
    { to: '/employers', label: 'Employers' },
    { to: '/Projects', label: 'Projects' },
    { to: '/Technologies', label: 'Technologies' },
    { to: '/Prototype', label: 'Prototype' },
    { to: '/contact', label: 'Contact me' }
];

const NavBar = () => {
    const { colorMode, toggleColorMode } = useColorMode();
    const { isOpen, onToggle, onClose } = useDisclosure();

    return (
        <Container maxW={"1400px"} px={{ base: 2.5, md: 4 }}>
            <Flex
                minH={{ base: 14, md: 24 }}
                py={{ base: 1.5, md: 2 }}
                alignItems={"center"}
                justifyContent={"space-between"}
                gap={{ base: 2, md: 3 }}
            >
                <Link to="/" style={{ textDecoration: 'none', minWidth: 0, flexShrink: 1 }} onClick={onClose}>
                    <Box
                        maxW="100%"
                        minW={{ lg: '30vw' }}
                        bg="black"
                        borderLeft="3px solid"
                        borderColor="green.400"
                        px={{ base: 2.5, md: 4 }}
                        py={{ base: 1.5, md: 2.5 }}
                        fontFamily="monospace"
                        textTransform="uppercase"
                        overflow="hidden"
                        transition="all 0.15s ease"
                        _hover={{
                            borderColor: "yellow.300"
                        }}
                    >
                        <Flex alignItems="center" gap={{ base: 1.5, md: 2.5 }} py={{ base: 0.5, md: 1.5 }} flexWrap="nowrap">
                            <Text
                                fontSize={{ base: '16px', md: '26px' }}
                                fontWeight="bold"
                                color="green.400"
                                lineHeight="1"
                                flexShrink={0}
                            >
                                &gt;
                            </Text>
                            <Text
                                as="span"
                                display="inline-block"
                                fontSize={{ base: '12px', sm: '15px', xl: '22px' }}
                                fontWeight="bold"
                                lineHeight="1"
                                letterSpacing={{ base: '0.04em', md: '0.09em' }}
                                color="yellow.300"
                                textShadow="0 0 8px rgba(250, 204, 21, 0.45)"
                                whiteSpace="nowrap"
                                transform={{ base: 'scaleY(1.3)', md: 'scaleY(1.65)' }}
                                transformOrigin="center"
                            >
                                FRANCISCO CONTRERAS
                            </Text>
                            <Text
                                as="span"
                                display={{ base: 'none', sm: 'inline-block' }}
                                fontSize={{ sm: '11px', xl: '16px' }}
                                fontWeight="bold"
                                lineHeight="1"
                                letterSpacing="0.06em"
                                color="green.400"
                                whiteSpace="nowrap"
                                transform={{ base: 'scaleY(1.25)', md: 'scaleY(1.5)' }}
                                transformOrigin="center"
                            >
                                : AEC DEVELOPER
                            </Text>
                            <Box
                                as="span"
                                display="inline-block"
                                w={{ base: '7px', md: '11px' }}
                                h={{ base: '18px', md: '32px' }}
                                bg="green.400"
                                flexShrink={0}
                                sx={{ animation: "cad-cursor-blink 1s step-end infinite" }}
                            />
                        </Flex>
                    </Box>
                </Link>

                {/* Desktop Navigation */}
                <HStack
                    display={{ base: 'none', lg: 'flex' }}
                    spacing={2}
                    alignItems={"center"}
                    fontFamily={'monospace'}
                >
                    {NAV_LINKS.map((item) => (
                        <Link key={item.to} to={item.to}>
                            <Button borderRadius={0}>
                                {item.label}
                            </Button>
                        </Link>
                    ))}
                    <Button borderRadius={0} onClick={toggleColorMode}>
                        {colorMode === 'light' ? <IoMoon /> : <LuSun size="20" />}
                    </Button>
                </HStack>

                {/* Right-side Auth + Mobile Menu Controls */}
                <HStack spacing={2} flexShrink={0} fontFamily="monospace">
                    <Button
                        display={{ base: 'inline-flex', lg: 'none' }}
                        size="sm"
                        borderRadius={0}
                        onClick={toggleColorMode}
                        aria-label="Toggle color mode"
                    >
                        {colorMode === 'light' ? <IoMoon /> : <LuSun size="18" />}
                    </Button>

                    <SignedIn>
                        <UserButton />
                    </SignedIn>
                    <SignedOut>
                        <SignInButton mode="modal">
                            <Button
                                size={{ base: 'sm', lg: 'md' }}
                                bg="blue.500"
                                color="white"
                                borderRadius={0}
                                _hover={{ bg: "blue.600" }}
                            >
                                Sign In
                            </Button>
                        </SignInButton>
                    </SignedOut>

                    <IconButton
                        display={{ base: 'inline-flex', lg: 'none' }}
                        size="sm"
                        borderRadius={0}
                        icon={isOpen ? <IoClose size={20} /> : <IoMenu size={20} />}
                        aria-label="Toggle navigation menu"
                        onClick={onToggle}
                    />
                </HStack>
            </Flex>

            {/* Mobile / Tablet Collapsible Menu */}
            <Collapse in={isOpen} animateOpacity>
                <VStack
                    display={{ base: 'flex', lg: 'none' }}
                    pb={3}
                    pt={1}
                    align="stretch"
                    fontFamily="monospace"
                >
                    <SimpleGrid columns={{ base: 2, sm: 3 }} spacing={2}>
                        {NAV_LINKS.map((item) => (
                            <Link key={item.to} to={item.to} onClick={onClose}>
                                <Button w="100%" size="sm" borderRadius={0}>
                                    {item.label}
                                </Button>
                            </Link>
                        ))}
                    </SimpleGrid>
                </VStack>
            </Collapse>
        </Container>
    )
}

export default NavBar
