package com.chronospay.services

import com.chronospay.models.*
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round

object SalaryEngine {

    /**
     * Converts "HH:mm" 24-hour time string to fractional decimal hours (e.g. "09:30" -> 9.5).
     */
    fun parseTimeToDecimal(timeStr: String): Double {
        if (!timeStr.contains(":")) return 0.0
        val parts = timeStr.split(":")
        val h = parts.getOrNull(0)?.toDoubleOrNull() ?: 0.0
        val m = parts.getOrNull(1)?.toDoubleOrNull() ?: 0.0
        return h + (m / 60.0)
    }

    /**
     * Detects if shift is Night Shift (clock-out between 00:00 and 07:00 inclusive) or Day Shift.
     * Clock-in between 00:00 and 07:00 does not make it a night shift.
     */
    fun detectShiftType(clockIn: String, clockOut: String? = null): ShiftType {
        fun isNightWindow(timeStr: String): Boolean {
            if (!timeStr.contains(":")) return false
            val parts = timeStr.split(":")
            val h = parts.getOrNull(0)?.toIntOrNull() ?: return false
            val m = parts.getOrNull(1)?.toIntOrNull() ?: return false
            val minutes = h * 60 + m
            return minutes in 0..420 // 00:00 to 07:00 (420 minutes)
        }
        // Only count as Night shift if employee clocks out between 12:00 AM (00:00) and 7:00 AM (07:00)
        return if (clockOut != null && isNightWindow(clockOut)) {
            ShiftType.Night
        } else {
            ShiftType.Day
        }
    }

    /**
     * Calculates total elapsed hours worked, automatically handling shifts crossing midnight.
     */
    fun calculateHoursWorked(clockIn: String, clockOut: String): Double {
        if (!clockIn.contains(":") || !clockOut.contains(":")) return 0.0
        val t1 = parseTimeToDecimal(clockIn)
        var t2 = parseTimeToDecimal(clockOut)
        var diff = t2 - t1
        if (diff < 0) {
            diff += 24.0 // Shift crossed midnight
        }
        return round(diff * 100.0) / 100.0
    }

    /**
     * Resolves the standard day of week name from "YYYY-MM-DD".
     */
    fun getDayOfWeekName(dateStr: String): String {
        return try {
            val date = LocalDate.parse(dateStr)
            date.dayOfWeek.getDisplayName(TextStyle.FULL, Locale.ENGLISH)
        } catch (_: Exception) {
            "Monday"
        }
    }

    /**
     * Calculates granular shift metrics for full-time employees:
     * late arrival, early departure, overtime, and night premiums.
     */
    fun calculateFullTimeShiftMetrics(
        employee: Employee,
        clockIn: String,
        clockOut: String,
        dateStr: String? = null
    ): FullTimeShiftMetrics {
        val dutyStartStr = employee.dutyStartTime.ifBlank { "09:00" }
        val dutyEndStr = employee.dutyEndTime.ifBlank { "18:00" }

        val tIn = parseTimeToDecimal(clockIn)
        var tOut = parseTimeToDecimal(clockOut)
        if (tOut < tIn) {
            tOut += 24.0
        }

        val shiftDuration = max(0.0, tOut - tIn)
        val dStart = parseTimeToDecimal(dutyStartStr)
        var dEnd = parseTimeToDecimal(dutyEndStr)
        if (dEnd < dStart) {
            dEnd += 24.0
        }

        val dayName = if (dateStr != null) getDayOfWeekName(dateStr) else ""
        val isWeekendShift = employee.daysOff.contains(dayName)

        var lateHours = 0.0
        var earlyLeaveHours = 0.0
        var overtimeHours = 0.0

        if (isWeekendShift) {
            overtimeHours = max(0.0, tOut - tIn)
        } else {
            // Late arrival
            if (tIn > dStart) {
                lateHours = max(0.0, min(dEnd, tIn) - dStart)
            }
            // Early leave
            if (tOut < dEnd) {
                earlyLeaveHours = max(0.0, dEnd - max(dStart, tOut))
            }

            // Early arrival overtime (arriving before scheduled duty start)
            val earlyOvertime = if (tIn < dStart) max(0.0, min(dStart, tOut) - tIn) else 0.0

            // Late departure overtime (working after scheduled duty end)
            val lateOvertime = if (tOut > dEnd) max(0.0, tOut - max(dEnd, tIn)) else 0.0

            val mealBreak = if (shiftDuration >= 12.0) 1.0 else 0.0
            val totalRawOvertime = earlyOvertime + lateOvertime
            overtimeHours = max(0.0, totalRawOvertime - mealBreak)
        }

        // Night bonus applies ONLY if employee clocks out between 12:00 AM and 7:00 AM
        val isNight = detectShiftType(clockIn, clockOut) == ShiftType.Night ||
                (tOut > 24.0 && (tOut - 24.0) in 0.0..7.0)

        val roundedOtHours = round(max(0.0, overtimeHours) * 100.0) / 100.0
        val overtimePay = round(roundedOtHours * employee.hourlyRate * 100.0) / 100.0
        val nightBonusPay = if (isNight) employee.nightBonus else 0.0
        val totalAdditional = round((overtimePay + nightBonusPay) * 100.0) / 100.0

        return FullTimeShiftMetrics(
            dutyStartTime = dutyStartStr,
            dutyEndTime = dutyEndStr,
            lateHours = round(lateHours * 100.0) / 100.0,
            earlyLeaveHours = round(earlyLeaveHours * 100.0) / 100.0,
            unworkedHours = round((lateHours + earlyLeaveHours) * 100.0) / 100.0,
            overtimeHours = roundedOtHours,
            isNightBonus = isNight,
            nightBonusApplied = isNight,
            overtimePay = overtimePay,
            nightBonusPay = nightBonusPay,
            totalAdditionalPay = totalAdditional
        )
    }

    /**
     * Computes absence penalties for unexcused dates.
     */
    fun calculateAbsenceDeduction(employee: Employee): Double {
        val absenceCount = employee.unauthorizedAbsences.size
        return round(absenceCount * employee.absencePenalty * 100.0) / 100.0
    }

    /**
     * Computes late arrival penalties across all shifts.
     */
    fun calculateLateDeductions(employee: Employee, attendances: List<Attendance>): Double {
        val lateCount = attendances.count { it.isLate }
        return round(lateCount * employee.lateFine * 100.0) / 100.0
    }

    /**
     * Aggregates approved and pending advance amounts.
     */
    fun calculateAdvanceTotals(advances: List<AdvanceRequest>): Pair<Double, Double> {
        val approved = advances.filter { it.status == AdvanceStatus.approved }.sumOf { it.amount }
        val pending = advances.filter { it.status == AdvanceStatus.pending }.sumOf { it.amount }
        return Pair(
            round(approved * 100.0) / 100.0,
            round(pending * 100.0) / 100.0
        )
    }

    /**
     * Primary Salary Calculation function for an individual employee.
     */
    fun calculateEmployeeSalary(
        employee: Employee,
        allAttendances: List<Attendance>,
        allAdvances: List<AdvanceRequest>
    ): EmployeeSalarySummary {
        val empAttendances = allAttendances.filter { it.employeeId == employee.id }
        val empAdvances = allAdvances.filter { it.employeeId == employee.id }

        val isFullTime = employee.employeeType == "full-time"
        var totalHours = 0.0
        var dayHours = 0.0
        var nightHours = 0.0
        var nightBonusesTotal = 0.0
        var fullTimeOvertimeHours = 0.0
        var fullTimeOvertimePay = 0.0

        for (att in empAttendances) {
            val hours = calculateHoursWorked(att.clockIn, att.clockOut)
            totalHours += hours

            if (isFullTime) {
                val metrics = calculateFullTimeShiftMetrics(employee, att.clockIn, att.clockOut, att.date)
                fullTimeOvertimeHours += metrics.overtimeHours
                fullTimeOvertimePay += metrics.overtimePay
                nightBonusesTotal += metrics.nightBonusPay
                if (metrics.isNightBonus) {
                    nightHours += hours
                } else {
                    dayHours += hours
                }
            } else {
                // Part-time calculations
                val shift = detectShiftType(att.clockIn, att.clockOut)
                if (shift == ShiftType.Night) {
                    nightHours += hours
                    nightBonusesTotal += employee.nightBonus
                } else {
                    dayHours += hours
                }
            }
        }

        val regularPay = if (isFullTime) {
            employee.monthlySalary
        } else {
            round(totalHours * employee.hourlyRate * 100.0) / 100.0
        }

        val dayPay = round(dayHours * employee.hourlyRate * 100.0) / 100.0
        val nightPay = round((nightHours * employee.hourlyRate + nightBonusesTotal) * 100.0) / 100.0

        val grossSalary = if (isFullTime) {
            round((regularPay + fullTimeOvertimePay + nightBonusesTotal) * 100.0) / 100.0
        } else {
            round((regularPay + nightBonusesTotal) * 100.0) / 100.0
        }

        val absenceDeductions = calculateAbsenceDeduction(employee)
        val lateDeductions = calculateLateDeductions(employee, empAttendances)
        val totalDeductions = round((absenceDeductions + lateDeductions) * 100.0) / 100.0

        val (approvedAdvances, pendingAdvances) = calculateAdvanceTotals(empAdvances)
        val netSalary = max(0.0, round((grossSalary - totalDeductions - approvedAdvances) * 100.0) / 100.0)

        return EmployeeSalarySummary(
            employeeId = employee.id,
            employeeName = employee.name,
            totalHours = round(totalHours * 100.0) / 100.0,
            dayHours = round(dayHours * 100.0) / 100.0,
            nightHours = round(nightHours * 100.0) / 100.0,
            dayPay = dayPay,
            nightPay = nightPay,
            nightBonusesTotal = round(nightBonusesTotal * 100.0) / 100.0,
            grossSalary = grossSalary,
            regularPay = regularPay,
            overtimeHours = round(fullTimeOvertimeHours * 100.0) / 100.0,
            overtimePay = round(fullTimeOvertimePay * 100.0) / 100.0,
            absenceDeductions = absenceDeductions,
            lateDeductions = lateDeductions,
            totalDeductions = totalDeductions,
            approvedAdvances = approvedAdvances,
            pendingAdvances = pendingAdvances,
            netSalary = netSalary,
            shiftCount = empAttendances.size,
            lateCount = empAttendances.count { it.isLate },
            absenceCount = employee.unauthorizedAbsences.size
        )
    }

    /**
     * Aggregates office-wide payroll metrics.
     */
    fun calculateOfficePayroll(
        employees: List<Employee>,
        attendances: List<Attendance>,
        advances: List<AdvanceRequest>
    ): OfficePayrollSummary {
        val summaries = employees.filter { it.isApproved }.map { emp ->
            calculateEmployeeSalary(emp, attendances, advances)
        }
        val totalGross = round(summaries.sumOf { it.grossSalary } * 100.0) / 100.0
        val totalAdv = round(summaries.sumOf { it.approvedAdvances } * 100.0) / 100.0
        val totalNet = round(summaries.sumOf { it.netSalary } * 100.0) / 100.0

        return OfficePayrollSummary(
            totalEmployees = summaries.size,
            totalGrossSalary = totalGross,
            totalAdvances = totalAdv,
            totalNetPayable = totalNet,
            employeeSummaries = summaries
        )
    }
}
