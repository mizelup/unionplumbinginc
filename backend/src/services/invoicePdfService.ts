import { InvoicePartyModel } from '../models/InvoiceParty';
import type { Role } from '../models/User';
import { buildInvoicePdf, type InvoicePdfData } from '../utils/invoicePdf';
import { invoiceService } from './invoiceService';

interface Actor { id: string; role: Role }

const STATUS_LABEL = { pending: 'Pendiente', overdue: 'Vencida', paid: 'Pagada', assigned: 'Asignada' } as const;
const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, '0')}`;

export const invoicePdfService = {
  // Lanza 404 si la factura no existe o el usuario no puede verla (mismas reglas que ver la factura)
  async create(id: string, actor: Actor) {
    const inv = await invoiceService.get(id, actor);
    const p = await InvoicePartyModel.forOrder(inv.order_id);

    const party = !p ? null : p.service_mode === 'normal'
      ? {
          name: p.property_name ?? p.contact_name,
          contact: p.property_name ? p.contact_name : null,
          address: [p.address, p.door_number && `Puerta ${p.door_number}`].filter(Boolean).join(', ') || null,
          phone: p.phone, email: p.email,
        }
      : { name: p.sub_company, contact: p.sub_by, address: p.sub_address, phone: p.sub_phone, email: null };

    const data: InvoicePdfData = {
      code: code('FAC', inv.number),
      kind: inv.kind,
      statusLabel: STATUS_LABEL[inv.status],
      orderCode: code('WO', inv.order_number),
      orderName: inv.order_name,
      place: inv.place,
      orderGroup: inv.order_group_name,
      issuedAt: inv.issued_at,
      dueDate: inv.due_date,
      paidAt: inv.paid_at,
      amount: inv.amount,
      hours: inv.hours,
      assignedTo: inv.group_name,
      assignedAt: inv.assigned_at,
      items: inv.items,
      // la ganancia es interna: solo el administrador la ve
      profit: actor.role === 'admin' && inv.kind === 'materials' && inv.status === 'assigned' ? inv.profit : null,
      party: inv.kind === 'customer' ? party : null,
    };
    return { filename: `${data.code}.pdf`, doc: buildInvoicePdf(data) };
  },
};
