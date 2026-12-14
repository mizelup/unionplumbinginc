export interface Truck {
  id: string;
  number: number;
  is_active: boolean;
  owners: { id: string; name: string }[];
}