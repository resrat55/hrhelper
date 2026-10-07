/**
 * Geofence & Geolocation Helper Utility
 * 
 * Provides:
 * 1. Haversine distance computation in meters
 * 2. GPS accuracy validation (enforcing <= 50m)
 * 3. High-accuracy device GPS acquisition with comprehensive error handling
 * 4. Geofence evaluation against configured office coordinates
 */

import { OFFICE_CONFIG, OfficeLocationConfig } from '../config/geofenceConfig';

export interface DeviceCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  speed?: number | null;
  heading?: number | null;
  timestamp: number;
}

export type GeofenceStatus =
  | 'idle'
  | 'locating'
  | 'inside'
  | 'outside'
  | 'low_accuracy'
  | 'permission_denied'
  | 'gps_unavailable'
  | 'timeout'
  | 'unsupported'
  | 'error';

export interface GeofenceVerificationResult {
  status: GeofenceStatus;
  isInside: boolean;
  distanceMeters: number;
  allowedRadiusMeters: number;
  accuracyMeters: number;
  userCoordinates?: {
    latitude: number;
    longitude: number;
  };
  officeCoordinates: {
    latitude: number;
    longitude: number;
  };
  officeName: string;
  message: string;
  timestamp: number;
  serverVerified?: boolean;
}

/**
 * Computes great-circle distance between two geographic coordinates
 * using the Haversine formula.
 * Earth mean radius R = 6,371,000 meters.
 *
 * @param lat1 Latitude of first point in decimal degrees
 * @param lon1 Longitude of first point in decimal degrees
 * @param lat2 Latitude of second point in decimal degrees
 * @param lon2 Longitude of second point in decimal degrees
 * @returns Distance in meters (rounded to 1 decimal place)
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const EARTH_RADIUS_METERS = 6371000; // Mean Earth radius in meters

  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaPhi = toRadians(lat2 - lat1);
  const deltaLambda = toRadians(lon2 - lon1);

  const sinDeltaPhiHalf = Math.sin(deltaPhi / 2);
  const sinDeltaLambdaHalf = Math.sin(deltaLambda / 2);

  const a =
    sinDeltaPhiHalf * sinDeltaPhiHalf +
    Math.cos(phi1) * Math.cos(phi2) * sinDeltaLambdaHalf * sinDeltaLambdaHalf;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = EARTH_RADIUS_METERS * c;
  return Math.round(distance * 10) / 10;
}

/**
 * Validates GPS accuracy against maximum allowed threshold.
 * Rejects fixes where accuracy radius > threshold.
 */
export function validateGpsAccuracy(
  accuracyMeters: number,
  maxAllowed = OFFICE_CONFIG.maxGpsAccuracyMeters
): {
  isValid: boolean;
  accuracy: number;
  threshold: number;
  message?: string;
} {
  const roundedAccuracy = Math.round(accuracyMeters * 10) / 10;
  if (roundedAccuracy > maxAllowed) {
    return {
      isValid: false,
      accuracy: roundedAccuracy,
      threshold: maxAllowed,
      message: `GPS signal accuracy is ±${roundedAccuracy}m (required: ±${maxAllowed}m or better). Please step outside or enable High Accuracy mode.`,
    };
  }

  return {
    isValid: true,
    accuracy: roundedAccuracy,
    threshold: maxAllowed,
  };
}

/**
 * Retrieves the current device position using the Geolocation API
 * with high accuracy enabled.
 */
export function getCurrentDeviceLocation(
  timeoutMs = OFFICE_CONFIG.gpsTimeoutMs
): Promise<DeviceCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      const err = new Error('Geolocation is not supported by your current browser.');
      (err as any).code = 'UNSUPPORTED';
      return reject(err);
    }

    const options: PositionOptions = {
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 0, // Force fresh real-time satellite / cell GPS fix
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (geoError) => {
        let errorType: GeofenceStatus = 'error';
        let customMessage = 'Failed to acquire location.';

        switch (geoError.code) {
          case geoError.PERMISSION_DENIED:
            errorType = 'permission_denied';
            customMessage =
              'Location permission was denied. Please allow location access in your browser or device settings to mark attendance.';
            break;
          case geoError.POSITION_UNAVAILABLE:
            errorType = 'gps_unavailable';
            customMessage =
              'GPS or location signal is unavailable. Please ensure your device GPS is turned on and high-accuracy mode is enabled.';
            break;
          case geoError.TIMEOUT:
            errorType = 'timeout';
            customMessage =
              'Location request timed out. Please step into an open space or enable High Accuracy GPS and try again.';
            break;
          default:
            errorType = 'error';
            customMessage = geoError.message || 'An unknown location error occurred.';
            break;
        }

        const err = new Error(customMessage);
        (err as any).code = errorType;
        (err as any).originalCode = geoError.code;
        reject(err);
      },
      options
    );
  });
}

/**
 * Evaluates coordinates against office geofence and accuracy rules.
 */
export function evaluateGeofence(
  userLat: number,
  userLon: number,
  accuracyMeters: number,
  config: OfficeLocationConfig = OFFICE_CONFIG
): GeofenceVerificationResult {
  const accuracyCheck = validateGpsAccuracy(accuracyMeters, config.maxGpsAccuracyMeters);

  const distance = calculateHaversineDistanceMeters(
    userLat,
    userLon,
    config.latitude,
    config.longitude
  );

  const isInside = distance <= config.allowedRadiusMeters;

  // If GPS accuracy is insufficient, flag low accuracy
  if (!accuracyCheck.isValid) {
    return {
      status: 'low_accuracy',
      isInside: false,
      distanceMeters: distance,
      allowedRadiusMeters: config.allowedRadiusMeters,
      accuracyMeters: accuracyCheck.accuracy,
      userCoordinates: { latitude: userLat, longitude: userLon },
      officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
      officeName: config.name,
      message: accuracyCheck.message || 'GPS accuracy is insufficient.',
      timestamp: Date.now(),
    };
  }

  if (isInside) {
    return {
      status: 'inside',
      isInside: true,
      distanceMeters: distance,
      allowedRadiusMeters: config.allowedRadiusMeters,
      accuracyMeters: accuracyCheck.accuracy,
      userCoordinates: { latitude: userLat, longitude: userLon },
      officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
      officeName: config.name,
      message: `You are within the office perimeter (${formatDistance(distance)} from center). Attendance Sheet unlocked.`,
      timestamp: Date.now(),
    };
  }

  return {
    status: 'outside',
    isInside: false,
    distanceMeters: distance,
    allowedRadiusMeters: config.allowedRadiusMeters,
    accuracyMeters: accuracyCheck.accuracy,
    userCoordinates: { latitude: userLat, longitude: userLon },
    officeCoordinates: { latitude: config.latitude, longitude: config.longitude },
    officeName: config.name,
    message: `You are ${formatDistance(distance)} away from the office. You must be within ${config.allowedRadiusMeters} meters to mark attendance.`,
    timestamp: Date.now(),
  };
}

/**
 * Helper to format distance nicely (e.g. 18 m or 1.4 km)
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} meters`;
  }
  const km = (meters / 1000).toFixed(2);
  return `${km} km`;
}
