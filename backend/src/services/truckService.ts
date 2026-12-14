import { TruckModel } from '../models/Truck';

export const truckService = {
  list: () => TruckModel.findAll(),
};