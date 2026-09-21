package com.chronospay.routes

import com.chronospay.models.*
import com.chronospay.services.AttendanceService
import com.chronospay.services.AuthService
import com.chronospay.services.SalaryEngine
import io.ktor.http.*
import io.ktor.server.application.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*

// In-memory data store for standalone Ktor execution
private val employeesStore = mutableListOf<Employee>()
private val attendanceStore = mutableListOf<Attendance>()
private val advanceStore = mutableListOf<AdvanceRequest>()
private val managerStore = mutableListOf<AssignedManager>()


import java.util.UUID
import io.ktor.server.plugins.BadRequestException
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
                employees = employeesStore
            )
            if (response.success) {
                call.respond(HttpStatusCode.OK, response)
            } else {
                call.respond(HttpStatusCode.Unauthorized, response)
            }
        }

        // Employee Management Routes
        import java.util.UUID
import io.ktor.server.plugins.BadRequestException

// Inside apiRoutes() -> route("/api") -> route("/employees")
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
    }
}
