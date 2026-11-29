'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { CafeStore } from '@/lib/store';
import { AdminAuth } from '@/lib/auth';
import { Order, OrderStatus } from '@/lib/types';
import { RealtimeOrders } from '@/lib/realtime';
import { getWitaDateStr, getWitaShift, isWitaToday, formatWitaTime } from '@/lib/time';
import { AdminSidebar } from '@/components/AdminSidebar';
import { AdminTopNav } from '@/components/AdminTopNav';
import { ReceiptPrint } from '@/components/ReceiptPrint';
import { 
  Bell,
  ReceiptText,
  Search,
  Calendar,
  CalendarDays,
  Filter,
  Download,
  Printer,
  Eye,
  CheckCircle2,
  Clock,
  X,
  CreditCard,
  Building2,
  UtensilsCrossed,
  ArrowUpRight,
  ChevronDown,
  RotateCcw,
  AlertCircle,
  FileSpreadsheet,
  Check,
  TrendingUp,
  DollarSign,
  Wallet,
  FileText
} from 'lucide-react';

type DatePreset = 'all' | 'today' | 'yesterday' | 'last7' | 'last30' | 'this_month' | 'custom';

export default function HistoriPembayaranPage() {
  const [orders, setOrders] = useState<Order[]>(() => CafeStore.getInitialOrders());
  const [loading, setLoading] = useState<boolean>(false);
  
  // Filter states
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<'all' | 'qris' | 'cashier'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'order' | 'reservation'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 10;

  // Modals
  const [selectedProofUrl, setSelectedProofUrl] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState<boolean>(false);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState<boolean>(false);
  const [actualCashInput, setActualCashInput] = useState<string>('');
  const [shiftClosingNotes, setShiftClosingNotes] = useState<string>('');
  const [autoSwitchToNight, setAutoSwitchToNight] = useState<boolean>(true);
  const [shiftClosures, setShiftClosures] = useState<Record<string, {
    shift: string;
    closedAt: string;
    closedBy: string;
    totalOrders: number;
    totalCash: number;
    totalQris: number;
    totalTax: number;
    totalRevenue: number;
    actualCash: number;
    variance: number;
    notes: string;
  }>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);
  const [isDetailLogOpen, setIsDetailLogOpen] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const getClosureStorageKey = () => `aruna_shift_closures_${getWitaDateStr()}`;

  const loadShiftClosures = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(getClosureStorageKey());
      setShiftClosures(raw ? JSON.parse(raw) : {});
    } catch {
      setShiftClosures({});
    }
  };

  const fetchOrders = async () => {
    try {
      const list = await CafeStore.getOrders(true);
      setOrders(list);
    } catch (err) {
      console.error('Gagal mengambil data pesanan:', err);
    } finally {
      setLoading(false);
    }
  };

  // Shift Filter State
  const [selectedShift, setSelectedShift] = useState<'Shift Pagi' | 'Shift Malam' | 'Semua Shift'>('Shift Pagi');
  const [currentSession, setCurrentSession] = useState<any>(null);

  useEffect(() => {
    fetchOrders();
    loadShiftClosures();
    const session = AdminAuth.getSession();
    setCurrentSession(session);
    if (session?.shift === 'Shift Malam') {
      setSelectedShift('Shift Malam');
    }

    const unsubscribeRealtime = RealtimeOrders.subscribe((event) => {
      if (event.type === 'NEW_ORDER' || event.type === 'UPDATE_ORDER' || event.type === 'DELETE_ORDER') {
        fetchOrders();
      }
    });

    const handleStoreUpdate = () => {
      fetchOrders();
      loadShiftClosures();
    };
    const handleAuthChange = () => {
      const s = AdminAuth.getSession();
      setCurrentSession(s);
      if (s?.shift === 'Shift Malam') setSelectedShift('Shift Malam');
      else if (s?.shift === 'Shift Pagi') setSelectedShift('Shift Pagi');
    };

    window.addEventListener('arjuna_store_updated', handleStoreUpdate);
    window.addEventListener('arjuna_admin_auth_changed', handleAuthChange);
    const pollInterval = setInterval(fetchOrders, 4000);

    return () => {
      clearInterval(pollInterval);
      unsubscribeRealtime();
      window.removeEventListener('arjuna_store_updated', handleStoreUpdate);
      window.removeEventListener('arjuna_admin_auth_changed', handleAuthChange);
    };
  }, []);

  // Helper date calculation
  const getFilterDateRange = () => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    if (datePreset === 'all') return null;

    if (datePreset === 'today') {
      return { start: todayStr, end: todayStr };
    }

    if (datePreset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().split('T')[0];
      return { start: yStr, end: yStr };
    }

    if (datePreset === 'last7') {
      const past = new Date(now);
      past.setDate(past.getDate() - 7);
      return { start: past.toISOString().split('T')[0], end: todayStr };
    }

    if (datePreset === 'last30') {
      const past = new Date(now);
      past.setDate(past.getDate() - 30);
      return { start: past.toISOString().split('T')[0], end: todayStr };
    }

    if (datePreset === 'this_month') {
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const start = `${y}-${m}-01`;
      return { start, end: todayStr };
    }

    if (datePreset === 'custom' && customStartDate && customEndDate) {
      return { start: customStartDate, end: customEndDate };
    }

    return null;
  };

  // Filter orders
  const dateRange = getFilterDateRange();

  const filteredOrders = orders.filter(order => {
    // 1. Date Range
    if (dateRange) {
      const orderDate = (order.created_at || '').split('T')[0];
      if (orderDate < dateRange.start || orderDate > dateRange.end) {
        return false;
      }
    }

    // 2. Method
    if (methodFilter !== 'all' && order.payment_method !== methodFilter) {
      return false;
    }

    // 3. Type
    if (typeFilter === 'order' && order.order_type === 'reservation') return false;
    if (typeFilter === 'reservation' && order.order_type !== 'reservation') return false;

    // 4. Status
    if (statusFilter !== 'all') {
      if (statusFilter === 'paid_completed') {
        if (order.status !== 'completed' && order.status !== 'confirmed') return false;
      } else if (order.status !== statusFilter) {
        return false;
      }
    }

    // 5. Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const match =
        order.order_number.toLowerCase().includes(q) ||
        order.table_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        (order.customer_phone && order.customer_phone.toLowerCase().includes(q)) ||
        (order.items && order.items.some(i => i.item_name.toLowerCase().includes(q)));
      if (!match) return false;
    }

    return true;
  });

  // Calculate Financial Metrics from filtered orders
  const paidOrders = filteredOrders.filter(o => o.status === 'completed' || o.status === 'confirmed');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
  const qrisRevenue = paidOrders
    .filter(o => o.payment_method === 'qris')
    .reduce((sum, o) => sum + (o.total_amount || 0), 0);
  const cashRevenue = paidOrders
    .filter(o => o.payment_method === 'cashier')
    .reduce((sum, o) => sum + (o.total_amount || 0), 0);
  const successfulCount = paidOrders.length;

  // Pagination calculations
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Actions
  const handlePrint = (order: Order) => {
    setPrintingOrder(order);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      alert('Tidak ada data untuk diexport.');
      return;
    }

    const headers = ['No Transaksi', 'Tanggal', 'Tipe', 'Meja', 'Pelanggan', 'No WhatsApp', 'Metode Bayar', 'Status', 'Total (Rp)', 'Catatan'];
    const rows = filteredOrders.map(o => [
      `"${o.order_number}"`,
      `"${new Date(o.created_at).toLocaleString('id-ID')}"`,
      `"${o.order_type === 'reservation' ? 'Reservasi' : 'Dine In'}"`,
      `"${o.table_number}"`,
      `"${o.customer_name}"`,
      `"${o.customer_phone || '-'}"`,
      `"${o.payment_method === 'qris' ? 'QRIS BRI' : 'Kasir / Tunai'}"`,
      `"${o.status}"`,
      o.total_amount,
      `"${(o.notes || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Aruna_Histori_Pembayaran_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ========================================================
  // 100% REAL-TIME REKAP & TUTUP SHIFT (NO FAKE BASELINE DATA)
  // ========================================================
  const session = currentSession || (typeof window !== 'undefined' ? AdminAuth.getSession() : null);
  const activeShiftName = selectedShift;
  const shiftHours = activeShiftName === 'Shift Malam' 
    ? '17.00 - Tutup' 
    : activeShiftName === 'Semua Shift' 
    ? '08.00 - Tutup (Hari Ini)' 
    : '08.00 - 17.00';
  const sessionName = session?.name || (selectedShift === 'Shift Malam' ? 'Aruna B. · Kasir Malam' : 'Aruna S. · Kasir Pagi');

  // Filter strictly real non-cancelled orders FOR TODAY (WITA) matching the selected shift
  const shiftOrders = orders.filter(o => {
    if (o.status === 'cancelled') return false;
    if (!isWitaToday(o.created_at)) return false;
    if (selectedShift === 'Semua Shift') return true;
    const orderShift = o.shift || getWitaShift(o.created_at);
    return orderShift === selectedShift;
  });

  const productSalesMap = new Map<string, number>();
  let displayCash = 0;
  let displayQris = 0;
  let displayTax = 0;

  shiftOrders.forEach(order => {
    const isValidPayment = order.status === 'confirmed' || order.status === 'processing' || order.status === 'completed';
    if (isValidPayment) {
      if (order.payment_method === 'cashier') {
        displayCash += order.total_amount;
      } else {
        displayQris += order.total_amount;
      }
      const taxPart = order.subtotal > 0 ? Math.max(0, order.total_amount - order.subtotal) : Math.round(order.total_amount / 11);
      displayTax += taxPart;

      (order.items || []).forEach(item => {
        const cur = productSalesMap.get(item.item_name) || 0;
        productSalesMap.set(item.item_name, cur + item.quantity);
      });
    }
  });

  const displayOrdersCount = shiftOrders.length;
  const displayTotal = displayCash + displayQris;

  const currentShiftClosure = selectedShift !== 'Semua Shift' ? shiftClosures[selectedShift] : undefined;
  const isCurrentShiftClosed = Boolean(currentShiftClosure);
  const pendingOrdersCount = orders.filter(o => o.status === 'pending_payment').length;

  const handleConfirmCloseShift = () => {
    if (selectedShift === 'Semua Shift') return;
    const actualCash = actualCashInput.trim() === '' ? displayCash : Number(actualCashInput) || 0;
    const record = {
      shift: selectedShift,
      closedAt: new Date().toISOString(),
      closedBy: sessionName,
      totalOrders: displayOrdersCount,
      totalCash: displayCash,
      totalQris: displayQris,
      totalTax: displayTax,
      totalRevenue: displayTotal,
      actualCash,
      variance: actualCash - displayCash,
      notes: shiftClosingNotes.trim(),
    };
    const updatedClosures = { ...shiftClosures, [selectedShift]: record };
    setShiftClosures(updatedClosures);
    if (typeof window !== 'undefined') {
      localStorage.setItem(getClosureStorageKey(), JSON.stringify(updatedClosures));
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', { detail: { type: 'shift_closed', shift: selectedShift } }));
    }

    setIsCloseShiftModalOpen(false);
    setActualCashInput('');
    setShiftClosingNotes('');

    if (selectedShift === 'Shift Pagi' && autoSwitchToNight) {
      AdminAuth.updateShift('Shift Malam');
      setSelectedShift('Shift Malam');
      showToast('Shift Pagi berhasil ditutup & kasir beralih ke Shift Malam.');
    } else {
      showToast(`${selectedShift} berhasil ditutup pada ${formatWitaTime(record.closedAt)} WITA.`);
    }
  };

  const handleReopenShift = (shiftToOpen: 'Shift Pagi' | 'Shift Malam') => {
    const updatedClosures = { ...shiftClosures };
    delete updatedClosures[shiftToOpen];
    setShiftClosures(updatedClosures);
    if (typeof window !== 'undefined') {
      localStorage.setItem(getClosureStorageKey(), JSON.stringify(updatedClosures));
      window.dispatchEvent(new CustomEvent('arjuna_store_updated', { detail: { type: 'shift_reopened', shift: shiftToOpen } }));
    }
    showToast(`${shiftToOpen} dibuka kembali.`);
  };

  const productSalesList = Array.from(productSalesMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const totalItemsSold = productSalesList.reduce((acc, p) => acc + p.count, 0);
  const totalProductsCount = productSalesList.length;

  const handleExportProductsExcel = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Nama Produk,Jumlah Terjual\n"
      + productSalesList.map(p => `"${p.name}",${p.count}`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Produk_Terjual_${activeShiftName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  return (
    <div className="min-h-screen bg-[#f7f5f0] text-stone-900 flex flex-col lg:flex-row items-start font-sans">
      
      {/* 1. SIDEBAR KASIR (MINIMIZE & RESPONSIF) */}
      <AdminSidebar currentPath="/kasir/histori" />

      {/* 2. MAIN CONTENT AREA */}
      <div className={`flex-1 flex flex-col min-w-0 w-full ${printingOrder ? 'print:hidden' : ''}`}>
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Header (Figma / Canva Screenshot 7) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-stone-400">
                  {activeShiftName.toUpperCase()} · {shiftHours}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#edf3ee] text-[#1b3728] text-[9px] font-black uppercase tracking-wider">
                  Hari Ini · {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
                Rekap & Tutup Shift
              </h1>
            </div>

            {toastMessage && (
              <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold bg-stone-900 text-white border-stone-700 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Link
                href="/kasir"
                className="w-8 h-8 rounded-full bg-stone-100/80 hover:bg-stone-200 flex items-center justify-center text-stone-600 relative cursor-pointer transition-colors"
                title="Lihat antrean pesanan"
              >
                <Bell className="w-4 h-4" />
                {pendingOrdersCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                    {pendingOrdersCount}
                  </span>
                )}
              </Link>

              <div className="flex items-center gap-2.5 pl-2">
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

          {/* SHIFT SEPARATOR TABS + TOMBOL CATATAN LENGKAP */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 p-1.5 bg-stone-200/60 rounded-2xl w-fit">
              {(['Shift Pagi', 'Shift Malam', 'Semua Shift'] as const).map((s) => {
                const isSelected = selectedShift === s;
                const isClosed = s !== 'Semua Shift' && Boolean(shiftClosures[s]);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedShift(s)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? 'bg-[#1b3728] text-white shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                    }`}
                  >
                    <span>{s}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-500'}`}>
                      {isClosed ? 'Ditutup' : s === 'Shift Pagi' ? '08.00–17.00' : s === 'Shift Malam' ? '17.00–Tutup' : 'Hari Ini'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsDetailLogOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-stone-50 text-stone-800 border border-stone-200/90 text-xs font-bold flex items-center gap-2 shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <ReceiptText className="w-4 h-4 text-[#1b3728]" />
              <span>Lihat Catatan Lengkap</span>
              <span className="px-2 py-0.5 rounded-full bg-[#edf3ee] text-[#1b3728] text-[10px] font-black">
                {shiftOrders.length}
              </span>
            </button>
          </div>

          {/* 3 STAT CARDS (EXACT FIGMA SCREENSHOT 7) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Total transaksi shift */}
            <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-stone-500 block">
                  Total transaksi {selectedShift === 'Semua Shift' ? 'hari ini' : 'shift'}
                </span>
                <span className="text-3xl font-serif font-bold text-stone-900 mt-1 block">
                  {displayOrdersCount}
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-0.5">
                  {selectedShift === 'Shift Malam' ? '17.00 – sekarang' : '08.00 – sekarang'}
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#edf3ee] text-[#1b3728] flex items-center justify-center shrink-0">
                <FileText className="w-6 h-6" />
              </div>
            </div>

            {/* 2. Total penjualan */}
            <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-stone-500 block">
                  Total penjualan
                </span>
                <span className="text-3xl font-serif font-bold text-stone-900 mt-1 block">
                  {displayTotal >= 1000000
                    ? `Rp ${(displayTotal / 1000000).toFixed(2).replace('.', ',')} jt`
                    : `Rp ${displayTotal.toLocaleString('id-ID')}`}
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-0.5">
                  Tunai + QRIS
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#e9f2fa] text-[#2d6fa8] flex items-center justify-center shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
            </div>

            {/* 3. Menu terjual */}
            <div className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-stone-500 block">
                  Menu terjual
                </span>
                <span className="text-3xl font-serif font-bold text-stone-900 mt-1 block">
                  {totalItemsSold} item
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-0.5">
                  {totalProductsCount} jenis produk
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#faede6] text-[#b85c38] flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* TWO MAIN CARDS: RINGKASAN TRANSAKSI & PRODUK TERJUAL A-Z */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Card: Ringkasan Transaksi */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                      Ringkasan transaksi
                    </h2>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {activeShiftName} · {activeShiftName === 'Shift Malam' ? 'Buka 17.00' : activeShiftName === 'Semua Shift' ? 'Akumulasi Hari Ini' : 'Buka 08.00'}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    isCurrentShiftClosed
                      ? 'bg-stone-200 text-stone-700'
                      : 'bg-[#edf3ee] text-[#1b3728]'
                  }`}>
                    {selectedShift === 'Semua Shift'
                      ? 'SEMUA SHIFT'
                      : isCurrentShiftClosed
                      ? 'SHIFT DITUTUP'
                      : 'SHIFT AKTIF'}
                  </span>
                </div>

                <div className="space-y-3 pt-2 text-xs">
                  <div className="flex justify-between items-center text-stone-600">
                    <span>Tunai</span>
                    <span className="font-mono font-bold text-stone-900 text-sm">
                      Rp {displayCash.toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-stone-600">
                    <span>QRIS</span>
                    <span className="font-mono font-bold text-stone-900 text-sm">
                      Rp {displayQris.toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-stone-600">
                    <span>Pajak terkumpul</span>
                    <span className="font-mono font-bold text-stone-900 text-sm">
                      Rp {displayTax.toLocaleString('id-ID')}
                    </span>
                  </div>

                  <div className="border-t border-stone-200 pt-3 flex justify-between items-center">
                    <span className="font-bold text-stone-900 text-sm">Total keseluruhan</span>
                    <span className="font-mono font-black text-xl text-stone-900">
                      Rp {displayTotal.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Produk terjual A - Z */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                  <div>
                    <h2 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                      Produk terjual A - Z
                    </h2>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {totalItemsSold} item dari {totalProductsCount} produk
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportProductsExcel}
                    className="px-3.5 py-1.5 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel</span>
                  </button>
                </div>

                {/* List items */}
                <div className="divide-y divide-stone-100 max-h-56 overflow-y-auto no-scrollbar pt-1">
                  {productSalesList.length > 0 ? (
                    productSalesList.map((prod, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-stone-800">{prod.name}</span>
                        <span className="font-mono font-bold text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-lg">
                          {prod.count} item
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="py-10 text-center text-xs text-stone-400">
                      Belum ada produk terjual pada {activeShiftName}.
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* BOTTOM BANNER: SIAP MENUTUP SHIFT? (EXACT FIGMA SCREENSHOT 7) */}
          {selectedShift === 'Semua Shift' ? (
            <div className="bg-stone-900 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-stone-800">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-amber-300 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white tracking-tight leading-tight">
                    Mode Akumulasi Semua Shift
                  </h3>
                  <p className="text-xs text-stone-300/80 font-normal mt-0.5">
                    Pilih tab Shift Pagi atau Shift Malam di atas untuk menutup shift spesifik.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShift(currentSession?.shift === 'Shift Malam' ? 'Shift Malam' : 'Shift Pagi')}
                className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition-colors shrink-0"
              >
                Pilih Shift Aktif →
              </button>
            </div>
          ) : isCurrentShiftClosed && currentShiftClosure ? (
            <div className="bg-stone-900 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-stone-800">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white tracking-tight leading-tight">
                    {selectedShift} Sudah Ditutup ({formatWitaTime(currentShiftClosure.closedAt)} WITA)
                  </h3>
                  <p className="text-xs text-stone-300/80 font-normal mt-0.5">
                    Kas Fisik: <strong className="text-white">Rp {currentShiftClosure.actualCash.toLocaleString('id-ID')}</strong>
                    {currentShiftClosure.variance !== 0 && (
                      <span> · Selisih: {currentShiftClosure.variance > 0 ? '+' : ''}Rp {currentShiftClosure.variance.toLocaleString('id-ID')}</span>
                    )}
                    {currentShiftClosure.notes && <span> · Catatan: "{currentShiftClosure.notes}"</span>}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => handleReopenShift(selectedShift)}
                  className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  Buka Kembali
                </button>
                {selectedShift === 'Shift Pagi' && (
                  <button
                    type="button"
                    onClick={() => {
                      AdminAuth.updateShift('Shift Malam');
                      setSelectedShift('Shift Malam');
                      showToast('Beralih ke Shift Malam.');
                    }}
                    className="px-5 py-2.5 rounded-2xl bg-[#dfb489] hover:bg-[#d0a579] text-stone-900 font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer active:scale-95"
                  >
                    <span>Masuk Shift Malam</span>
                    <span className="font-bold">→</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-[#162a1f] text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-950">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-amber-300 shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white tracking-tight leading-tight">
                    Siap menutup {selectedShift}?
                  </h3>
                  <p className="text-xs text-stone-300/80 font-normal mt-0.5">
                    Pastikan transaksi, stok, dan kas fisik sudah sesuai sebelum tutup shift.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActualCashInput(String(displayCash));
                  setIsCloseShiftModalOpen(true);
                }}
                className="px-5 py-3 rounded-2xl bg-[#dfb489] hover:bg-[#d0a579] text-stone-900 font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer active:scale-95 shrink-0"
              >
                <span>Tinjau & tutup shift</span>
                <span className="font-bold">→</span>
              </button>
            </div>
          )}

          {/* MODAL TINJAU & TUTUP SHIFT */}
          {isCloseShiftModalOpen && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-200">
                <div className="p-5 bg-[#162a1f] text-white flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
                        HARI INI (WITA)
                      </span>
                      <span className="text-[11px] text-stone-300 font-medium">
                        {new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' }).format(new Date())}
                      </span>
                    </div>
                    <h3 className="font-serif font-bold text-base">Tinjau & Rekap Penutupan Shift</h3>
                    <p className="text-xs text-stone-300">{activeShiftName} • {sessionName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCloseShiftModalOpen(false)}
                    className="p-1 rounded-xl text-stone-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4 text-xs text-stone-800">
                  <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between items-center pb-2 border-b border-stone-200/80">
                      <span className="text-stone-500">Periode Rekap:</span>
                      <span className="font-bold text-[#1b3728] bg-[#edf3ee] px-2.5 py-0.5 rounded-full text-[11px]">
                        Hari Ini · {displayOrdersCount} Transaksi
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Total Penjualan Tunai:</span>
                      <strong className="font-mono text-stone-900">Rp {displayCash.toLocaleString('id-ID')}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Total Penjualan QRIS:</span>
                      <strong className="font-mono text-stone-900">Rp {displayQris.toLocaleString('id-ID')}</strong>
                    </div>
                    <div className="flex justify-between border-t border-stone-200 pt-2 font-bold text-sm">
                      <span>Total Keseluruhan:</span>
                      <span className="font-mono text-[#1b3728]">Rp {displayTotal.toLocaleString('id-ID')}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-stone-800">
                      Uang Fisik Kas di Laci (Rp) *
                    </label>
                    <input
                      type="number"
                      value={actualCashInput}
                      onChange={(e) => setActualCashInput(e.target.value)}
                      placeholder="Masukkan hitungan kas fisik di laci kasir"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white focus:outline-none focus:border-[#1b3728]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-stone-800">
                      Catatan Serah Terima Shift
                    </label>
                    <textarea
                      rows={2}
                      value={shiftClosingNotes}
                      onChange={(e) => setShiftClosingNotes(e.target.value)}
                      placeholder="Catatan untuk kasir shift berikutnya..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs text-stone-900 bg-white focus:outline-none focus:border-[#1b3728]"
                    />
                  </div>

                  {selectedShift === 'Shift Pagi' && (
                    <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#edf3ee] border border-[#b8cebc] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSwitchToNight}
                        onChange={(e) => setAutoSwitchToNight(e.target.checked)}
                        className="rounded border-stone-300 text-[#1b3728] focus:ring-[#1b3728]"
                      />
                      <span className="text-xs font-bold text-[#1b3728]">
                        Langsung buka & beralih ke Shift Malam setelah ditutup
                      </span>
                    </label>
                  )}
                </div>

                <div className="p-4 bg-stone-100 border-t border-stone-200 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCloseShiftModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-stone-300 hover:bg-white text-stone-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCloseShift}
                    className="px-5 py-2 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white font-bold text-xs cursor-pointer"
                  >
                    Konfirmasi Tutup Shift
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL CATATAN LENGKAP REKAPAN TRANSAKSI */}
          {isDetailLogOpen && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
              <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-200">
                {/* Modal Header */}
                <div className="p-5 bg-[#162a1f] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-amber-300/90 block">
                      CATATAN TRANSAKSI LENGKAP · {activeShiftName.toUpperCase()}
                    </span>
                    <h3 className="font-serif font-bold text-lg sm:text-xl text-white">
                      Riwayat Pembeli, Meja, Waktu & Nominal
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDetailLogOpen(false)}
                      className="p-2 rounded-xl text-stone-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Search & Filter Bar */}
                <div className="p-4 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nama pembeli, meja, ID transaksi, atau menu..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-xs text-stone-800 placeholder:text-stone-400 outline-none focus:border-[#1b3728] bg-white"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 bg-stone-200/70 p-1 rounded-xl">
                    {(['all', 'cashier', 'qris'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMethodFilter(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          methodFilter === m
                            ? 'bg-white text-stone-900 shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {m === 'all' ? 'Semua Metode' : m === 'cashier' ? 'Tunai' : 'QRIS'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Table List */}
                <div className="flex-1 overflow-auto p-4">
                  {(() => {
                    const logOrders = orders
                      .filter(o => {
                        if (!isWitaToday(o.created_at)) return false;
                        if (selectedShift !== 'Semua Shift') {
                          const s = o.shift || getWitaShift(o.created_at);
                          if (s !== selectedShift) return false;
                        }
                        if (methodFilter !== 'all' && o.payment_method !== methodFilter) return false;
                        if (searchQuery.trim()) {
                          const q = searchQuery.toLowerCase().trim();
                          const hit =
                            o.order_number.toLowerCase().includes(q) ||
                            o.customer_name.toLowerCase().includes(q) ||
                            o.table_number.toLowerCase().includes(q) ||
                            (o.customer_phone && o.customer_phone.toLowerCase().includes(q)) ||
                            (o.items && o.items.some(i => i.item_name.toLowerCase().includes(q)));
                          if (!hit) return false;
                        }
                        return true;
                      })
                      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

                    if (logOrders.length === 0) {
                      return (
                        <div className="py-16 text-center text-stone-400 text-xs">
                          Belum ada catatan transaksi yang cocok untuk filter ini.
                        </div>
                      );
                    }

                    return (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            <th className="py-2.5 px-3">ID & Shift</th>
                            <th className="py-2.5 px-3">Tanggal & Waktu</th>
                            <th className="py-2.5 px-3">Meja</th>
                            <th className="py-2.5 px-3">Pembeli</th>
                            <th className="py-2.5 px-3">Menu</th>
                            <th className="py-2.5 px-3">Pembayaran & Harga</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {logOrders.map((o) => {
                            const dt = new Date(o.created_at);
                            const dateStr = dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
                            const timeStr = dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
                            const orderShift = o.shift || (dt.getHours() >= 8 && dt.getHours() < 17 ? 'Shift Pagi' : 'Shift Malam');
                            return (
                              <tr key={o.id} className="hover:bg-stone-50/80 transition-colors">
                                <td className="py-3 px-3 align-top">
                                  <span className="font-mono font-bold text-stone-900 block">#{o.order_number}</span>
                                  <span className="text-[10px] text-stone-500">
                                    {o.order_type === 'reservation' ? 'Reservasi' : 'Dine In'} · {orderShift}
                                  </span>
                                </td>
                                <td className="py-3 px-3 align-top whitespace-nowrap">
                                  <span className="font-bold text-stone-800 block">{dateStr}</span>
                                  <span className="text-[11px] font-mono text-stone-500">{timeStr} WIB</span>
                                </td>
                                <td className="py-3 px-3 align-top whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-800 font-bold text-[11px]">
                                    {o.table_number}
                                  </span>
                                </td>
                                <td className="py-3 px-3 align-top">
                                  <span className="font-bold text-stone-900 block">{o.customer_name}</span>
                                  <span className="text-[10px] font-mono text-stone-500">{o.customer_phone || '-'}</span>
                                </td>
                                <td className="py-3 px-3 align-top max-w-[200px]">
                                  <div className="text-[11px] text-stone-700 line-clamp-2">
                                    {(o.items || []).map(i => `${i.quantity}x ${i.item_name}`).join(', ') || '-'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 align-top whitespace-nowrap">
                                  <span className="font-mono font-black text-stone-900 block">
                                    Rp {o.total_amount.toLocaleString('id-ID')}
                                  </span>
                                  <span className="text-[10px] font-bold text-stone-500">
                                    {o.payment_method === 'qris' ? 'QRIS' : 'Tunai / Kasir'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 align-top whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    o.status === 'completed'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : o.status === 'confirmed' || o.status === 'processing'
                                      ? 'bg-sky-50 text-sky-700'
                                      : o.status === 'cancelled'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}>
                                    {o.status === 'completed' ? 'Selesai' : o.status === 'processing' ? 'Diproses' : o.status === 'confirmed' ? 'Terkonfirmasi' : o.status === 'cancelled' ? 'Dibatalkan' : 'Cek QRIS'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setDetailOrder(o)}
                                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors cursor-pointer"
                                      title="Lihat Rincian Struk"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePrint(o)}
                                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors cursor-pointer"
                                      title="Cetak Struk"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {o.payment_proof_url && (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedProofUrl(o.payment_proof_url || null)}
                                        className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors cursor-pointer"
                                        title="Lihat Bukti QRIS"
                                      >
                                        <CreditCard className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    );
                  })()}
                </div>

                {/* Modal Footer */}
                <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-xs shrink-0">
                  <span className="text-stone-500">
                    Menampilkan catatan transaksi untuk <strong className="text-stone-800">{activeShiftName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsDetailLogOpen(false)}
                    className="px-5 py-2 rounded-xl bg-[#1b3728] hover:bg-[#152c20] text-white font-bold cursor-pointer"
                  >
                    Tutup Catatan
                  </button>
                </div>
              </div>
            </div>
          )}


        </main>
      </div>

      {/* ======================================================== */}
      {/* MODAL ZOOM BUKTI BAYAR QRIS                              */}
      {/* ======================================================== */}
      {selectedProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-3.5 bg-stone-900 text-white flex items-center justify-between">
              <span className="font-bold text-xs">Bukti Transfer QRIS / Bank</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedProofUrl(null);
                  setImageLoadError(false);
                }}
                className="p-1 rounded text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-stone-100 flex flex-col items-center justify-center min-h-[220px] max-h-[75vh] overflow-y-auto">
              {selectedProofUrl.includes('application/pdf') || selectedProofUrl.toLowerCase().includes('.pdf') ? (
                <div className="w-full space-y-3 text-center">
                  <div className="p-3 bg-white rounded-xl border border-stone-200 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
                        <FileText className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-stone-900">Dokumen Bukti Transfer (PDF)</span>
                    </div>
                    <a
                      href={selectedProofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#c87a58] hover:bg-[#b86948] text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs"
                    >
                      <span>Buka / Unduh PDF</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <iframe
                    src={selectedProofUrl}
                    className="w-full h-80 rounded-xl border border-stone-300 bg-white shadow-2xs"
                    title="Pratinjau PDF Bukti Transfer"
                  />
                </div>
              ) : imageLoadError ? (
                <div className="text-center p-6 space-y-2">
                  <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="text-xs font-bold text-stone-800">Bukti transfer tidak dapat dimuat</p>
                  <p className="text-[11px] text-stone-500">File bukti pembayaran mungkin tidak dapat diakses.</p>
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={selectedProofUrl}
                  alt="Bukti Transfer QRIS"
                  className="max-w-full rounded shadow-xs object-contain"
                  onError={() => setImageLoadError(true)}
                />
              )}
            </div>
            <div className="p-3 bg-white border-t border-stone-200 flex justify-between items-center">
              <a
                href={selectedProofUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#c87a58] font-bold hover:underline flex items-center gap-1"
              >
                <span>Buka Ukuran Asli</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setSelectedProofUrl(null);
                  setImageLoadError(false);
                }}
                className="bg-stone-900 text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL DETAIL PESANAN LENGKAP                             */}
      {/* ======================================================== */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 bg-stone-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm">#{detailOrder.order_number}</span>
                <span className="bg-[#c87a58] text-white text-[10px] font-bold px-2 py-0.5 rounded">
                  {detailOrder.table_number}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs text-stone-800">
              <div className="grid grid-cols-2 gap-3 p-3 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <span className="text-[10px] text-stone-400 uppercase font-bold block">Pemesan</span>
                  <strong className="text-stone-900">{detailOrder.customer_name}</strong>
                  <p className="text-stone-500 font-mono text-[11px]">{detailOrder.customer_phone || '-'}</p>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400 uppercase font-bold block">Waktu Transaksi</span>
                  <strong className="text-stone-900">
                    {new Date(detailOrder.created_at).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })}
                  </strong>
                  <p className="text-stone-500 text-[11px]">Metode: {detailOrder.payment_method === 'qris' ? 'QRIS BRI' : 'Kasir / Tunai'}</p>
                </div>
              </div>

              {detailOrder.notes && (
                <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl text-amber-900">
                  <span className="font-bold text-[10px] uppercase block text-amber-800">Catatan Khusus:</span>
                  <p className="italic text-[11px] mt-0.5">&quot;{detailOrder.notes}&quot;</p>
                </div>
              )}

              <div>
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-2">
                  Rincian Item Menu ({detailOrder.items?.length || 0} item)
                </span>
                <div className="divide-y divide-stone-150 border border-stone-200 rounded-xl overflow-hidden bg-white">
                  {detailOrder.items && detailOrder.items.length > 0 ? (
                    detailOrder.items.map((item, idx) => (
                      <div key={idx} className="p-3 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-stone-900">
                            <span className="text-[#c87a58] font-black mr-1">{item.quantity}x</span>
                            {item.item_name}
                          </div>
                          {item.selected_variants && item.selected_variants.length > 0 && (
                            <p className="text-[10px] text-stone-500 mt-0.5">
                              {item.selected_variants.map(v => v.chosen.name).join(', ')}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-[10px] text-amber-700 italic mt-0.5">Note: {item.notes}</p>
                          )}
                        </div>
                        <span className="font-mono font-bold text-stone-800 text-[11px] whitespace-nowrap">
                          Rp {item.subtotal.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 text-center text-stone-400 italic">Tidak ada rincian item</div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <span className="font-bold text-stone-700">Total Nominal Pembayaran</span>
                <span className="font-serif font-black text-[#c87a58] text-base">
                  Rp {detailOrder.total_amount.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-stone-100 border-t border-stone-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  handlePrint(detailOrder);
                }}
                className="bg-stone-900 hover:bg-black text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Struk Ulang</span>
              </button>

              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="border border-stone-300 hover:bg-white text-stone-700 text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIDDEN PRINT RECEIPT COMPONENT */}
      <div id="print-receipt-container">
        {printingOrder && <ReceiptPrint order={printingOrder} />}
      </div>

    </div>
  );
}
