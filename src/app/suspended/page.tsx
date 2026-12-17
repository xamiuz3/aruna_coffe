import React from 'react';
import { Lock } from 'lucide-react';

export default function SuspendedPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6] text-stone-900 flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-white border border-stone-200 rounded-3xl p-8 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-bold tracking-[0.16em] text-stone-400 uppercase">
            Akses Ditutup Sementara
          </p>
          <h1 className="text-2xl font-serif font-bold text-stone-900">
            Layanan Dinonaktifkan
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 leading-relaxed">
            Website ini sedang dinonaktifkan sementara oleh pengelola sistem.
            Silakan hubungi tim pengembang untuk penyelesaian administrasi dan
            pengaktifan kembali layanan.
          </p>
        </div>
      </div>
    </main>
  );
}
