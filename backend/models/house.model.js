import mongoose from 'mongoose';

const levelSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        name: { type: String, required: true },
        elevation: { type: Number, required: true, default: 0 },
        height: { type: Number, required: true, default: 4 },
        visible: { type: Boolean, default: true }
    },
    { _id: false }
);

const volumeSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        levelId: { type: String, required: true },
        name: { type: String, required: true },
        materialType: { type: String, default: 'stone' },
        use: { type: String, default: 'living' },
        posX: { type: Number, default: 0 },
        posZ: { type: Number, default: 0 },
        frontSide: { type: String, default: 'south' },
        baseY: { type: Number, default: 0 },
        maxX: { type: Number, default: 2 },
        maxY: { type: Number, default: 4 },
        width: { type: Number, default: 4 },
        height: { type: Number, default: 4 },
        depth: { type: Number, default: 4 },
        volume: { type: Number, default: 64 },
        baseArea: { type: Number, default: 16 }
    },
    { _id: false }
);

const siteSchema = new mongoose.Schema(
    {
        id: { type: String, default: 'site-1' },
        visible: { type: Boolean, default: true },
        width: { type: Number, default: 24 },
        depth: { type: Number, default: 24 },
        area: { type: Number, default: 576 },
        posX: { type: Number, default: 0 },
        posZ: { type: Number, default: 0 },
        frontSide: { type: String, default: 'south' }
    },
    { _id: false }
);

const houseSchema = new mongoose.Schema(
    {
        userId: {
            type: String,
            default: 'default-user',
            index: true
        },
        userName: {
            type: String,
            default: ''
        },
        name: {
            type: String,
            default: 'My House'
        },
        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point'
            },
            coordinates: {
                type: [Number],
                default: undefined
            }
        },
        levels: {
            type: [levelSchema],
            default: []
        },
        volumes: {
            type: [volumeSchema],
            default: []
        },
        site: {
            type: siteSchema,
            default: () => ({
                id: 'site-1',
                visible: true,
                width: 24,
                depth: 24,
                area: 576,
                posX: 0,
                posZ: 0
            })
        }
    },
    { timestamps: true, collection: 'Users_Houses' }
);

// Target the "Prototype" database and "Users_Houses" collection using the active Mongo connection
export const getHouseModel = () => {
    const prototypeDb = mongoose.connection.useDb('Prototype', { useCache: true });
    return prototypeDb.models.UserHouse || prototypeDb.model('UserHouse', houseSchema, 'Users_Houses');
};
