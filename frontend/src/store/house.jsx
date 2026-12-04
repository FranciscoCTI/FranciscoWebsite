import { create } from "zustand";

export const useHouseStore = create((set, get) => ({
    houses: [],
    currentHouse: null,
    loading: false,
    saving: false,
    setHouses: (houses) => set({ houses }),
    setCurrentHouse: (currentHouse) => set({ currentHouse }),

    fetchHouses: async (userId) => {
        set({ loading: true });
        try {
            const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
            const res = await fetch(`/api/houses${query}`);
            if (!res.ok) {
                set({ loading: false });
                return { success: false, message: "Failed to fetch houses" };
            }
            const data = await res.json();
            const list = Array.isArray(data?.datum) ? data.datum : [];
            set({
                houses: list,
                currentHouse: list[0] || null,
                loading: false
            });
            return { success: true, datum: list };
        } catch (error) {
            set({ loading: false });
            return { success: false, message: error.message || "Error fetching houses" };
        }
    },

    createHouse: async (houseData) => {
        set({ saving: true });
        try {
            const res = await fetch('/api/houses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(houseData)
            });
            const data = await res.json();

            if (res.ok && data?.success) {
                set((state) => ({
                    houses: [data.data, ...state.houses],
                    currentHouse: data.data,
                    saving: false
                }));
                return { success: true, data: data.data, message: "House created successfully" };
            }
            set({ saving: false });
            return { success: false, message: data?.message || "House NOT created" };
        } catch (error) {
            set({ saving: false });
            return { success: false, message: error.message || "Error creating the house" };
        }
    },

    updateHouse: async (id, houseData) => {
        set({ saving: true });
        try {
            const res = await fetch(`/api/houses/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(houseData)
            });

            if (!res.ok) {
                const err = await res.text();
                set({ saving: false });
                return { success: false, message: 'House not updated: ' + err };
            }

            const data = await res.json();
            if (!data?.data?._id) {
                set({ saving: false });
                return { success: false, message: 'Malformed house returned' };
            }

            set((state) => ({
                houses: state.houses.map((h) => (h._id === data.data._id ? data.data : h)),
                currentHouse: state.currentHouse?._id === data.data._id ? data.data : state.currentHouse,
                saving: false
            }));

            return { success: true, data: data.data, message: 'House updated successfully' };
        } catch (error) {
            set({ saving: false });
            return { success: false, message: error.message || 'Error updating the house' };
        }
    },

    saveHouse: async (houseData) => {
        const existingId = get().currentHouse?._id;
        if (existingId) {
            return get().updateHouse(existingId, houseData);
        }
        return get().createHouse(houseData);
    },

    removeHouse: async (id) => {
        const res = await fetch(`/api/houses/${id}`, {
            method: 'DELETE'
        });

        if (!res.ok) {
            const err = await res.text();
            return { success: false, message: "House NOT removed: " + err };
        }

        set((state) => {
            const remaining = state.houses.filter((h) => h._id !== id);
            return {
                houses: remaining,
                currentHouse: state.currentHouse?._id === id ? (remaining[0] || null) : state.currentHouse
            };
        });
        return { success: true, message: "House removed successfully" };
    }
}));
