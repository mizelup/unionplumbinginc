export interface Place { label: string; lat: number; lng: number }

export interface RouteLeg { distance_km: number; duration_min: number }

export interface RouteOption {
  distance_km: number;
  duration_min: number;            // con tráfico si traffic = true
  delay_min: number;               // minutos extra por tráfico
  free_flow_min: number | null;    // tiempo sin tráfico (solo con tráfico en vivo)
  traffic: boolean;                // true si el tiempo incluye tráfico en vivo
  legs: RouteLeg[];                // un tramo entre cada par de puntos (salida, paradas, destino)
  coordinates: [number, number][]; // [lat, lng]
  instructions?: RouteInstruction[]; // solo si se pidió guía (modo viaje)
  fastest: boolean;
  shortest: boolean;
}

export interface GeoCapabilities { traffic: boolean }

// Orden sugerido para visitar varios lugares: `order` son posiciones en la lista de lugares enviada
export interface PlanOption extends RouteOption { order: number[]; mine: boolean } // mine = el orden en que pusiste los lugares

// Ruta elegida en el mapa y guardada en la orden de trabajo
export interface RoutePlanStop { name: string; address: string; lat?: number; lng?: number }
export interface RoutePlan {
  stops: RoutePlanStop[];   // en orden: salida, paradas, destino (o regreso)
  duration_min: number;
  distance_km: number;
  delay_min: number;        // minutos por tráfico cuando se calculó
  round_trip: boolean;
}

// Indicación paso a paso ("Gira a la izquierda en...")
export interface RouteInstruction {
  offset_m: number;            // metros desde el inicio de la ruta hasta donde se hace la maniobra
  text: string;
  street?: string;
  maneuver?: string;
  point: [number, number];     // [lat, lng]
}
