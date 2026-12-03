'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CafeStore } from '@/lib/store';
import { Order } from '@/lib/types';
import { RealtimeOrders } from '@/lib/realtime';
import { getWitaDateStr, formatWitaTime } from '@/lib/time';
import { AdminSidebar } from '@/components/AdminSidebar';
import {
  Download,
  ShieldCheck,
  ArrowRight,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  DollarSign,
  Wallet,
  BarChart3,
  QrCode,
  FileText,
  TrendingUp,
  TrendingDown,
  Calendar,
  ChevronDown,
} from 'lucide-react';

interface StaffMeta {
  isCustom: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

function formatCompactRp(amount: number): string {
  if (amount >= 1_000_000) {
    const jt = amount / 1_000_000;
    return `Rp ${jt.toFixed(jt >= 100 ? 1 : 2).replace('.', ',')} jt`;
  }
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function formatFullRp(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function calcPctChange(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
}

function getWitaDateOffset(daysAgo: number): string {
  const now = new Date();
  const witaMs = now.getTime() + 8 * 60 * 60 * 1000 - daysAgo * 24 * 60 * 60 * 1000;
  return new Date(witaMs).toISOString().slice(0, 10);
}

const DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatShortDateId(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTH_NAMES_ID[m - 1] || ''}`;
}

function AdminOwnerDashboardContent() {
  const searchParams = useSearchParams();
  const [orders, setOrders] = useState<Order[]>(() => CafeStore.getInitialOrders());
  const [activeTab, setActiveTab] = useState<'ringkasan' | 'laporan' | 'keamanan'>('ringkasan');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'laporan' || tab === 'keamanan' || tab === 'ringkasan') {
      setActiveTab(tab);
    } else {
      setActiveTab('ringkasan');
    }
  }, [searchParams]);
  const [trendRange, setTrendRange] = useState<'7d' | '14d'>('7d');
  const [filterPeriod, setFilterPeriod] = useState<'today' | 'week' | 'month' | 'prev_month' | 'custom_month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const today = getWitaDateOffset(0);
    const [y, m] = today.slice(0, 7).split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  });
  const [filterMethod, setFilterMethod] = useState<'all' | 'cashier' | 'qris'>('all');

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
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.meta) setStaffMeta(d.meta);
      })
      .catch(() => { });
  }, []);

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
    }, 60000);
    return () => {
      clearInterval(poll);
      unsubscribeRealtime();
      window.removeEventListener('arjuna_store_updated', handleUpdate);
    };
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

  const validOrders = useMemo(() => orders.filter((o) => o.status !== 'cancelled'), [orders]);

  const todayStr = getWitaDateOffset(0);
  const yesterdayStr = getWitaDateOffset(1);
  const monthPrefix = todayStr.slice(0, 7);

  // Previous month prefix
  const prevMonthPrefix = useMemo(() => {
    const [y, m] = monthPrefix.split('-').map(Number);
    if (m === 1) return `${y - 1}-12`;
    return `${y}-${String(m - 1).padStart(2, '0')}`;
  }, [monthPrefix]);

  const kpi = useMemo(() => {
    let todayRev = 0;
    let yesterdayRev = 0;
    let weekRev = 0;
    let prevWeekRev = 0;
    let monthRev = 0;
    let prevMonthRev = 0;

    const weekDates = new Set(Array.from({ length: 7 }, (_, i) => getWitaDateOffset(i)));
    const prevWeekDates = new Set(Array.from({ length: 7 }, (_, i) => getWitaDateOffset(i + 7)));

    for (const o of validOrders) {
      const d = getWitaDateStr(o.created_at);
      if (d === todayStr) todayRev += o.total_amount;
      if (d === yesterdayStr) yesterdayRev += o.total_amount;
      if (weekDates.has(d)) weekRev += o.total_amount;
      if (prevWeekDates.has(d)) prevWeekRev += o.total_amount;
      if (d.startsWith(monthPrefix)) monthRev += o.total_amount;
      if (d.startsWith(prevMonthPrefix)) prevMonthRev += o.total_amount;
    }

    return {
      todayRev,
      todayPct: calcPctChange(todayRev, yesterdayRev),
      weekRev,
      weekPct: calcPctChange(weekRev, prevWeekRev),
      monthRev,
      monthPct: calcPctChange(monthRev, prevMonthRev),
    };
  }, [validOrders, todayStr, yesterdayStr, monthPrefix, prevMonthPrefix]);

  // Trend chart data (7 or 14 days)
  const trendData = useMemo(() => {
    const daysCount = trendRange === '7d' ? 7 : 14;
    const points: { date: string; label: string; current: number; previous: number }[] = [];

    for (let i = daysCount - 1; i >= 0; i--) {
      const curDate = getWitaDateOffset(i);
      const prevDate = getWitaDateOffset(i + daysCount);
      const dt = new Date(`${curDate}T12:00:00Z`);
      const label = daysCount === 7 ? DAY_NAMES_ID[dt.getUTCDay()] : formatShortDateId(curDate);

      let current = 0;
      let previous = 0;
      for (const o of validOrders) {
        const od = getWitaDateStr(o.created_at);
        if (od === curDate) current += o.total_amount;
        else if (od === prevDate) previous += o.total_amount;
      }
      points.push({ date: curDate, label, current, previous });
    }
    return points;
  }, [validOrders, trendRange]);

  // Payment method breakdown (Today, or fallback to all if today is 0? Let's show Today's transactions as in Figma "Total transaksi hari ini")
  const paymentBreakdown = useMemo(() => {
    const todayOrders = validOrders.filter((o) => getWitaDateStr(o.created_at) === todayStr);
    let cashTotal = 0;
    let qrisTotal = 0;
    for (const o of todayOrders) {
      if (o.payment_method === 'qris') qrisTotal += o.total_amount;
      else cashTotal += o.total_amount;
    }
    const totalAmount = cashTotal + qrisTotal;
    const cashPct = totalAmount > 0 ? Math.round((cashTotal / totalAmount) * 100) : 0;
    const qrisPct = totalAmount > 0 ? 100 - cashPct : 0;
    return {
      count: todayOrders.length,
      cashTotal,
      qrisTotal,
      cashPct,
      qrisPct,
    };
  }, [validOrders, todayStr]);

  // Recent orders (top 5)
  const recentOrders = useMemo(() => {
    return [...orders]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
  }, [orders]);

  // Top selling menu items (this month)
  const topMenus = useMemo(() => {
    const map = new Map<string, { name: string; qty: number }>();
    let totalQty = 0;
    for (const o of validOrders) {
      if (!getWitaDateStr(o.created_at).startsWith(monthPrefix)) continue;
      for (const item of o.items || []) {
        const key = item.item_name;
        const prev = map.get(key) || { name: key, qty: 0 };
        prev.qty += item.quantity;
        totalQty += item.quantity;
        map.set(key, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5)
      .map((m) => ({
        ...m,
        sharePct: totalQty > 0 ? Math.round((m.qty / totalQty) * 100) : 0,
      }));
  }, [validOrders, monthPrefix]);

  // Laporan Transaksi filtered orders
  const reportOrders = useMemo(() => {
    const weekDates = new Set(Array.from({ length: 7 }, (_, i) => getWitaDateOffset(i)));
    return validOrders.filter((o) => {
      const d = getWitaDateStr(o.created_at);
      if (filterPeriod === 'today' && d !== todayStr) return false;
      if (filterPeriod === 'week' && !weekDates.has(d)) return false;
      if (filterPeriod === 'month' && !d.startsWith(monthPrefix)) return false;
      if (filterPeriod === 'prev_month' && !d.startsWith(prevMonthPrefix)) return false;
      if (filterPeriod === 'custom_month' && selectedMonth && !d.startsWith(selectedMonth)) return false;
      if (filterMethod !== 'all' && o.payment_method !== filterMethod) return false;
      return true;
    });
  }, [validOrders, filterPeriod, filterMethod, todayStr, monthPrefix, prevMonthPrefix, selectedMonth]);

  const reportSummary = useMemo(() => {
    let total = 0;
    let cash = 0;
    let qris = 0;
    for (const o of reportOrders) {
      total += o.total_amount;
      if (o.payment_method === 'qris') qris += o.total_amount;
      else cash += o.total_amount;
    }
    const cashPct = total > 0 ? ((cash / total) * 100).toFixed(1).replace('.', ',') : '0,0';
    const qrisPct = total > 0 ? ((qris / total) * 100).toFixed(1).replace('.', ',') : '0,0';
    return { total, cash, qris, cashPct, qrisPct };
  }, [reportOrders]);

  const dailyRows = useMemo(() => {
    const byDate = new Map<string, { date: string; count: number; cash: number; qris: number; total: number }>();
    for (const o of reportOrders) {
      const d = getWitaDateStr(o.created_at);
      const cur = byDate.get(d) || { date: d, count: 0, cash: 0, qris: 0, total: 0 };
      cur.count += 1;
      cur.total += o.total_amount;
      if (o.payment_method === 'qris') cur.qris += o.total_amount;
      else cur.cash += o.total_amount;
      byDate.set(d, cur);
    }
    const sorted = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
    return sorted.map((row, idx) => {
      const prevRow = sorted[idx + 1];
      const changePct = prevRow ? calcPctChange(row.total, prevRow.total) : null;
      return { ...row, changePct };
    });
  }, [reportOrders]);

  const handleExportCSV = () => {
    const headers = ['Tanggal', 'Total Transaksi', 'Tunai', 'Non-Tunai (QRIS)', 'Total Pendapatan'];
    const rows = dailyRows.map((r) => [r.date, r.count, r.cash, r.qris, r.total]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix =
      filterPeriod === 'prev_month'
        ? prevMonthPrefix
        : filterPeriod === 'custom_month'
          ? selectedMonth
          : filterPeriod === 'month'
            ? monthPrefix
            : todayStr;
    a.download = `laporan-transaksi-${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG Trend Chart geometry
  const svgW = 680;
  const svgH = 220;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxTrendVal = useMemo(() => {
    const m = Math.max(
      100_000,
      ...trendData.map((d) => Math.max(d.current, d.previous))
    );
    return Math.ceil(m / 100_000) * 100_000;
  }, [trendData]);

  const buildPath = (vals: number[]) => {
    if (vals.length === 0) return '';
    return vals
      .map((v, idx) => {
        const x = padL + (vals.length === 1 ? plotW / 2 : (idx / (vals.length - 1)) * plotW);
        const y = padT + plotH - (v / maxTrendVal) * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const currentLinePath = buildPath(trendData.map((d) => d.current));
  const prevLinePath = buildPath(trendData.map((d) => d.previous));
  const currentAreaPath = currentLinePath
    ? `${currentLinePath} L ${(padL + plotW).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`
    : '';

  // Donut chart geometry
  const donutR = 56;
  const donutCirc = 2 * Math.PI * donutR;
  const qrisDash = (paymentBreakdown.qrisPct / 100) * donutCirc;
  const cashDash = donutCirc - qrisDash;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 flex flex-col md:flex-row font-sans">
      <AdminSidebar
        currentPath={
          activeTab === 'laporan'
            ? '/kasir/owner?tab=laporan'
            : activeTab === 'keamanan'
              ? '/kasir/owner?tab=keamanan'
              : '/kasir/owner'
        }
      />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-stone-400 uppercase">
              OWNER DASHBOARD
            </p>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 mt-0.5">
              {activeTab === 'ringkasan'
                ? 'Ringkasan Bisnis'
                : activeTab === 'laporan'
                  ? 'Laporan Transaksi'
                  : 'Keamanan & Akses'}
            </h1>
            {activeTab === 'ringkasan' && (
              <p className="text-xs text-stone-500 mt-1">
                Bisnis berjalan baik hari ini.{' '}
                {kpi.todayPct !== null && (
                  <span>
                    Pendapatan {kpi.todayPct >= 0 ? 'naik' : 'turun'}{' '}
                    <strong className="text-stone-700">
                      {Math.abs(kpi.todayPct).toFixed(1).replace('.', ',')}%
                    </strong>{' '}
                    dari kemarin.
                  </span>
                )}
              </p>
            )}
          </div>

        </header>

        {/* TAB 1: RINGKASAN BISNIS */}
        {activeTab === 'ringkasan' && (
          <div className="space-y-6">
            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Hari ini */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#244734] flex items-center justify-center shrink-0">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-stone-500">Pendapatan hari ini</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5 truncate">
                    {formatCompactRp(kpi.todayRev)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {kpi.todayPct !== null ? (
                      <span className={kpi.todayPct >= 0 ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                        {kpi.todayPct >= 0 ? '↑' : '↓'} {Math.abs(kpi.todayPct).toFixed(1).replace('.', ',')}% dari kemarin
                      </span>
                    ) : (
                      <span>Belum ada pembanding kemarin</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Minggu ini */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-stone-500">Pendapatan minggu ini</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5 truncate">
                    {formatCompactRp(kpi.weekRev)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {kpi.weekPct !== null ? (
                      <span className={kpi.weekPct >= 0 ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                        {kpi.weekPct >= 0 ? '↑' : '↓'} {Math.abs(kpi.weekPct).toFixed(1).replace('.', ',')}% dari minggu lalu
                      </span>
                    ) : (
                      <span>7 hari terakhir</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Bulan ini */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-stone-500">Pendapatan bulan ini</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5 truncate">
                    {formatCompactRp(kpi.monthRev)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {kpi.monthPct !== null ? (
                      <span className={kpi.monthPct >= 0 ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                        {kpi.monthPct >= 0 ? '↑' : '↓'} {Math.abs(kpi.monthPct).toFixed(1).replace('.', ',')}% dari bulan lalu
                      </span>
                    ) : (
                      <span>Bulan berjalan</span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Middle Row: Tren Pendapatan + Metode Pembayaran */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Tren Pendapatan */}
              <div className="lg:col-span-2 bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-lg font-serif font-bold text-stone-900">Tren pendapatan</h2>
                    <p className="text-xs text-stone-500">
                      Performa {trendRange === '7d' ? '7 hari terakhir' : '14 hari terakhir'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="relative">
                      <select
                        value={trendRange}
                        onChange={(e) => setTrendRange(e.target.value as '7d' | '14d')}
                        className="appearance-none bg-white border border-stone-200 rounded-xl pl-3 pr-8 py-1.5 text-xs font-medium text-stone-700 focus:outline-none focus:border-[#244734] cursor-pointer"
                      >
                        <option value="7d">7 hari terakhir</option>
                        <option value="14d">14 hari terakhir</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-stone-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-[#244734] inline-block" />
                        Periode ini
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 border-t border-dashed border-stone-400 inline-block" />
                        Periode lalu
                      </span>
                    </div>
                  </div>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-56 min-w-[460px]">
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#244734" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="#244734" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                      const y = padT + plotH - ratio * plotH;
                      const val = Math.round(maxTrendVal * ratio);
                      return (
                        <g key={i}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            stroke="#e7e5e4"
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 8}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-stone-400 text-[10px]"
                          >
                            {val === 0
                              ? '0'
                              : val >= 1_000_000
                                ? `${(val / 1_000_000).toFixed(1).replace('.0', '')} jt`
                                : `${Math.round(val / 1000)} rb`}
                          </text>
                        </g>
                      );
                    })}

                    {/* Previous period dashed line */}
                    {prevLinePath && (
                      <path
                        d={prevLinePath}
                        fill="none"
                        stroke="#a8a29e"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                    )}

                    {/* Current period area + line */}
                    {currentAreaPath && <path d={currentAreaPath} fill="url(#revGrad)" />}
                    {currentLinePath && (
                      <path d={currentLinePath} fill="none" stroke="#244734" strokeWidth="2.2" />
                    )}

                    {/* Data points & X labels */}
                    {trendData.map((d, idx) => {
                      const x =
                        padL +
                        (trendData.length === 1
                          ? plotW / 2
                          : (idx / (trendData.length - 1)) * plotW);
                      const y = padT + plotH - (d.current / maxTrendVal) * plotH;
                      return (
                        <g key={d.date}>
                          <circle
                            cx={x}
                            cy={y}
                            r="3.5"
                            fill="#ffffff"
                            stroke="#244734"
                            strokeWidth="2"
                          >
                            <title>{`${d.date}: ${formatFullRp(d.current)}`}</title>
                          </circle>
                          <text
                            x={x}
                            y={svgH - 6}
                            textAnchor="middle"
                            className="fill-stone-400 text-[10px]"
                          >
                            {d.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Metode Pembayaran */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <h2 className="text-lg font-serif font-bold text-stone-900">Metode pembayaran</h2>
                  <p className="text-xs text-stone-500">Total transaksi hari ini</p>
                </div>

                <div className="my-5 flex items-center justify-center">
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r={donutR}
                        fill="none"
                        stroke="#f5f5f4"
                        strokeWidth="16"
                      />
                      {paymentBreakdown.count > 0 && (
                        <>
                          <circle
                            cx="70"
                            cy="70"
                            r={donutR}
                            fill="none"
                            stroke="#244734"
                            strokeWidth="16"
                            strokeDasharray={`${qrisDash} ${donutCirc}`}
                            strokeDashoffset="0"
                          />
                          <circle
                            cx="70"
                            cy="70"
                            r={donutR}
                            fill="none"
                            stroke="#d4a36a"
                            strokeWidth="16"
                            strokeDasharray={`${cashDash} ${donutCirc}`}
                            strokeDashoffset={-qrisDash}
                          />
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-2xl font-serif font-bold text-stone-900">
                        {paymentBreakdown.count}
                      </span>
                      <span className="text-[11px] text-stone-500">transaksi</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-100 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                      <span className="w-2 h-2 rounded-full bg-[#d4a36a]" />
                      Tunai
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {formatCompactRp(paymentBreakdown.cashTotal)} · {paymentBreakdown.cashPct}%
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                      <span className="w-2 h-2 rounded-full bg-[#244734]" />
                      QRIS
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {formatCompactRp(paymentBreakdown.qrisTotal)} · {paymentBreakdown.qrisPct}%
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Row: Pesanan Terbaru + Menu Terlaris */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pesanan Terbaru */}
              <div className="lg:col-span-2 bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-serif font-bold text-stone-900">Pesanan terbaru</h2>
                    <p className="text-xs text-stone-500">Aktivitas hari ini</p>
                  </div>
                  <Link
                    href="/kasir"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#244734] hover:underline"
                  >
                    Lihat semua <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="divide-y divide-stone-100">
                  {recentOrders.length === 0 ? (
                    <p className="text-xs text-stone-400 py-6 text-center">Belum ada pesanan masuk.</p>
                  ) : (
                    recentOrders.map((o) => {
                      const isRes = o.order_type === 'reservation';
                      const shortId = o.id.length > 8 ? `#${o.id.slice(0, 8)}` : `#${o.id}`;
                      const statusLabel =
                        o.status === 'pending_payment'
                          ? 'Pesanan Baru'
                          : o.status === 'confirmed'
                            ? 'Terkonfirmasi'
                            : o.status === 'processing'
                              ? 'Diproses'
                              : o.status === 'completed'
                                ? 'Selesai'
                                : 'Dibatalkan';
                      const statusCls =
                        o.status === 'pending_payment'
                          ? 'bg-amber-50 text-amber-800'
                          : o.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800'
                            : o.status === 'cancelled'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-sky-50 text-sky-800';

                      return (
                        <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-600 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-stone-900 truncate">
                                {shortId} · {o.customer_name}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {isRes
                                  ? `Reservasi · ${formatWitaTime(o.created_at)}`
                                  : `${(o.items || []).length} menu · ${o.table_number ? `Meja ${o.table_number}` : 'Tanpa meja'}`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs font-bold text-stone-900">
                              {formatFullRp(o.total_amount)}
                            </span>
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${statusCls}`}>
                              {statusLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Menu Terlaris */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs">
                <div className="mb-4">
                  <h2 className="text-lg font-serif font-bold text-stone-900">Menu terlaris</h2>
                  <p className="text-xs text-stone-500">Bulan ini</p>
                </div>

                <div className="divide-y divide-stone-100">
                  {topMenus.length === 0 ? (
                    <p className="text-xs text-stone-400 py-6 text-center">Belum ada data penjualan bulan ini.</p>
                  ) : (
                    topMenus.map((m, idx) => (
                      <div key={m.name} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-sm font-serif font-bold text-stone-300 w-5 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 truncate">{m.name}</p>
                            <p className="text-[11px] text-stone-500">{m.qty} terjual</p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-stone-500 shrink-0">
                          {m.sharePct}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LAPORAN TRANSAKSI */}
        {activeTab === 'laporan' && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={filterPeriod}
                    onChange={(e) => setFilterPeriod(e.target.value as typeof filterPeriod)}
                    className="appearance-none bg-white border border-stone-200 rounded-xl pl-8 pr-8 py-2 text-xs font-medium text-stone-700 focus:outline-none focus:border-[#244734] cursor-pointer"
                  >
                    <option value="today">Hari ini</option>
                    <option value="week">7 hari terakhir</option>
                    <option value="month">Bulan ini</option>
                    <option value="prev_month">Bulan lalu</option>
                    <option value="custom_month">Pilih bulan lain...</option>
                    <option value="all">Semua waktu</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {filterPeriod === 'custom_month' && (
                  <input
                    type="month"
                    value={selectedMonth}
                    max={monthPrefix}
                    onChange={(e) => {
                      if (e.target.value) setSelectedMonth(e.target.value);
                    }}
                    className="bg-white border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-medium text-stone-700 focus:outline-none focus:border-[#244734] cursor-pointer"
                  />
                )}

                <div className="relative">
                  <select
                    value={filterMethod}
                    onChange={(e) => setFilterMethod(e.target.value as typeof filterMethod)}
                    className="appearance-none bg-white border border-stone-200 rounded-xl pl-3 pr-8 py-2 text-xs font-medium text-stone-700 focus:outline-none focus:border-[#244734] cursor-pointer"
                  >
                    <option value="all">Semua metode</option>
                    <option value="cashier">Tunai</option>
                    <option value="qris">Non-Tunai (QRIS)</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-stone-200 hover:border-stone-300 rounded-xl text-xs font-semibold text-stone-800 shadow-xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor laporan
              </button>
            </div>

            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#244734] flex items-center justify-center shrink-0">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-stone-500">Total pendapatan</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5">
                    {formatCompactRp(reportSummary.total)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {reportOrders.length} transaksi tercatat
                  </p>
                </div>
              </div>

              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-stone-500">Total tunai</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5">
                    {formatCompactRp(reportSummary.cash)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {reportSummary.cashPct}% dari pendapatan
                  </p>
                </div>
              </div>

              <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-stone-500">Total non - tunai</p>
                  <p className="text-2xl font-serif font-bold text-stone-900 mt-0.5">
                    {formatCompactRp(reportSummary.qris)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {reportSummary.qrisPct}% dari pendapatan
                  </p>
                </div>
              </div>
            </div>

            {/* Rincian Transaksi Harian */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs">
              <div className="mb-4">
                <h2 className="text-lg font-serif font-bold text-stone-900">Rincian transaksi harian</h2>
                <p className="text-xs text-stone-500">Rekap seluruh shift dan metode pembayaran</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAF9F6] text-[10px] font-bold tracking-wider text-stone-400 uppercase border-b border-stone-200/70">
                      <th className="py-3 px-4">TANGGAL</th>
                      <th className="py-3 px-4">TOTAL TRANSAKSI</th>
                      <th className="py-3 px-4">TUNAI</th>
                      <th className="py-3 px-4">NON-TUNAI</th>
                      <th className="py-3 px-4">TOTAL PENDAPATAN</th>
                      <th className="py-3 px-4">PERUBAHAN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-xs">
                    {dailyRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-stone-400">
                          Tidak ada transaksi pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      dailyRows.map((row) => (
                        <tr key={row.date} className="hover:bg-stone-50/70 transition">
                          <td className="py-3.5 px-4 font-semibold text-stone-800">
                            {formatShortDateId(row.date)}
                          </td>
                          <td className="py-3.5 px-4 text-stone-700">{row.count}</td>
                          <td className="py-3.5 px-4 text-stone-800 font-medium">
                            {formatFullRp(row.cash)}
                          </td>
                          <td className="py-3.5 px-4 text-stone-800 font-medium">
                            {formatFullRp(row.qris)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-stone-900">
                            {formatFullRp(row.total)}
                          </td>
                          <td className="py-3.5 px-4">
                            {row.changePct === null ? (
                              <span className="text-stone-400">-</span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${row.changePct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                              >
                                {row.changePct >= 0 ? (
                                  <TrendingUp className="w-3.5 h-3.5" />
                                ) : (
                                  <TrendingDown className="w-3.5 h-3.5" />
                                )}
                                {row.changePct >= 0 ? '+' : ''}
                                {row.changePct.toFixed(1).replace('.', ',')}%
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: KEAMANAN & AKSES */}
        {activeTab === 'keamanan' && (
          <div className="bg-white border border-stone-200/80 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#244734] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-serif font-bold text-stone-900">Pengaturan Password Akses</h2>
                <p className="text-xs text-stone-500">
                  Kelola password login untuk Shift Pagi, Shift Malam, dan Admin Owner.
                </p>
              </div>
            </div>

            {pwdFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${pwdFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
              >
                <Check className="w-4 h-4 shrink-0" />
                {pwdFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    shift: 'Shift Pagi' as const,
                    val: pagiPwd,
                    setVal: setPagiPwd,
                    show: showPagiPwd,
                    setShow: setShowPagiPwd,
                  },
                  {
                    shift: 'Shift Malam' as const,
                    val: malamPwd,
                    setVal: setMalamPwd,
                    show: showMalamPwd,
                    setShow: setShowMalamPwd,
                  },
                  {
                    shift: 'Admin Owner' as const,
                    val: ownerPwd,
                    setVal: setOwnerPwd,
                    show: showOwnerPwd,
                    setShow: setShowOwnerPwd,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.shift}
                  className="border border-stone-200 rounded-xl p-4 space-y-3 bg-[#FAF9F6]/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#244734]" />
                      {item.shift}
                    </span>
                    {staffMeta?.[item.shift]?.isCustom && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        Kustom
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={item.show ? 'text' : 'password'}
                      value={item.val}
                      onChange={(e) => item.setVal(e.target.value)}
                      placeholder="Password baru (min 4 karakter)"
                      className="w-full bg-white border border-stone-200 rounded-lg pl-3 pr-9 py-2 text-xs focus:outline-none focus:border-[#244734]"
                    />
                    <button
                      type="button"
                      onClick={() => item.setShow(!item.show)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      {item.show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={savingShift === item.shift}
                    onClick={() => handleSaveKasirPassword(item.shift)}
                    className="w-full py-2 rounded-lg bg-[#244734] hover:bg-[#1c3829] text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {savingShift === item.shift ? 'Menyimpan...' : 'Simpan Password'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function AdminOwnerDashboard() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF9F6]" />}>
      <AdminOwnerDashboardContent />
    </Suspense>
  );
}
