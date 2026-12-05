import { debounce } from './utils.js';
import api from './api';

const STORAGE_KEY = 'todo-items';
let items = [];

/**
 * Loads saved items from local storage.
 */
function loadItems() {
    const raw = localStorage.getItem(STORAGE_KEY);
    items = raw ? JSON.parse(raw) : [];
    return items;
}

const saveItems = debounce(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}, 200);

export function addItem(title) {
    const item = { id: Date.now(), title, done: false };
    items.push(item);
    saveItems();
    return item;
}

export const toggleItem = (id) => {
    const item = items.find(entry => entry.id === id);
    if (!item) return;
    item.done = !item.done;
    saveItems();
};

async function sync() {
    const response = await api.post('/items', items);
    console.log('synced', response.status);
}

document.addEventListener('DOMContentLoaded', () => {
    loadItems();
    sync().catch(error => console.error(error));
});
