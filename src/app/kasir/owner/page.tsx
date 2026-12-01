'use client';

import React, { useState, useEffect } from 'react';
import { CafeStore } from '@/lib/store';
import { Order } from '@/lib/types';
import { RealtimeOrders } from '@/lib/realtime';
import { getWitaDateStr, formatWitaTime } from '@/lib/time';
import { AdminSidebar } from '@/components/AdminSidebar';
import { 
  Download, 
  Search,
  ShieldCheck,
  ArrowUpRight,
  KeyRound,
  Eye,
  EyeOff,
  Check
} from 'lucide-react';

interface StaffMeta {
  isCustom: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export default function AdminOwnerDashboard() {
  const [orders, setOrders] = useState<Order[]>(() => CafeStore.getInitialOrders());
  const [filterPeriod, setFilterPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [filterMethod, setFilterMethod] = useState<'all' | 'cashier' | 'qris'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [staffMeta, setStaffMeta] = useState<Record<'Shift Pagi' | 'Shift Malam' | 'Admin Owner', StaffMeta> | null>(null);
  const [pagiPwd, setPagiPwd] = useState('');
  const [malamPwd, setMalamPwd] = useState('');
  const [ownerPwd, setOwnerPwd] = useState('');
  const [showPagiPwd, setShowPagiPwd] = useState(false);
  const [showMalamPwd, setShowMalamPwd] = useState(false);
  const [showOwnerPwd, setShowOwnerPwd] = useState(false);
  const [savingShift, setSavingShift] = useState<'Shift Pagi' | 'Shift Malam' | 'Admin Owner' | null>(null);
  const [pwdFeedback, setPwdFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/auth/staff-passwords', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.success && d.meta) setStaffMeta(d.meta);
      })
      .catch(() => {});
  }, []);

  const handleSaveKasirPassword = async (shift: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner') => {
    const pwd = (shift === 'Shift Pagi' ? pagiPwd : shift === 'Shift Malam' ? malamPwd : ownerPwd).trim();
    setPwdFeedback(null);
    if (pwd.length < 4) {
      setPwdFeedback({ type: 'error', text: `Password ${shift} minimal 4 karakter.` });
      return;
    }
    setSavingShift(shift);
    try {
      const res = await fetch('/api/auth/staff-passwords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shift, newPassword: pwd }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setPwdFeedback({ type: 'error', text: data?.error || `Gagal memperbarui password ${shift}.` });
      } else {
        if (data.meta) setStaffMeta(data.meta);
        if (shift === 'Shift Pagi') setPagiPwd('');
        else if (shift === 'Shift Malam') setMalamPwd('');
        else setOwnerPwd('');
        setPwdFeedback({ type: 'success', text: `Password ${shift} berhasil diperbarui.` });
      }
    } catch {
      setPwdFeedback({ type: 'error', text: 'Gagal menghubungi server.' });
    } finally {
      setSavingShift(null);
    }
  };

  useEffect(() => {
    const load = () => CafeStore.getOrders(true).then(setOrders);
    load();
    const unsubscribeRealtime = RealtimeOrders.subscribe((event) => {
      if (event.type === 'NEW_ORDER' || event.type === 'UPDATE_ORDER' || event.type === 'DELETE_ORDER') {
        load();
      }
    });
    const handleUpdate = () => load();
    window.addEventListener('arjuna_store_updated', handleUpdate);
    const poll = setInterval(() => {
      if (!document.hidden) load();
    }, 15000);
    return () => {
      clearInterval(poll);
      unsubscribeRealtime();
      window.removeEventListener('arjuna_store_updated', handleUpdate);
    };
  }, []);

  // Hanya hitung pesanan yang sudah terkonfirmasi / diproses / selesai (sinkron dengan Kasir & Rekap Shift)
  const validOrders = orders.filter(
    o => o.status === 'confirmed' || o.status === 'processing' || o.status === 'completed'
  );

  const todayWita = getWitaDateStr();
  const yesterdayWita = getWitaDateStr(undefined, -1);
  const weekStartWita = getWitaDateStr(undefined, -6);
  const prevWeekStartWita = getWitaDateStr(undefined, -13);
  const currentMonthPrefix = todayWita.slice(0, 7);

  const todayOrders = validOrders.filter(o => getWitaDateStr(o.created_at) === todayWita);
  const yesterdayOrders = validOrders.filter(o => getWitaDateStr(o.created_at) === yesterdayWita);
  const weekOrders = validOrders.filter(o => {
    const dStr = getWitaDateStr(o.created_at);
    return dStr >= weekStartWita && dStr <= todayWita;
  });
  const prevWeekOrders = validOrders.filter(o => {
    const dStr = getWitaDateStr(o.created_at);
    return dStr >= prevWeekStartWita && dStr < weekStartWita;
  });
  const monthOrders = validOrders.filter(o => getWitaDateStr(o.created_at).startsWith(currentMonthPrefix));

  const todayRevenue = todayOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const yesterdayRevenue = yesterdayOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const weekRevenue = weekOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const prevWeekRevenue = prevWeekOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const monthRevenue = monthOrders.reduce((sum, o) => sum + o.total_amount, 0);

  const calcGrowthPct = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? '+100%' : '0%';
    const diff = ((curr - prev) / prev) * 100;
    return `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
  };
  const todayGrowth = calcGrowthPct(todayRevenue, yesterdayRevenue);
  const weekGrowth = calcGrowthPct(weekRevenue, prevWeekRevenue);

  const totalCash = validOrders.filter(o => o.payment_method === 'cashier').reduce((s, o) => s + o.total_amount, 0);
  const totalQris = validOrders.filter(o => o.payment_method === 'qris').reduce((s, o) => s + o.total_amount, 0);
  const totalAllMethods = totalCash + totalQris;
  const qrisPercentage = totalAllMethods > 0 ? Math.round((totalQris / totalAllMethods) * 100) : 0;
  const cashPercentage = totalAllMethods > 0 ? 100 - qrisPercentage : 0;

  // Tren 7 hari terakhir berbasis kalender WITA
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const rawTrend = Array.from({ length: 7 }, (_, idx) => {
    const dStr = getWitaDateStr(undefined, -(6 - idx));
    const dayIdx = new Date(`${dStr}T12:00:00+08:00`).getDay();
    const amount = validOrders
      .filter(o => getWitaDateStr(o.created_at) === dStr)
      .reduce((s, o) => s + o.total_amount, 0);
    return { day: dayNames[dayIdx], amount };
  });
  const maxTrendAmount = Math.max(...rawTrend.map(t => t.amount), 1);
  const weeklyTrend = rawTrend.map(t => ({
    ...t,
    height: t.amount > 0 ? `${Math.max(12, Math.round((t.amount / maxTrendAmount) * 100))}%` : '4%',
  }));
  const avgDailyRevenue = Math.round(weekRevenue / 7);

  // Filter pesanan sesuai periode aktif (WITA)
  const periodFilteredOrders = validOrders.filter(o => {
    const dStr = getWitaDateStr(o.created_at);
    if (!dStr) return false;
    if (filterPeriod === 'today') return dStr === todayWita;
    if (filterPeriod === 'week') return dStr >= weekStartWita && dStr <= todayWita;
    if (filterPeriod === 'month') return dStr.startsWith(currentMonthPrefix);
    return true;
  });

  // Ringkasan harian
  const groupedByDate = new Map<string, { dateKey: string; ordersCount: number; cash: number; nonCash: number; tax: number; total: number }>();
  periodFilteredOrders.forEach(o => {
    const key = getWitaDateStr(o.created_at);
    if (!key) return;
    const existing = groupedByDate.get(key) || { dateKey: key, ordersCount: 0, cash: 0, nonCash: 0, tax: 0, total: 0 };
    existing.ordersCount += 1;
    if (o.payment_method === 'cashier') existing.cash += o.total_amount;
    else existing.nonCash += o.total_amount;
    const orderTax = o.subtotal > 0 ? Math.max(0, o.total_amount - o.subtotal) : Math.round(o.total_amount / 11);
    existing.tax += orderTax;
    existing.total += o.total_amount;
    groupedByDate.set(key, existing);
  });

  const sortedDailyEntries = Array.from(groupedByDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  const dailyReports = sortedDailyEntries.map(([, val], idx) => {
    const prevEntry = sortedDailyEntries[idx + 1]?.[1];
    const change = prevEntry ? calcGrowthPct(val.total, prevEntry.total) : (val.total > 0 ? '+100%' : '0%');
    const displayDate = new Date(`${val.dateKey}T12:00:00+08:00`).toLocaleDateString('id-ID', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return {
      date: displayDate,
      ordersCount: val.ordersCount,
      cash: val.cash,
      nonCash: val.nonCash,
      tax: val.tax,
      total: val.total,
      change,
    };
  });

  // Rincian pembelian per transaksi untuk Owner
  const detailPurchaseOrders = periodFilteredOrders
    .filter(o => {
      if (filterMethod !== 'all' && o.payment_method !== filterMethod) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.table_number.toLowerCase().includes(q) ||
        (o.items && o.items.some(i => i.item_name.toLowerCase().includes(q)))
      );
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const handleExportExcel = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Tanggal,Jumlah Transaksi,Total Tunai,Total QRIS,Pajak 10%,Total Pendapatan,% Perubahan\n"
      + dailyReports.map(r => `"${r.date}",${r.ordersCount},${r.cash},${r.nonCash},${r.tax},${r.total},"${r.change}"`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_Keuangan_Owner_Aruna_${todayWita}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#f4f2ee] text-[#1c1917] flex flex-col lg:flex-row items-start antialiased font-sans">
      <AdminSidebar currentPath="/kasir/owner" />

      <div className="flex-1 flex flex-col min-w-0 w-full">
        <main className="p-3 sm:p-5 lg:p-5 xl:p-8 space-y-4 sm:space-y-5 lg:space-y-6 max-w-7xl w-full mx-auto">
          
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-1 sm:pb-2 border-b border-stone-200/80">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-[#1b3728] text-emerald-300 text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>AKSES OWNER</span>
                </span>
                <span className="text-xs text-stone-400 font-medium">Laporan Eksekutif & Analitik Bisnis</span>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-serif font-bold text-stone-900 tracking-tight">
                Ringkasan Bisnis & Laporan Transaksi
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#1b3728] hover:bg-[#152c20] text-white text-xs font-bold shadow-xs flex items-center gap-2 cursor-pointer transition-all active:scale-95 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Laporan (Excel/CSV)</span>
              </button>
            </div>
          </div>

          {/* 3 REVENUE STAT CARDS WITH % CHANGES (PRD SPECIFICATION) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 xl:gap-5">
            {/* 1. Pendapatan Hari Ini */}
            <div className="bg-white rounded-3xl p-4.5 sm:p-5 xl:p-6 border border-stone-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                  Pendapatan Hari Ini
                </span>
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  todayGrowth.startsWith('-') ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                }`}>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{todayGrowth}</span>
                </span>
              </div>
              <div>
                <span className="text-2xl xl:text-3xl font-serif font-black text-stone-900 block tracking-tight">
                  Rp {todayRevenue.toLocaleString('id-ID')}
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-1">
                  vs kemarin (Rp {yesterdayRevenue.toLocaleString('id-ID')})
                </span>
              </div>
            </div>

            {/* 2. Pendapatan Minggu Ini */}
            <div className="bg-white rounded-3xl p-4.5 sm:p-5 xl:p-6 border border-stone-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                  Pendapatan Minggu Ini
                </span>
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  weekGrowth.startsWith('-') ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                }`}>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{weekGrowth}</span>
                </span>
              </div>
              <div>
                <span className="text-2xl xl:text-3xl font-serif font-black text-stone-900 block tracking-tight">
                  Rp {weekRevenue.toLocaleString('id-ID')}
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-1">
                  vs minggu lalu (Rp {prevWeekRevenue.toLocaleString('id-ID')})
                </span>
              </div>
            </div>

            {/* 3. Pendapatan Bulan Ini */}
            <div className="bg-white rounded-3xl p-4.5 sm:p-5 xl:p-6 border border-stone-200/90 shadow-2xs space-y-3 sm:col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                  Pendapatan Bulan Ini
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <span>{monthOrders.length} transaksi</span>
                </span>
              </div>
              <div>
                <span className="text-2xl xl:text-3xl font-serif font-black text-[#1b3728] block tracking-tight">
                  Rp {monthRevenue.toLocaleString('id-ID')}
                </span>
                <span className="text-[11px] text-stone-400 font-medium block mt-1">
                  Akumulasi transaksi terbayar bulan ini
                </span>
              </div>
            </div>
          </div>

          {/* CHARTS & BREAKDOWN SECTION */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6">
            
            {/* 7-Day Revenue Trend Chart */}
            <div className="xl:col-span-8 bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-4.5 sm:p-5 xl:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                <div>
                  <h3 className="text-lg font-serif font-bold text-stone-900 tracking-tight">
                    Tren Pendapatan Harian (7 Hari Terakhir)
                  </h3>
                  <p className="text-xs text-stone-400 mt-0.5">
                    Rata-rata omset harian: Rp {avgDailyRevenue.toLocaleString('id-ID')} / hari
                  </p>
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                  weekGrowth.startsWith('-') ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                }`}>
                  {weekGrowth.startsWith('-') ? 'Tren Turun' : weekRevenue > 0 ? 'Tren Naik' : 'Belum Ada Data'}
                </span>
              </div>

              {/* Bar Chart Visualization */}
              <div className="h-56 w-full flex items-end justify-between gap-3 pt-6 px-2">
                {weeklyTrend.map((item, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <span className="text-[10px] font-mono font-bold text-stone-500 opacity-0 group-hover:opacity-100 transition-opacity">
                      {(item.amount / 1000000).toFixed(1)}jt
                    </span>
                    <div 
                      style={{ height: item.height }}
                      className="w-full max-w-[48px] bg-[#1b3728] rounded-xl hover:bg-[#28533d] transition-all group-hover:scale-102 cursor-pointer shadow-2xs"
                    />
                    <span className="text-xs font-bold text-stone-600 mt-1">
                      {item.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Method Breakdown Donut */}
            <div className="xl:col-span-4 bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-4.5 sm:p-5 xl:p-6 space-y-5 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-serif font-bold text-stone-900 tracking-tight">
                  Metode Pembayaran
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Distribusi pembayaran non-tunai vs tunai
                </p>

                {/* Donut representation */}
                <div className="my-6 flex flex-col items-center justify-center">
                  <div className="w-36 h-36 rounded-full border-12 border-emerald-800 border-t-amber-500 flex items-center justify-center shadow-inner">
                    <div className="text-center">
                      <span className="text-2xl font-black font-serif text-stone-900">{qrisPercentage}%</span>
                      <span className="text-[9px] font-bold text-stone-400 uppercase tracking-widest block">QRIS</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs pt-2">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-stone-50 border border-stone-200">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-800" />
                      <span className="font-bold text-stone-800">QRIS Digital</span>
                    </div>
                    <span className="font-mono font-bold text-stone-900">
                      Rp {totalQris.toLocaleString('id-ID')} ({qrisPercentage}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-stone-50 border border-stone-200">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-amber-500" />
                      <span className="font-bold text-stone-800">Tunai Kasir</span>
                    </div>
                    <span className="font-mono font-bold text-stone-900">
                      Rp {totalCash.toLocaleString('id-ID')} ({cashPercentage}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* LAPORAN TRANSAKSI KESELURUHAN (TABLE RINCI OWNER) */}
          <div id="laporan" className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-150 pb-4">
              <div>
                <h3 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  Rincian Transaksi Keseluruhan
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Rincian harian: omset tunai, nontunai, pajak 10%, dan performa pertumbuhan
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={filterPeriod}
                  onChange={(e) => setFilterPeriod(e.target.value as any)}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-800 bg-white"
                >
                  <option value="today">Hari Ini</option>
                  <option value="week">7 Hari Terakhir</option>
                  <option value="month">Bulan Ini</option>
                  <option value="all">Semua Periode</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full text-left text-xs table-auto">
                <thead className="bg-[#faf9f6] text-stone-400 uppercase text-[10px] font-bold border-b border-stone-150 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">TANGGAL</th>
                    <th className="py-3 px-3 text-center">TRANSAKSI</th>
                    <th className="py-3 px-4">TOTAL TUNAI</th>
                    <th className="py-3 px-4">TOTAL NONTUNAI (QRIS)</th>
                    <th className="py-3 px-4">PAJAK 10%</th>
                    <th className="py-3 px-4">TOTAL PENDAPATAN</th>
                    <th className="py-3 px-4 text-right">% PERUBAHAN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-medium text-stone-800 text-[11px]">
                  {dailyReports.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-stone-400 text-xs">
                        Belum ada transaksi terbayar pada periode ini.
                      </td>
                    </tr>
                  ) : dailyReports.map((row, idx) => (
                    <tr key={idx} className="hover:bg-stone-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-stone-900 whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono font-bold">
                          {row.ordersCount} order
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-stone-700 whitespace-nowrap">
                        Rp {row.cash.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-stone-700 whitespace-nowrap">
                        Rp {row.nonCash.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-stone-500 whitespace-nowrap">
                        Rp {row.tax.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-black text-stone-900 text-xs whitespace-nowrap">
                        Rp {row.total.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                        <span className={row.change.startsWith('+') ? 'text-emerald-700' : 'text-rose-600'}>
                          {row.change}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* REKAPAN PEMBELIAN PER TRANSAKSI */}
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-150 pb-4">
              <div>
                <h3 className="text-xl font-serif font-bold text-stone-900 tracking-tight">
                  Rekapan Pembelian Pelanggan
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Daftar transaksi terkonfirmasi dan selesai lengkap dengan menu yang dipesan
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama, meja, menu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 placeholder:text-stone-500 bg-white focus:border-[#1b3728] focus:ring-2 focus:ring-[#1b3728]/20 focus:outline-none"
                  />
                </div>
                <select
                  value={filterMethod}
                  onChange={(e) => setFilterMethod(e.target.value as 'all' | 'cashier' | 'qris')}
                  className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-800 bg-white focus:border-[#1b3728] focus:ring-2 focus:ring-[#1b3728]/20 focus:outline-none"
                >
                  <option value="all">Semua Metode</option>
                  <option value="cashier">Tunai Kasir</option>
                  <option value="qris">QRIS Digital</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full text-left text-xs table-auto">
                <thead className="bg-[#faf9f6] text-stone-600 uppercase text-[10px] font-bold border-b border-stone-150 tracking-wider">
                  <tr>
                    <th className="py-3 px-3">ORDER ID</th>
                    <th className="py-3 px-3">WAKTU (WITA)</th>
                    <th className="py-3 px-3">PELANGGAN &amp; MEJA</th>
                    <th className="py-3 px-3">MENU DIPESAN</th>
                    <th className="py-3 px-3">METODE</th>
                    <th className="py-3 px-3">TOTAL</th>
                    <th className="py-3 px-3 text-right">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-medium text-stone-800 text-[11px]">
                  {detailPurchaseOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-stone-600 text-xs">
                        Belum ada transaksi pembelian yang cocok untuk filter ini.
                      </td>
                    </tr>
                  ) : detailPurchaseOrders.map((o) => {
                    const dStr = new Date(o.created_at).toLocaleDateString('id-ID', {
                      timeZone: 'Asia/Makassar',
                      day: '2-digit',
                      month: 'short',
                    });
                    const tStr = formatWitaTime(o.created_at);
                    const menuSummary = (o.items || []).map(i => `${i.quantity}x ${i.item_name}`).join(', ') || (o.order_type === 'reservation' ? 'Reservasi Ruang' : '-');
                    return (
                      <tr key={o.id} className="hover:bg-stone-50/70 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-stone-900 whitespace-nowrap">
                          #{o.order_number}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-stone-700">
                          {dStr} · {tStr} WITA
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-stone-900 block">{o.customer_name}</span>
                          <span className="text-[10px] text-stone-600">{o.table_number} ({o.order_type === 'reservation' ? 'Reservasi' : 'Dine In'})</span>
                        </td>
                        <td className="py-3 px-3 max-w-[260px] text-stone-700">
                          {menuSummary}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-bold text-stone-800">
                          {o.payment_method === 'qris' ? 'QRIS' : 'Tunai'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono font-black text-stone-900">
                          Rp {o.total_amount.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-sky-50 text-sky-800'
                          }`}>
                            {o.status === 'completed' ? 'Selesai' : o.status === 'processing' ? 'Diproses' : 'Terkonfirmasi'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* KELOLA PASSWORD KASIR PAGI & MALAM (KHUSUS OWNER) */}
          <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-150 pb-4">
              <div>
                <h3 className="text-xl font-serif font-bold text-stone-900 tracking-tight flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#1b3728]" />
                  <span>Kelola Password Kasir & Owner</span>
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Atur password atau PIN masuk secara terpisah untuk Kasir Shift Pagi, Shift Malam, dan Admin Owner
                </p>
              </div>
            </div>

            {pwdFeedback && (
              <div className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                pwdFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                <Check className="w-4 h-4 shrink-0" />
                <span>{pwdFeedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(['Shift Pagi', 'Shift Malam', 'Admin Owner'] as const).map((shiftName) => {
                const isPagi = shiftName === 'Shift Pagi';
                const isMalam = shiftName === 'Shift Malam';
                const val = isPagi ? pagiPwd : isMalam ? malamPwd : ownerPwd;
                const setVal = isPagi ? setPagiPwd : isMalam ? setMalamPwd : setOwnerPwd;
                const show = isPagi ? showPagiPwd : isMalam ? showMalamPwd : showOwnerPwd;
                const setShow = isPagi ? setShowPagiPwd : isMalam ? setShowMalamPwd : setShowOwnerPwd;
                const meta = staffMeta?.[shiftName];

                return (
                  <form
                    key={shiftName}
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveKasirPassword(shiftName);
                    }}
                    className="p-4 rounded-2xl border border-stone-200 bg-[#faf9f6] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">{shiftName}</h4>
                        <p className="text-[11px] text-stone-600">
                          {isPagi ? 'Jam 08.00 - 17.00 WITA' : isMalam ? 'Jam 17.00 - Tutup WITA' : 'Akses Penuh Dashboard'}
                        </p>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        meta?.isCustom
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-200 text-stone-700'
                      }`}>
                        {meta?.isCustom ? 'Password Custom' : 'PIN Standar'}
                      </span>
                    </div>

                    <div className="relative">
                      <input
                        type={show ? 'text' : 'password'}
                        minLength={4}
                        required
                        placeholder={`Password baru ${shiftName} (min. 4 karakter)`}
                        value={val}
                        onChange={(e) => setVal(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-stone-300 bg-white text-xs font-bold text-stone-900 placeholder:text-stone-500 focus:border-[#1b3728] focus:ring-2 focus:ring-[#1b3728]/20 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShow(!show)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-600 hover:text-stone-900 cursor-pointer"
                        aria-label={`Tampilkan password ${shiftName}`}
                      >
                        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-stone-600">
                        {meta?.updatedAt
                          ? `Diubah: ${formatWitaTime(meta.updatedAt)} WITA`
                          : 'Belum pernah diubah'}
                      </span>
                      <button
                        type="submit"
                        disabled={savingShift === shiftName}
                        className="px-4 py-2 rounded-xl bg-[#1b3728] hover:bg-[#152c20] disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        {savingShift === shiftName ? 'Menyimpan...' : `Simpan ${shiftName}`}
                      </button>
                    </div>
                  </form>
                );
              })}
            </div>
          </div>

        </main>
      </div>
    </div>
  );
}
