// src/app/api/orders/route.ts
// Server-Side Realtime Order Relay & Shared In-Memory / Supabase Sync
import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_ORDERS } from '@/lib/mock-data';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { Order } from '@/lib/types';

// In-memory server state
declare global {
  // eslint-disable-next-line no-var
  var __aruna_server_orders__: Order[] | undefined;
}

function getServerOrders(): Order[] {
  if (!global.__aruna_server_orders__) {
    global.__aruna_server_orders__ = isSupabaseConfigured ? [] : [...INITIAL_ORDERS];
  }
  return global.__aruna_server_orders__;
}

export async function GET() {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, items:order_items(*)')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return NextResponse.json({ success: true, orders: data }, {
          headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        });
      }
    } catch (err) {
      console.warn('Supabase get orders server error:', err);
    }
    return NextResponse.json({ success: true, orders: [] }, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
    });
  }

  const memoryOrders = getServerOrders();
  return NextResponse.json({ success: true, orders: memoryOrders }, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    }
  });
}

export async function POST(req: NextRequest) {
  try {
    const newOrder: Order = await req.json();
    if (!newOrder || !newOrder.id) {
      return NextResponse.json({ success: false, error: 'Data pesanan tidak valid' }, { status: 400 });
    }

    const currentOrders = getServerOrders();
    // Tambahkan di urutan paling awal jika belum ada
    const existingIndex = currentOrders.findIndex(o => o.id === newOrder.id);
    if (existingIndex >= 0) {
      currentOrders[existingIndex] = { ...currentOrders[existingIndex], ...newOrder };
    } else {
      currentOrders.unshift(newOrder);
    }

    // Jika Supabase aktif, sinkronkan order secara idempoten (hindari duplikasi item)
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: existingOrder } = await supabase
          .from('orders')
          .select('id')
          .eq('id', newOrder.id)
          .maybeSingle();

        await supabase.from('orders').upsert({
          id: newOrder.id,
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
          majoo_recorded: newOrder.majoo_recorded || false,
        }, { onConflict: 'id' });

        if (!existingOrder && newOrder.items && newOrder.items.length > 0) {
          const itemsToInsert = newOrder.items.map(i => ({
            order_id: newOrder.id,
            menu_item_id: i.menu_item_id,
            item_name: i.item_name,
            price: i.price,
            quantity: i.quantity,
            subtotal: i.subtotal,
            selected_variants: i.selected_variants || [],
            notes: i.notes,
          }));
          await supabase.from('order_items').insert(itemsToInsert);
        }
      } catch (sbErr) {
        console.warn('Supabase server relay sync error:', sbErr);
      }
    }

    return NextResponse.json({ success: true, order: newOrder }, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      }
    });
  } catch (err) {
    console.error('Error saving order to server relay:', err);
    return NextResponse.json({ success: false, error: 'Gagal memproses pesanan di server' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, status, majoo_recorded } = await req.json();
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID pesanan wajib disertakan' }, { status: 400 });
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (status !== undefined) updatePayload.status = status;
        if (majoo_recorded !== undefined) updatePayload.majoo_recorded = majoo_recorded;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        await supabase
          .from('orders')
          .update(updatePayload)
          .eq(isUuid ? 'id' : 'order_number', id);
      } catch (sbErr) {
        console.warn('Supabase patch relay error:', sbErr);
      }
    }

    const currentOrders = getServerOrders();
    const index = currentOrders.findIndex(o => o.id === id);
    if (index >= 0) {
      if (status !== undefined) currentOrders[index].status = status;
      if (majoo_recorded !== undefined) currentOrders[index].majoo_recorded = majoo_recorded;
      currentOrders[index].updated_at = new Date().toISOString();
      return NextResponse.json({ success: true, order: currentOrders[index] });
    }

    return NextResponse.json({ success: true, updatedId: id });
  } catch (err) {
    console.error('Error updating order on server relay:', err);
    return NextResponse.json({ success: false, error: 'Gagal memperbarui status di server' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID pesanan wajib disertakan' }, { status: 400 });
    }

    const currentOrders = getServerOrders();
    global.__aruna_server_orders__ = currentOrders.filter(o => o.id !== id);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('order_items').delete().eq('order_id', id);
        await supabase.from('orders').delete().eq('id', id);
      } catch (sbErr) {
        console.warn('Supabase delete order error:', sbErr);
      }
    }

    return NextResponse.json({ success: true, deletedId: id }, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
    });
  } catch (err) {
    console.error('Error deleting order:', err);
    return NextResponse.json({ success: false, error: 'Gagal menghapus pesanan' }, { status: 500 });
  }
}
