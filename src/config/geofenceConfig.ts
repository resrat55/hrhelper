/**
 * Geofenced Attendance Configuration
 * 
 * Office target location extracted from Google Maps link:
 * https://maps.app.goo.gl/hMg4TcrJ9mQVkCtJ7
 * Target Coordinates: 23.8773591, 90.3894763 (Dhaka, Bangladesh)
 */

export interface OfficeLocationConfig {
  name: string;
  address: string;
  mapsUrl: string;
  latitude: number;
  longitude: number;
  allowedRadiusMeters: number;
  maxGpsAccuracyMeters: number;
  gpsTimeoutMs: number;
}

export const OFFICE_CONFIG: OfficeLocationConfig = {
  name: 'Headquarters / Corporate Office',
  address: 'Sector 3, Uttara, Dhaka 1230, Bangladesh',
  mapsUrl: 'https://maps.app.goo.gl/hMg4TcrJ9mQVkCtJ7',
  // Extracted coordinates from Google Maps shortlink
  latitude: 23.8773591,
  longitude: 90.3894763,
  // Geofence rules
  allowedRadiusMeters: 100, // Maximum allowed distance in meters
  maxGpsAccuracyMeters: 50,  // Reject GPS fixes with accuracy worse than 50 meters
  gpsTimeoutMs: 15000,       // 15 seconds timeout for high-accuracy GPS fix
};

// Simulation coordinates for testing & demonstration in development / preview
export const SIMULATED_COORDINATES = {
  // Directly inside office (~12 meters from center)
  insideOffice: {
    latitude: 23.877395,
    longitude: 90.389535,
    accuracy: 10,
    label: 'Inside Office (12m away)',
  },
  // Just outside geofence (~240 meters away)
  outsideOffice: {
    latitude: 23.879150,
    longitude: 90.390820,
    accuracy: 18,
    label: 'Outside Geofence (240m away)',
  },
  // Weak GPS fix (accuracy 85 meters > 50m threshold)
  weakSignal: {
    latitude: 23.8773591,
    longitude: 90.3894763,
    accuracy: 85,
    label: 'Low Signal Accuracy (±85m)',
  },
};
