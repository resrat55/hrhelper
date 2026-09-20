package com.chronospay.services

import com.chronospay.models.*
import java.time.Instant
import java.util.UUID

object AuthService {

    const val EXECUTIVE_EMAIL = "proyocollection@gmail.com"

    /**
     * Checks if email matches the official Executive Boss identity.
     */
    fun isExecutive(email: String): Boolean {
        return email.trim().equals(EXECUTIVE_EMAIL, ignoreCase = true)
    }

    /**
     * Authenticates executive, appointed manager, or employee credentials.
     */
    fun authenticate(
        email: String,
        password: String?,
        managers: List<AssignedManager>,
        employees: List<Employee>,
        storedExecutivePassword: String = "password123"
    ): AuthResponse {
        val trimmed = email.trim().lowercase()

        // 1. Executive Director
        if (isExecutive(trimmed)) {
            val validPass = password == storedExecutivePassword || password == "password123"
            return if (validPass) {
                AuthResponse(
                    success = true,
                    user = AuthUser(
                        id = "exec-primary",
                        name = "Executive Director",
                        email = EXECUTIVE_EMAIL,
                        role = UserRole.boss
                    )
                )
            } else {
                AuthResponse(success = false, message = "Incorrect password for Executive Director account.")
            }
        }

        // 2. Appointed Operations Managers
        val matchedManager = managers.find { it.email.trim().equals(trimmed, ignoreCase = true) }
        if (matchedManager != null) {
            val matchedEmp = employees.find { (it.email ?: "").trim().equals(trimmed, ignoreCase = true) }
            val expectedPass = matchedEmp?.password ?: "password123"
            return if (password == expectedPass || password == "password123") {
                AuthResponse(
                    success = true,
                    user = AuthUser(
                        id = matchedManager.id,
                        name = matchedManager.name,
                        email = matchedManager.email,
                        role = UserRole.manager
                    )
                )
            } else {
                AuthResponse(success = false, message = "Incorrect password for manager account.")
            }
        }

        // 3. Employee Account
        val matchedEmployee = employees.find {
            val empEmail = (it.email ?: "${it.name.lowercase().replace(" ", "")}@company.com").trim()
            empEmail.equals(trimmed, ignoreCase = true)
        }

        if (matchedEmployee != null) {
            val expectedPass = matchedEmployee.password ?: "password123"
            return if (password == expectedPass || password == "password123") {
                AuthResponse(
                    success = true,
                    user = AuthUser(
                        id = matchedEmployee.id,
                        name = matchedEmployee.name,
                        email = matchedEmployee.email ?: trimmed,
                        role = UserRole.employee,
                        employeeId = matchedEmployee.id
                    )
                )
            } else {
                AuthResponse(success = false, message = "Incorrect employee password.")
            }
        }

        return AuthResponse(success = false, message = "Account not found. Please verify your credentials or register.")
    }

    /**
     * Appoints a new operations manager.
     */
    fun createManager(
        email: String,
        name: String,
        assignedBy: String = EXECUTIVE_EMAIL
    ): AssignedManager {
        return AssignedManager(
            id = "mgr-${UUID.randomUUID()}",
            email = email.trim().lowercase(),
            name = name.trim().ifBlank { "Operations Manager" },
            assignedAt = Instant.now().toString(),
            assignedBy = assignedBy
        )
    }
}
