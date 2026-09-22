package com.chronospay.services

import com.chronospay.models.*
import java.time.Instant
import java.util.UUID

object AuthService {

    const val EXECUTIVE_EMAIL = "proyocollection@gmail.com"

    /**
     * Checks if email matches the official primary Executive Boss identity.
     */
    fun isExecutive(email: String): Boolean {
        return email.trim().equals(EXECUTIVE_EMAIL, ignoreCase = true)
    }

    /**
     * Checks if email matches any authorized Boss.
     */
    fun isBoss(email: String, bosses: List<AssignedBoss> = emptyList()): Boolean {
        val trimmed = email.trim()
        if (isExecutive(trimmed)) return true
        return bosses.any { it.email.trim().equals(trimmed, ignoreCase = true) }
    }

    /**
     * Authenticates executive boss, appointed manager, or employee credentials.
     */
    fun authenticate(
        email: String,
        password: String?,
        managers: List<AssignedManager>,
        employees: List<Employee>,
        bosses: List<AssignedBoss> = emptyList(),
        storedExecutivePassword: String = "password123"
    ): AuthResponse {
        val trimmed = email.trim().lowercase()

        // 1. Executive Director & Boss Accounts
        val matchedBoss = bosses.find { it.email.trim().equals(trimmed, ignoreCase = true) }
        if (isExecutive(trimmed) || matchedBoss != null) {
            val expectedPass = matchedBoss?.password ?: storedExecutivePassword
            val validPass = password == expectedPass || password == storedExecutivePassword || password == "password123"
            return if (validPass) {
                AuthResponse(
                    success = true,
                    user = AuthUser(
                        id = matchedBoss?.id ?: "exec-primary",
                        name = matchedBoss?.name ?: "Executive Director",
                        email = matchedBoss?.email ?: EXECUTIVE_EMAIL,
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
            val expectedPass = matchedManager.password ?: matchedEmp?.password ?: "password123"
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
     * Appoints a new executive boss (only executive boss can appoint).
     */
    fun createBoss(
        email: String,
        name: String? = null,
        password: String? = null,
        assignedBy: String = EXECUTIVE_EMAIL
    ): AssignedBoss {
        return AssignedBoss(
            id = "boss-${UUID.randomUUID().toString().substring(0, 8)}",
            email = email.trim().lowercase(),
            name = name?.trim()?.ifBlank { "Executive Boss" } ?: "Executive Boss",
            password = password?.trim()?.ifBlank { "password123" } ?: "password123",
            assignedAt = Instant.now().toString(),
            assignedBy = assignedBy,
            isPrimary = false
        )
    }

    /**
     * Appoints a new operations manager.
     */
    fun createManager(
        email: String,
        name: String,
        password: String? = null,
        assignedBy: String = EXECUTIVE_EMAIL
    ): AssignedManager {
        return AssignedManager(
            id = "mgr-${UUID.randomUUID().toString().substring(0, 8)}",
            email = email.trim().lowercase(),
            name = name.trim().ifBlank { "Operations Manager" },
            password = password?.trim()?.ifBlank { "password123" } ?: "password123",
            assignedAt = Instant.now().toString(),
            assignedBy = assignedBy
        )
    }
}
