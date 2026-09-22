# ChronosPay Ktor & Kotlin Microservice Backend

This is the Kotlin + Ktor implementation of the Office Attendance & Salary System backend.

## Architecture & Modular Functions

All business logic, salary calculation, absence enforcement, and role authorization are cleanly split into modular, single-responsibility functions:

### 1. `SalaryEngine.kt` (Payroll & Mathematical Functions)
- `parseTimeToDecimal(timeStr: String): Double`: Converts 24h clock strings to decimal hours.
- `detectShiftType(clockIn: String, clockOut: String?): ShiftType`: Evaluates whether a shift qualifies for Day or Night shift window (00:00 - 07:00).
- `calculateHoursWorked(clockIn: String, clockOut: String): Double`: Computes net hours, seamlessly handling midnight-crossing shifts.
- `getDayOfWeekName(dateStr: String): String`: Resolves localized calendar day names for weekend/off-day verification.
- `calculateFullTimeShiftMetrics(...)`: Computes late arrival, early departure, overtime beyond duty end, and night premiums.
- `calculateAbsenceDeduction(employee: Employee): Double`: Evaluates unauthorized absence penalties.
- `calculateLateDeductions(employee: Employee, attendances: List<Attendance>): Double`: Evaluates late arrival fines.
- `calculateAdvanceTotals(advances: List<AdvanceRequest>): Pair<Double, Double>`: Aggregates approved vs pending salary advances.
- `calculateEmployeeSalary(...)`: Master calculation generating complete salary statements for part-time and full-time employees.
- `calculateOfficePayroll(...)`: Office-wide payroll aggregation for executive and management reports.

### 2. `AttendanceService.kt` (Shift Logging & Tracking)
- `isValidTimeFormat(timeStr: String): Boolean`: Validates 24-hour time strings.
- `logShift(...)`: Instantiates verified attendance records with computed shift classifications.
- `findUnexcusedAbsences(...)`: Compares calendar dates against designated employee days off to find missing shifts.

### 3. `AuthService.kt` (Identity & Role Delegation)
- `isExecutive(email: String): Boolean`: Checks Executive Director authority (`proyocollection@gmail.com`).
- `authenticate(...)`: Resolves executive, manager, or employee login credentials.
- `createManager(...)`: Provisions delegated operations managers.

### 4. `ApiRoutes.kt` (REST API Endpoints)
- `GET /api/health`
- `POST /api/auth/login`
- `GET /api/employees`, `POST /api/employees`, `PUT /api/employees/{id}`, `DELETE /api/employees/{id}`, `PUT /api/employees/{id}/approval`
- `GET /api/attendance`, `POST /api/attendance`, `PUT /api/attendance/{id}/toggle-late`, `DELETE /api/attendance/{id}`
- `GET /api/advances`, `POST /api/advances`, `PUT /api/advances/{id}/status`
- `GET /api/payroll/summary`, `GET /api/payroll/employee/{id}`
- `GET /api/managers`, `POST /api/managers`, `DELETE /api/managers/{id}`
- `POST /api/calculations/hours` (Compute net hours and shift classification)
- `POST /api/calculations/shift-metrics` (Compute early arrival overtime, late departure overtime, meal break, night window)
- `POST /api/calculations/salary` (Compute employee monthly salary statement)
- `POST /api/calculations/office-payroll` (Aggregate office-wide payroll)

## Running standalone
```bash
./gradlew run
```
The server starts on port `8080` with Netty, JSON content negotiation, and CORS enabled.
