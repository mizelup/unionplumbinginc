import type { Specialty } from '../types/employee';

export const specialtyLabels: Record<Specialty, string> = {
  plumber: 'Plomero',
  boiler_technician: 'Técnico de boiler',
  gas: 'Gas',
  camera: 'Cámara',
  jet_service: 'Jet service',
  backflow: 'Backflow',
  snake: 'Snake',
};

export const specialtyList = Object.keys(specialtyLabels) as Specialty[];