package com.chorechamps.tv.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.chorechamps.tv.BuildConfig
import com.chorechamps.tv.data.ApiClient
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.CelebrateEvent
import com.chorechamps.tv.data.HttpError
import com.chorechamps.tv.data.SettingsStore
import com.chorechamps.tv.data.SocketEvent
import com.chorechamps.tv.data.StoredSettings
import com.chorechamps.tv.data.parseLiveMessage
import com.chorechamps.tv.domain.backoffMillis
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import okhttp3.WebSocket

sealed interface Screen {
    data object Loading : Screen
    data object Pairing : Screen
    data object Settings : Screen
    data object Scoreboard : Screen
    data class KidDetail(val kidId: String) : Screen
    data object Rewards : Screen
}

enum class Connection { Connecting, Live, Reconnecting }

data class PairingUi(
    val code: String? = null,
    /** Local (TV clock) time the code expires; derived from the server's TTL, not its absolute time. */
    val expiresAtLocal: Long = 0,
    val error: String? = null,
)

data class UiState(
    val screen: Screen = Screen.Loading,
    val apiBaseUrl: String = BuildConfig.API_BASE_URL,
    val apiUrlOverridden: Boolean = false,
    val paired: Boolean = false,
    val pairing: PairingUi = PairingUi(),
    val app: AppState? = null,
    val connection: Connection = Connection.Connecting,
    val lastUpdated: Long? = null,
    val celebrations: List<CelebrateEvent> = emptyList(),
    /** Server answered 409 needs_setup: the family hasn't been created on the phone yet. */
    val needsSetup: Boolean = false,
)

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val store = SettingsStore(app)
    private val api = ApiClient()

    private val _ui = MutableStateFlow(UiState())
    val ui: StateFlow<UiState> = _ui.asStateFlow()

    private var settings: StoredSettings? = null
    private var foreground = false
    private var liveJob: Job? = null
    private var liveKey: String? = null
    private var pairJob: Job? = null
    private var pairKey: String? = null

    init {
        viewModelScope.launch {
            store.settings.collect { s ->
                settings = s
                _ui.update { u ->
                    val paired = s.deviceToken != null
                    val screen = when {
                        !paired && u.screen != Screen.Settings -> Screen.Pairing
                        paired && (u.screen == Screen.Loading || u.screen == Screen.Pairing) -> Screen.Scoreboard
                        else -> u.screen
                    }
                    u.copy(
                        screen = screen,
                        paired = paired,
                        apiBaseUrl = s.apiBaseUrl,
                        apiUrlOverridden = s.apiUrlOverride != null,
                        app = if (paired) u.app else null,
                        celebrations = if (paired) u.celebrations else emptyList(),
                    )
                }
                reconcile()
            }
        }
    }

    /** Called from the Activity's onStart/onStop: network work only runs while visible. */
    fun setForeground(value: Boolean) {
        foreground = value
        reconcile()
    }

    private fun reconcile() {
        val s = settings
        val token = s?.deviceToken
        val base = s?.apiBaseUrl
        if (!foreground || s == null || base == null) {
            stopLive(); stopPairing(); return
        }
        if (token != null) {
            stopPairing()
            val key = "$base|$token"
            if (liveKey != key || liveJob?.isActive != true) {
                stopLive()
                liveKey = key
                liveJob = viewModelScope.launch { runLive(base, token) }
            }
        } else {
            stopLive()
            if (_ui.value.screen == Screen.Pairing) {
                if (pairKey != base || pairJob?.isActive != true) {
                    stopPairing()
                    pairKey = base
                    pairJob = viewModelScope.launch { runPairing(base) }
                }
            } else {
                stopPairing()
            }
        }
    }

    private fun stopLive() { liveJob?.cancel(); liveJob = null; liveKey = null }
    private fun stopPairing() { pairJob?.cancel(); pairJob = null; pairKey = null }

    // ------------------------------------------------------------------ pairing

    private suspend fun runPairing(base: String) {
        while (true) {
            try {
                val (res, serverDate) = api.pairStart(base)
                val receivedAt = System.currentTimeMillis()
                // Contract gap: PairStartRes has no serverTime. Use the HTTP Date header (or our clock)
                // to turn the absolute expiresAt into a TTL so a skewed TV clock can't break the countdown.
                val ttl = (res.expiresAt - (serverDate ?: receivedAt)).coerceIn(30_000L, 15 * 60_000L)
                val expiresLocal = receivedAt + ttl
                _ui.update { it.copy(pairing = PairingUi(res.code, expiresLocal, null)) }
                // Poll a little past expiry: a pairing claimed at the last second still delivers its token.
                poll@ while (System.currentTimeMillis() < expiresLocal + 4_000) {
                    delay(2_000)
                    val poll = try {
                        api.pairPoll(base, res.pairingId)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: HttpError) {
                        if (e.code == 404 || e.code == 410) break@poll else continue@poll
                    } catch (e: Exception) {
                        continue@poll
                    }
                    when (poll.status) {
                        "paired" -> {
                            val token = poll.deviceToken
                            if (!token.isNullOrBlank()) {
                                store.saveDevice(token, poll.deviceId)
                                return
                            }
                            break@poll
                        }
                        "expired" -> break@poll
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _ui.update {
                    it.copy(pairing = PairingUi(null, 0, "Can't reach Chore Champs at ${base.removePrefix("https://")}"))
                }
                delay(5_000)
            }
        }
    }

    // ------------------------------------------------------------------ live

    private suspend fun runLive(base: String, token: String) {
        var attempt = 0
        while (true) {
            _ui.update { it.copy(connection = if (it.app == null || attempt == 0) Connection.Connecting else Connection.Reconnecting) }
            try {
                applyState(api.state(base, token))
            } catch (e: CancellationException) {
                throw e
            } catch (e: HttpError) {
                if (e.isUnauthorized) { revoke(); return }
                if (e.code == 409) {
                    _ui.update { it.copy(needsSetup = true) }
                    delay(30_000)
                    continue
                }
            } catch (e: Exception) {
                // offline: keep last-known state, fall through to the socket attempt / backoff
            }

            var revoked = false
            var needsSetup = false
            coroutineScope {
                var socket: WebSocket? = null
                var lastRx = System.currentTimeMillis()
                val pinger = launch {
                    while (true) {
                        delay(25_000)
                        socket?.send("ping")
                        // No frame (not even "pong") for ~2 ping periods → treat the socket as dead.
                        if (System.currentTimeMillis() - lastRx > 65_000) socket?.cancel()
                    }
                }
                api.live(base, token) { socket = it }.collect { ev ->
                    when (ev) {
                        SocketEvent.Open -> {
                            attempt = 0
                            lastRx = System.currentTimeMillis()
                            _ui.update { it.copy(connection = Connection.Live) }
                        }
                        is SocketEvent.Message -> {
                            lastRx = System.currentTimeMillis()
                            val msg = parseLiveMessage(ev.text) ?: return@collect
                            when (msg.type) {
                                "state" -> applyState(msg.state!!)
                                "celebrate" -> enqueueCelebration(msg.event!!)
                                "revoked" -> { revoked = true; socket?.close(1000, null) }
                            }
                        }
                        is SocketEvent.Closed -> {
                            if (ev.httpCode == 401 || ev.httpCode == 403 || ev.closeCode == 4001) revoked = true
                            if (ev.httpCode == 409) needsSetup = true
                        }
                    }
                }
                pinger.cancel()
            }
            if (revoked) { revoke(); return }
            if (needsSetup) {
                _ui.update { it.copy(needsSetup = true) }
                delay(30_000)
                continue
            }
            _ui.update { it.copy(connection = Connection.Reconnecting) }
            delay(backoffMillis(attempt))
            attempt++
        }
    }

    private fun applyState(s: AppState) {
        _ui.update { u ->
            val screen = u.screen
            val fixed = if (screen is Screen.KidDetail && s.kids.none { it.id == screen.kidId }) Screen.Scoreboard else screen
            u.copy(app = s, lastUpdated = System.currentTimeMillis(), screen = fixed, needsSetup = false)
        }
    }

    private fun enqueueCelebration(e: CelebrateEvent) {
        _ui.update { it.copy(celebrations = (it.celebrations + e).takeLast(6)) }
    }

    private suspend fun revoke() {
        _ui.update { it.copy(app = null, celebrations = emptyList(), screen = Screen.Pairing, pairing = PairingUi(), needsSetup = false) }
        store.clearDevice()
    }

    // ------------------------------------------------------------------ navigation

    fun dismissCelebration() {
        _ui.update { it.copy(celebrations = it.celebrations.drop(1)) }
    }

    /**
     * Redeems a reward for a kid from the TV (after the on-screen "Are you sure?").
     * Returns null on success (the celebration arrives over the live socket), else a short message.
     */
    suspend fun redeem(kidId: String, rewardId: String): String? {
        val s = settings ?: return "Not connected yet. Try again."
        val token = s.deviceToken ?: return "This TV isn't paired."
        return try {
            api.redeem(s.apiBaseUrl, token, kidId, rewardId)
            null
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpError) {
            when {
                e.error == "insufficient_points" -> "Not enough points yet. Keep earning!"
                e.code == 404 -> "That reward isn't available anymore."
                e.code == 403 -> "Redeeming from the TV isn't turned on yet."
                else -> "Couldn't redeem. Try again."
            }
        } catch (e: Exception) {
            "Couldn't reach Chore Champs. Try again."
        }
    }

    fun openKid(id: String) = go(Screen.KidDetail(id))
    fun openRewards() = go(Screen.Rewards)
    fun openScoreboard() = go(Screen.Scoreboard)

    fun openSettings() {
        go(Screen.Settings)
        reconcile()
    }

    private fun go(screen: Screen) = _ui.update { it.copy(screen = screen) }

    /** @return true if handled (otherwise the Activity may finish). */
    fun back(): Boolean {
        val u = _ui.value
        if (u.celebrations.isNotEmpty()) { dismissCelebration(); return true }
        return when (u.screen) {
            is Screen.KidDetail, Screen.Rewards -> { go(Screen.Scoreboard); true }
            Screen.Settings -> { closeSettings(); true }
            else -> false
        }
    }

    /** Remote Menu key. */
    fun onMenu() {
        when (_ui.value.screen) {
            Screen.Pairing -> openSettings()
            Screen.Scoreboard, is Screen.KidDetail -> if (_ui.value.app != null) openRewards()
            Screen.Rewards -> openScoreboard()
            else -> Unit
        }
    }

    fun closeSettings() {
        go(if (_ui.value.paired) Screen.Scoreboard else Screen.Pairing)
        reconcile()
    }

    fun saveApiUrl(url: String?) {
        viewModelScope.launch {
            store.setApiUrl(url)
            _ui.update { it.copy(pairing = PairingUi()) }
            closeSettings()
        }
    }

    fun unpair() {
        viewModelScope.launch { revoke() }
    }
}
