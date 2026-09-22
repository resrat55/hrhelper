package com.chronospay.routes

import com.chronospay.models.*
import com.chronospay.services.AttendanceService
import com.chronospay.services.AuthService
import com.chronospay.services.SalaryEngine
import io.ktor.http.*
import io.ktor.server.application.*
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import java.util.UUID

// In-memory data store for standalone Ktor execution
private val employeesStore = mutableListOf<Employee>()
private val attendanceStore = mutableListOf<Attendance>()
private val advanceStore = mutableListOf<AdvanceRequest>()
private val managerStore = mutableListOf<AssignedManager>()
private val bossStore = mutableListOf<AssignedBoss>(
    AssignedBoss(
        id = "exec-primary",
        email = AuthService.EXECUTIVE_EMAIL,
        name = "Executive Director",
        password = "password123",
        assignedAt = "2026-07-01T00:00:00Z",
        assignedBy = "System Bootstrap",
        isPrimary = true
    )
)

fun Route.apiRoutes() {

    route("/api") {

        // Health Check
        get("/health") {
            call.respond(mapOf("status" to "ok", "service" to "ChronosPay Ktor Backend", "version" to "1.0.0"))
        }

        // Authentication Route
        post("/auth/login") {
            val req = call.receive<LoginRequest>()
            val response = AuthService.authenticate(
                email = req.email,
                password = req.password,
                managers = managerStore,
                employees = employeesStore,
                bosses = bossStore
            )
            if (response.success) {
                call.respond(HttpStatusCode.OK, response)
            } else {
                call.respond(HttpStatusCode.Unauthorized, response)
            }
        }

        /*// Change Password Route (All Users: Boss, Manager, Employee)
        post("/auth/change-password") {
            val req = call.receive<ChangePasswordRequest>()
            val trimmedEmail = req.email.trim().lowercase()

            if (req.oldPassword.isNullOrBlank()) {
                call.respond(HttpStatusCode.BadRequest, ChangePasswordResponse(success = false, message = "You must enter your old password to change your password."))
                return@post
            }

            if (req.newPassword.trim().length < 4) {
                call.respond(HttpStatusCode.BadRequest, ChangePasswordResponse(success = false, message = "New password must be at least 4 characters long."))
                return@post
            }

            if (req.oldPassword == req.newPassword) {
                call.respond(HttpStatusCode.BadRequest, ChangePasswordResponse(success = false, message = "New password must be different from your old password."))
                return@post
            }

            // 1. Check Boss
            val bossIdx = bossStore.indexOfFirst { it.email.trim().equals(trimmedEmail, ignoreCase = true) }
            if (bossIdx != -1 || trimmedEmail == AuthService.EXECUTIVE_EMAIL.lowercase()) {
                val currentPass = if (bossIdx != -1) (bossStore[bossIdx].password ?: "password123") else "password123"
                if (req.oldPassword != currentPass) {
                    call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
                    return@post
                }
                if (bossIdx != -1) {
                    bossStore[bossIdx] = bossStore[bossIdx].copy(password = req.newPassword)
                }
                call.respond(HttpStatusCode.OK, ChangePasswordResponse(success = true, message = "Executive password updated successfully"))
                return@post
            }

            // 2. Check Manager
            val mgrIdx = managerStore.indexOfFirst { it.email.trim().equals(trimmedEmail, ignoreCase = true) }
            if (mgrIdx != -1) {
                val currentPass = managerStore[mgrIdx].password ?: "password123"
                if (req.oldPassword != currentPass) {
                    call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
                    return@post
                }
                managerStore[mgrIdx] = managerStore[mgrIdx].copy(password = req.newPassword)
                val empIdx = employeesStore.indexOfFirst { (it.email ?: "").trim().equals(trimmedEmail, ignoreCase = true) }
                if (empIdx != -1) {
                    employeesStore[empIdx] = employeesStore[empIdx].copy(password = req.newPassword)
                }
                call.respond(HttpStatusCode.OK, ChangePasswordResponse(success = true, message = "Manager password updated successfully"))
                return@post
            }

            // 3. Check Employee
            val empIdx = employeesStore.indexOfFirst { (it.email ?: "").trim().equals(trimmedEmail, ignoreCase = true) }
            if (empIdx != -1) {
                val currentPass = employeesStore[empIdx].password ?: "password123"
                if (req.oldPassword != currentPass) {
                    call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
                    return@post
                }
                employeesStore[empIdx] = employeesStore[empIdx].copy(password = req.newPassword)
                call.respond(HttpStatusCode.OK, ChangePasswordResponse(success = true, message = "Employee password updated successfully"))
                return@post
            }

            call.respond(HttpStatusCode.NotFound, ChangePasswordResponse(success = false, message = "Account not found"))
        }*/

        // Change Password Route (All Users: Boss, Manager, Employee)
post("/auth/change-password") {
    val req = call.receive<ChangePasswordRequest>()
    val trimmedEmail = req.email.trim().lowercase()

    if (req.oldPassword.isNullOrBlank()) {
        call.respond(
            HttpStatusCode.BadRequest,
            ChangePasswordResponse(success = false, message = "You must enter your old password to change your password.")
        )
        return@post
    }
    if (req.newPassword.trim().length < 4) {
        call.respond(
            HttpStatusCode.BadRequest,
            ChangePasswordResponse(success = false, message = "New password must be at least 4 characters long.")
        )
        return@post
    }
    if (req.oldPassword == req.newPassword) {
        call.respond(
            HttpStatusCode.BadRequest,
            ChangePasswordResponse(success = false, message = "New password must be different from your old password.")
        )
        return@post
    }

    var accountFound = false
    val newPass = req.newPassword.trim()

    // 1. Check Executive Director & Boss Accounts
    val bossIdx = bossStore.indexOfFirst { it.email.trim().equals(trimmedEmail, ignoreCase = true) }
    if (bossIdx != -1 || trimmedEmail == AuthService.EXECUTIVE_EMAIL.lowercase()) {
        val currentPass = if (bossIdx != -1) (bossStore[bossIdx].password ?: "password123") else "password123"
        if (req.oldPassword != currentPass) {
            call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
            return@post
        }
        accountFound = true
        if (bossIdx != -1) {
            bossStore[bossIdx] = bossStore[bossIdx].copy(password = newPass)
        } else {
            bossStore.add(
                AssignedBoss(
                    id = "exec-primary",
                    email = AuthService.EXECUTIVE_EMAIL,
                    name = "Executive Director",
                    password = newPass,
                    assignedAt = "2026-07-01T00:00:00Z",
                    assignedBy = "System Bootstrap",
                    isPrimary = true
                )
            )
        }
    }

    // 2. Sync Manager Accounts with matching email
    val mgrIdx = managerStore.indexOfFirst { it.email.trim().equals(trimmedEmail, ignoreCase = true) }
    if (mgrIdx != -1) {
        val currentPass = managerStore[mgrIdx].password ?: "password123"
        if (!accountFound && req.oldPassword != currentPass) {
            call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
            return@post
        }
        accountFound = true
        managerStore[mgrIdx] = managerStore[mgrIdx].copy(password = newPass)
    }

    // 3. Sync Employee Accounts with matching email
    val empIdx = employeesStore.indexOfFirst { (it.email ?: "").trim().equals(trimmedEmail, ignoreCase = true) }
    if (empIdx != -1) {
        val currentPass = employeesStore[empIdx].password ?: "password123"
        if (!accountFound && req.oldPassword != currentPass) {
            call.respond(HttpStatusCode.Unauthorized, ChangePasswordResponse(success = false, message = "Incorrect old password."))
            return@post
        }
        accountFound = true
        employeesStore[empIdx] = employeesStore[empIdx].copy(password = newPass)
    }

    if (accountFound) {
        call.respond(
            HttpStatusCode.OK,
            ChangePasswordResponse(success = true, message = "Password updated successfully across all matching accounts.")
        )
    } else {
        call.respond(HttpStatusCode.NotFound, ChangePasswordResponse(success = false, message = "Account not found"))
    }
}

        // Employee Management Routes
        route("/employees") {
            get {
                call.respond(employeesStore)
            }

            post {
                val newEmp = call.receive<Employee>()
                employeesStore.add(newEmp)
                call.respond(HttpStatusCode.Created, newEmp)
            }

            get("/{id}") {
                val id = call.parameters["id"]
                val emp = employeesStore.find { it.id == id }
                if (emp != null) {
                    call.respond(emp)
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Employee not found"))
                }
            }

            put("/{id}/approval") {
                val id = call.parameters["id"]
                val idx = employeesStore.indexOfFirst { it.id == id }
                if (idx != -1) {
                    employeesStore[idx] = employeesStore[idx].copy(isApproved = true)
                    call.respond(employeesStore[idx])
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Employee not found"))
                }
            }

            put("/{id}") {
                val id = call.parameters["id"]
                val updatedEmp = call.receive<Employee>()
                val idx = employeesStore.indexOfFirst { it.id == id }
                if (idx != -1) {
                    employeesStore[idx] = updatedEmp
                    call.respond(updatedEmp)
                } else {
                    employeesStore.add(updatedEmp)
                    call.respond(HttpStatusCode.Created, updatedEmp)
                }
            }

            delete("/{id}") {
                val id = call.parameters["id"]
                val removed = employeesStore.removeIf { it.id == id }
                if (removed) {
                    call.respond(mapOf("deleted" to true))
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Employee not found"))
                }
            }
        }

        // Background Calculations API (SalaryEngine & AttendanceService Operations)
        route("/calculations") {
            post("/hours") {
                val req = call.receive<CalculateHoursRequest>()
                val hours = SalaryEngine.calculateHoursWorked(req.clockIn, req.clockOut)
                val shiftType = SalaryEngine.detectShiftType(req.clockIn, req.clockOut)
                call.respond(CalculateHoursResponse(hoursWorked = hours, shiftType = shiftType))
            }

            post("/shift-metrics") {
                val req = call.receive<CalculateShiftMetricsRequest>()
                val metrics = SalaryEngine.calculateFullTimeShiftMetrics(
                    employee = req.employee,
                    clockIn = req.clockIn,
                    clockOut = req.clockOut,
                    dateStr = req.date
                )
                call.respond(metrics)
            }

            post("/salary") {
                val req = call.receive<CalculateSalaryRequest>()
                val salary = SalaryEngine.calculateEmployeeSalary(
                    employee = req.employee,
                    allAttendances = req.attendances,
                    allAdvances = req.advances
                )
                call.respond(salary)
            }

            post("/office-payroll") {
                val req = call.receive<CalculateOfficePayrollRequest>()
                val payroll = SalaryEngine.calculateOfficePayroll(
                    employees = req.employees,
                    attendances = req.attendances,
                    advances = req.advances
                )
                call.respond(payroll)
            }
        }

        // Attendance Tracking Routes
        route("/attendance") {
            get {
                val empId = call.request.queryParameters["employeeId"]
                val list = if (empId != null) {
                    attendanceStore.filter { it.employeeId == empId }
                } else {
                    attendanceStore
                }
                call.respond(list)
            }

            post {
                val shift = call.receive<Attendance>()
                attendanceStore.add(shift)
                call.respond(HttpStatusCode.Created, shift)
            }

            put("/{id}/toggle-late") {
                val id = call.parameters["id"]
                val idx = attendanceStore.indexOfFirst { it.id == id }
                if (idx != -1) {
                    val current = attendanceStore[idx]
                    val updated = current.copy(isLate = !current.isLate)
                    attendanceStore[idx] = updated
                    call.respond(updated)
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Attendance not found"))
                }
            }
        }

        // Advance Salary Routes
        route("/advances") {
            get {
                call.respond(advanceStore)
            }

            post {
                val adv = call.receive<AdvanceRequest>()
                advanceStore.add(adv)
                call.respond(HttpStatusCode.Created, adv)
            }

            put("/{id}/status") {
                val id = call.parameters["id"]
                val statusStr = call.request.queryParameters["status"] ?: "approved"
                val status = if (statusStr == "approved") AdvanceStatus.approved else AdvanceStatus.rejected
                val idx = advanceStore.indexOfFirst { it.id == id }
                if (idx != -1) {
                    val updated = advanceStore[idx].copy(status = status)
                    advanceStore[idx] = updated
                    call.respond(updated)
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Advance not found"))
                }
            }
        }

        // Payroll Calculation Routes
        route("/payroll") {
            get("/summary") {
                val payroll = SalaryEngine.calculateOfficePayroll(
                    employees = employeesStore,
                    attendances = attendanceStore,
                    advances = advanceStore
                )
                call.respond(payroll)
            }

            get("/employee/{id}") {
                val id = call.parameters["id"]
                val emp = employeesStore.find { it.id == id }
                if (emp != null) {
                    val summary = SalaryEngine.calculateEmployeeSalary(
                        employee = emp,
                        allAttendances = attendanceStore,
                        allAdvances = advanceStore
                    )
                    call.respond(summary)
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Employee not found"))
                }
            }
        }

        // Manager Operations Routes (Boss Exclusive)
        route("/managers") {
            get {
                call.respond(managerStore)
            }

            post {
                val params = call.receive<Map<String, String>>()
                val email = params["email"] ?: ""
                val name = params["name"] ?: "Operations Manager"
                val assignedBy = params["assignedBy"] ?: AuthService.EXECUTIVE_EMAIL

                val newManager = AuthService.createManager(email, name, assignedBy)
                managerStore.add(newManager)
                call.respond(HttpStatusCode.Created, newManager)
            }

            delete("/{id}") {
                val id = call.parameters["id"]
                val removed = managerStore.removeIf { it.id == id }
                if (removed) {
                    call.respond(HttpStatusCode.OK, mapOf("deleted" to true))
                } else {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Manager not found"))
                }
            }
        }

        // Boss Operations Routes (Boss can add & remove bosses)
        route("/bosses") {
            get {
                call.respond(bossStore)
            }

            post {
                val req = call.receive<AddBossRequest>()
                val trimmedEmail = req.email.trim().lowercase()
                if (bossStore.any { it.email.trim().equals(trimmedEmail, ignoreCase = true) }) {
                    call.respond(HttpStatusCode.Conflict, mapOf("error" to "A boss with this email already exists"))
                    return@post
                }
                val newBoss = AuthService.createBoss(
                    email = trimmedEmail,
                    name = req.name,
                    password = req.password,
                    assignedBy = req.assignedBy ?: AuthService.EXECUTIVE_EMAIL
                )
                bossStore.add(newBoss)
                call.respond(HttpStatusCode.Created, newBoss)
            }

            delete("/{id}") {
                val id = call.parameters["id"]
                val target = bossStore.find { it.id == id }
                if (target == null) {
                    call.respond(HttpStatusCode.NotFound, mapOf("error" to "Boss not found"))
                    return@delete
                }
                if (target.isPrimary || target.email.trim().equals(AuthService.EXECUTIVE_EMAIL, ignoreCase = true)) {
                    call.respond(HttpStatusCode.Forbidden, mapOf("error" to "Cannot delete primary executive director"))
                    return@delete
                }
                bossStore.removeIf { it.id == id }
                call.respond(HttpStatusCode.OK, mapOf("deleted" to true))
            }
        }
    }
}
