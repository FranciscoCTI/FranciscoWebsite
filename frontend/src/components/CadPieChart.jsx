import React, { useRef } from 'react';
import { Box, Flex, HStack, Text, VStack } from '@chakra-ui/react';

const MIN_LABEL_FRACTION = 0.08;

const PRIMARY_PALETTE = [
    { fill: '#E53935', text: '#FFFFFF' }, // Red
    { fill: '#1E88E5', text: '#FFFFFF' }, // Blue
    { fill: '#FDD835', text: '#000000' }, // Yellow
    { fill: '#43A047', text: '#FFFFFF' }, // Green
    { fill: '#FB8C00', text: '#000000' }, // Orange
    { fill: '#8E24AA', text: '#FFFFFF' }, // Purple
    { fill: '#00ACC1', text: '#000000' }, // Cyan
    { fill: '#D81B60', text: '#FFFFFF' }  // Magenta
];

const CadPieChart = ({ items = [], size = 150 }) => {
    const colorMapRef = useRef({});
    const shuffledRef = useRef(
        [...PRIMARY_PALETTE].sort(() => Math.random() - 0.5)
    );
    const nextIdxRef = useRef(0);

    const getColorForKey = (key) => {
        if (!colorMapRef.current[key]) {
            const palette = shuffledRef.current;
            colorMapRef.current[key] = palette[nextIdxRef.current % palette.length];
            nextIdxRef.current += 1;
        }
        return colorMapRef.current[key];
    };

    const nonZero = items
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((item) => {
            const entry = getColorForKey(item.key);
            return { ...item, color: entry.fill, textColor: entry.text };
        });

    const total = nonZero.reduce((sum, item) => sum + item.value, 0);

    if (total <= 0) {
        return (
            <Flex h="90px" align="center" justify="center">
                <Text fontSize="xs" color="whiteAlpha.500" letterSpacing="wider">
                    NO FOOTPRINT DATA
                </Text>
            </Flex>
        );
    }

    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 4;
    const formatVal = (v) => (Number.isInteger(v) ? `${v}` : v.toFixed(1));

    let currentAngle = -Math.PI / 2;
    const slices = nonZero.map((item) => {
        const fraction = item.value / total;
        const angle = fraction * Math.PI * 2;
        const startAngle = currentAngle;
        const endAngle = startAngle + angle;
        currentAngle = endAngle;

        const midAngle = startAngle + angle / 2;
        const labelR = nonZero.length === 1 ? 0 : r * 0.62;
        const labelX = cx + labelR * Math.cos(midAngle);
        const labelY = cy + labelR * Math.sin(midAngle);

        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const largeArc = angle > Math.PI ? 1 : 0;

        const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

        return {
            ...item,
            fraction,
            pathData,
            labelX,
            labelY
        };
    });

    return (
        <VStack spacing={2.5} align="stretch">
            <Flex justify="center">
                <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                    {slices.length === 1 ? (
                        <g>
                            <circle
                                cx={cx}
                                cy={cy}
                                r={r}
                                fill={slices[0].color}
                                stroke="#000000"
                                strokeWidth="1.5"
                            />
                            <text
                                x={cx}
                                y={cy}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={slices[0].textColor}
                                fontSize="11"
                                fontWeight="bold"
                                fontFamily="monospace"
                            >
                                {`${formatVal(slices[0].value)}m²`}
                            </text>
                        </g>
                    ) : (
                        slices.map((s) => (
                            <g key={s.key}>
                                <path
                                    d={s.pathData}
                                    fill={s.color}
                                    stroke="#000000"
                                    strokeWidth="1.5"
                                />
                                {s.fraction >= MIN_LABEL_FRACTION && (
                                    <text
                                        x={s.labelX}
                                        y={s.labelY}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                        fill={s.textColor}
                                        fontSize="10"
                                        fontWeight="bold"
                                        fontFamily="monospace"
                                    >
                                        {`${formatVal(s.value)}m²`}
                                    </text>
                                )}
                            </g>
                        ))
                    )}
                </svg>
            </Flex>

            <VStack spacing={1} align="stretch">
                {slices.map((s) => (
                    <HStack key={s.key} justify="space-between" fontSize="11px">
                        <HStack spacing={2} minW={0}>
                            <Box
                                w="10px"
                                h="10px"
                                flexShrink={0}
                                bg={s.color}
                                border="1px solid"
                                borderColor="whiteAlpha.600"
                            />
                            <Text color="whiteAlpha.900" letterSpacing="wider" isTruncated>
                                {s.label}
                            </Text>
                        </HStack>
                        <Text color="white" fontWeight="bold" letterSpacing="wider" flexShrink={0}>
                            {`${s.value.toFixed(2)} m²`}
                        </Text>
                    </HStack>
                ))}
            </VStack>
        </VStack>
    );
};

export default CadPieChart;
