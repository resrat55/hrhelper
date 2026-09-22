package com.chronospay.models

import kotlinx.serialization.Serializable

@Serializable
enum class ShiftType {
    Day,
    Night
}

@Serializable
enum class UserRole {
    boss,
    manager,
    employee
}

@Serializable
enum class AdvanceStatus {
    pending,
    approved,
    rejected
}

@Serializable
enum class EmployeeType {
    `part-time`,
    `full-time`
}

@Serializable
data class EmployeeNotification(
    val id: String,
    val type: String, // "warning", "absence", "info"
    val title: String,
    val message: String,
    val createdAt: String,
    val read: Boolean = false
)

@Serializable
data class Employee(
    val id: String,
    val name: String,
    val email: String? = null,
    val password: String? = null,
    val hourlyRate: Double = 30.0,
    val nightBonus: Double = 40.0,
    val monthlySalary: Double = 4000.0,
    val lateFine: Double = 10.0,
    val absencePenalty: Double = 50.0,
    val employeeType: String = "part-time", // "part-time" or "full-time"
    val daysOff: List<String> = listOf("Sunday"),
    val dutyStartTime: String = "09:00",
    val dutyEndTime: String = "18:00",
    val isApproved: Boolean = true,
    val unauthorizedAbsences: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val notifications: List<EmployeeNotification> = emptyList(),
    val seenNotificationIds: List<String> = emptyList(),
    val createdAt: String? = null
)

@Serializable
data class Attendance(
    val id: String,
    val employeeId: String,
    val date: String, // "YYYY-MM-DD"
    val clockIn: String, // "HH:mm"
    val clockOut: String, // "HH:mm"
    val hoursWorked: Double,
    val shiftType: ShiftType,
    val isLate: Boolean = false
)

@Serializable
data class AdvanceRequest(
    val id: String,
    val employeeId: String,
    val employeeName: String? = null,
    val amount: Double,
    val date: String,
    val reason: String,
    val status: AdvanceStatus = AdvanceStatus.pending
)

@Serializable
data class AssignedManager(
    val id: String,
    val email: String,
    val name: String,
    val password: String? = null,
    val assignedAt: String,
    val assignedBy: String
)

@Serializable
data class AssignedBoss(
    val id: String,
    val email: String,
    val name: String,
    val password: String? = null,
    val assignedAt: String,
    val assignedBy: String,
    val isPrimary: Boolean = false
)

@Serializable
data class AddBossRequest(
    val email: String,
    val name: String? = null,
    val password: String? = null,
    val assignedBy: String? = null
)

@Serializable
data class ChangePasswordRequest(
    val email: String,
    val newPassword: String,
    val oldPassword: String? = null,
    val role: String? = null
)

@Serializable
data class ChangePasswordResponse(
    val success: Boolean,
    val message: String
)

@Serializable
data class AuthUser(
    val id: String,
    val name: String,
    val email: String,
    val role: UserRole,
    val employeeId: String? = null
)

@Serializable
data class LoginRequest(
    val email: String,
    val password: String? = null,
    val googleToken: String? = null
)

@Serializable
data class AuthResponse(
    val success: Boolean,
    val user: AuthUser? = null,
    val message: String? = null
)

@Serializable
data class FullTimeShiftMetrics(
    val dutyStartTime: String,
    val dutyEndTime: String,
    val lateHours: Double,
    val earlyLeaveHours: Double,
    val unworkedHours: Double,
    val overtimeHours: Double,
    val isNightBonus: Boolean,
    val nightBonusApplied: Boolean,
    val overtimePay: Double,
    val nightBonusPay: Double,
    val totalAdditionalPay: Double
)

@Serializable
data class EmployeeSalarySummary(
    val employeeId: String,
    val employeeName: String,
    val totalHours: Double,
    val dayHours: Double,
    val nightHours: Double,
    val dayPay: Double,
    val nightPay: Double,
    val nightBonusesTotal: Double,
    val grossSalary: Double,
    val regularPay: Double,
    val overtimeHours: Double,
    val overtimePay: Double,
    val absenceDeductions: Double,
    val lateDeductions: Double,
    val totalDeductions: Double,
    val approvedAdvances: Double,
    val pendingAdvances: Double,
    val netSalary: Double,
    val shiftCount: Int,
    val lateCount: Int,
    val absenceCount: Int
)

@Serializable
data class OfficePayrollSummary(
    val totalEmployees: Int,
    val totalGrossSalary: Double,
    val totalAdvances: Double,
    val totalNetPayable: Double,
    val employeeSummaries: List<EmployeeSalarySummary>
)

@Serializable
data class CalculateHoursRequest(
    val clockIn: String,
    val clockOut: String
)

@Serializable
data class CalculateHoursResponse(
    val hoursWorked: Double,
    val shiftType: ShiftType
)

@Serializable
data class CalculateShiftMetricsRequest(
    val employee: Employee,
    val clockIn: String,
    val clockOut: String,
    val date: String? = null
)

@Serializable
data class CalculateSalaryRequest(
    val employee: Employee,
    val attendances: List<Attendance>,
    val advances: List<AdvanceRequest> = emptyList()
)

@Serializable
data class CalculateOfficePayrollRequest(
    val employees: List<Employee>,
    val attendances: List<Attendance>,
    val advances: List<AdvanceRequest> = emptyList()
)
