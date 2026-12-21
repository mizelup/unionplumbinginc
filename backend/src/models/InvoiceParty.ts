import { pool } from '../config/db';

// Datos de la propiedad (o subcontratista) a la que se factura una orden
export const InvoicePartyModel = {
  async forOrder(orderId: string) {
    const { rows } = await pool.query<{
      service_mode: string;
      property_name: string | null; contact_name: string | null; phone: string | null; email: string | null;
      address: string | null; door_number: string | null;
      sub_company: string | null; sub_by: string | null; sub_phone: string | null; sub_address: string | null;
    }>(
      `SELECT wo.service_mode, c.property_name, c.contact_name, c.phone, c.email, c.address, c.door_number,
              wo.sub_company, wo.sub_by, wo.sub_phone, wo.sub_address
       FROM work_orders wo LEFT JOIN customers c ON c.id = wo.customer_id
       WHERE wo.id = $1::uuid`,
      [orderId],
    );
    return rows[0] ?? null;
  },
};
