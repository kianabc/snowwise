export type Resort = {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  /** Mid-mountain elevation in metres. The forecast is downscaled to this height. */
  elevationM: number;
};

// Coordinates and mid-mountain elevations are approximate.
export const RESORTS: Resort[] = [
  { id: 'alta', name: 'Alta', region: 'Utah', lat: 40.5884, lon: -111.6386, elevationM: 2926 },
  { id: 'snowbird', name: 'Snowbird', region: 'Utah', lat: 40.583, lon: -111.6556, elevationM: 2865 },
  { id: 'brighton', name: 'Brighton', region: 'Utah', lat: 40.598, lon: -111.5832, elevationM: 2896 },
  { id: 'solitude', name: 'Solitude', region: 'Utah', lat: 40.6199, lon: -111.5919, elevationM: 2804 },
  { id: 'parkcity', name: 'Park City', region: 'Utah', lat: 40.6514, lon: -111.508, elevationM: 2560 },
  { id: 'deervalley', name: 'Deer Valley', region: 'Utah', lat: 40.6374, lon: -111.4783, elevationM: 2438 },
  { id: 'snowbasin', name: 'Snowbasin', region: 'Utah', lat: 41.216, lon: -111.8569, elevationM: 2408 },
  { id: 'powdermtn', name: 'Powder Mountain', region: 'Utah', lat: 41.379, lon: -111.7807, elevationM: 2560 },
  { id: 'sundance', name: 'Sundance', region: 'Utah', lat: 40.3925, lon: -111.588, elevationM: 2195 },
  { id: 'jackson', name: 'Jackson Hole', region: 'Wyoming', lat: 43.5875, lon: -110.8279, elevationM: 2560 },
  { id: 'bigsky', name: 'Big Sky', region: 'Montana', lat: 45.2857, lon: -111.4012, elevationM: 2682 },
  { id: 'sunvalley', name: 'Sun Valley', region: 'Idaho', lat: 43.656, lon: -114.399, elevationM: 2286 },
  { id: 'vail', name: 'Vail', region: 'Colorado', lat: 39.6061, lon: -106.355, elevationM: 2987 },
  { id: 'breck', name: 'Breckenridge', region: 'Colorado', lat: 39.4817, lon: -106.0384, elevationM: 3292 },
  { id: 'snowmass', name: 'Snowmass', region: 'Colorado', lat: 39.2084, lon: -106.949, elevationM: 3048 },
  { id: 'telluride', name: 'Telluride', region: 'Colorado', lat: 37.9375, lon: -107.8123, elevationM: 3200 },
  { id: 'palisades', name: 'Palisades Tahoe', region: 'California', lat: 39.197, lon: -120.2357, elevationM: 2316 },
  { id: 'mammoth', name: 'Mammoth', region: 'California', lat: 37.6308, lon: -119.0326, elevationM: 2896 },
  { id: 'whistler', name: 'Whistler', region: 'British Columbia', lat: 50.1163, lon: -122.9574, elevationM: 1524 },
];
