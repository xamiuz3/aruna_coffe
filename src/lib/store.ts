import {
  MenuItem,
  MenuCategory,
  TableItem,
  RawMaterial,
  RecipeItem,
  Order,
  OrderStatus,
  ShiftType,
  StockMutation,
  CartItem,
  PaymentSettings
} from './types';
import {
  INITIAL_CATEGORIES,
  INITIAL_MENU_ITEMS,
  INITIAL_ORDERS,
  INITIAL_RAW_MATERIALS,
  INITIAL_RECIPES,
  INITIAL_TABLES
} from './mock-data';
import { supabase, isSupabaseConfigured } from './supabase/client';
import { RealtimeOrders } from './realtime';
import { getWitaShift, getWitaDateStr } from './time';

const STORAGE_KEY_ORDERS = 'aruna_cafe_orders';
const STORAGE_KEY_MENU = 'aruna_cafe_menu_items';
const STORAGE_KEY_RAW = 'aruna_cafe_raw_materials';
const STORAGE_KEY_MUTATIONS = 'aruna_cafe_mutations';
const STORAGE_KEY_RECIPES = 'aruna_cafe_recipes';
const STORAGE_KEY_TABLES = 'aruna_cafe_tables';
const STORAGE_KEY_PAYMENT_SETTINGS = 'aruna_cafe_payment_settings';
const STORAGE_KEY_CATEGORIES = 'aruna_cafe_categories';

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  qris_image_url: '',
  qris_merchant_name: 'ARUNA COFFEE & KITCHEN',
  bank_name: 'Bank BRI',
  bank_account_number: '0123-01-004567-50-8',
  bank_account_holder: 'ARUNA COFFEE & KITCHEN',
  payment_instructions: 'Silakan scan QRIS di atas atau transfer ke rekening bank. Cantumkan nama pemesan pada berita transfer.',
};

// ========================================================
// HIGH-PERFORMANCE IN-MEMORY & SWR CACHE
// ========================================================
let memoryCacheMenu: { data: MenuItem[]; timestamp: number } | null = null;
let memoryCacheCats: { data: MenuCategory[]; timestamp: number } | null = null;
let memoryCacheTables: { data: TableItem[]; timestamp: number } | null = null;
let memoryCacheSettings: { data: PaymentSettings; timestamp: number } | null = null;
let memoryCacheOrders: { data: Order[]; timestamp: number } | null = null;
let memoryCacheRaw: { data: RawMaterial[]; timestamp: number } | null = null;
let memoryCacheRecipes: { data: RecipeItem[]; timestamp: number } | null = null;
let memoryCacheMutations: { data: StockMutation[]; timestamp: number } | null = null;

const CACHE_TTL_MS = 60 * 1000; // 60 detik cache di memori
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function setStorageSilent<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage set silent error:', e);
  }
}

function setStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event('arjuna_store_updated'));
  } catch (e) {
    console.error('Storage set error:', e);
  }
}

export const CafeStore = {
  // SYNC INITIALIZERS UNTUK 0-MILLISECOND INITIAL RENDER
  getInitialMenuItems(): MenuItem[] {
    if (memoryCacheMenu) return memoryCacheMenu.data;
    const stored = getStorage<MenuItem[] | null>(STORAGE_KEY_MENU, null);
    if (stored && stored.length > 0) return stored;
    return INITIAL_MENU_ITEMS;
  },

  getInitialCategories(): MenuCategory[] {
    if (memoryCacheCats) return memoryCacheCats.data;
    const stored = getStorage<MenuCategory[] | null>(STORAGE_KEY_CATEGORIES, null);
    if (stored && stored.length > 0) return stored;
    return INITIAL_CATEGORIES;
  },

  getInitialOrders(): Order[] {
    const MOCK_IDS = new Set(['ord-101', 'res-201', 'ord-hist-101', 'ord-1082', 'ord-1081', 'rsv-0241', 'ord-1079', 'ord-1065', 'ord-1064', 'res-hist-102']);
    const normalize = (list: Order[]): Order[] => {
      const filtered = isSupabaseConfigured ? list.filter(o => !MOCK_IDS.has(o.id)) : list;
      return filtered.map(o => {
        if (!o.shift) {
          return { ...o, shift: getWitaShift(o.created_at) };
        }
        return o;
      });
    };
    if (memoryCacheOrders) return memoryCacheOrders.data;
    const raw = getStorage<Order[]>(STORAGE_KEY_ORDERS, []);
    const normalized = normalize(raw);
    memoryCacheOrders = { data: normalized, timestamp: Date.now() };
    return normalized;
  },

  getInitialTables(): TableItem[] {
    if (memoryCacheTables) return memoryCacheTables.data;
    return getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
  },

  getInitialPaymentSettings(): PaymentSettings {
    if (memoryCacheSettings) return memoryCacheSettings.data;
    return getStorage<PaymentSettings>(STORAGE_KEY_PAYMENT_SETTINGS, DEFAULT_PAYMENT_SETTINGS);
  },

  getInitialRawMaterials(): RawMaterial[] {
    if (memoryCacheRaw) return memoryCacheRaw.data;
    const stored = getStorage<RawMaterial[] | null>(STORAGE_KEY_RAW, null);
    if (stored && stored.length > 0) return stored;
    return INITIAL_RAW_MATERIALS;
  },

  getInitialRecipes(): RecipeItem[] {
    if (memoryCacheRecipes) return memoryCacheRecipes.data;
    const stored = getStorage<RecipeItem[] | null>(STORAGE_KEY_RECIPES, null);
    if (stored && stored.length > 0) return stored;
    return INITIAL_RECIPES;
  },

  getInitialStockMutations(): StockMutation[] {
    if (memoryCacheMutations) return memoryCacheMutations.data;
    return getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
  },

  // 0. PENGATURAN PEMBAYARAN (QRIS & BANK)
  async getPaymentSettings(forceRefresh = false): Promise<PaymentSettings> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheSettings && (now - memoryCacheSettings.timestamp < CACHE_TTL_MS)) {
      return memoryCacheSettings.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('payment_settings').select('*').limit(1).single();
        if (!error && data) {
          const settings = data as PaymentSettings;
          memoryCacheSettings = { data: settings, timestamp: now };
          setStorageSilent(STORAGE_KEY_PAYMENT_SETTINGS, settings);
          return settings;
        }
      } catch (err) {
        console.warn('Supabase getPaymentSettings error:', err);
      }
    }
    const fallback = getStorage<PaymentSettings>(STORAGE_KEY_PAYMENT_SETTINGS, DEFAULT_PAYMENT_SETTINGS);
    memoryCacheSettings = { data: fallback, timestamp: now };
    return fallback;
  },

  async updatePaymentSettings(settings: PaymentSettings): Promise<boolean> {
    memoryCacheSettings = { data: settings, timestamp: Date.now() };
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('payment_settings').upsert({ id: 'default', ...settings });
      } catch (err) {
        console.warn('Supabase update payment error:', err);
      }
    }
    setStorage(STORAGE_KEY_PAYMENT_SETTINGS, settings);
    return true;
  },

  // Helper Floor Map untuk menyimpan data lantai meja secara lokal & persisten
  getTableFloorMap(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    try {
      const saved = localStorage.getItem('aruna_cafe_table_floors');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  },

  setTableFloorMap(map: Record<string, string>) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('aruna_cafe_table_floors', JSON.stringify(map));
    } catch {}
  },

  // 1. MEJA
  async getTables(forceRefresh = false): Promise<TableItem[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheTables && (now - memoryCacheTables.timestamp < CACHE_TTL_MS)) {
      return memoryCacheTables.data;
    }

    const floorMap = this.getTableFloorMap();

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('tables').select('*');
        if (!error && data && data.length > 0) {
          const sorted = (data as TableItem[]).map(t => {
            const tNum = parseInt(t.table_number.replace(/\D/g, ''), 10) || 0;
            const floor = t.floor || floorMap[t.table_number] || (tNum > 14 && tNum <= 28 ? 'Lantai 2' : 'Lantai 1');
            return { ...t, floor };
          }).sort((a, b) => {
            const numA = parseInt(a.table_number.replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(b.table_number.replace(/\D/g, ''), 10) || 0;
            if (numA !== numB) return numA - numB;
            return a.table_number.localeCompare(b.table_number, undefined, { numeric: true });
          });
          memoryCacheTables = { data: sorted, timestamp: now };
          setStorageSilent(STORAGE_KEY_TABLES, sorted);
          return sorted;
        }
      } catch (err) {
        console.warn('Supabase getTables error:', err);
      }
    }
    const stored = getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
    const withFloor = stored.map(t => {
      const tNum = parseInt(t.table_number.replace(/\D/g, ''), 10) || 0;
      const floor = t.floor || floorMap[t.table_number] || (tNum > 14 && tNum <= 28 ? 'Lantai 2' : 'Lantai 1');
      return { ...t, floor };
    });
    memoryCacheTables = { data: withFloor, timestamp: now };
    return withFloor;
  },

  async addTable(table: Omit<TableItem, 'id'>): Promise<TableItem> {
    const id = `tbl-${Date.now()}`;
    const newTable: TableItem = { id, ...table };
    memoryCacheTables = null;

    if (table.floor) {
      const floorMap = this.getTableFloorMap();
      floorMap[table.table_number] = table.floor;
      this.setTableFloorMap(floorMap);
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('tables').insert({
          table_number: table.table_number,
          capacity: table.capacity,
          status: table.status,
        }).select().single();
        if (!error && data?.id) {
          newTable.id = data.id;
        }
      } catch (err) {
        console.warn('Supabase insert table error:', err);
      }
    }
    const tables = getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
    const updated = [...tables, newTable];
    setStorage(STORAGE_KEY_TABLES, updated);
    memoryCacheTables = { data: updated, timestamp: Date.now() };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', {
        detail: { type: 'table_added', table: newTable }
      }));
    }
    return newTable;
  },

  async deleteTable(tableIdOrNumber: string): Promise<boolean> {
    memoryCacheTables = null;
    const numOnly = tableIdOrNumber.replace(/\D/g, '').padStart(2, '0');
    const cleanName = `Meja ${numOnly}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tableIdOrNumber);

    const floorMap = this.getTableFloorMap();
    delete floorMap[cleanName];
    delete floorMap[tableIdOrNumber];
    this.setTableFloorMap(floorMap);

    if (isSupabaseConfigured && supabase) {
      try {
        if (isUuid) {
          await supabase.from('tables').delete().eq('id', tableIdOrNumber);
        } else {
          await supabase.from('tables').delete().or(`table_number.eq.${cleanName},table_number.eq.${tableIdOrNumber}`);
        }
      } catch (err) {
        console.warn('Supabase delete table error:', err);
      }
    }
    const tables = getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
    const updated = tables.filter(t => {
      const tNum = t.table_number.replace(/\D/g, '').padStart(2, '0');
      return t.id !== tableIdOrNumber && tNum !== numOnly && t.table_number !== tableIdOrNumber;
    });
    setStorage(STORAGE_KEY_TABLES, updated);
    memoryCacheTables = { data: updated, timestamp: Date.now() };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', {
        detail: { type: 'table_deleted', tableNumber: cleanName }
      }));
    }
    return true;
  },

  async updateTableCapacity(tableNumberOrId: string, capacity: number): Promise<boolean> {
    memoryCacheTables = null;
    const numOnly = tableNumberOrId.replace(/\D/g, '').padStart(2, '0');
    const cleanName = `Meja ${numOnly}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tableNumberOrId);

    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase.from('tables').update({ capacity });
        if (isUuid) {
          query = query.eq('id', tableNumberOrId);
        } else {
          query = query.eq('table_number', cleanName);
        }
        const { data, error } = await query.select();
        if (!error && (!data || data.length === 0)) {
          // If record does not exist in Supabase yet, insert it
          await supabase.from('tables').insert({
            table_number: cleanName,
            capacity,
            status: 'available',
          });
        }
      } catch (err) {
        console.warn('Supabase update table capacity error:', err);
      }
    }

    const tables = getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
    let found = false;
    const updated = tables.map(t => {
      const tNum = t.table_number.replace(/\D/g, '').padStart(2, '0');
      if (t.id === tableNumberOrId || tNum === numOnly || t.table_number === tableNumberOrId) {
        found = true;
        return { ...t, capacity };
      }
      return t;
    });

    if (!found) {
      updated.push({
        id: `tbl-${numOnly}`,
        table_number: cleanName,
        capacity,
        status: 'available',
      });
    }

    setStorage(STORAGE_KEY_TABLES, updated);
    memoryCacheTables = { data: updated, timestamp: Date.now() };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', {
        detail: { type: 'table_capacity_updated', tableNumber: cleanName, capacity }
      }));
    }
    return true;
  },

  async updateTableStatus(tableNumberOrId: string, status: 'available' | 'occupied' | 'reserved'): Promise<boolean> {
    memoryCacheTables = null;
    const numOnly = tableNumberOrId.replace(/\D/g, '').padStart(2, '0');
    const cleanName = `Meja ${numOnly}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tableNumberOrId);

    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase.from('tables').update({ status });
        if (isUuid) {
          query = query.eq('id', tableNumberOrId);
        } else {
          query = query.eq('table_number', cleanName);
        }
        await query;
      } catch (err) {
        console.warn('Supabase update table status error:', err);
      }
    }

    const tables = getStorage<TableItem[]>(STORAGE_KEY_TABLES, INITIAL_TABLES);
    let found = false;
    const updated = tables.map(t => {
      const tNum = t.table_number.replace(/\D/g, '').padStart(2, '0');
      if (t.id === tableNumberOrId || tNum === numOnly || t.table_number === tableNumberOrId) {
        found = true;
        return { ...t, status };
      }
      return t;
    });

    if (!found) {
      updated.push({
        id: `tbl-${numOnly}`,
        table_number: cleanName,
        capacity: 4,
        status,
      });
    }

    setStorage(STORAGE_KEY_TABLES, updated);
    memoryCacheTables = { data: updated, timestamp: Date.now() };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', {
        detail: { type: 'table_status_updated', tableNumber: cleanName, status }
      }));
    }

    return true;
  },

  // 2. KATEGORI & MENU
  async getCategories(forceRefresh = false): Promise<MenuCategory[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheCats && (now - memoryCacheCats.timestamp < CACHE_TTL_MS)) {
      return memoryCacheCats.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.from('menu_categories').select('*').order('display_order');
        if (!error && data && data.length > 0) {
          const cats = data as MenuCategory[];
          memoryCacheCats = { data: cats, timestamp: now };
          setStorageSilent(STORAGE_KEY_CATEGORIES, cats);
          return cats;
        }
      } catch (err) {
        console.warn('Supabase getCategories error:', err);
      }
    }
    const fallback = getStorage<MenuCategory[]>(STORAGE_KEY_CATEGORIES, INITIAL_CATEGORIES);
    memoryCacheCats = { data: fallback, timestamp: now };
    return fallback;
  },

  async getMenuItems(forceRefresh = false): Promise<MenuItem[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheMenu && (now - memoryCacheMenu.timestamp < CACHE_TTL_MS)) {
      return memoryCacheMenu.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('menu_items')
          .select('*, variants:menu_variants(*)')
          .order('name');
        if (!error && data && data.length > 0) {
          const items = data as MenuItem[];
          memoryCacheMenu = { data: items, timestamp: now };
          setStorageSilent(STORAGE_KEY_MENU, items);
          return items;
        }
      } catch (err) {
        console.warn('Supabase getMenuItems error, falling back to cache:', err);
      }
    }
    const stored = getStorage<MenuItem[]>(STORAGE_KEY_MENU, INITIAL_MENU_ITEMS);
    memoryCacheMenu = { data: stored, timestamp: now };
    return stored;
  },

  // 3. BAHAN BAKU & RESEP
  async getRawMaterials(forceRefresh = false): Promise<RawMaterial[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheRaw && (now - memoryCacheRaw.timestamp < CACHE_TTL_MS)) {
      return memoryCacheRaw.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const queryPromise = supabase.from('raw_materials').select('*').order('name');
        const timeoutPromise = new Promise<{ data: any; error: any }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: new Error('timeout') }), 2500)
        );
        const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
        if (!error && data && data.length > 0) {
          const list = data as RawMaterial[];
          memoryCacheRaw = { data: list, timestamp: now };
          setStorageSilent(STORAGE_KEY_RAW, list);
          return list;
        }
      } catch (err) {
        console.warn('Supabase getRawMaterials error:', err);
      }
    }
    const fallback = getStorage<RawMaterial[]>(STORAGE_KEY_RAW, INITIAL_RAW_MATERIALS);
    memoryCacheRaw = { data: fallback, timestamp: now };
    return fallback;
  },

  async addRawMaterial(material: Omit<RawMaterial, 'id'>): Promise<RawMaterial> {
    const id = generateUuid();
    const created: RawMaterial = { id, ...material, updated_at: new Date().toISOString() };
    memoryCacheRaw = null;
    memoryCacheMutations = null;

    if (isSupabaseConfigured && supabase) {
      try {
        const { data } = await supabase
          .from('raw_materials')
          .insert({
            id: created.id,
            name: created.name,
            unit: created.unit,
            current_stock: created.current_stock,
            minimum_stock: created.minimum_stock,
          })
          .select()
          .single();
        if (data?.id) created.id = data.id;
        await supabase.from('stock_mutations').insert({
          raw_material_id: created.id,
          change_amount: material.current_stock,
          mutation_type: 'restock',
          notes: `Pendaftaran bahan baku baru (${material.name})`,
        });
      } catch (err) {
        console.warn('Supabase insert raw material error:', err);
      }
    }

    const materials = getStorage<RawMaterial[]>(STORAGE_KEY_RAW, INITIAL_RAW_MATERIALS);
    const updated = [created, ...materials];
    setStorage(STORAGE_KEY_RAW, updated);

    const currentMutations = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    const newMut: StockMutation = {
      id: generateUuid(),
      raw_material_id: created.id,
      change_amount: material.current_stock,
      mutation_type: 'restock',
      notes: `Pendaftaran bahan baku baru (${material.name})`,
      created_at: new Date().toISOString(),
      raw_material: created,
    };
    setStorage(STORAGE_KEY_MUTATIONS, [newMut, ...currentMutations]);

    return created;
  },

  async getRecipes(forceRefresh = false): Promise<RecipeItem[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheRecipes && (now - memoryCacheRecipes.timestamp < CACHE_TTL_MS)) {
      return memoryCacheRecipes.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const queryPromise = supabase.from('recipes').select('*, raw_material:raw_materials(*)');
        const timeoutPromise = new Promise<{ data: any; error: any }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: new Error('timeout') }), 2500)
        );
        const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
        if (!error && data && data.length > 0) {
          const list = data as RecipeItem[];
          memoryCacheRecipes = { data: list, timestamp: now };
          setStorageSilent(STORAGE_KEY_RECIPES, list);
          return list;
        }
      } catch (err) {
        console.warn('Supabase getRecipes error:', err);
      }
    }
    const recipes = getStorage<RecipeItem[]>(STORAGE_KEY_RECIPES, INITIAL_RECIPES);
    const materials = this.getInitialRawMaterials();
    const mapped = recipes.map(r => ({
      ...r,
      raw_material: materials.find(m => m.id === r.raw_material_id)
    }));
    memoryCacheRecipes = { data: mapped, timestamp: now };
    return mapped;
  },

  async addMenuItemWithRecipe(
    item: Omit<MenuItem, 'id'>,
    recipeInputs: { raw_material_id: string; quantity_required: number }[]
  ): Promise<MenuItem> {
    const menuId = generateUuid();
    const newMenuItem: MenuItem = {
      id: menuId,
      ...item,
    };

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('menu_items').insert({
          id: menuId,
          category_id: item.category_id,
          name: item.name,
          description: item.description,
          price: item.price,
          image_url: item.image_url,
          is_available: item.is_available,
        });
        if (item.variants && item.variants.length > 0) {
          const variantRows = item.variants.map(v => ({
            menu_item_id: menuId,
            group_name: v.group_name,
            is_required: v.is_required,
            options: v.options,
          }));
          await supabase.from('menu_variants').insert(variantRows);
        }
      } catch (err) {
        console.warn('Supabase insert menu error:', err);
      }
    }

    memoryCacheMenu = null;
    const currentMenuItems = getStorage<MenuItem[]>(STORAGE_KEY_MENU, INITIAL_MENU_ITEMS);
    setStorage(STORAGE_KEY_MENU, [newMenuItem, ...currentMenuItems]);

    const newRecipes: RecipeItem[] = recipeInputs.map(r => ({
      id: generateUuid(),
      menu_item_id: menuId,
      raw_material_id: r.raw_material_id,
      quantity_required: r.quantity_required,
    }));

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('recipes').insert(newRecipes);
      } catch (err) {
        console.warn('Supabase insert recipes error:', err);
      }
    }

    memoryCacheMenu = null;
    memoryCacheRecipes = null;
    const currentRecipes = getStorage<RecipeItem[]>(STORAGE_KEY_RECIPES, INITIAL_RECIPES);
    setStorage(STORAGE_KEY_RECIPES, [...currentRecipes, ...newRecipes]);

    return newMenuItem;
  },

  async updateMenuItem(updatedItem: MenuItem): Promise<boolean> {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase
          .from('menu_items')
          .update({
            category_id: updatedItem.category_id,
            name: updatedItem.name,
            description: updatedItem.description,
            price: updatedItem.price,
            image_url: updatedItem.image_url,
            is_available: updatedItem.is_available,
          })
          .eq('id', updatedItem.id);
      } catch (err) {
        console.warn('Supabase update menu error:', err);
      }
    }
    memoryCacheMenu = null;
    const currentMenuItems = getStorage<MenuItem[]>(STORAGE_KEY_MENU, INITIAL_MENU_ITEMS);
    const updatedList = currentMenuItems.map(m => m.id === updatedItem.id ? { ...m, ...updatedItem } : m);
    setStorage(STORAGE_KEY_MENU, updatedList);
    return true;
  },

  async deleteMenuItem(menuItemId: string): Promise<boolean> {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('recipes').delete().eq('menu_item_id', menuItemId);
        await supabase.from('menu_items').delete().eq('id', menuItemId);
      } catch (err) {
        console.warn('Supabase delete menu error:', err);
      }
    }
    memoryCacheMenu = null;
    const currentMenuItems = getStorage<MenuItem[]>(STORAGE_KEY_MENU, INITIAL_MENU_ITEMS);
    const updatedMenu = currentMenuItems.filter(m => m.id !== menuItemId);
    setStorage(STORAGE_KEY_MENU, updatedMenu);

    memoryCacheMenu = null;
    memoryCacheRecipes = null;
    const currentRecipes = getStorage<RecipeItem[]>(STORAGE_KEY_RECIPES, INITIAL_RECIPES);
    const updatedRecipes = currentRecipes.filter(r => r.menu_item_id !== menuItemId);
    setStorage(STORAGE_KEY_RECIPES, updatedRecipes);

    return true;
  },

  async updateMenuItemRecipe(
    menuItemId: string,
    recipeInputs: { raw_material_id: string; quantity_required: number }[]
  ): Promise<boolean> {
    const currentRecipes = getStorage<RecipeItem[]>(STORAGE_KEY_RECIPES, INITIAL_RECIPES);
    const filtered = currentRecipes.filter(r => r.menu_item_id !== menuItemId);

    const newRecipes: RecipeItem[] = recipeInputs.map(r => ({
      id: generateUuid(),
      menu_item_id: menuItemId,
      raw_material_id: r.raw_material_id,
      quantity_required: r.quantity_required,
    }));

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('recipes').delete().eq('menu_item_id', menuItemId);
        await supabase.from('recipes').insert(newRecipes);
      } catch (err) {
        console.warn('Supabase update recipes error:', err);
      }
    }

    memoryCacheRecipes = null;
    setStorage(STORAGE_KEY_RECIPES, [...filtered, ...newRecipes]);
    return true;
  },

  async getStockMutations(forceRefresh = false): Promise<StockMutation[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheMutations && (now - memoryCacheMutations.timestamp < CACHE_TTL_MS)) {
      return memoryCacheMutations.data;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const queryPromise = supabase
          .from('stock_mutations')
          .select('*, raw_material:raw_materials(*)')
          .order('created_at', { ascending: false })
          .limit(100);
        const timeoutPromise = new Promise<{ data: any; error: any }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: new Error('timeout') }), 2500)
        );
        const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
        if (!error && data) {
          const list = data as StockMutation[];
          memoryCacheMutations = { data: list, timestamp: now };
          setStorageSilent(STORAGE_KEY_MUTATIONS, list);
          return list;
        }
      } catch (err) {
        console.warn('Supabase getStockMutations error:', err);
      }
    }
    const fallback = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    memoryCacheMutations = { data: fallback, timestamp: now };
    return fallback;
  },

  // 4. ORDERS
  async getOrders(forceRefresh = false): Promise<Order[]> {
    const now = Date.now();
    if (!forceRefresh && memoryCacheOrders && (now - memoryCacheOrders.timestamp < 15000)) {
      return memoryCacheOrders.data;
    }

    // Prioritaskan /api/orders (server-side dengan service_role) agar tidak terblokir RLS anon
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch('/api/orders', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && Array.isArray(json.orders)) {
            const list = (json.orders as Order[]).map(o =>
              !o.shift ? { ...o, shift: getWitaShift(o.created_at) } : o
            );
            memoryCacheOrders = { data: list, timestamp: now };
            setStorageSilent(STORAGE_KEY_ORDERS, list);
            return list;
          }
        } else if (res.status === 401) {
          return [];
        }
      } catch (err) {
        console.warn('GET /api/orders error:', err);
      }
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('*, items:order_items(*)')
          .order('created_at', { ascending: false })
          .limit(100);
        if (!error && data && data.length > 0) {
          const list = (data as Order[]).map(o => {
            if (!o.shift) {
              return { ...o, shift: getWitaShift(o.created_at) };
            }
            return o;
          });
          memoryCacheOrders = { data: list, timestamp: now };
          setStorageSilent(STORAGE_KEY_ORDERS, list);
          return list;
        }
      } catch (err) {
        console.warn('Supabase getOrders error:', err);
      }
      if (memoryCacheOrders) return memoryCacheOrders.data;
      return getStorage<Order[]>(STORAGE_KEY_ORDERS, []);
    }

    const fallbackOrders = isSupabaseConfigured ? [] : INITIAL_ORDERS;
    const rawStored = getStorage<Order[]>(STORAGE_KEY_ORDERS, fallbackOrders);
    const storedRaw = isSupabaseConfigured
      ? rawStored.filter(o => !['ord-101', 'res-201', 'ord-hist-101'].includes(o.id))
      : rawStored;
    const stored = storedRaw.map(o => {
      if (!o.shift) {
        return { ...o, shift: getWitaShift(o.created_at) };
      }
      return o;
    });
    memoryCacheOrders = { data: stored, timestamp: now };

    // Sinkronisasi server relay /api/orders secara non-blocking di background (0ms render time)
    if (typeof window !== 'undefined') {
      fetch('/api/orders', { cache: 'no-store' })
        .then(res => res.json())
        .then(json => {
          if (json.success && Array.isArray(json.orders)) {
            const serverOrders = json.orders as Order[];
            const idMap = new Map<string, Order>();
            stored.forEach(o => idMap.set(o.id, o));
            serverOrders.forEach(o => idMap.set(o.id, o));
            const merged = Array.from(idMap.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );

            if (merged.length !== stored.length) {
              setStorage(STORAGE_KEY_ORDERS, merged);
              memoryCacheOrders = { data: merged, timestamp: Date.now() };
            }
          }
        })
        .catch(() => {});
    }

    return stored;
  },

  async getOrderById(orderId: string): Promise<Order | null> {
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/orders?id=${encodeURIComponent(orderId)}`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.order) {
            return json.order as Order;
          }
        }
      } catch (err) {
        console.warn('getOrderById /api/orders error:', err);
      }
    }
    const orders = await this.getOrders(true);
    return orders.find(o => o.id === orderId || o.order_number === orderId) || null;
  },

  async deleteOrder(orderId: string): Promise<boolean> {
    const orders = getStorage<Order[]>(STORAGE_KEY_ORDERS, []);
    let targetOrder = orders.find(o => o.id === orderId) || null;
    const isUuid = UUID_REGEX.test(orderId);

    if (!targetOrder && isSupabaseConfigured && supabase && isUuid) {
      try {
        const { data } = await supabase
          .from('orders')
          .select('*, items:order_items(*)')
          .eq('id', orderId)
          .maybeSingle();
        if (data) targetOrder = data as Order;
      } catch {}
    }

    if (targetOrder && targetOrder.status !== 'completed' && targetOrder.status !== 'cancelled') {
      await this.restoreStockForOrder(targetOrder, 'Pengembalian stok pesanan dihapus');
    }

    if (typeof window !== 'undefined') {
      try {
        await fetch(`/api/orders?id=${encodeURIComponent(orderId)}`, { method: 'DELETE' });
      } catch (err) {
        console.warn('DELETE /api/orders error:', err);
      }
    } else if (isSupabaseConfigured && supabase) {
      try {
        if (isUuid) {
          await supabase.from('order_items').delete().eq('order_id', orderId);
          await supabase.from('orders').delete().eq('id', orderId);
        } else {
          await supabase.from('orders').delete().eq('order_number', orderId);
        }
      } catch (err) {
        console.warn('Supabase deleteOrder error:', err);
      }
    }

    const updated = orders.filter(o => o.id !== orderId);
    setStorage(STORAGE_KEY_ORDERS, updated);
    memoryCacheOrders = { data: updated, timestamp: Date.now() };
    this.removeCustomerOrderId(orderId);
    RealtimeOrders.broadcastOrderDelete(orderId);

    if (targetOrder?.table_number && targetOrder.order_type === 'dine_in') {
      await this.updateTableStatus(targetOrder.table_number, 'available');
    }

    return true;
  },

  async isOrderStockDeducted(orderId: string): Promise<boolean> {
    if (isSupabaseConfigured && supabase && UUID_REGEX.test(orderId)) {
      try {
        const { data, error } = await supabase
          .from('stock_mutations')
          .select('change_amount, mutation_type')
          .eq('order_id', orderId);
        if (!error && data && data.length > 0) {
          const net = data
            .filter(m => m.mutation_type === 'order_deduction' || m.mutation_type === 'manual_adjustment')
            .reduce((sum, m) => sum + Number(m.change_amount || 0), 0);
          return net < 0;
        }
      } catch {}
    }

    const localMuts = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    const netLocal = localMuts
      .filter(m => m.order_id === orderId && (m.mutation_type === 'order_deduction' || m.mutation_type === 'manual_adjustment'))
      .reduce((sum, m) => sum + Number(m.change_amount || 0), 0);
    return netLocal < 0;
  },

  async deductStockForOrder(order: Order): Promise<boolean> {
    if (!order.items || order.items.length === 0) return false;
    if (await this.isOrderStockDeducted(order.id)) return false;

    const materials = await this.getRawMaterials(true);
    const recipes = await this.getRecipes(true);
    const currentMutations = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    const newMutations: StockMutation[] = [];
    const totalDeductByMat = new Map<string, number>();
    const supabaseMutationRows: {
      raw_material_id: string;
      order_id?: string;
      change_amount: number;
      mutation_type: 'order_deduction';
      notes: string;
    }[] = [];

    for (const item of order.items) {
      const itemRecipes = recipes.filter(r => r.menu_item_id === item.menu_item_id);
      for (const recipe of itemRecipes) {
        const mat = materials.find(m => m.id === recipe.raw_material_id);
        if (!mat) continue;
        const deductAmount = Number(recipe.quantity_required) * Number(item.quantity);
        if (deductAmount <= 0) continue;

        totalDeductByMat.set(mat.id, (totalDeductByMat.get(mat.id) || 0) + deductAmount);
        const noteText = `Pemotongan otomatis order #${order.order_number} (${item.item_name} x${item.quantity})`;
        const mutPayload = {
          raw_material_id: mat.id,
          ...(UUID_REGEX.test(order.id) ? { order_id: order.id } : {}),
          change_amount: -deductAmount,
          mutation_type: 'order_deduction' as const,
          notes: noteText,
        };
        supabaseMutationRows.push(mutPayload);
        newMutations.push({
          id: generateUuid(),
          ...mutPayload,
          order_id: order.id,
          created_at: new Date().toISOString(),
          raw_material: mat,
        });
      }
    }

    if (totalDeductByMat.size === 0) return false;

    for (const [matId, totalDeduct] of totalDeductByMat.entries()) {
      const matIndex = materials.findIndex(m => m.id === matId);
      if (matIndex === -1) continue;
      const nextStock = Math.max(0, Number(materials[matIndex].current_stock) - totalDeduct);
      materials[matIndex] = { ...materials[matIndex], current_stock: nextStock, updated_at: new Date().toISOString() };

      if (isSupabaseConfigured && supabase && UUID_REGEX.test(matId)) {
        try {
          await supabase
            .from('raw_materials')
            .update({ current_stock: nextStock, updated_at: new Date().toISOString() })
            .eq('id', matId);
        } catch (err) {
          console.warn('Supabase deduct raw_materials error:', err);
        }
      }
    }

    if (isSupabaseConfigured && supabase && supabaseMutationRows.length > 0) {
      try {
        await supabase.from('stock_mutations').insert(supabaseMutationRows);
      } catch (err) {
        console.warn('Supabase insert stock_mutations error:', err);
      }
    }

    memoryCacheRaw = null;
    memoryCacheMutations = null;
    setStorage(STORAGE_KEY_RAW, materials);
    setStorage(STORAGE_KEY_MUTATIONS, [...newMutations, ...currentMutations]);
    return true;
  },

  async restoreStockForOrder(order: Order, reasonPrefix = 'Pengembalian stok pesanan dibatalkan'): Promise<boolean> {
    const netByMat = new Map<string, number>();

    if (isSupabaseConfigured && supabase && UUID_REGEX.test(order.id)) {
      try {
        const { data, error } = await supabase
          .from('stock_mutations')
          .select('raw_material_id, change_amount, mutation_type')
          .eq('order_id', order.id);
        if (!error && data) {
          for (const row of data) {
            if (row.mutation_type === 'order_deduction' || row.mutation_type === 'manual_adjustment') {
              netByMat.set(row.raw_material_id, (netByMat.get(row.raw_material_id) || 0) + Number(row.change_amount || 0));
            }
          }
        }
      } catch {}
    }

    const currentMutations = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    if (netByMat.size === 0) {
      for (const m of currentMutations) {
        if (m.order_id === order.id && (m.mutation_type === 'order_deduction' || m.mutation_type === 'manual_adjustment')) {
          netByMat.set(m.raw_material_id, (netByMat.get(m.raw_material_id) || 0) + Number(m.change_amount || 0));
        }
      }
    }

    const restoreEntries = Array.from(netByMat.entries()).filter(([, net]) => net < 0);
    if (restoreEntries.length === 0) return false;

    const materials = await this.getRawMaterials(true);
    const newMutations: StockMutation[] = [];
    const sbRows: {
      raw_material_id: string;
      order_id?: string;
      change_amount: number;
      mutation_type: 'manual_adjustment';
      notes: string;
    }[] = [];

    for (const [matId, net] of restoreEntries) {
      const restoreAmt = Math.abs(net);
      const matIndex = materials.findIndex(m => m.id === matId);
      if (matIndex === -1) continue;
      const nextStock = Number(materials[matIndex].current_stock) + restoreAmt;
      materials[matIndex] = { ...materials[matIndex], current_stock: nextStock, updated_at: new Date().toISOString() };

      if (isSupabaseConfigured && supabase && UUID_REGEX.test(matId)) {
        try {
          await supabase
            .from('raw_materials')
            .update({ current_stock: nextStock, updated_at: new Date().toISOString() })
            .eq('id', matId);
        } catch (err) {
          console.warn('Supabase restore raw_materials error:', err);
        }
      }

      const rowPayload = {
        raw_material_id: matId,
        ...(UUID_REGEX.test(order.id) ? { order_id: order.id } : {}),
        change_amount: restoreAmt,
        mutation_type: 'manual_adjustment' as const,
        notes: `${reasonPrefix} #${order.order_number}`,
      };
      sbRows.push(rowPayload);
      newMutations.push({
        id: generateUuid(),
        ...rowPayload,
        order_id: order.id,
        created_at: new Date().toISOString(),
        raw_material: materials[matIndex],
      });
    }

    if (isSupabaseConfigured && supabase && sbRows.length > 0) {
      try {
        await supabase.from('stock_mutations').insert(sbRows);
      } catch (err) {
        console.warn('Supabase insert restore mutations error:', err);
      }
    }

    memoryCacheRaw = null;
    memoryCacheMutations = null;
    setStorage(STORAGE_KEY_RAW, materials);
    setStorage(STORAGE_KEY_MUTATIONS, [...newMutations, ...currentMutations]);
    return true;
  },

  async createOrder(params: {
    table_number: string;
    customer_name: string;
    customer_phone?: string;
    customer_session_id?: string;
    order_type: 'dine_in' | 'reservation';
    reservation_date?: string;
    guest_count: number;
    payment_method: 'cashier' | 'qris';
    payment_proof_url?: string;
    cart: CartItem[];
    notes?: string;
    shift?: 'Shift Pagi' | 'Shift Malam';
  }): Promise<Order> {
    const orderNumber = `ORD-${getWitaDateStr().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const isReservation = params.order_type === 'reservation';
    const menuSubtotal = params.cart.reduce((acc, item) => acc + item.subtotal, 0);
    const reservationDp = isReservation ? 100000 : 0;
    const subtotal = isReservation
      ? (params.cart.length === 0 ? 100000 : reservationDp + menuSubtotal)
      : menuSubtotal;
    const tax = isReservation ? 0 : Math.round(subtotal * 0.1);
    const totalAmount = isReservation
      ? (params.cart.length === 0 ? 100000 : reservationDp + menuSubtotal)
      : Math.ceil((subtotal + tax) / 1000) * 1000;

    const initialStatus: OrderStatus = params.payment_method === 'qris'
      ? 'pending_payment'
      : 'confirmed';

    const calculatedShift: 'Shift Pagi' | 'Shift Malam' = getWitaShift();
    const orderShift = params.shift || calculatedShift;

    const newOrder: Order = {
      id: generateUuid(),
      order_number: orderNumber,
      table_number: params.table_number,
      customer_name: params.customer_name,
      customer_phone: params.customer_phone || '',
      customer_session_id: params.customer_session_id || '',
      order_type: params.order_type,
      reservation_date: params.reservation_date,
      guest_count: params.guest_count,
      status: initialStatus,
      shift: orderShift,
      payment_method: params.payment_method,
      payment_proof_url: params.payment_proof_url || '',
      subtotal,
      total_amount: totalAmount,
      ...(isReservation ? { down_payment: 100000 } : {}),
      notes: params.notes || '',
      majoo_recorded: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      items: params.cart.map(item => ({
        id: generateUuid(),
        order_id: '',
        menu_item_id: item.menu_item.id,
        item_name: item.menu_item.name,
        price: item.unit_price,
        quantity: item.quantity,
        subtotal: item.subtotal,
        selected_variants: item.selected_variants,
        notes: item.notes,
      })),
    };

    let savedToServer = false;
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: orderData, error: orderErr } = await supabase
          .from('orders')
          .insert({
            order_number: newOrder.order_number,
            table_number: newOrder.table_number,
            customer_name: newOrder.customer_name,
            customer_phone: newOrder.customer_phone,
            order_type: newOrder.order_type,
            reservation_date: newOrder.reservation_date || null,
            guest_count: newOrder.guest_count,
            status: newOrder.status,
            payment_method: newOrder.payment_method,
            payment_proof_url: newOrder.payment_proof_url,
            subtotal: newOrder.subtotal,
            total_amount: newOrder.total_amount,
            notes: newOrder.notes,
            majoo_recorded: false,
          })
          .select()
          .single();

        if (!orderErr && orderData) {
          savedToServer = true;
          newOrder.id = orderData.id;
          newOrder.items = (newOrder.items || []).map(i => ({ ...i, order_id: orderData.id }));
          const itemsToInsert = newOrder.items.map(i => ({
            order_id: orderData.id,
            menu_item_id: i.menu_item_id,
            item_name: i.item_name,
            price: i.price,
            quantity: i.quantity,
            subtotal: i.subtotal,
            selected_variants: i.selected_variants,
            notes: i.notes,
          }));
          if (itemsToInsert.length > 0) {
            await supabase.from('order_items').insert(itemsToInsert);
          }
        }
      } catch (err) {
        console.warn('Supabase client createOrder error, falling back to /api/orders:', err);
      }
    }

    let serverErrorMsg = '';
    if (!savedToServer && typeof window !== 'undefined') {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newOrder),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          savedToServer = true;
          if (json?.order?.id) {
            newOrder.id = json.order.id;
          }
        } else {
          serverErrorMsg = json?.error || `Server error (${res.status})`;
        }
      } catch (err) {
        serverErrorMsg = err instanceof Error ? err.message : 'Gagal menghubungi server';
      }
    }

    if (!savedToServer) {
      throw new Error(serverErrorMsg || 'Gagal menyimpan pesanan ke database server. Silakan coba lagi.');
    }

    // Potong stok bahan baku langsung saat menu dibeli (idempoten, aman dari double deduct saat completed)
    await this.deductStockForOrder(newOrder);

    const currentOrders = getStorage<Order[]>(STORAGE_KEY_ORDERS, isSupabaseConfigured ? [] : INITIAL_ORDERS);
    const updatedOrders = [newOrder, ...currentOrders];
    setStorage(STORAGE_KEY_ORDERS, updatedOrders);
    memoryCacheOrders = { data: updatedOrders, timestamp: Date.now() };

    RealtimeOrders.broadcastNewOrder(newOrder);

    if (params.order_type === 'dine_in' && params.table_number) {
      await this.updateTableStatus(params.table_number, 'occupied');
    }

    this.triggerWhatsAppNotification(newOrder);

    return newOrder;
  },

  // 5. UPDATE STATUS & POTONG STOK OTOMATIS
  async updateOrderStatus(orderId: string, newStatus: OrderStatus): Promise<boolean> {
    if (newStatus === 'completed') {
      return this.completeOrderAndDeductStock(orderId);
    }

    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/orders', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: orderId, status: newStatus }),
        });
      } catch (err) {
        console.warn('PATCH /api/orders status error:', err);
      }
    } else if (isSupabaseConfigured && supabase) {
      try {
        const isUuid = UUID_REGEX.test(orderId);
        await supabase
          .from('orders')
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq(isUuid ? 'id' : 'order_number', orderId);
      } catch (err) {
        console.warn('Supabase updateOrderStatus error:', err);
      }
    }

    let orders = getStorage<Order[]>(STORAGE_KEY_ORDERS, isSupabaseConfigured ? [] : INITIAL_ORDERS);
    let targetOrder = orders.find(o => o.id === orderId) || null;
    if (!targetOrder) {
      orders = await this.getOrders(true);
      targetOrder = orders.find(o => o.id === orderId) || null;
    }

    const updated = orders.map(o => {
      if (o.id === orderId) {
        targetOrder = { ...o, status: newStatus, updated_at: new Date().toISOString() };
        return targetOrder;
      }
      return o;
    });
    setStorage(STORAGE_KEY_ORDERS, updated);
    memoryCacheOrders = { data: updated, timestamp: Date.now() };

    if (targetOrder) {
      if (newStatus === 'cancelled') {
        await this.restoreStockForOrder(targetOrder);
        if (targetOrder.table_number && targetOrder.order_type === 'dine_in') {
          await this.updateTableStatus(targetOrder.table_number, 'available');
        }
      } else if (newStatus === 'confirmed' || newStatus === 'processing') {
        await this.deductStockForOrder(targetOrder);
      }
      RealtimeOrders.broadcastOrderUpdate(targetOrder);
    }
    return true;
  },

  async completeOrderAndDeductStock(orderId: string): Promise<boolean> {
    const alreadyDeducted = await this.isOrderStockDeducted(orderId);

    if (isSupabaseConfigured && supabase) {
      try {
        const isUuid = UUID_REGEX.test(orderId);
        if (isUuid && !alreadyDeducted) {
          const { data, error } = await supabase.rpc('complete_and_deduct_stock', { p_order_id: orderId });
          if (error || !data?.success) {
            await supabase.from('orders').update({ status: 'completed', updated_at: new Date().toISOString() }).eq('id', orderId);
          }
        } else {
          await supabase
            .from('orders')
            .update({ status: 'completed', updated_at: new Date().toISOString() })
            .eq(isUuid ? 'id' : 'order_number', orderId);
        }
      } catch (err) {
        console.warn('Supabase completeOrder error:', err);
      }
    }

    let orders = getStorage<Order[]>(STORAGE_KEY_ORDERS, isSupabaseConfigured ? [] : INITIAL_ORDERS);
    let orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) {
      orders = await this.getOrders(true);
      orderIndex = orders.findIndex(o => o.id === orderId);
    }
    if (orderIndex === -1) return false;

    const order = orders[orderIndex];

    if (!alreadyDeducted && !(isSupabaseConfigured && supabase && UUID_REGEX.test(orderId))) {
      await this.deductStockForOrder(order);
    }

    const completedOrder: Order = {
      ...order,
      status: 'completed',
      updated_at: new Date().toISOString(),
    };
    orders[orderIndex] = completedOrder;

    setStorage(STORAGE_KEY_ORDERS, orders);
    memoryCacheOrders = { data: orders, timestamp: Date.now() };
    memoryCacheRaw = null;
    memoryCacheMutations = null;

    RealtimeOrders.broadcastOrderUpdate(completedOrder);

    if (order.table_number && order.order_type === 'dine_in') {
      await this.updateTableStatus(order.table_number, 'available');
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', {
        detail: { type: 'order_completed', orderId }
      }));
    }

    return true;
  },

  // 6. TOGGLE CATAT KE MAJOO
  async toggleMajooRecorded(orderId: string, value: boolean): Promise<boolean> {
    if (typeof window !== 'undefined') {
      try {
        await fetch('/api/orders', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: orderId, majoo_recorded: value }),
        });
      } catch (err) {
        console.warn('PATCH /api/orders majoo error:', err);
      }
    } else if (isSupabaseConfigured && supabase) {
      try {
        const isUuid = UUID_REGEX.test(orderId);
        await supabase
          .from('orders')
          .update({ majoo_recorded: value, updated_at: new Date().toISOString() })
          .eq(isUuid ? 'id' : 'order_number', orderId);
      } catch (err) {
        console.warn('Supabase toggleMajooRecorded error:', err);
      }
    }

    const orders = getStorage<Order[]>(STORAGE_KEY_ORDERS, isSupabaseConfigured ? [] : INITIAL_ORDERS);
    const updated = orders.map(o => o.id === orderId ? { ...o, majoo_recorded: value } : o);
    setStorage(STORAGE_KEY_ORDERS, updated);
    memoryCacheOrders = { data: updated, timestamp: Date.now() };
    return true;
  },

  // 7. RESTOCK
  async adjustMaterialStock(materialId: string, addAmount: number, reason: string): Promise<boolean> {
    const materials = await this.getRawMaterials(true);
    const matIndex = materials.findIndex(m => m.id === materialId);
    if (matIndex === -1) return false;

    const nextStock = Math.max(0, Number(materials[matIndex].current_stock) + addAmount);
    materials[matIndex] = { ...materials[matIndex], current_stock: nextStock, updated_at: new Date().toISOString() };

    const mutType = addAmount > 0 ? 'restock' : 'manual_adjustment';
    const mutNotes = reason || (addAmount > 0 ? 'Restock bahan baku' : 'Penyesuaian manual');

    if (isSupabaseConfigured && supabase && UUID_REGEX.test(materialId)) {
      try {
        await supabase
          .from('raw_materials')
          .update({ current_stock: nextStock, updated_at: new Date().toISOString() })
          .eq('id', materialId);
        await supabase.from('stock_mutations').insert({
          raw_material_id: materialId,
          change_amount: addAmount,
          mutation_type: mutType,
          notes: mutNotes,
        });
      } catch (err) {
        console.warn('Supabase adjustMaterialStock error:', err);
      }
    }

    memoryCacheRaw = null;
    memoryCacheMutations = null;
    setStorage(STORAGE_KEY_RAW, materials);

    const currentMutations = getStorage<StockMutation[]>(STORAGE_KEY_MUTATIONS, []);
    const newMut: StockMutation = {
      id: generateUuid(),
      raw_material_id: materialId,
      change_amount: addAmount,
      mutation_type: mutType,
      notes: mutNotes,
      created_at: new Date().toISOString(),
      raw_material: materials[matIndex],
    };
    setStorage(STORAGE_KEY_MUTATIONS, [newMut, ...currentMutations]);
    return true;
  },

  // 8. NOTIFIKASI WHATSAPP
  async triggerWhatsAppNotification(order: Order) {
    try {
      fetch('/api/notify-wa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
      }).catch(err => {
        console.warn('WA webhook trigger error:', err);
      });
    } catch {
      // offline fallback
    }
  },

  // 9. SESI PENGGUNA / PELANGGAN ISOLASI
  getCustomerSessionId(): string {
    if (typeof window === 'undefined') return '';
    try {
      let sessId = localStorage.getItem('aruna_customer_session_id');
      if (!sessId) {
        sessId = typeof crypto !== 'undefined' && crypto.randomUUID
          ? `csess_${crypto.randomUUID()}`
          : `csess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem('aruna_customer_session_id', sessId);
      }
      return sessId;
    } catch {
      return '';
    }
  },

  getCustomerOrderIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('aruna_customer_order_ids');
      const list: string[] = raw ? JSON.parse(raw) : [];
      // backward compatibility check with old single order key
      const legacyId = localStorage.getItem('aruna_last_order_id');
      if (legacyId && !list.includes(legacyId)) {
        list.unshift(legacyId);
        localStorage.setItem('aruna_customer_order_ids', JSON.stringify(list));
      }
      return list;
    } catch {
      return [];
    }
  },

  addCustomerOrderId(orderId: string): void {
    if (typeof window === 'undefined' || !orderId) return;
    try {
      const list = this.getCustomerOrderIds();
      if (!list.includes(orderId)) {
        list.unshift(orderId);
        localStorage.setItem('aruna_customer_order_ids', JSON.stringify(list));
      }
      localStorage.setItem('aruna_last_order_id', orderId);
      window.dispatchEvent(new Event('arjuna_customer_session_updated'));
    } catch (e) {
      console.error('Save customer order ID error:', e);
    }
  },

  removeCustomerOrderId(orderId: string): void {
    if (typeof window === 'undefined' || !orderId) return;
    try {
      const list = this.getCustomerOrderIds().filter(id => id !== orderId);
      localStorage.setItem('aruna_customer_order_ids', JSON.stringify(list));
      if (localStorage.getItem('aruna_last_order_id') === orderId) {
        localStorage.removeItem('aruna_last_order_id');
      }
      window.dispatchEvent(new Event('arjuna_customer_session_updated'));
    } catch {}
  },

  async getCustomerActiveOrders(): Promise<Order[]> {
    const allOrders = await this.getOrders(true);
    const myIds = new Set(this.getCustomerOrderIds());
    const sessId = this.getCustomerSessionId();
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    const now = Date.now();

    return allOrders.filter(o => {
      const isMine = myIds.has(o.id) || (sessId && o.customer_session_id === sessId);
      const isRecent = !isNaN(new Date(o.created_at).getTime()) && (now - new Date(o.created_at).getTime()) < twelveHoursMs;
      return isMine && isRecent;
    });
  }
};
