import mongoose from 'mongoose';
import { clerkClient } from '@clerk/express';
import { getHouseModel } from '../models/house.model.js';

export const getHouses = async (req, res) => {
    try {
        const House = getHouseModel();
        const filter = req.query.userId ? { userId: req.query.userId } : {};
        const houses = await House.find(filter).sort({ updatedAt: -1 }).lean();

        const clerkIds = [
            ...new Set(
                houses
                    .map((h) => h.userId)
                    .filter((id) => typeof id === 'string' && id.startsWith('user_'))
            )
        ];

        const clerkNameMap = {};
        if (clerkIds.length > 0) {
            try {
                const usersResp = await clerkClient.users.getUserList({
                    userId: clerkIds,
                    limit: clerkIds.length
                });
                const users = Array.isArray(usersResp?.data) ? usersResp.data : (Array.isArray(usersResp) ? usersResp : []);
                for (const u of users) {
                    const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
                    const email = u.emailAddresses?.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress
                        || u.emailAddresses?.[0]?.emailAddress;
                    clerkNameMap[u.id] = fullName || u.username || email || u.id;
                }
            } catch (clerkErr) {
                console.warn('Clerk user lookup skipped:', clerkErr.message);
            }
        }

        const enriched = houses.map((h) => ({
            ...h,
            userName: clerkNameMap[h.userId] || h.userName || h.userId
        }));

        return res.status(200).json({
            count: enriched.length,
            datum: enriched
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
    const { userId, userName, name, location, levels, volumes, site } = req.body;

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
            userName: userName || '',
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

    const { userId, userName, name, location, levels, volumes, site } = req.body;
    const updates = {};
    if (userId !== undefined) updates.userId = userId;
    if (userName !== undefined) updates.userName = userName;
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
