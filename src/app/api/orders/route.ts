import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_ORDERS } from '@/lib/mock-data';
import { supabaseServer, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server-auth';
import { Order, OrderStatus } from '@/lib/types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES: OrderStatus[] = ['pending_payment', 'confirmed', 'processing', 'completed', 'cancelled'];

declare global {
  var __aruna_server_orders__: Order[] | undefined;
}

function getServerOrders(): Order[] {
  if (!global.__aruna_server_orders__) {
    global.__aruna_server_orders__ = isServerSupabaseConfigured ? [] : [...INITIAL_ORDERS];
  }
  return global.__aruna_server_orders__;
}

export async function GET(req: NextRequest) {
  const singleId = req.nextUrl.searchParams.get('id');

  if (singleId) {
    if (isServerSupabaseConfigured && supabaseServer) {
      const col = UUID_REGEX.test(singleId) ? 'id' : 'order_number';
      const { data, error } = await supabaseServer
        .from('orders')
        .select('*, items:order_items(*)')
        .eq(col, singleId)
        .maybeSingle();
      if (!error && data) {
        return NextResponse.json({ success: true, order: data }, {
          headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
        });
      }
      return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan' }, { status: 404 });
    }
    const found = getServerOrders().find(o => o.id === singleId || o.order_number === singleId);
    if (!found) return NextResponse.json({ success: false, error: 'Pesanan tidak ditemukan' }, { status: 404 });
    return NextResponse.json({ success: true, order: found });
  }

  const session = await verifyAdminSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (isServerSupabaseConfigured && supabaseServer) {
    try {
      const { data, error } = await supabaseServer
        .from('orders')
        .select('*, items:order_items(*)')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return NextResponse.json({ success: true, orders: data }, {
          headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
        });
      }
    } catch (err) {
      console.warn('Supabase get orders server error:', err);
    }
    return NextResponse.json({ success: true, orders: [] }, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  }

  return NextResponse.json({ success: true, orders: getServerOrders() }, {
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  });
}

export async function POST(req: NextRequest) {
  try {
    const newOrder: Order = await req.json();
    if (!newOrder || !newOrder.id || !newOrder.customer_name?.trim()) {
      return NextResponse.json({ success: false, error: 'Data pesanan tidak valid' }, { status: 400 });
    }

    if (newOrder.order_type !== 'dine_in' && newOrder.order_type !== 'reservation') {
      return NextResponse.json({ success: false, error: 'Tipe pesanan tidak valid' }, { status: 400 });
    }
    if (newOrder.payment_method !== 'cashier' && newOrder.payment_method !== 'qris') {
      return NextResponse.json({ success: false, error: 'Metode pembayaran tidak valid' }, { status: 400 });
    }

    const enforcedStatus: OrderStatus = newOrder.payment_method === 'qris' ? 'pending_payment' : 'confirmed';
    newOrder.status = enforcedStatus;

    if (isServerSupabaseConfigured && supabaseServer && newOrder.items && newOrder.items.length > 0) {
      const menuIds = Array.from(new Set(newOrder.items.map(i => i.menu_item_id).filter(Boolean)));
      const { data: dbMenus } = await supabaseServer
        .from('menu_items')
        .select('id, name, price, variants:menu_variants(*)')
        .in('id', menuIds);

      if (dbMenus && dbMenus.length > 0) {
        const menuMap = new Map(dbMenus.map(m => [m.id, m]));
        let recomputedSubtotal = 0;
        newOrder.items = newOrder.items.map(item => {
          const dbMenu = menuMap.get(item.menu_item_id) as {
            id: string;
            name: string;
            price: number;
            variants?: { group_name: string; options: { name: string; extra_price: number }[] }[];
          } | undefined;
          const qty = Math.max(1, Math.min(99, Number(item.quantity) || 1));
          if (!dbMenu) {
            return { ...item, quantity: qty };
          }
          let extraPrice = 0;
          if (item.selected_variants && dbMenu.variants) {
            for (const sv of item.selected_variants) {
              const grp = dbMenu.variants.find(v => v.group_name === sv.group_name);
              const opt = grp?.options?.find(o => o.name === sv.chosen?.name);
              if (opt) extraPrice += Number(opt.extra_price) || 0;
            }
          }
          const unitPrice = Number(dbMenu.price) + extraPrice;
          const lineSubtotal = unitPrice * qty;
          recomputedSubtotal += lineSubtotal;
          return {
            ...item,
            item_name: dbMenu.name,
            price: unitPrice,
            quantity: qty,
            subtotal: lineSubtotal,
          };
        });
        const isReservation = newOrder.order_type === 'reservation';
        const reservationDp = isReservation ? 100000 : 0;
        const tax = isReservation ? 0 : Math.round(recomputedSubtotal * 0.1);
        newOrder.subtotal = isReservation ? reservationDp + recomputedSubtotal : recomputedSubtotal;
        newOrder.total_amount = isReservation ? reservationDp + recomputedSubtotal : Math.ceil((recomputedSubtotal + tax) / 1000) * 1000;
      }
    } else if (newOrder.order_type === 'reservation' && (!newOrder.items || newOrder.items.length === 0) && newOrder.payment_method === 'qris') {
      newOrder.subtotal = 100000;
      newOrder.total_amount = 100000;
    }

    const currentOrders = getServerOrders();
    const existingIndex = currentOrders.findIndex(o => o.id === newOrder.id);
    if (existingIndex >= 0) {
      currentOrders[existingIndex] = { ...currentOrders[existingIndex], ...newOrder };
    } else {
      currentOrders.unshift(newOrder);
    }

    if (isServerSupabaseConfigured && supabaseServer) {
      try {
        const { data: existingOrder } = await supabaseServer
          .from('orders')
          .select('id')
          .eq('id', newOrder.id)
          .maybeSingle();

        await supabaseServer.from('orders').upsert({
          id: newOrder.id,
          order_number: newOrder.order_number,
          table_number: newOrder.table_number,
          customer_name: newOrder.customer_name,
          customer_phone: newOrder.customer_phone,
          order_type: newOrder.order_type,
          reservation_date: newOrder.reservation_date || null,
          guest_count: newOrder.guest_count,
          status: enforcedStatus,
          payment_method: newOrder.payment_method,
          payment_proof_url: newOrder.payment_proof_url,
          subtotal: newOrder.subtotal,
          total_amount: newOrder.total_amount,
          notes: newOrder.notes,
          majoo_recorded: false,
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
          await supabaseServer.from('order_items').insert(itemsToInsert);
        }
      } catch (sbErr) {
        console.warn('Supabase server relay sync error:', sbErr);
      }
    }

    return NextResponse.json({ success: true, order: newOrder }, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (err) {
    console.error('Error saving order to server relay:', err);
    return NextResponse.json({ success: false, error: 'Gagal memproses pesanan di server' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await verifyAdminSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, status, majoo_recorded } = await req.json();
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID pesanan wajib disertakan' }, { status: 400 });
    }
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: 'Status pesanan tidak valid' }, { status: 400 });
    }

    if (isServerSupabaseConfigured && supabaseServer) {
      try {
        const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (status !== undefined) updatePayload.status = status;
        if (majoo_recorded !== undefined) updatePayload.majoo_recorded = Boolean(majoo_recorded);
        const isUuid = UUID_REGEX.test(id);
        await supabaseServer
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
      if (majoo_recorded !== undefined) currentOrders[index].majoo_recorded = Boolean(majoo_recorded);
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
  const session = await verifyAdminSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'ID pesanan wajib disertakan' }, { status: 400 });
    }

    const currentOrders = getServerOrders();
    global.__aruna_server_orders__ = currentOrders.filter(o => o.id !== id);

    if (isServerSupabaseConfigured && supabaseServer) {
      try {
        const col = UUID_REGEX.test(id) ? 'id' : 'order_number';
        if (col === 'id') {
          await supabaseServer.from('order_items').delete().eq('order_id', id);
        }
        await supabaseServer.from('orders').delete().eq(col, id);
      } catch (sbErr) {
        console.warn('Supabase delete order error:', sbErr);
      }
    }

    return NextResponse.json({ success: true, deletedId: id }, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (err) {
    console.error('Error deleting order:', err);
    return NextResponse.json({ success: false, error: 'Gagal menghapus pesanan' }, { status: 500 });
  }
}
