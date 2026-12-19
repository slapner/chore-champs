package com.chorechamps.tv.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/*
 * Kotlin mirror of apps/web/shared/contract.ts (only what the TV needs).
 * Enum-like fields (avatar, icon, kind, type, status) stay String so an unknown
 * value from a newer server never breaks parsing.
 */

@Serializable
data class Family(
    val name: String = "",
    val soundsOn: Boolean = false,
    val timeZone: String = "UTC",
)

@Serializable
data class Kid(
    val id: String,
    val name: String = "",
    val avatar: String = "",
    val color: String = "#3BB4EE",
    val sortOrder: Int = 0,
    val balance: Int = 0,
    val weekEarned: Int = 0,
    val weekByDay: List<Int> = emptyList(),
)

@Serializable
data class Chore(
    val id: String,
    val title: String = "",
    val points: Int = 0,
    val kind: String = "earn",
    val icon: String = "star",
    val active: Boolean = true,
    val sortOrder: Int = 0,
)

@Serializable
data class Reward(
    val id: String,
    val title: String = "",
    val cost: Int = 0,
    val icon: String = "gift",
    val active: Boolean = true,
    val sortOrder: Int = 0,
)

@Serializable
data class LedgerEntry(
    val id: String,
    val kidId: String,
    val delta: Int = 0,
    val reason: String = "",
    val kind: String = "custom",
    val choreId: String? = null,
    val rewardId: String? = null,
    val createdAt: Long = 0,
    val undone: Boolean = false,
)

@Serializable
data class AppState(
    val family: Family = Family(),
    val kids: List<Kid> = emptyList(),
    val chores: List<Chore> = emptyList(),
    val rewards: List<Reward> = emptyList(),
    val recent: List<LedgerEntry> = emptyList(),
    val serverTime: Long = 0,
)

@Serializable
data class CelebrateEvent(
    val kidId: String,
    val kind: String = "earn",
    val delta: Int = 0,
    val reasons: List<String> = emptyList(),
    val newBalance: Int = 0,
    val at: Long = 0,
)

/** Flat form of the LiveMessage union: `type` decides which field is present. */
@Serializable
data class LiveMessage(
    val type: String,
    val state: AppState? = null,
    val event: CelebrateEvent? = null,
)

@Serializable
data class PairStartRes(
    val pairingId: String,
    val code: String,
    val expiresAt: Long = 0,
)

/** Flat form of the PairPollRes union: status = pending | expired | paired. */
@Serializable
data class PairPollRes(
    val status: String,
    val deviceToken: String? = null,
    val deviceId: String? = null,
)

@Serializable
data class ApiError(val error: String = "", val message: String? = null)

val ApiJson: Json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    coerceInputValues = true
    isLenient = true
}

/** Decodes a socket text frame; returns null for "pong", junk, or unknown message types. */
fun parseLiveMessage(text: String): LiveMessage? {
    val t = text.trim()
    if (t.isEmpty() || !t.startsWith("{")) return null
    val msg = runCatching { ApiJson.decodeFromString(LiveMessage.serializer(), t) }.getOrNull() ?: return null
    return when (msg.type) {
        "state" -> if (msg.state != null) msg else null
        "celebrate" -> if (msg.event != null) msg else null
        "revoked" -> msg
        else -> null
    }
}
