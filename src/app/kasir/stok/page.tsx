'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { CafeStore } from '@/lib/store';
import { AdminAuth } from '@/lib/auth';
import { MenuItem, MenuCategory, Order } from '@/lib/types';
import { isWitaToday, formatWitaTime } from '@/lib/time';
import { AdminSidebar } from '@/components/AdminSidebar';
import {
  Plus,
  Minus,
  Check,
  Download,
  Bell,
  RefreshCw,
  ArchiveRestore,
  ArrowDownToLine,
} from 'lucide-react';

export default function StokDessertPage() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [editedStock, setEditedStock] = useState<Record<string, number>>({});
  const [session, setSession] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'dessert' | 'list_dessert' | 'menu'>('dessert');
  const [todayDessertIds, setTodayDessertIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        return JSON.parse(localStorage.getItem('aruna_today_desserts') || '[]');
      } catch {}
    }
    return [];
  });
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Dessert & Pastry');
  const [newPrice, setNewPrice] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const handleMenuPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      // Kompres & resize gambar ke WebP (max 600px, quality 0.78) agar hemat storage & egress
      const compressedFile: File = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 600;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(new File([blob], 'menu.webp', { type: 'image/webp' }));
              } else {
                resolve(file);
              }
            },
            'image/webp',
            0.78
          );
        };
        img.onerror = () => resolve(file);
        img.src = URL.createObjectURL(file);
      });

      const fd = new FormData();
      fd.append('file', compressedFile);
      const res = await fetch('/api/upload-proof', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data?.url) {
        setNewImageUrl(data.url);
      } else {
        alert(data?.error || 'Gagal mengunggah foto menu.');
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async (force = false) => {
    const [menus, cats, ords] = await Promise.all([
      CafeStore.getMenuItems(force),
      CafeStore.getCategories(force),
      CafeStore.getOrders(force),
    ]);
    setMenuItems(menus);
    setCategories(cats);
    setOrders(ords);
    let savedMap: Record<string, number> = {};
    if (typeof window !== 'undefined') {
      try {
        savedMap = JSON.parse(localStorage.getItem('aruna_dessert_stock') || '{}');
      } catch {}
    }
    const initialMap: Record<string, number> = {};
    menus.forEach((m) => {
      initialMap[m.id] = typeof savedMap[m.id] === 'number' ? savedMap[m.id] : m.is_available ? 20 : 0;
    });
    setEditedStock(initialMap);
  }, []);

  useEffect(() => {
    setSession(AdminAuth.getSession());
    loadData();
    const poll = setInterval(() => {
      if (!document.hidden) loadData();
    }, 60000);
    return () => clearInterval(poll);
  }, [loadData]);

  const activeShiftName = session?.shift || 'Shift Pagi';
  const shiftHours =
    activeShiftName === 'Shift Malam'
      ? '17.00 - Tutup'
      : activeShiftName === 'Admin Owner'
      ? 'Akses Laporan Penuh'
      : '08.00 - 17.00';

  const soldTodayByMenu = React.useMemo(() => {
    const map: Record<string, number> = {};
    orders.forEach((o) => {
      if (o.status === 'cancelled') return;
      if (!isWitaToday(o.created_at)) return;
      (o.items || []).forEach((it) => {
        map[it.menu_item_id] = (map[it.menu_item_id] || 0) + (it.quantity || 0);
      });
    });
    return map;
  }, [orders]);

  const handleAdjust = (id: string, delta: number) => {
    setEditedStock((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] ?? 0) + delta),
    }));
  };

  const updateTodayDessertIds = (updater: (prev: string[]) => string[]) => {
    setTodayDessertIds((prev) => {
      const next = Array.from(new Set(updater(prev)));
      if (typeof window !== 'undefined') {
        localStorage.setItem('aruna_today_desserts', JSON.stringify(next));
      }
      return next;
    });
  };

  const handlePullToToday = async (item: MenuItem) => {
    const nextQty = (editedStock[item.id] ?? 0) > 0 ? editedStock[item.id] : 10;
    const nextStockMap = { ...editedStock, [item.id]: nextQty };
    setEditedStock(nextStockMap);
    if (typeof window !== 'undefined') {
      localStorage.setItem('aruna_dessert_stock', JSON.stringify(nextStockMap));
    }
    updateTodayDessertIds((prev) => [...prev, item.id]);
    await CafeStore.updateMenuItem({ ...item, is_available: true });
    setFeedback(`"${item.name}" ditarik ke Stok Dessert Hari Ini (stok awal ${nextQty}).`);
    setTimeout(() => setFeedback(null), 3500);
    await loadData(true);
  };

  const handleRemoveFromToday = async (item: MenuItem) => {
    const nextStockMap = { ...editedStock, [item.id]: 0 };
    setEditedStock(nextStockMap);
    if (typeof window !== 'undefined') {
      localStorage.setItem('aruna_dessert_stock', JSON.stringify(nextStockMap));
    }
    updateTodayDessertIds((prev) => prev.filter((id) => id !== item.id));
    await CafeStore.updateMenuItem({ ...item, is_available: false });
    setFeedback(`"${item.name}" diturunkan dari menu hari ini & disimpan di List Dessert.`);
    setTimeout(() => setFeedback(null), 3500);
    await loadData(true);
  };

  const handleSaveChanges = async () => {
    setIsSaving(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('aruna_dessert_stock', JSON.stringify(editedStock));
      }
      await Promise.all(
        dessertItems.map((item) => {
          const nextQty = editedStock[item.id] ?? 0;
          return CafeStore.updateMenuItem({
            ...item,
            is_available: nextQty > 0,
          });
        })
      );
      setLastUpdated(formatWitaTime(new Date().toISOString()));
      setFeedback('Perubahan stok dessert berhasil disimpan.');
      setTimeout(() => setFeedback(null), 3500);
      await loadData(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportExcel = () => {
    const rows = menuItems.map((item) => {
      const sisa = editedStock[item.id] ?? 0;
      const terjual = soldTodayByMenu[item.id] || 0;
      const stokAwal = sisa + terjual;
      const status = sisa === 0 ? 'Habis' : sisa <= 8 ? 'Stok menipis' : 'Tersedia';
      return `"${item.name}",${stokAwal},${terjual},${sisa},"${status}"`;
    });
    const csv = 'data:text/csv;charset=utf-8,Produk,Stok awal,Terjual,Sisa stok,Status\n' + rows.join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `Stok_Dessert_Aruna_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getCategoryName = (catId: string) => {
    const found = categories.find((c) => c.id === catId);
    if (found) return found.name;
    if (catId.startsWith('1111')) return 'Mie & Makanan Utama';
    if (catId.startsWith('2222')) return 'Dimsum & Gorengan';
    if (catId.startsWith('3333')) return 'Minuman Segar';
    if (catId.startsWith('4444')) return 'Dessert & Pastry';
    return catId;
  };

  const isDessertItem = (m: MenuItem) => {
    const catName = getCategoryName(m.category_id || '').toLowerCase();
    return catName.includes('dessert') || catName.includes('pastry') || catName.includes('kue');
  };

  const allDesserts = menuItems.filter(isDessertItem);
  const dessertItems = allDesserts.filter((m) => m.is_available || todayDessertIds.includes(m.id));
  const regularMenuItems = menuItems.filter((m) => !isDessertItem(m));

  const pendingCount = orders.filter((o) => o.status === 'pending_payment').length;

  return (
    <div className="min-h-screen bg-[#f4f2ee] text-[#1c1917] flex flex-col lg:flex-row items-start antialiased font-sans">
      <AdminSidebar currentPath="/kasir/stok" />

      <div className="flex-1 flex flex-col min-w-0 w-full">
        <main className="p-3 sm:p-5 lg:p-5 xl:p-8 space-y-5 max-w-7xl w-full mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
            <div>
              <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-stone-400 block">
                {activeShiftName.toUpperCase()} · {shiftHours}
              </span>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-serif font-bold text-stone-900 tracking-tight">
                Stok Dessert
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => loadData(true)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 cursor-pointer transition-colors"
                title="Refresh Data"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <Link
                href="/kasir"
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 relative cursor-pointer transition-colors"
                title="Lihat antrean pesanan"
              >
                <Bell className="w-4 h-4" />
                {pendingCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                    {pendingCount}
                  </span>
                )}
              </Link>
              <div className="flex items-center gap-2.5 pl-1">
                <div className="w-8 h-8 rounded-full bg-[#dce7de] text-[#1b3728] flex items-center justify-center text-xs font-black shrink-0">
                  {session?.shift === 'Shift Malam' ? 'AB' : 'AS'}
                </div>
                <div className="text-left leading-none">
                  <span className="text-xs font-bold text-stone-900 block">{session?.name || 'Aruna S.'}</span>
                  <span className="text-[10px] text-stone-400 font-medium block mt-0.5">
                    {session?.role === 'owner' ? 'Owner Cafe' : session?.shift === 'Shift Malam' ? 'Kasir Malam' : 'Kasir Pagi'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {feedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2 text-xs font-bold">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Tab Switcher: Stok Dessert Hari Ini vs List Dessert vs Menu Reguler */}
          <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-stone-200/90 shadow-2xs w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('dessert')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'dessert'
                  ? 'bg-[#1b3728] text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Stok Dessert Hari Ini ({dessertItems.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('list_dessert')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'list_dessert'
                  ? 'bg-[#1b3728] text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              List Dessert ({allDesserts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'menu'
                  ? 'bg-[#1b3728] text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Menu Reguler ({regularMenuItems.length})
            </button>
          </div>

          {activeTab === 'dessert' ? (
          /* Main Card: Stok dessert hari ini */
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  Stok dessert hari ini
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Khusus kue &amp; dessert harian — perbarui stok manual sebelum dan selama shift
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('list_dessert')}
                  className="px-3.5 py-2 rounded-xl bg-[#edf3ee] hover:bg-[#dce7de] text-[#1b3728] text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>Tarik dari List Dessert</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewCategory('Dessert & Pastry');
                    setIsAddMenuOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#c87a58] hover:bg-[#b86948] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Dessert</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-stone-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Cetak ke Excel</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-stone-150 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-stone-400 text-[11px] font-semibold border-b border-stone-150">
                  <tr>
                    <th className="py-3 px-4">Produk</th>
                    <th className="py-3 px-3">Stok awal</th>
                    <th className="py-3 px-3">Terjual</th>
                    <th className="py-3 px-3">Sisa stok</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {dessertItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-stone-400 italic">
                        Belum ada item dessert hari ini. Tarik dari &quot;List Dessert&quot; atau klik &quot;+ Tambah Dessert&quot;.
                      </td>
                    </tr>
                  ) : dessertItems.map((item) => {
                    const sisa = editedStock[item.id] ?? 0;
                    const terjual = soldTodayByMenu[item.id] || 0;
                    const stokAwal = sisa + terjual;
                    const statusLabel = sisa === 0 ? 'Habis' : sisa <= 8 ? 'Stok menipis' : 'Tersedia';
                    const statusClass =
                      sisa === 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : sisa <= 8
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-[#edf3ee] text-[#1b3728] border-[#cfe0d2]';

                    return (
                      <tr key={item.id} className="hover:bg-stone-50/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 border border-stone-200">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={item.image_url || '/aruna-logo.jpg'} alt={item.name} className="w-full h-full object-cover" />
                            </div>
                            <span className="font-bold text-stone-900 text-xs">{item.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-stone-600">{stokAwal}</td>
                        <td className="py-3 px-3 font-mono text-stone-600">{terjual}</td>
                        <td className="py-3 px-3">
                          <div className="inline-flex items-center gap-1.5 bg-white border border-stone-200 rounded-xl px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => handleAdjust(item.id, -1)}
                              className="w-6 h-6 rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center font-mono font-bold text-stone-900">{sisa}</span>
                            <button
                              type="button"
                              onClick={() => handleAdjust(item.id, 1)}
                              className="w-6 h-6 rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusClass}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveFromToday(item)}
                            title="Turunkan dari menu hari ini (tetap tersimpan di List Dessert)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 text-[11px] font-semibold cursor-pointer"
                          >
                            <ArrowDownToLine className="w-3 h-3" />
                            <span>Turunkan</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-1">
              <span className="text-[11px] text-stone-400">
                {lastUpdated ? `Terakhir diperbarui ${lastUpdated} oleh ${activeShiftName}` : `Siap diperbarui oleh ${activeShiftName}`}
              </span>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveChanges}
                className="px-5 py-2.5 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan perubahan'}</span>
              </button>
            </div>
          </div>
          ) : activeTab === 'list_dessert' ? (
          /* Tab 2: List Dessert (Katalog Arsip Dessert) */
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  List Dessert
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Katalog seluruh kue &amp; dessert — tarik ke daftar hari ini jika menu sama seperti kemarin
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewCategory('Dessert & Pastry');
                  setIsAddMenuOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#c87a58] hover:bg-[#b86948] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Dessert Baru</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-stone-150 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-stone-400 text-[11px] font-semibold border-b border-stone-150">
                  <tr>
                    <th className="py-3 px-4">Produk Dessert</th>
                    <th className="py-3 px-3">Harga</th>
                    <th className="py-3 px-3">Status Hari Ini</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {allDesserts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-stone-400 italic">
                        Belum ada katalog dessert. Klik &quot;+ Tambah Dessert Baru&quot; untuk mulai membuat daftar dessert.
                      </td>
                    </tr>
                  ) : allDesserts.map((item) => {
                    const isInToday = item.is_available || todayDessertIds.includes(item.id);
                    return (
                      <tr key={item.id} className="hover:bg-stone-50/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 border border-stone-200">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={item.image_url || '/aruna-logo.jpg'} alt={item.name} className="w-full h-full object-cover" />
                            </div>
                            <div>
                              <span className="font-bold text-stone-900 text-xs block">{item.name}</span>
                              {item.description && (
                                <span className="text-[11px] text-stone-400 line-clamp-1">{item.description}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-stone-900">
                          Rp {item.price.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3">
                          {isInToday ? (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#edf3ee] text-[#1b3728] border border-[#cfe0d2]">
                              Aktif Hari Ini
                            </span>
                          ) : (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold bg-stone-100 text-stone-500 border border-stone-200">
                              Tersimpan di List
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isInToday ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveFromToday(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold cursor-pointer"
                            >
                              <ArrowDownToLine className="w-3.5 h-3.5" />
                              <span>Turunkan</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePullToToday(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white text-[11px] font-bold shadow-2xs cursor-pointer"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Tarik ke Hari Ini</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          ) : (
          /* Tab 3: Menu Reguler (Mie, Dimsum, Minuman) */
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  Daftar Menu Reguler
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Menu makanan &amp; minuman utama di luar dessert harian
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewCategory('Mie & Makanan Utama');
                  setIsAddMenuOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#c87a58] hover:bg-[#b86948] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Menu</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-stone-150 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-stone-400 text-[11px] font-semibold border-b border-stone-150">
                  <tr>
                    <th className="py-3 px-4">Menu</th>
                    <th className="py-3 px-3">Kategori</th>
                    <th className="py-3 px-3">Harga</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {regularMenuItems.map((item) => (
                    <tr key={item.id} className="hover:bg-stone-50/50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 border border-stone-200">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.image_url || '/aruna-logo.jpg'} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                          <span className="font-bold text-stone-900 text-xs">{item.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-stone-600">{getCategoryName(item.category_id)}</td>
                      <td className="py-3 px-3 font-mono font-bold text-stone-800">Rp {item.price.toLocaleString('id-ID')}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={async () => {
                            await CafeStore.updateMenuItem({ ...item, is_available: !item.is_available });
                            await loadData(true);
                          }}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                            item.is_available
                              ? 'bg-[#edf3ee] text-[#1b3728] border-[#cfe0d2]'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {item.is_available ? 'Tersedia' : 'Habis'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </main>
      </div>

      {/* Modal Tambah Menu Sederhana (Tanpa Bahan Baku/BOM) */}
      {isAddMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsAddMenuOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newName.trim() || !newPrice) return;
              setIsCreating(true);
              try {
                await CafeStore.addMenuItemWithRecipe(
                  {
                    name: newName.trim(),
                    category_id: newCategory,
                    price: Number(newPrice),
                    description: newDesc.trim() || `${newName.trim()} spesial Aruna`,
                    image_url: newImageUrl.trim() || '/aruna-logo.jpg',
                    is_available: true,
                  },
                  []
                );
                setNewName('');
                setNewPrice('');
                setNewDesc('');
                setNewImageUrl('');
                setIsAddMenuOpen(false);
                setFeedback('Menu baru berhasil ditambahkan.');
                setTimeout(() => setFeedback(null), 3500);
                await loadData(true);
              } finally {
                setIsCreating(false);
              }
            }}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-200"
          >
            <h3 className="text-lg font-serif font-bold text-stone-900">Tambah Menu Baru</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Nama Menu *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Butter Croissant"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 focus:border-[#1b3728] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Kategori *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 bg-white focus:border-[#1b3728] focus:outline-none"
                  >
                    <option value="Dessert & Pastry">Dessert &amp; Pastry</option>
                    <option value="Mie & Makanan Utama">Mie &amp; Makanan Utama</option>
                    <option value="Dimsum & Gorengan">Dimsum &amp; Gorengan</option>
                    <option value="Minuman Segar">Minuman Segar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Harga (Rp) *</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    placeholder="25000"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 focus:border-[#1b3728] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Deskripsi Singkat</label>
                <input
                  type="text"
                  placeholder="Opsional..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 focus:border-[#1b3728] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Foto Menu (Opsional)</label>
                <div className="flex items-center gap-2 mb-2">
                  <label className="px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-800 text-xs font-bold cursor-pointer">
                    <span>{isUploadingPhoto ? 'Mengompres & Mengunggah...' : 'Pilih Foto dari Penyimpanan'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleMenuPhotoUpload}
                      disabled={isUploadingPhoto}
                      className="hidden"
                    />
                  </label>
                  {newImageUrl && (
                    <span className="text-[11px] font-bold text-emerald-700">✓ Foto siap</span>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="Atau tempel URL foto https://..."
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 focus:border-[#1b3728] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddMenuOpen(false)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="px-4 py-2 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isCreating ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
