import React, { useEffect, useState } from 'react';
import {
    Box,
    Button,
    Input,
    Modal,
    ModalBody,
    ModalCloseButton,
    ModalContent,
    ModalHeader,
    ModalOverlay,
    Text,
    Textarea,
    VStack,
    useDisclosure
} from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';

const PrototypeFeedback = ({ defaultName = '', defaultEmail = '' }) => {
    const { t } = useTranslation();
    const { isOpen, onOpen, onClose } = useDisclosure();

    const [name, setName] = useState(defaultName);
    const [email, setEmail] = useState(defaultEmail);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [status, setStatus] = useState(null); // { type: 'success' | 'error', text: string }

    useEffect(() => {
        if (isOpen) {
            if (!name && defaultName) setName(defaultName);
            if (!email && defaultEmail) setEmail(defaultEmail);
            setStatus(null);
        }
    }, [isOpen, defaultName, defaultEmail]);

    const handleSend = async (e) => {
        e.preventDefault();
        if (!name.trim() || !email.trim() || !message.trim()) {
            setStatus({ type: 'error', text: t('feedback.required') });
            return;
        }

        setSending(true);
        setStatus(null);
        try {
            const res = await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name.trim(),
                    email: email.trim(),
                    message: message.trim()
                })
            });
            const data = await res.json();
            if (res.ok && data?.success) {
                setStatus({ type: 'success', text: t('feedback.sent') });
                setMessage('');
            } else {
                setStatus({ type: 'error', text: data?.message || 'Error sending feedback.' });
            }
        } catch (err) {
            setStatus({ type: 'error', text: err.message || 'Network error.' });
        } finally {
            setSending(false);
        }
    };

    return (
        <>
            <Button
                position="absolute"
                bottom={{ base: 2, md: 4 }}
                left={{ base: 2, md: 4 }}
                zIndex={30}
                size={{ base: 'sm', md: 'md' }}
                px={{ base: 3.5, md: 6 }}
                py={{ base: 4, md: 6 }}
                fontSize={{ base: 'xs', md: 'sm' }}
                borderRadius="none"
                fontFamily="monospace"
                fontWeight="bold"
                letterSpacing="wider"
                bg="blackAlpha.800"
                color="yellow"
                border="1px solid"
                borderColor="yellow"
                _hover={{ bg: 'yellow', color: 'black' }}
                onClick={onOpen}
            >
                {t('feedback.button')}
            </Button>

            <Modal isOpen={isOpen} onClose={onClose} isCentered>
                <ModalOverlay bg="blackAlpha.700" />
                <ModalContent
                    bg="black"
                    color="yellow"
                    border="2px solid"
                    borderColor="yellow"
                    borderRadius="none"
                    fontFamily="monospace"
                    maxW={{ base: '92%', md: '440px' }}
                >
                    <ModalHeader
                        fontSize="sm"
                        fontWeight="bold"
                        letterSpacing="widest"
                        borderBottom="1px solid"
                        borderColor="yellow"
                    >
                        {t('feedback.title')}
                    </ModalHeader>
                    <ModalCloseButton color="yellow" borderRadius="none" />
                    <ModalBody py={4}>
                        <Box as="form" onSubmit={handleSend}>
                            <VStack spacing={3} align="stretch">
                                <Box>
                                    <Text fontSize="xs" fontWeight="bold" letterSpacing="wider" mb={1}>
                                        {t('feedback.name')}
                                    </Text>
                                    <Input
                                        size="sm"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder={t('feedback.namePlaceholder')}
                                        bg="black"
                                        color="green.400"
                                        borderColor="yellow"
                                        focusBorderColor="green.400"
                                        borderRadius="none"
                                        fontFamily="monospace"
                                        fontSize="xs"
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="bold" letterSpacing="wider" mb={1}>
                                        {t('feedback.email')}
                                    </Text>
                                    <Input
                                        type="email"
                                        size="sm"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder={t('feedback.emailPlaceholder')}
                                        bg="black"
                                        color="green.400"
                                        borderColor="yellow"
                                        focusBorderColor="green.400"
                                        borderRadius="none"
                                        fontFamily="monospace"
                                        fontSize="xs"
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="bold" letterSpacing="wider" mb={1}>
                                        {t('feedback.message')}
                                    </Text>
                                    <Textarea
                                        rows={4}
                                        size="sm"
                                        value={message}
                                        onChange={(e) => setMessage(e.target.value)}
                                        placeholder={t('feedback.messagePlaceholder')}
                                        bg="black"
                                        color="green.400"
                                        borderColor="yellow"
                                        focusBorderColor="green.400"
                                        borderRadius="none"
                                        fontFamily="monospace"
                                        fontSize="xs"
                                    />
                                </Box>

                                {status && (
                                    <Text
                                        fontSize="xs"
                                        color={status.type === 'success' ? 'green.400' : 'red.400'}
                                        letterSpacing="wider"
                                    >
                                        {status.text}
                                    </Text>
                                )}

                                <Button
                                    type="submit"
                                    w="100%"
                                    size="sm"
                                    borderRadius="none"
                                    fontFamily="monospace"
                                    fontWeight="bold"
                                    letterSpacing="widest"
                                    bg="yellow"
                                    color="black"
                                    isLoading={sending}
                                    loadingText={t('feedback.sending')}
                                    _hover={{ bg: 'green.400', color: 'black' }}
                                >
                                    {t('feedback.send')}
                                </Button>
                            </VStack>
                        </Box>
                    </ModalBody>
                </ModalContent>
            </Modal>
        </>
    );
};

export default PrototypeFeedback;
