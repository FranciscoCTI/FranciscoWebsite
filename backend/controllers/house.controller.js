import mongoose from 'mongoose';
import { getHouseModel } from '../models/house.model.js';

export const getHouses = async (req, res) => {
    try {
        const House = getHouseModel();
        const filter = req.query.userId ? { userId: req.query.userId } : {};
        const houses = await House.find(filter).sort({ updatedAt: -1 });
        return res.status(200).json({
            count: houses.length,
            datum: houses
        });
    } catch (error) {
        console.error('Error fetching houses:', error.message);
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getHouseById = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, message: 'Invalid house id' });
    }

    try {
        const House = getHouseModel();
        const house = await House.findById(id);
        if (!house) {
            return res.status(404).json({ success: false, message: 'House not found' });
        }
        return res.status(200).json({ success: true, data: house });
    } catch (error) {
        console.error('Error fetching house:', error.message);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

export const createHouse = async (req, res) => {
    const { userId, name, location, levels, volumes, site } = req.body;

    if (!Array.isArray(levels) || !Array.isArray(volumes) || !site) {
        return res.status(400).json({
            success: false,
            message: 'Please provide levels, volumes, and site configuration'
        });
    }

    try {
        const House = getHouseModel();
        const newHouse = new House({
            userId: userId || 'default-user',
            name: name || 'My House',
            ...(location?.coordinates?.length === 2 ? { location } : {}),
            levels,
            volumes,
            site
        });

        await newHouse.save();
        return res.status(201).json({
            success: true,
            data: newHouse,
            message: 'House created successfully'
        });
    } catch (error) {
        console.error('Error creating house:', error.message);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

export const updateHouse = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, message: 'Invalid house id' });
    }

    const { userId, name, location, levels, volumes, site } = req.body;
    const updates = {};
    if (userId !== undefined) updates.userId = userId;
    if (name !== undefined) updates.name = name;
    if (location !== undefined) updates.location = location;
    if (levels !== undefined) updates.levels = levels;
    if (volumes !== undefined) updates.volumes = volumes;
    if (site !== undefined) updates.site = site;

    try {
        const House = getHouseModel();
        const updated = await House.findByIdAndUpdate(
            id,
            { $set: updates },
            { new: true, runValidators: true }
        );
        if (!updated) {
            return res.status(404).json({ success: false, message: 'House not found' });
        }
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        console.error('Error updating house:', error.message);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

export const removeHouse = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ success: false, message: 'Invalid house id' });
    }

    try {
        const House = getHouseModel();
        const deleted = await House.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: 'House not found' });
        }
        return res.status(200).json({ success: true, message: 'House deleted successfully' });
    } catch (error) {
        console.error('Error deleting house:', error.message);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};
