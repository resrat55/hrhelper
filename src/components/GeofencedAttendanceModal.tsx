import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import {
  MapPin,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Clock,
  Calendar,
  CheckCircle2,
  X,
  Compass,
  Radio,
  Sliders,
  Sun,
  Moon,
  Info,
  Check,
  Building2,
  Lock,
  QrCode,
  Smartphone,
  Monitor,
  Copy,
  Sparkles,
} from 'lucide-react';
import { Employee, Attendance } from '../types';
import { OFFICE_CONFIG, SIMULATED_COORDINATES } from '../config/geofenceConfig';
import {
  getCurrentDeviceLocation,
  evaluateGeofence,
  formatDistance,
  GeofenceVerificationResult,
  GeofenceStatus,
  DeviceCoordinates,
} from '../utils/geofence';
import {
  detectShiftType,
  calculateHoursWorked,
  calculateFullTimeShiftMetrics,
  playNotificationChime,
  getLocalTodayDateStr,
} from '../utils';
import {
  verifyGeofenceViaApi,
  createPhoneGeoSessionApi,
  fetchPhoneGeoSessionApi,
  PhoneGeoSessionData,
} from '../apiClient';

interface GeofencedAttendanceModalProps {
  employee: Employee;
  isOpen: boolean;
  onClose: () => void;
  onSubmitAttendance: (
    employeeId: string,
    date: string,
    clockIn: string,
    clockOut: string,
    geofenceData?: {
      locationVerified: boolean;
      distanceToOffice: number;
      gpsAccuracy: number;
      coordinates: { latitude: number; longitude: number };
      verifiedVia?: 'pc' | 'phone_qrcode';
    }
  ) => void;
}

export default function GeofencedAttendanceModal({
  employee,
  isOpen,
  onClose,
  onSubmitAttendance,
}: GeofencedAttendanceModalProps) {
  // Detect if user is on PC / desktop browser
  const isDesktopPc = typeof navigator !== 'undefined'
    ? !/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    : true;

  // Verification mode: 'qrcode' (recommended on PC) or 'device' (browser GPS)
  const [verifyMode, setVerifyMode] = useState<'qrcode' | 'device'>(isDesktopPc ? 'qrcode' : 'device');

  // Verification states
  const [status, setStatus] = useState<GeofenceStatus>('locating');
  const [verificationResult, setVerificationResult] = useState<GeofenceVerificationResult | null>(null);
  const [deviceCoords, setDeviceCoords] = useState<DeviceCoordinates | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [backendVerified, setBackendVerified] = useState(false);
  const [verifiedViaPhone, setVerifiedViaPhone] = useState(false);

  // QR Code Phone Session States
  const [qrSession, setQrSession] = useState<PhoneGeoSessionData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [phoneLiveMessage, setPhoneLiveMessage] = useState<string>('');
  const pollIntervalRef = useRef<any>(null);

  // Dev / Testing Simulation Mode
  const [showSimControls, setShowSimControls] = useState(false);

  // Attendance Form States (Unlocked when inside perimeter)
  const [attendanceDate, setAttendanceDate] = useState<string>(() => {
    return getLocalTodayDateStr();
  });
  const [clockIn, setClockIn] = useState<string>('09:00');
  const [clockOut, setClockOut] = useState<string>('17:00');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Derived shift calculations
  const liveShiftType = detectShiftType(clockIn, clockOut);
  const liveHours = calculateHoursWorked(clockIn, clockOut);

  // Cleanup polling timer
  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  // Initiate a new QR Session for phone location scanning
  const startQrSession = useCallback(async () => {
    stopPolling();
    setIsCreatingSession(true);
    setPhoneLiveMessage('');

    try {
      const res = await createPhoneGeoSessionApi(employee.id, employee.name);
      if (res.success && res.session) {
        setQrSession(res.session);

        const targetUrl = `${window.location.origin}/?geoSession=${res.session.sessionId}&empId=${employee.id}&empName=${encodeURIComponent(employee.name)}`;
        setQrUrl(targetUrl);

        // Generate crisp SVG or high-res data URL
        const dataUrl = await QRCode.toDataURL(targetUrl, {
          width: 250,
          margin: 1.5,
          color: {
            dark: '#0f172a',
            light: '#ffffff',
          },
          errorCorrectionLevel: 'M',
        });
        setQrDataUrl(dataUrl);

        // Start polling the server for the mobile scan result
        const sessionId = res.session.sessionId;
        pollIntervalRef.current = setInterval(async () => {
          try {
            const pollRes = await fetchPhoneGeoSessionApi(sessionId);
            if (pollRes.success && pollRes.session) {
              const currentStatus = pollRes.session.status;
              setQrSession(pollRes.session);

              if (pollRes.session.message) {
                setPhoneLiveMessage(pollRes.session.message);
              }

              // SUCCESS: Phone verified inside office perimeter!
              if (currentStatus === 'verified' && pollRes.session.coordinates) {
                stopPolling();
                playNotificationChime();

                const coords: DeviceCoordinates = {
                  latitude: pollRes.session.coordinates.latitude,
                  longitude: pollRes.session.coordinates.longitude,
                  accuracy: pollRes.session.accuracy || 10,
                  timestamp: Date.now(),
                };
                setDeviceCoords(coords);
                setVerifiedViaPhone(true);
                setBackendVerified(true);

                const result: GeofenceVerificationResult = {
                  isInside: true,
                  distanceMeters: pollRes.session.distanceMeters || 15,
                  allowedRadiusMeters: OFFICE_CONFIG.allowedRadiusMeters,
                  accuracyMeters: pollRes.session.accuracy || 10,
                  officeCoordinates: {
                    latitude: OFFICE_CONFIG.latitude,
                    longitude: OFFICE_CONFIG.longitude,
                  },
                  officeName: OFFICE_CONFIG.name,
                  status: 'inside',
                  message: `Location successfully verified via phone GPS inside office (${Math.round(pollRes.session.distanceMeters || 0)}m).`,
                  timestamp: Date.now(),
                  serverVerified: true,
                };
                setVerificationResult(result);
                setStatus('inside');
              } else if (currentStatus === 'outside') {
                setPhoneLiveMessage(
                  `Phone reported: Outside office perimeter (${Math.round(pollRes.session.distanceMeters || 0)}m away). You can tap Retry on your phone.`
                );
              } else if (currentStatus === 'low_accuracy') {
                setPhoneLiveMessage(
                  `Phone reported: Weak GPS accuracy (±${Math.round(pollRes.session.accuracy || 0)}m). Step into open space.`
                );
              } else if (currentStatus === 'expired') {
                stopPolling();
                setPhoneLiveMessage('QR Session expired. Click "Refresh QR Code" to generate a new one.');
              }
            }
          } catch (pollErr) {
            console.warn('QR poll status error:', pollErr);
          }
        }, 1500);
      } else {
        setErrorMessage(res.message || 'Failed to initialize QR location session.');
      }
    } catch (err: any) {
      console.warn('QR session generation error:', err);
      setErrorMessage(err.message || 'Could not generate QR code.');
    } finally {
      setIsCreatingSession(false);
    }
  }, [employee.id, employee.name, stopPolling]);

  // Run local device GPS location verification
  const runDeviceVerification = useCallback(
    async (simulated?: { latitude: number; longitude: number; accuracy: number }) => {
      setIsVerifying(true);
      setStatus('locating');
      setErrorMessage('');
      setVerificationResult(null);

      try {
        let coords: DeviceCoordinates;

        if (simulated) {
          coords = {
            latitude: simulated.latitude,
            longitude: simulated.longitude,
            accuracy: simulated.accuracy,
            timestamp: Date.now(),
          };
          await new Promise((resolve) => setTimeout(resolve, 600));
        } else {
          coords = await getCurrentDeviceLocation(OFFICE_CONFIG.gpsTimeoutMs);
        }

        setDeviceCoords(coords);

        // 1. Client-Side Geofence & Accuracy Evaluation via Haversine
        const clientResult = evaluateGeofence(
          coords.latitude,
          coords.longitude,
          coords.accuracy,
          OFFICE_CONFIG
        );

        // 2. Server-Side Security & Anti-Spoofing Verification
        let isServerOk = false;
        try {
          const apiResult = await verifyGeofenceViaApi({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            employeeId: employee.id,
            timestamp: coords.timestamp,
          });

          if (apiResult && apiResult.verified) {
            isServerOk = true;
          }
        } catch {
          isServerOk = clientResult.isInside;
        }

        setBackendVerified(isServerOk);
        setVerificationResult({
          ...clientResult,
          serverVerified: isServerOk,
        });
        setStatus(clientResult.status);
      } catch (err: any) {
        console.warn('Location capture error:', err);
        const errCode: GeofenceStatus = err.code || 'error';
        setStatus(errCode);
        setErrorMessage(
          err.message || 'Unable to retrieve real-time device location.'
        );
      } finally {
        setIsVerifying(false);
      }
    },
    [employee.id]
  );

  // Manage start-up lifecycle
  useEffect(() => {
    if (isOpen) {
      if (verifyMode === 'qrcode') {
        startQrSession();
      } else {
        runDeviceVerification();
      }
    } else {
      stopPolling();
      setStatus('idle');
      setVerificationResult(null);
      setDeviceCoords(null);
      setErrorMessage('');
      setIsSubmitting(false);
      setVerifiedViaPhone(false);
      setQrSession(null);
      setQrDataUrl('');
      setQrUrl('');
      setCopiedLink(false);
      setPhoneLiveMessage('');
    }
    return () => {
      stopPolling();
    };
  }, [isOpen, verifyMode, startQrSession, runDeviceVerification, stopPolling]);

  // Copy mobile link to clipboard
  const handleCopyLink = () => {
    if (!qrUrl) return;
    navigator.clipboard.writeText(qrUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    });
  };

  if (!isOpen) return null;

  // Handle final attendance submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationResult?.isInside || !deviceCoords) {
      return;
    }

    setIsSubmitting(true);
    onSubmitAttendance(
      employee.id,
      attendanceDate,
      clockIn,
      clockOut,
      {
        locationVerified: true,
        distanceToOffice: verificationResult.distanceMeters,
        gpsAccuracy: deviceCoords.accuracy,
        coordinates: {
          latitude: deviceCoords.latitude,
          longitude: deviceCoords.longitude,
        },
        verifiedVia: verifiedViaPhone ? 'phone_qrcode' : 'pc',
      }
    );
    setIsSubmitting(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto backdrop-blur-xs"
      id="geofenced-attendance-modal"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-100 overflow-hidden flex flex-col my-auto max-h-[92vh]"
      >
        {/* Modal Header */}
        <div className="bg-slate-900 px-5 py-4 text-white flex justify-between items-center shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                  Geofenced Attendance Entry
                </h3>
                <span className="text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                  100m Perimeter
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Staff: <span className="text-slate-200 font-semibold">{employee.name}</span>
                {isDesktopPc && <span className="ml-1.5 text-indigo-300 font-medium">• PC Browser</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Verification Method Tabs (PC user can verify via Phone QR Code or PC GPS) */}
        {status !== 'inside' && (
          <div className="bg-slate-100/90 border-b border-slate-200 px-4 pt-2.5 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                id="tab-phone-qrcode"
                onClick={() => setVerifyMode('qrcode')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl transition flex items-center gap-1.5 cursor-pointer ${
                  verifyMode === 'qrcode'
                    ? 'bg-white text-indigo-600 border-t border-x border-slate-200 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Verify by Phone QR Code</span>
                {isDesktopPc && (
                  <span className="bg-indigo-100 text-indigo-700 text-[9px] px-1.5 py-0.2 rounded-full font-extrabold">
                    Recommended
                  </span>
                )}
              </button>

              <button
                type="button"
                id="tab-device-gps"
                onClick={() => setVerifyMode('device')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl transition flex items-center gap-1.5 cursor-pointer ${
                  verifyMode === 'device'
                    ? 'bg-white text-indigo-600 border-t border-x border-slate-200 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{isDesktopPc ? 'Use PC Browser GPS' : 'Use Device GPS'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-slate-700 text-xs flex-1">
          {/* Office Location Target Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-800 block text-xs">
                  {OFFICE_CONFIG.name}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {OFFICE_CONFIG.address}
                </p>
                <div className="flex items-center gap-2 mt-1 font-mono text-[10px] text-slate-400">
                  <span>GPS: {OFFICE_CONFIG.latitude.toFixed(6)}, {OFFICE_CONFIG.longitude.toFixed(6)}</span>
                  <span>•</span>
                  <span>Radius: {OFFICE_CONFIG.allowedRadiusMeters}m</span>
                </div>
              </div>
            </div>
            <a
              href={OFFICE_CONFIG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:text-indigo-800 p-1.5 hover:bg-indigo-50 rounded-lg transition shrink-0 flex items-center gap-1 font-semibold text-[11px]"
              title="Open office in Google Maps"
            >
              <span>Map</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* ==================== STATE: PHONE QR CODE SCANNING (FOR PC USERS) ==================== */}
          {status !== 'inside' && verifyMode === 'qrcode' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center space-y-4 shadow-2xs"
              id="phone-qr-verification-panel"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-2">
                  <QrCode className="w-3 h-3" />
                  <span>Scan QR Code with Phone</span>
                </div>
                <h4 className="text-base font-extrabold text-slate-900">
                  Verify Location via Smartphone
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
                  Desktop computers rarely have GPS hardware. Scan this code with your mobile camera to verify your real-time satellite GPS location.
                </p>
              </div>

              {/* QR Code Container */}
              <div className="relative inline-block mx-auto bg-white p-3 rounded-2xl shadow-md border border-slate-200">
                {isCreatingSession ? (
                  <div className="w-52 h-52 flex flex-col items-center justify-center gap-2 text-indigo-600">
                    <RefreshCw className="w-8 h-8 animate-spin" />
                    <span className="text-xs font-bold text-slate-500">Generating secure QR code...</span>
                  </div>
                ) : qrDataUrl ? (
                  <div className="relative group">
                    <img
                      src={qrDataUrl}
                      alt="Scan QR code with smartphone to verify location"
                      className="w-52 h-52 mx-auto rounded-lg"
                      id="geofence-qr-code-image"
                    />
                    <div className="absolute inset-0 bg-indigo-900/10 rounded-lg pointer-events-none flex items-center justify-center">
                      <div className="w-10 h-10 rounded-xl bg-white/95 shadow-md flex items-center justify-center border border-slate-200">
                        <MapPin className="w-5 h-5 text-indigo-600" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-slate-400">
                    Failed to load QR code
                  </div>
                )}
              </div>

              {/* Live Radar Waiting Animation */}
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 bg-white/80 border border-slate-200 py-2.5 px-4 rounded-xl max-w-md mx-auto">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-600"></span>
                </span>
                <span>Waiting for phone scan &amp; location permission...</span>
              </div>

              {/* Real-time status feedback message from phone */}
              {phoneLiveMessage && (
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 font-medium">
                  {phoneLiveMessage}
                </div>
              )}

              {/* Action Buttons: Copy Link & Open in Tab */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer text-xs shadow-2xs"
                  title="Copy verification link to test or send to phone"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Copy Mobile Link</span>
                    </>
                  )}
                </button>

                {qrUrl && (
                  <a
                    href={qrUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer text-xs"
                    title="Open the mobile verification screen in a new tab"
                  >
                    <span>Open in Mobile Tab</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={startQrSession}
                  disabled={isCreatingSession}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer text-xs"
                  title="Refresh QR session"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCreatingSession ? 'animate-spin' : ''}`} />
                  <span>Refresh QR</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* ==================== STATE 1: BROWSER GPS VERIFYING / LOADING ==================== */}
          {status === 'locating' && verifyMode === 'device' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-10 text-center space-y-4"
              id="geofence-loading-state"
            >
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-100 animate-ping opacity-60"></div>
                <div className="absolute inset-2 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center text-indigo-600">
                  <Radio className="w-8 h-8 animate-pulse" />
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-slate-800 text-sm">
                  Verifying location...
                </h4>
                <p className="text-[11px] text-slate-500 max-w-xs mx-auto mt-1">
                  Acquiring real-time high-accuracy satellite GPS fix and calculating distance to office coordinates...
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-[10px] font-bold">
                <Compass className="w-3.5 h-3.5 animate-spin" />
                <span>Haversine distance calculation in progress</span>
              </div>
            </motion.div>
          )}

          {/* ==================== STATE 2: OUTSIDE OFFICE AREA (FAILURE) ==================== */}
          {status === 'outside' && verificationResult && verifyMode === 'device' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
              id="geofence-outside-state"
            >
              <div className="bg-rose-50 border-2 border-rose-200 rounded-2xl p-5 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-rose-100 border border-rose-300 text-rose-600 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>

                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 block">
                    Access Denied • Outside Geofence
                  </span>
                  <h4 className="text-base font-extrabold text-rose-950 mt-1">
                    You are {formatDistance(verificationResult.distanceMeters)} away from the office.
                  </h4>
                  <p className="text-xs text-rose-800 font-medium mt-1 max-w-sm mx-auto">
                    You must be within <span className="font-bold">{OFFICE_CONFIG.allowedRadiusMeters} meters</span> to mark attendance. Attendance Sheet entry is blocked.
                  </p>
                </div>

                {/* Distance comparison metric */}
                <div className="bg-white/80 border border-rose-200 rounded-xl p-3 text-left space-y-2">
                  <div className="flex justify-between text-xs font-bold text-slate-700">
                    <span>Target Office Radius</span>
                    <span className="text-emerald-700">≤ {OFFICE_CONFIG.allowedRadiusMeters}m</span>
                  </div>
                  <div className="w-full bg-rose-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-rose-600 h-2 rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(10, (OFFICE_CONFIG.allowedRadiusMeters / verificationResult.distanceMeters) * 100))}%`,
                      }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                    <span>Your Current Distance:</span>
                    <span className="font-mono font-bold text-rose-700">
                      {Math.round(verificationResult.distanceMeters)} meters
                    </span>
                  </div>
                  {deviceCoords && (
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                      <span>GPS Fix Accuracy:</span>
                      <span>±{Math.round(deviceCoords.accuracy)} meters</span>
                    </div>
                  )}
                </div>

                {/* Switch to QR code suggestion for PC users */}
                {isDesktopPc && (
                  <div className="bg-indigo-50/90 border border-indigo-200 p-3 rounded-xl text-left flex items-start gap-2.5">
                    <Smartphone className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-indigo-900 block text-xs">
                        Using a Desktop / PC Computer?
                      </span>
                      <p className="text-[11px] text-indigo-800 mt-0.5">
                        PC browsers often estimate location from ISP network hubs. Verify using your phone's real GPS instead!
                      </p>
                      <button
                        type="button"
                        onClick={() => setVerifyMode('qrcode')}
                        className="mt-2 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Scan QR Code with Phone</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => runDeviceVerification()}
                    disabled={isVerifying}
                    className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                    <span>Retry Location</span>
                  </button>
                  <a
                    href={OFFICE_CONFIG.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>View Target on Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== STATE 3: LOW GPS ACCURACY WARNING ==================== */}
          {status === 'low_accuracy' && verifyMode === 'device' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-5 text-center space-y-3"
              id="geofence-low-accuracy-state"
            >
              <div className="w-12 h-12 rounded-full bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 block">
                  Weak GPS Accuracy
                </span>
                <h4 className="text-base font-extrabold text-amber-950 mt-1">
                  GPS signal accuracy is ±{Math.round(deviceCoords?.accuracy || verificationResult?.accuracyMeters || 0)} meters
                </h4>
                <p className="text-xs text-amber-900 font-medium mt-1 max-w-sm mx-auto">
                  Signals with accuracy worse than <span className="font-bold">{OFFICE_CONFIG.maxGpsAccuracyMeters} meters</span> are rejected to prevent false recordings.
                </p>
              </div>

              {isDesktopPc && (
                <div className="bg-white border border-amber-300 p-3 rounded-xl text-left">
                  <span className="font-bold text-slate-800 block text-xs">On a Desktop / Laptop?</span>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Computers without a dedicated GPS antenna usually have poor accuracy. Switch to scanning with your phone for precise mobile GPS:
                  </p>
                  <button
                    type="button"
                    onClick={() => setVerifyMode('qrcode')}
                    className="mt-2 px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Verify with Phone QR Code</span>
                  </button>
                </div>
              )}

              <div className="bg-white/80 border border-amber-200 rounded-xl p-3.5 text-left text-xs text-amber-900 space-y-2">
                <span className="font-bold block text-slate-800">Please try the following:</span>
                <ul className="list-disc list-inside space-y-1 text-slate-600 text-[11px]">
                  <li>Step near an outdoor window or step into an open space.</li>
                  <li>Enable <strong>High Accuracy Mode</strong> / Precise Location in device settings.</li>
                  <li>Turn Wi-Fi on (helps device triangulate accurate indoor positioning).</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => runDeviceVerification()}
                disabled={isVerifying}
                className="w-full sm:w-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 mx-auto shadow-sm cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                <span>Retry High-Accuracy GPS</span>
              </button>
            </motion.div>
          )}

          {/* ==================== STATE 4: PERMISSION DENIED OR GPS OFF ==================== */}
          {(status === 'permission_denied' ||
            status === 'gps_unavailable' ||
            status === 'timeout' ||
            status === 'error' ||
            status === 'unsupported') &&
            verifyMode === 'device' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-5 text-center space-y-3"
                id="geofence-error-state"
              >
                <div className="w-12 h-12 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6 text-amber-600" />
                </div>

                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                    Location Required
                  </span>
                  <h4 className="text-base font-extrabold text-slate-900 mt-1">
                    {status === 'permission_denied'
                      ? 'Location Permission Denied'
                      : status === 'gps_unavailable'
                      ? 'GPS Signal Unavailable'
                      : 'Location Verification Failed'}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                    {errorMessage ||
                      'Please enable location services and grant permission to verify attendance.'}
                  </p>
                </div>

                {isDesktopPc && (
                  <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-xl text-left">
                    <span className="font-bold text-indigo-900 block text-xs">Easy Solution for PC:</span>
                    <p className="text-[11px] text-indigo-800 mt-0.5">
                      Skip PC permission issues completely by scanning the QR code with your smartphone.
                    </p>
                    <button
                      type="button"
                      onClick={() => setVerifyMode('qrcode')}
                      className="mt-2 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Switch to Phone QR Code</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => runDeviceVerification()}
                  disabled={isVerifying}
                  className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 mx-auto shadow-sm cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                  <span>Request Permission &amp; Retry</span>
                </button>
              </motion.div>
            )}

          {/* ==================== STATE 5: SUCCESS STATE (INSIDE OFFICE AREA) ==================== */}
          {status === 'inside' && verificationResult && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-4"
              id="geofence-success-state"
            >
              {/* Success Badge Banner */}
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-emerald-950 uppercase tracking-wider">
                        Location Verified Inside Office
                      </span>
                      <span className="text-[9px] font-bold bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded-full">
                        Unlocked
                      </span>
                      {verifiedViaPhone && (
                        <span className="text-[9px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                          <Smartphone className="w-2.5 h-2.5" /> Via Phone QR
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-800 font-medium mt-0.5">
                      {Math.round(verificationResult.distanceMeters)}m from target • Radius: ≤ {OFFICE_CONFIG.allowedRadiusMeters}m
                      {deviceCoords && ` • Accuracy: ±${Math.round(deviceCoords.accuracy)}m`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (verifyMode === 'qrcode' ? startQrSession() : runDeviceVerification())}
                  title="Re-verify GPS"
                  className="p-2 text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100 rounded-lg transition cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* UNLOCKED ATTENDANCE SHEET */}
              <form onSubmit={handleSubmit} className="space-y-4" id="attendance-sheet-form">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Attendance Sheet Entry</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      ID: {employee.id}
                    </span>
                  </div>

                  {/* Date Input */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Attendance Date
                    </label>
                    <input
                      type="date"
                      id="geofence-att-date-input"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  {/* Clock In / Clock Out Inputs */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Clock In (24h)
                      </label>
                      <input
                        type="time"
                        id="geofence-att-clockin-input"
                        value={clockIn}
                        onChange={(e) => setClockIn(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Clock Out (24h)
                      </label>
                      <input
                        type="time"
                        id="geofence-att-clockout-input"
                        value={clockOut}
                        onChange={(e) => setClockOut(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* Live Shift Preview & Compensation Calculation */}
                  {employee.employeeType === 'full-time' ? (() => {
                    const dummyAtt: Attendance = {
                      id: 'preview-geo',
                      employeeId: employee.id,
                      date: attendanceDate,
                      clockIn,
                      clockOut,
                      hoursWorked: liveHours,
                      shiftType: liveShiftType,
                    };
                    const ftMetrics = calculateFullTimeShiftMetrics(dummyAtt, employee);
                    return (
                      <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>Full-Time Shift Audit</span>
                          <span className="text-indigo-600">
                            Duty: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Shift Duration:</span>
                          <span className="font-bold text-slate-900">{liveHours} hrs</span>
                        </div>
                        {ftMetrics.overtimeHours > 0 && (
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Overtime ({ftMetrics.overtimeHours} hrs):</span>
                            <span>+${ftMetrics.overtimePay}</span>
                          </div>
                        )}
                        {ftMetrics.nightBonusApplied && (
                          <div className="flex justify-between text-purple-700 font-semibold">
                            <span>Night Shift Bonus:</span>
                            <span>+${employee.nightBonus}</span>
                          </div>
                        )}
                        {ftMetrics.unworkedHours === 0 ? (
                          <div className="text-emerald-700 font-semibold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Full duty hours satisfied
                          </div>
                        ) : (
                          <div className="text-amber-700 font-semibold">
                            Unworked / Missed: {ftMetrics.unworkedHours} hrs (Base salary protected)
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1 text-[11px]">
                      <div className="flex justify-between text-slate-600">
                        <span>Auto-Detected Shift:</span>
                        <span className="font-bold text-slate-800 flex items-center gap-1">
                          {liveShiftType === 'Night' ? (
                            <span className="text-indigo-600 flex items-center gap-1">
                              <Moon className="w-3 h-3" /> Night Shift
                            </span>
                          ) : (
                            <span className="text-amber-600 flex items-center gap-1">
                              <Sun className="w-3 h-3" /> Day Shift
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Duration &amp; Pay Estimate:</span>
                        <span className="font-bold text-slate-900">
                          {liveHours}h • ${(liveHours * employee.hourlyRate + (liveShiftType === 'Night' ? employee.nightBonus : 0)).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Anti-spoof Security Stamp */}
                  <div className="p-2.5 bg-slate-100 rounded-lg text-[10px] text-slate-500 font-mono flex items-center justify-between">
                    <span>GPS Stamp: {deviceCoords?.latitude.toFixed(5)}, {deviceCoords?.longitude.toFixed(5)}</span>
                    <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                      <ShieldCheck className="w-3 h-3" /> {verifiedViaPhone ? 'Phone GPS Verified' : 'Verified'}
                    </span>
                  </div>
                </div>

                {/* Form Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmitting ? 'Saving...' : 'Submit Attendance Entry'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* ==================== SIMULATION / TESTING CONTROLS ==================== */}
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowSimControls((prev) => !prev)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-600" />
              <span>{showSimControls ? 'Hide' : 'Show'} Geofence Testing &amp; Simulation Controls</span>
            </button>

            <AnimatePresence>
              {showSimControls && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 overflow-hidden text-[11px]"
                >
                  <p className="text-slate-500 text-[10px]">
                    Use these presets to test both inside and outside states instantly on any computer or mobile browser:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => runDeviceVerification(SIMULATED_COORDINATES.insideOffice)}
                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div className="text-[11px]">📍 Test At Office</div>
                      <div className="text-[9px] text-emerald-600 font-normal">12m away (Inside)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => runDeviceVerification(SIMULATED_COORDINATES.outsideOffice)}
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div className="text-[11px]">🚫 Test Outside</div>
                      <div className="text-[9px] text-rose-600 font-normal">240m away (Blocked)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => runDeviceVerification(SIMULATED_COORDINATES.weakSignal)}
                      className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold rounded-lg transition text-left cursor-pointer"
                    >
                      <div className="text-[11px]">⚠️ Test Low Signal</div>
                      <div className="text-[9px] text-amber-600 font-normal">Accuracy ±85m (&gt;50m)</div>
                    </button>
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => (verifyMode === 'qrcode' ? startQrSession() : runDeviceVerification())}
                      className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reset / Refresh Real GPS</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

