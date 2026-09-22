package com.chronospay.services

import com.chronospay.models.Attendance
import com.chronospay.models.Employee
import java.time.LocalDate
import java.util.UUID

object AttendanceService {

    /**
     * Validates that clock-in and clock-out conform to 24-hour "HH:mm" format.
     */
    fun isValidTimeFormat(timeStr: String): Boolean {
        if (!timeStr.matches(Regex("^([01]\\d|2[0-3]):[0-5]\\d$"))) return false
        return true
    }

    /**
     * Determines whether clockIn is past the scheduled duty start time (accounting for optional grace period).
     */
    fun isShiftLate(
        clockIn: String,
        dutyStartTime: String = "09:00",
        gracePeriodMinutes: Int = 0
    ): Boolean {
        if (!isValidTimeFormat(clockIn) || !isValidTimeFormat(dutyStartTime)) return false
        val tIn = SalaryEngine.parseTimeToDecimal(clockIn)
        val dStart = SalaryEngine.parseTimeToDecimal(dutyStartTime) + (gracePeriodMinutes / 60.0)
        return tIn > dStart
    }

    /**
     * Creates and evaluates a new attendance record.
     */
    fun logShift(
        employeeId: String,
        date: String,
        clockIn: String,
        clockOut: String,
        isLate: Boolean = false
    ): Attendance {
        require(isValidTimeFormat(clockIn)) { "Invalid clock-in time format: $clockIn" }
        require(isValidTimeFormat(clockOut)) { "Invalid clock-out time format: $clockOut" }

        val hoursWorked = SalaryEngine.calculateHoursWorked(clockIn, clockOut)
        val shiftType = SalaryEngine.detectShiftType(clockIn, clockOut)

        return Attendance(
            id = "att-${UUID.randomUUID()}",
            employeeId = employeeId,
            date = date,
            clockIn = clockIn,
            clockOut = clockOut,
            hoursWorked = hoursWorked,
            shiftType = shiftType,
            isLate = isLate
        )
    }

    /**
     * Identifies missed shifts for weekdays that do not match the employee's designated days off.
     */
    fun findUnexcusedAbsences(
        employee: Employee,
        attendances: List<Attendance>,
        checkDates: List<String>
    ): List<String> {
        val workedDates = attendances.filter { it.employeeId == employee.id }.map { it.date }.toSet()
        val daysOff = employee.daysOff.toSet()

        return checkDates.filter { dateStr ->
            val dayName = SalaryEngine.getDayOfWeekName(dateStr)
            val isScheduledDayOff = daysOff.contains(dayName)
            !isScheduledDayOff && !workedDates.contains(dateStr) && !employee.unauthorizedAbsences.contains(dateStr)
        }
    }
}
