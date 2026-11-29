'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { CafeStore } from '@/lib/store';
import { AdminAuth } from '@/lib/auth';
import { TableItem, Order } from '@/lib/types';
import { RealtimeOrders } from '@/lib/realtime';
import { AdminSidebar } from '@/components/AdminSidebar';
import { AdminTopNav } from '@/components/AdminTopNav';
import { 
  Plus, 
  Printer, 
  QrCode, 
  ExternalLink,
  Layers,
  UtensilsCrossed,
  CalendarDays,
  CreditCard,
  Trash2,
  Download,
  Users,
  Check,
  AlertCircle,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Bell,
  Building2
} from 'lucide-react';

interface TableWithQR extends TableItem {
  qrDataUrl?: string;
  orderUrl: string;
}

export default function TableQRGeneratorPage() {
  const [tables, setTables] = useState<TableWithQR[]>(() => {
    const raw = CafeStore.getInitialTables();
    return raw.map(tbl => ({
      ...tbl,
      orderUrl: `/order?table=${encodeURIComponent(tbl.table_number)}`,
    }));
  });
  const [orders, setOrders] = useState<Order[]>(() => CafeStore.getInitialOrders());
  const [selectedTableNum, setSelectedTableNum] = useState<string>('Meja 01');
  const [activeOrderModal, setActiveOrderModal] = useState<Order | null>(null);
  const [activeFloor, setActiveFloor] = useState<'Lantai 1' | 'Lantai 2'>('Lantai 1');
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<any>(null);
  
  // Pagination & Search State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(8); // 8 meja per halaman (2 baris x 4 kolom di desktop)
  const [searchQuery, setSearchQuery] = useState('');
  const [isPrintingAll, setIsPrintingAll] = useState(false);

  // Add Table Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState('');
  const [newCapacity, setNewCapacity] = useState(4);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete Confirmation State
  const [deletingTable, setDeletingTable] = useState<TableWithQR | null>(null);

  // Single Print State
  const [printingTable, setPrintingTable] = useState<TableWithQR | null>(null);

  // Feedback Notification
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadTables = useCallback(async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    try {
      const rawTables = await CafeStore.getTables();
      const withQr = await Promise.all(
        rawTables.map(async (tbl) => {
          const orderUrl = `${origin}/order?table=${encodeURIComponent(tbl.table_number)}`;
          try {
            const qrDataUrl = await QRCode.toDataURL(orderUrl, {
              width: 320,
              margin: 1,
              color: {
                dark: '#1c1917',
                light: '#ffffff',
              },
            });
            return { ...tbl, orderUrl, qrDataUrl };
          } catch (e) {
            console.error('QR code generation error:', e);
            return { ...tbl, orderUrl };
          }
        })
      );

      // Urutkan selalu berdasarkan urutan angka meja (Meja 01, Meja 02, ... Meja 14)
      withQr.sort((a, b) => {
        const numA = parseInt(a.table_number.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.table_number.replace(/\D/g, ''), 10) || 0;
        if (numA !== numB) return numA - numB;
        return a.table_number.localeCompare(b.table_number, undefined, { numeric: true });
      });

      setTables(withQr);
    } catch (err) {
      console.error('Failed to load tables:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
  }, [loadTables]);
  useEffect(() => {
    setSession(AdminAuth.getSession());
    const handleAuth = () => setSession(AdminAuth.getSession());
    window.addEventListener('aruna_admin_auth_changed', handleAuth);

    CafeStore.getOrders(true).then(setOrders);
    const handleUpdate = () => {
      CafeStore.getOrders(true).then(setOrders);
      loadTables();
    };
    const unsubscribeRealtime = RealtimeOrders.subscribe((event) => {
      if (event.type === 'NEW_ORDER' || event.type === 'UPDATE_ORDER' || event.type === 'DELETE_ORDER') {
        CafeStore.getOrders(true).then(setOrders);
        loadTables();
      }
    });
    window.addEventListener('arjuna_store_updated', handleUpdate);
    return () => {
      unsubscribeRealtime();
      window.removeEventListener('arjuna_store_updated', handleUpdate);
      window.removeEventListener('aruna_admin_auth_changed', handleAuth);
    };
  }, []);


  // Handle print reset
  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintingTable(null);
      setIsPrintingAll(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handlePrintAll = () => {
    setPrintingTable(null);
    setIsPrintingAll(true);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handlePrintSingle = (tbl: TableWithQR) => {
    setPrintingTable(tbl);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleDownloadQR = (tbl: TableWithQR) => {
    if (!tbl.qrDataUrl) return;
    const link = document.createElement('a');
    link.href = tbl.qrDataUrl;
    link.download = `QR-${tbl.table_number.replace(/\s+/g, '_')}-Aruna.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showFeedback('success', `File QR untuk ${tbl.table_number} berhasil didownload`);
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNumber = newTableNumber.trim();
    if (!cleanNumber) {
      showFeedback('error', 'Nomor / nama meja wajib diisi');
      return;
    }

    // Check duplicate
    if (tables.some(t => t.table_number.toLowerCase() === cleanNumber.toLowerCase())) {
      showFeedback('error', `Meja dengan nama "${cleanNumber}" sudah ada`);
      return;
    }

    setIsSubmitting(true);
    try {
      await CafeStore.addTable({
        table_number: cleanNumber,
        capacity: Number(newCapacity) || 4,
        status: 'available',
        floor: activeFloor,
      });
      await loadTables();
      setIsAddOpen(false);
      setNewTableNumber('');
      setNewCapacity(4);
      showFeedback('success', `Meja baru "${cleanNumber}" dan QR code berhasil dibuat!`);
    } catch (err) {
      console.error(err);
      showFeedback('error', 'Gagal menambahkan meja baru');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTable = async () => {
    if (!deletingTable) return;
    setIsSubmitting(true);
    try {
      await CafeStore.deleteTable(deletingTable.id);
      await loadTables();
      showFeedback('success', `Meja "${deletingTable.table_number}" berhasil dihapus`);
      setDeletingTable(null);
    } catch (err) {
      console.error(err);
      showFeedback('error', 'Gagal menghapus meja');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClearTable = async (tableNum: string, activeOrder?: Order | null) => {
    setIsSubmitting(true);
    try {
      if (activeOrder) {
        await CafeStore.updateOrderStatus(activeOrder.id, 'completed');
      }
      await CafeStore.updateTableStatus(tableNum, 'available');
      const latestOrders = await CafeStore.getOrders(true);
      setOrders(latestOrders);
      await loadTables();
      if (activeOrderModal) setActiveOrderModal(null);
      showFeedback('success', `${tableNum} berhasil dikosongkan dan siap digunakan tamu.`);
    } catch (err) {
      console.error(err);
      showFeedback('error', `Gagal mengosongkan ${tableNum}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOccupyTable = async (tableNum: string) => {
    setIsSubmitting(true);
    try {
      await CafeStore.updateTableStatus(tableNum, 'occupied');
      await loadTables();
      showFeedback('success', `${tableNum} ditandai Terisi (Walk-in).`);
    } catch (err) {
      console.error(err);
      showFeedback('error', `Gagal mengubah status ${tableNum}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter & Pagination Logic
  const filteredTables = tables.filter(t => 
    !searchQuery.trim() || 
    t.table_number.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filteredTables.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedTables = filteredTables.slice(startIndex, startIndex + pageSize);

  // Determine which tables to display in print mode
  const displayedTables = printingTable 
    ? [printingTable] 
    : isPrintingAll 
      ? filteredTables 
      : paginatedTables;

  const activeSession = session || (typeof window !== 'undefined' ? AdminAuth.getSession() : null);
  const activeShiftName = activeSession?.shift || 'Shift Pagi';
  const shiftHours = activeShiftName === 'Shift Malam' ? '17.00 - Tutup' : activeShiftName === 'Admin Owner' ? 'Akses Laporan Penuh' : '08.00 - 17.00';
  const sessionName = activeSession?.name || 'Aruna S. · Kasir Pagi';

  return (
    <div className="min-h-screen bg-[#f4f2ee] text-[#1c1917] flex flex-col lg:flex-row items-start antialiased font-sans">
      {/* SIDEBAR ADMIN */}
      <AdminSidebar currentPath="/kasir/meja" />

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        {/* Floating Feedback Banner */}
        {feedback && (
          <div className="print:hidden fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold transition-all bg-stone-900 text-white border-stone-700">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Header Denah & QR Meja (Exact Figma / Canva Screenshot) */}
          <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
            <div>
              <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-stone-400 block">
                {activeShiftName.toUpperCase()} · {shiftHours}
              </span>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
                Denah & QR Meja
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-stone-100/80 hover:bg-stone-200 flex items-center justify-center text-stone-600 relative cursor-pointer transition-colors">
                <Bell className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                  3
                </span>
              </div>

              <div className="flex items-center gap-2.5 pl-2">
                <div className="w-8 h-8 rounded-full bg-[#dce7de] text-[#1b3728] flex items-center justify-center text-xs font-black shrink-0">
                  AS
                </div>
                <div className="text-left leading-none">
                  <span className="text-xs font-bold text-stone-900 block">{session?.name || 'Aruna S.'}</span>
                  <span className="text-[10px] text-stone-400 font-medium block mt-0.5">{session?.role === 'owner' ? 'Owner Cafe' : 'Kasir Pagi'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* MAIN DENAH CARD (EXACT FIGMA / CANVA SCREENSHOT) */}
          <div className="print:hidden bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-6">
            
            {/* Top row: Title, Subtitle, Legend, Cetak QR Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-150 pb-5">
              <div>
                <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  Denah meja
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Status meja diperbarui otomatis dari pesanan aktif
                </p>
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                {/* Legend Kosong vs Terisi */}
                <div className="flex items-center gap-3 text-xs text-stone-600 font-medium select-none">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-md border border-stone-300 bg-white" />
                    <span>Kosong</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-md bg-[#dce7de] border border-[#b8cebc]" />
                    <span>Terisi</span>
                  </div>
                </div>

                {/* Button Cetak QR Meja */}
                <button
                  type="button"
                  onClick={handlePrintAll}
                  className="px-3.5 py-1.5 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Cetak QR meja</span>
                </button>
              </div>
            </div>

            {/* Floor row: Lantai 1 & Occupancy count */}
            {(() => {
              const activeSession = session || (typeof window !== 'undefined' ? AdminAuth.getSession() : null);
              const curShift = activeSession?.shift || 'Shift Pagi';
              const todayStr = new Date().toDateString();

              // Hanya hitung pesanan aktif HARI INI yang sesuai shift aktif (atau semua shift jika Owner)
              const activeTodayOrders = orders.filter(o => {
                if (o.order_type !== 'dine_in') return false;
                if (o.status !== 'pending_payment' && o.status !== 'confirmed' && o.status !== 'processing') return false;
                if (new Date(o.created_at).toDateString() !== todayStr) return false;
                if (curShift === 'Admin Owner') return true;
                const orderShift = o.shift || (new Date(o.created_at).getHours() >= 8 && new Date(o.created_at).getHours() < 17 ? 'Shift Pagi' : 'Shift Malam');
                return orderShift === curShift;
              });

              // Hitung meja berdasarkan Lantai yang dipilih
              const isLantai1 = activeFloor === 'Lantai 1';
              const startNum = isLantai1 ? 1 : 15;
              const floorCount = 14;

              // Pastikan selalu tampil 14 meja rapi per lantai (Lantai 1: Meja 01-14, Lantai 2: Meja 15-28)
              const gridTables = Array.from({ length: floorCount }, (_, idx) => {
                const targetNum = startNum + idx;
                const numStr = String(targetNum).padStart(2, '0');
                const tblName = `Meja ${numStr}`;
                const existing = tables.find(t => {
                  const tNum = parseInt(t.table_number.replace(/\D/g, ''), 10);
                  return tNum === targetNum;
                });
                return existing || {
                  id: `tbl-${numStr}`,
                  table_number: tblName,
                  capacity: 4,
                  status: 'available' as const,
                  floor: activeFloor,
                  orderUrl: `/order?table=${encodeURIComponent(tblName)}`,
                };
              });

              const occupiedCount = gridTables.filter(t => {
                const numOnly = t.table_number.replace(/\D/g, '').padStart(2, '0');
                const hasOrder = activeTodayOrders.some(o => o.table_number.replace(/\D/g, '').padStart(2, '0') === numOnly);
                return hasOrder || t.status === 'occupied';
              }).length;

              const selectedNumOnly = selectedTableNum.replace(/\D/g, '').padStart(2, '0');
              const selectedActiveOrder = activeTodayOrders.find(
                o => o.table_number.replace(/\D/g, '').padStart(2, '0') === selectedNumOnly
              );
              const selectedTableObj = gridTables.find(
                t => t.table_number.replace(/\D/g, '').padStart(2, '0') === selectedNumOnly
              );
              const isSelectedManualOccupied = selectedTableObj?.status === 'occupied' && !selectedActiveOrder;
              const isSelectedOccupied = Boolean(selectedActiveOrder) || isSelectedManualOccupied;

              return (
                <>
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    {/* Switcher Lantai 1 & Lantai 2 */}
                    <div className="flex items-center gap-1.5 p-1 bg-stone-100 rounded-2xl border border-stone-200">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFloor('Lantai 1');
                          setSelectedTableNum('Meja 01');
                        }}
                        className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          activeFloor === 'Lantai 1'
                            ? 'bg-[#1b3728] text-white shadow-xs'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Lantai 1</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFloor('Lantai 2');
                          setSelectedTableNum('Meja 15');
                        }}
                        className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          activeFloor === 'Lantai 2'
                            ? 'bg-[#1b3728] text-white shadow-xs'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Lantai 2</span>
                      </button>
                    </div>

                    <span className="text-xs text-stone-500 font-medium">
                      <strong className="text-stone-800 font-bold">{occupiedCount}</strong> dari {gridTables.length} meja terisi ({activeFloor})
                    </span>
                  </div>

                  {/* Indicator Bar Berdasarkan Lantai */}
                  <div className="w-full max-w-xl mx-auto py-2.5 bg-[#1b3728] text-white rounded-xl text-center text-xs font-bold uppercase tracking-widest shadow-2xs">
                    {isLantai1 ? 'BAR & KASIR (LANTAI 1)' : 'AREA SANTAI & MEZZANINE (LANTAI 2)'}
                  </div>

                  {/* 14 Tables Grid (7 Columns on desktop matching Screenshot 6) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-3.5">
                    {gridTables.map((tbl) => {
                      const tableNumOnly = tbl.table_number.replace(/\D/g, '').padStart(2, '0');
                      const cleanTblName = `Meja ${tableNumOnly}`;
                      const activeOrder = activeTodayOrders.find(
                        o => o.table_number.replace(/\D/g, '').padStart(2, '0') === tableNumOnly
                      );
                      const isOrderOccupied = Boolean(activeOrder);
                      const isManualOccupied = tbl.status === 'occupied' && !isOrderOccupied;
                      const isOccupied = isOrderOccupied || isManualOccupied;
                      const isSelected = selectedTableNum === cleanTblName;

                      return (
                        <div
                          key={tbl.id}
                          onClick={() => setSelectedTableNum(cleanTblName)}
                          className={`rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-all cursor-pointer relative ${
                            isSelected
                              ? 'ring-2 ring-[#1b3728] shadow-md scale-102 z-10'
                              : 'hover:shadow-xs'
                          } ${
                            isOccupied
                              ? 'bg-[#dce7de] border border-[#b2cbb6] text-[#1b3728]'
                              : 'bg-white border border-stone-200 text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <UtensilsCrossed className={`w-5 h-5 mb-2 ${isOccupied ? 'text-[#1b3728]' : 'text-stone-400'}`} />
                          <span className="text-xs font-bold block leading-tight">
                            {cleanTblName}
                          </span>
                          <span className={`text-[10px] mt-1 font-medium block ${
                            isOccupied ? 'text-[#1b3728] font-bold' : 'text-stone-400'
                          }`}>
                            {isOrderOccupied ? 'Terisi' : isManualOccupied ? 'Walk-in' : 'Kosong'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Selected Table Preview Drawer (Figma Screenshot 6) */}
                  <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-stone-900 leading-tight">
                          {selectedTableNum}
                        </h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isSelectedOccupied
                            ? 'bg-[#dce7de] text-[#1b3728] border border-[#b8cebc]'
                            : 'bg-stone-200 text-stone-600'
                        }`}>
                          {selectedActiveOrder ? 'Terisi (Ada Pesanan)' : isSelectedManualOccupied ? 'Terisi (Walk-in)' : 'Kosong'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 font-medium mt-1">
                        {selectedActiveOrder ? (
                          <>
                            Pesanan aktif · {new Date(selectedActiveOrder.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} · #{selectedActiveOrder.order_number} · <strong className="text-stone-800">{selectedActiveOrder.customer_name}</strong>
                          </>
                        ) : isSelectedManualOccupied ? (
                          'Tamu walk-in menempati meja · Belum ada pesanan masuk aplikasi'
                        ) : (
                          'Status Kosong · Meja bersih dan siap digunakan tamu baru'
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {selectedActiveOrder ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveOrderModal(selectedActiveOrder)}
                            className="px-4 py-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <span>Lihat rincian</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleClearTable(selectedTableNum, selectedActiveOrder)}
                            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Kosongkan Meja</span>
                          </button>
                        </>
                      ) : isSelectedManualOccupied ? (
                        <>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleClearTable(selectedTableNum, null)}
                            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Kosongkan Meja</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const tblObj = tables.find(t => t.table_number.replace(/\D/g, '').padStart(2, '0') === selectedNumOnly);
                              if (tblObj) handlePrintSingle(tblObj);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Cetak QR</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleOccupyTable(selectedTableNum)}
                            className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold border border-stone-300 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Tandai Terisi (Walk-in)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const tblObj = tables.find(t => t.table_number.replace(/\D/g, '').padStart(2, '0') === selectedNumOnly);
                              if (tblObj) handlePrintSingle(tblObj);
                            }}
                            className="px-4 py-2 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Cetak QR {selectedTableNum}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}

          </div>

          {/* ACTIVE ORDER DETAIL POPUP MODAL */}
          {activeOrderModal && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
                <div className="p-4 bg-[#1b3728] text-white flex items-center justify-between">
                  <div>
                    <h3 className="font-serif font-bold text-sm tracking-wide">
                      Rincian Pesanan {activeOrderModal.table_number}
                    </h3>
                    <p className="text-[11px] text-emerald-300">
                      #{activeOrderModal.order_number} • {activeOrderModal.customer_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveOrderModal(null)}
                    className="p-1 rounded-xl text-stone-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs text-stone-800">
                  <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200 flex justify-between items-center">
                    <div>
                      <span className="text-[10px] text-stone-400 font-bold uppercase block">Status Pesanan</span>
                      <strong className="text-xs font-bold text-stone-900 capitalize">{activeOrderModal.status.replace('_', ' ')}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-400 font-bold uppercase block">Pembayaran</span>
                      <strong className="text-xs font-bold text-stone-900 uppercase">{activeOrderModal.payment_method} · Rp {activeOrderModal.total_amount.toLocaleString('id-ID')}</strong>
                    </div>
                  </div>

                  {activeOrderModal.notes && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900">
                      <span className="font-bold text-[10px] uppercase block text-amber-800">Catatan Khusus:</span>
                      <p className="italic text-[11px] mt-0.5">"{activeOrderModal.notes}"</p>
                    </div>
                  )}

                  {/* Items list */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest block">
                      Daftar Menu ({activeOrderModal.items?.length || 0} item)
                    </span>
                    <div className="divide-y divide-stone-150 border border-stone-200 rounded-2xl overflow-hidden bg-white">
                      {activeOrderModal.items?.map((item) => (
                        <div key={item.id} className="p-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-stone-100 text-stone-700 font-bold text-xs flex items-center justify-center">
                              {item.quantity}
                            </span>
                            <span className="font-bold text-stone-900 text-xs">{item.item_name}</span>
                          </div>
                          <span className="font-mono font-bold text-stone-800 text-xs">
                            Rp {item.subtotal.toLocaleString('id-ID')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-stone-100 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleClearTable(activeOrderModal.table_number, activeOrderModal)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Selesaikan Pesanan & Kosongkan Meja</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderModal(null)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer text-center"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* PRINT-ONLY QR MEJA GRID (Hidden on screen so Figma Denah stays clean) */}
          {!loading && filteredTables.length > 0 && (
            <div className="hidden print:block">
              <div className="grid grid-cols-2 gap-6">
                {displayedTables.map(tbl => (
                  <div
                    key={tbl.id}
                    className="bg-white rounded-2xl border-2 border-black p-4 text-center flex flex-col items-center justify-between break-inside-avoid"
                  >
                    <div className="w-full border-b-2 border-dashed border-black pb-2 mb-2">
                      <span className="font-black text-[11px] tracking-widest uppercase text-black">
                        ARUNA COFFEE & KITCHEN
                      </span>
                      <h3 className="font-black text-xl text-black uppercase leading-tight mt-0.5">
                        {tbl.table_number}
                      </h3>
                      <p className="text-[10px] text-stone-600 font-medium">Scan untuk Pesan Menu Langsung</p>
                    </div>

                    <div className="p-2.5 bg-white rounded-xl border border-stone-300 my-1">
                      {tbl.qrDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tbl.qrDataUrl}
                          alt={`QR Code ${tbl.table_number}`}
                          className="w-36 h-36 mx-auto object-contain"
                        />
                      ) : (
                        <div className="w-36 h-36 flex items-center justify-center text-stone-400">
                          <QrCode className="w-12 h-12" />
                        </div>
                      )}
                    </div>

                    <div className="w-full pt-2 border-t border-stone-200 mt-2">
                      <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold text-stone-700">
                        <Users className="w-3 h-3 text-stone-500" />
                        <span>Kapasitas: {tbl.capacity} Kursi</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: TAMBAH MEJA BARU */}
      {isAddOpen && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#c87a58]/10 text-[#c87a58] flex items-center justify-center">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 uppercase">Tambah Meja Baru</h3>
                  <p className="text-[11px] text-stone-500">QR Code akan dibuatkan otomatis untuk meja ini</p>
                </div>
              </div>
              <button 
                onClick={() => setIsAddOpen(false)}
                className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTable} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Nomor / Label Meja <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Meja 08, Meja Bar 01, VIP 1"
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-bold text-stone-900 focus:outline-none focus:border-[#c87a58] focus:ring-1 focus:ring-[#c87a58]"
                />
                <p className="text-[10px] text-stone-400 mt-1">Nama ini akan tercetak di stiker dan terkunci saat tamu scan QR.</p>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Kapasitas Kursi
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-bold text-stone-900 focus:outline-none focus:border-[#c87a58] focus:ring-1 focus:ring-[#c87a58]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2.5 rounded-xl font-bold text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-[#c87a58] hover:bg-[#b86948] text-white font-black uppercase tracking-wider cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? 'Membuat QR...' : 'Buat Meja & QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KONFIRMASI HAPUS MEJA */}
      {deletingTable && (
        <div className="print:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-stone-200 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-black text-stone-900 uppercase">Hapus Meja Ini?</h3>
              <p className="text-xs text-stone-500 mt-1">
                Apakah Anda yakin ingin menghapus <strong className="text-stone-900 font-bold">{deletingTable.table_number}</strong>? QR code fisik yang sudah tercetak tidak akan aktif lagi.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingTable(null)}
                className="px-4 py-2.5 rounded-xl font-bold text-stone-600 hover:bg-stone-100 cursor-pointer text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteTable}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black uppercase tracking-wider text-xs cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {isSubmitting ? 'Menghapus...' : 'Ya, Hapus Meja'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
