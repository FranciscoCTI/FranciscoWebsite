import React from 'react'
import { Box, Container, Flex, Text, HStack, Button, Icon, useColorMode } from '@chakra-ui/react'
import { Link } from 'react-router-dom';
import { IoMoon } from 'react-icons/io5';
import { LuSun } from 'react-icons/lu';
import { SignedIn, SignedOut, RedirectToSignIn, UserButton, SignInButton } from "@clerk/clerk-react";

const NavBar = () => {

    const { colorMode, toggleColorMode } = useColorMode();
    return (
        <Container maxW={"1400px"} px={4}>
            <Flex
                minH={24}
                py={2}
                alignItems={"center"}
                justifyContent={"space-between"}
                flexDir={{ base: 'column', sm: 'row' }}
                gap={3}
            >
                <Link to="/" style={{ textDecoration: 'none' }}>
                    <Box
                        w={{ base: '100%', md: 'auto' }}
                        minW={{ md: '30vw' }}
                        bg="black"
                        borderLeft="3px solid"
                        borderColor="green.400"
                        pl={4}
                        pr={4}
                        py={2.5}
                        fontFamily="monospace"
                        textTransform="uppercase"
                        transition="all 0.15s ease"
                        _hover={{
                            borderColor: "yellow.300"
                        }}
                    >
                        <Flex alignItems="center" gap={2.5} py={1.5} flexWrap="nowrap">
                            <Text
                                fontSize="26px"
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
                                fontSize={{ base: '18px', xl: '22px' }}
                                fontWeight="bold"
                                lineHeight="1"
                                letterSpacing="0.09em"
                                color="yellow.300"
                                textShadow="0 0 8px rgba(250, 204, 21, 0.45)"
                                whiteSpace="nowrap"
                                transform="scaleY(1.65)"
                                transformOrigin="center"
                            >
                                FRANCISCO CONTRERAS
                            </Text>
                            <Text
                                as="span"
                                display="inline-block"
                                fontSize={{ base: '14px', xl: '16px' }}
                                fontWeight="bold"
                                lineHeight="1"
                                letterSpacing="0.06em"
                                color="green.400"
                                whiteSpace="nowrap"
                                transform="scaleY(1.5)"
                                transformOrigin="center"
                            >
                                : AEC DEVELOPER
                            </Text>
                            <Box
                                as="span"
                                display="inline-block"
                                w="11px"
                                h="32px"
                                bg="green.400"
                                flexShrink={0}
                                sx={{ animation: "cad-cursor-blink 1s step-end infinite" }}
                            />
                        </Flex>
                    </Box>
                </Link>
                <HStack spacing={2} alignItems={"center"} fontFamily={'monospace'}>
                    <Link to={"/employers"}>
                        <Button borderRadius={0}>
                            Employers
                        </Button>
                    </Link>
                    <Link to={"/Projects"}>
                        <Button borderRadius={0}>
                            Projects
                        </Button>
                    </Link>
                    <Link to={"/Technologies"}>
                        <Button borderRadius={0}>
                            Technologies
                        </Button>
                    </Link>
                    <Link to={"/Prototype"}>
                        <Button borderRadius={0}>
                            Prototype
                        </Button>
                    </Link>
                    <Link to={"/contact"}>
                        <Button borderRadius={0}>
                            Contact me
                        </Button>
                    </Link>
                    <Button borderRadius={0} onClick={toggleColorMode}>
                        {
                            colorMode === 'light' ? <IoMoon /> : <LuSun size="20" />
                        }
                    </Button>
                </HStack>
                <SignedIn>
                    <UserButton />
                </SignedIn>
                <SignedOut>
                    <SignInButton mode="modal">
                        <Button bg="blue.500" color="white" borderRadius={0} _hover={{ bg: "blue.600" }}>
                            Sign In
                        </Button>
                    </SignInButton>
                </SignedOut>
            </Flex>
        </Container >
    )
}

export default NavBar