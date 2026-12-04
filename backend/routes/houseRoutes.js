import express from 'express';
import {
    getHouses,
    getHouseById,
    createHouse,
    updateHouse,
    removeHouse
} from '../controllers/house.controller.js';

const router = express.Router();

router.get('/', getHouses);
router.get('/:id', getHouseById);
router.post('/', createHouse);
router.put('/:id', updateHouse);
router.delete('/:id', removeHouse);

export default router;
