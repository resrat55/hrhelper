import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin,
  ShieldCheck,
  Radio,
  RefreshCw,
  AlertTriangle,
  Lock,
  ExternalLink,
  CheckCircle2,
  Smartphone,
  Building2,
  Sliders,
  Compass,
  ArrowRight,
  Monitor,
} from 'lucide-react';
import {
  fetchPhoneGeoSessionApi,
  verifyPhoneLocationViaApi,
  resetPhoneGeoSessionApi,
  PhoneGeoSessionData,
} from '../apiClient';
import { OFFICE_CONFIG, SIMULATED_COORDINATES } from '../config/geofenceConfig';
import {
  getCurrentDeviceLocation,
  evaluateGeofence,
  formatDistance,
  DeviceCoordinates,
} from '../utils/geofence';

interface MobileGeoVerificationViewProps {
  sessionId: string;
  employeeName?: string;
  onExit?: () => void;
}

export default function MobileGeoVerificationView({
  sessionId,
  employeeName: fallbackName,
  onExit,
}: MobileGeoVerificationViewProps) {
  const [session, setSession] = useState<PhoneGeoSessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [phoneCoords, setPhoneCoords] = useState<DeviceCoordinates | null>(null);
  const [status, setStatus] = useState<
    'idle' | 'locating' | 'inside' | 'outside' | 'low_accuracy' | 'expired' | 'error'
  >('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [showSimControls, setShowSimControls] = useState(false);

  // Load session from server
  const loadSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchPhoneGeoSessionApi(sessionId);
      if (res.success && res.session) {
        setSession(res.session);
        if (res.session.status === 'verified') {
          setStatus('inside');
        } else if (res.session.status === 'outside') {
          setStatus('outside');
        } else if (res.session.status === 'low_accuracy') {
          setStatus('low_accuracy');
        } else if (res.session.status === 'expired') {
          setStatus('expired');
        } else {
          setStatus('idle');
        }
      } else {
        setStatus('expired');
        setErrorMessage(res.message || 'QR session has expired or is invalid.');
      }
    } catch (err: any) {
      setStatus('error');
      setErrorMessage(err.message || 'Could not connect to server.');
    } finally {
      setIsLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Execute verification on the phone
  const handleVerifyLocation = async (simulated?: {
    latitude: number;
    longitude: number;
    accuracy: number;
  }) => {
    setIsVerifying(true);
    setStatus('locating');
    setErrorMessage('');

    try {
      let coords: DeviceCoordinates;

      if (simulated) {
        coords = {
          latitude: simulated.latitude,
          longitude: simulated.longitude,
          accuracy: simulated.accuracy,
          timestamp: Date.now(),
        };
        await new Promise((r) => setTimeout(r, 600));
      } else {
        // High accuracy GPS from smartphone hardware
        coords = await getCurrentDeviceLocation(OFFICE_CONFIG.gpsTimeoutMs);
      }

      setPhoneCoords(coords);

      // 1. Client Haversine check
      const clientResult = evaluateGeofence(
        coords.latitude,
        coords.longitude,
        coords.accuracy,
        OFFICE_CONFIG
      );

      // 2. Submit to backend session endpoint
      const res = await verifyPhoneLocationViaApi(sessionId, {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        deviceInfo: `${navigator.userAgent.includes('iPhone') ? 'Apple iPhone' : navigator.userAgent.includes('Android') ? 'Android Phone' : 'Mobile Browser'}`,
      });

      if (res.session) {
        setSession(res.session);
      }

      if (res.verified && res.status === 'inside') {
        setStatus('inside');
      } else if (res.status === 'low_accuracy') {
        setStatus('low_accuracy');
        setErrorMessage(res.message || 'GPS accuracy is too weak.');
      } else if (res.status === 'outside') {
        setStatus('outside');
        setErrorMessage(res.message || 'You are outside the office perimeter.');
      } else if (
        clientResult.status === 'inside' ||
        clientResult.status === 'outside' ||
        clientResult.status === 'low_accuracy'
      ) {
        setStatus(clientResult.status);
      } else {
        setStatus('error');
        setErrorMessage(clientResult.message || 'Location verification failed.');
      }
    } catch (err: any) {
      console.warn('Mobile GPS error:', err);
      if (err.code === 'permission_denied') {
        setErrorMessage('Location permission was denied. Please allow location access in your mobile browser settings.');
        setStatus('error');
      } else if (err.code === 'low_accuracy') {
        setStatus('low_accuracy');
        setErrorMessage(err.message || 'GPS signal too weak.');
      } else {
        setStatus('error');
        setErrorMessage(err.message || 'Failed to acquire phone GPS coordinates.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const displayName = session?.employeeName || fallbackName || 'Staff Member';

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 sm:p-6" id="mobile-geo-verifier-root">
      {/* Top Header */}
      <header className="max-w-md w-full mx-auto pt-3 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-white text-base">ChronosPay</span>
              <span className="text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                Phone GPS
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Mobile Location Verification</p>
          </div>
        </div>

        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="text-xs text-slate-400 hover:text-white px-3 py-1.5 bg-slate-800 rounded-xl transition cursor-pointer"
          >
            Exit
          </button>
        )}
      </header>

      {/* Main Verification Card */}
      <main className="max-w-md w-full mx-auto my-auto py-4">
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 shadow-2xl backdrop-blur-md space-y-5">
          {/* Target Office Card */}
          <div className="bg-slate-900/80 border border-slate-700/60 rounded-2xl p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-400 shrink-0 mt-0.5">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Office Target
                </span>
                <h3 className="font-bold text-slate-200 text-xs sm:text-sm">
                  {OFFICE_CONFIG.name}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {OFFICE_CONFIG.address}
                </p>
                <div className="flex items-center gap-2 mt-1.5 font-mono text-[10px] text-slate-400">
                  <span>Perimeter: {OFFICE_CONFIG.allowedRadiusMeters}m</span>
                  <span>•</span>
                  <span>Max Accuracy: ±{OFFICE_CONFIG.maxGpsAccuracyMeters}m</span>
                </div>
              </div>
            </div>
            <a
              href={OFFICE_CONFIG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-400 hover:text-indigo-300 p-1.5 hover:bg-slate-800 rounded-lg transition shrink-0"
              title="View on Google Maps"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Employee Identity Confirmation */}
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-slate-400">
              Verifying for: <strong className="text-white">{displayName}</strong>
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Session: {sessionId.slice(0, 14)}...
            </span>
          </div>

          {/* ===================== STATE 1: IDLE / READY TO VERIFY ===================== */}
          {status === 'idle' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-4 space-y-4"
            >
              <div className="w-20 h-20 rounded-full bg-indigo-500/10 border-2 border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400">
                <MapPin className="w-10 h-10 animate-bounce" />
              </div>

              <div>
                <h4 className="font-extrabold text-white text-base">
                  Verify Your Phone's Location
                </h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1 leading-relaxed">
                  Tap below to scan your smartphone's real-time GPS coordinates. If you are inside the office radius ({OFFICE_CONFIG.allowedRadiusMeters}m), your PC screen will unlock automatically!
                </p>
              </div>

              <button
                type="button"
                id="mobile-verify-button"
                onClick={() => handleVerifyLocation()}
                disabled={isVerifying}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm rounded-2xl shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2 cursor-pointer active:scale-98"
              >
                <Radio className="w-5 h-5 animate-pulse" />
                <span>Verify My Current Location</span>
              </button>
            </motion.div>
          )}

          {/* ===================== STATE 2: LOCATING / LOADING ===================== */}
          {status === 'locating' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-8 space-y-4"
              id="mobile-locating-state"
            >
              <div className="relative w-24 h-24 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-500/20 animate-ping opacity-75"></div>
                <div className="absolute inset-2 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center text-indigo-400">
                  <Radio className="w-10 h-10 animate-pulse" />
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-white text-base">
                  Capturing Phone GPS...
                </h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1">
                  Requesting satellite location fix and calculating distance to office coordinates...
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-950/70 border border-indigo-800 text-indigo-300 rounded-full text-[11px] font-semibold">
                <Compass className="w-3.5 h-3.5 animate-spin" />
                <span>Haversine distance calculation in progress</span>
              </div>
            </motion.div>
          )}

          {/* ===================== STATE 3: SUCCESS (INSIDE OFFICE) ===================== */}
          {status === 'inside' && session && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-4 space-y-4"
              id="mobile-success-state"
            >
              <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mx-auto text-emerald-400 shadow-lg shadow-emerald-500/20">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                  Location Verified Inside Office Area
                </span>
                <h4 className="font-extrabold text-white text-lg mt-1">
                  {Math.round(session.distanceMeters || 0)}m from office
                </h4>
                <p className="text-xs text-emerald-300/90 font-medium max-w-xs mx-auto mt-1">
                  Your phone is inside the {OFFICE_CONFIG.allowedRadiusMeters}m office radius. Signal accuracy: ±{Math.round(session.accuracy || 10)}m.
                </p>
              </div>

              {/* PC Unlocked Notification Banner */}
              <div className="bg-emerald-950/70 border-2 border-emerald-500/40 rounded-2xl p-4 text-left space-y-2">
                <div className="flex items-center gap-2.5 text-emerald-300 font-bold text-xs">
                  <Monitor className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>PC Attendance Sheet Unlocked!</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Your computer browser has detected this verification and unlocked the Attendance Sheet automatically. You can now complete your shift entry on your PC!
                </p>
                <div className="font-mono text-[10px] text-emerald-400/80 pt-1 border-t border-emerald-900/60 flex justify-between">
                  <span>GPS Stamp: {session.coordinates?.latitude.toFixed(5)}, {session.coordinates?.longitude.toFixed(5)}</span>
                  <span>✓ Signed</span>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleVerifyLocation()}
                  disabled={isVerifying}
                  className="w-full py-2.5 bg-slate-700/80 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
                  <span>Re-scan Location</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* ===================== STATE 4: OUTSIDE OFFICE ===================== */}
          {status === 'outside' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-4 space-y-4"
              id="mobile-outside-state"
            >
              <div className="w-16 h-16 rounded-full bg-rose-500/20 border-2 border-rose-400 flex items-center justify-center mx-auto text-rose-400">
                <Lock className="w-8 h-8" />
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 block">
                  Outside Office Perimeter
                </span>
                <h4 className="font-extrabold text-white text-base mt-1">
                  You are {formatDistance(session?.distanceMeters || 0)} away
                </h4>
                <p className="text-xs text-rose-300/80 max-w-xs mx-auto mt-1">
                  You must be within <strong className="text-white">{OFFICE_CONFIG.allowedRadiusMeters} meters</strong> of the office coordinates to mark attendance.
                </p>
              </div>

              <div className="bg-slate-900/90 border border-rose-500/30 rounded-2xl p-3.5 text-left text-xs space-y-2">
                <div className="flex justify-between text-slate-400">
                  <span>Allowed Radius:</span>
                  <span className="text-emerald-400 font-bold">≤ {OFFICE_CONFIG.allowedRadiusMeters}m</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Your Current Distance:</span>
                  <span className="text-rose-400 font-bold font-mono">
                    {Math.round(session?.distanceMeters || 0)} meters
                  </span>
                </div>
                {phoneCoords && (
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>Phone GPS Accuracy:</span>
                    <span>±{Math.round(phoneCoords.accuracy)}m</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleVerifyLocation()}
                  disabled={isVerifying}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                  <span>Retry Location on Phone</span>
                </button>
                <a
                  href={OFFICE_CONFIG.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5"
                >
                  <span>View Office Location on Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </motion.div>
          )}

          {/* ===================== STATE 5: LOW GPS ACCURACY ===================== */}
          {status === 'low_accuracy' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-4 space-y-4"
              id="mobile-low-accuracy-state"
            >
              <div className="w-16 h-16 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center mx-auto text-amber-400">
                <AlertTriangle className="w-8 h-8" />
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
                  Weak GPS Accuracy
                </span>
                <h4 className="font-extrabold text-white text-base mt-1">
                  Accuracy: ±{Math.round(session?.accuracy || phoneCoords?.accuracy || 0)} meters
                </h4>
                <p className="text-xs text-amber-200/80 max-w-xs mx-auto mt-1">
                  GPS signals with accuracy worse than <strong className="text-white">{OFFICE_CONFIG.maxGpsAccuracyMeters}m</strong> are rejected to prevent inaccurate submissions.
                </p>
              </div>

              <div className="bg-slate-900/80 border border-amber-500/30 rounded-2xl p-3.5 text-left text-xs text-slate-300 space-y-1.5">
                <span className="font-bold text-amber-300 block">Tips to improve signal:</span>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400">
                  <li>Step near an outdoor window or into an open area.</li>
                  <li>Enable <strong>Precise / High Accuracy Location</strong> in phone settings.</li>
                  <li>Turn on Wi-Fi (helps phone triangulate indoor position).</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleVerifyLocation()}
                disabled={isVerifying}
                className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                <span>Retry High-Accuracy GPS</span>
              </button>
            </motion.div>
          )}

          {/* ===================== STATE 6: EXPIRED / ERROR ===================== */}
          {(status === 'expired' || status === 'error') && (
            <div className="text-center py-6 space-y-4" id="mobile-error-state">
              <div className="w-16 h-16 rounded-full bg-slate-700 flex items-center justify-center mx-auto text-amber-400">
                <AlertTriangle className="w-8 h-8" />
              </div>

              <div>
                <h4 className="font-extrabold text-white text-base">
                  {status === 'expired' ? 'QR Session Expired' : 'Verification Issue'}
                </h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1">
                  {errorMessage || 'Please generate a fresh QR code on your PC screen and scan again.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadSession()}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Check Session Again</span>
              </button>
            </div>
          )}

          {/* ===================== TESTING & SIMULATION CONTROLS ===================== */}
          <div className="border-t border-slate-700/60 pt-3">
            <button
              type="button"
              onClick={() => setShowSimControls((p) => !p)}
              className="text-[11px] font-bold text-slate-400 hover:text-slate-200 flex items-center gap-1 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              <span>{showSimControls ? 'Hide' : 'Show'} Testing Simulation Presets</span>
            </button>

            <AnimatePresence>
              {showSimControls && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2.5 p-3 bg-slate-900/90 border border-slate-700/60 rounded-xl space-y-2 overflow-hidden text-[11px]"
                >
                  <p className="text-slate-400 text-[10px]">
                    Test the phone verification behavior without being physically at the office:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerifyLocation(SIMULATED_COORDINATES.insideOffice)}
                      className="px-2.5 py-2 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div>📍 Simulate At Office</div>
                      <div className="text-[9px] text-emerald-400 font-normal">12m away (Inside)</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyLocation(SIMULATED_COORDINATES.outsideOffice)}
                      className="px-2.5 py-2 bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div>🚫 Simulate Outside</div>
                      <div className="text-[9px] text-rose-400 font-normal">240m away (Blocked)</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyLocation(SIMULATED_COORDINATES.weakSignal)}
                      className="px-2.5 py-2 bg-amber-950/80 hover:bg-amber-900 border border-amber-700/60 text-amber-200 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div>⚠️ Simulate Weak GPS</div>
                      <div className="text-[9px] text-amber-400 font-normal">±85m (&gt;50m)</div>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-md w-auto mx-auto pb-3 text-center text-[10px] text-slate-500">
        ChronosPay Geofenced Attendance • High-Accuracy Phone GPS Verification
      </footer>
    </div>
  );
}
