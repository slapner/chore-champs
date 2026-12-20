package com.chorechamps.tv.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Non-2xx HTTP answer. */
class HttpError(val code: Int, val error: String?) : IOException("HTTP $code ${error.orEmpty()}") {
    val isUnauthorized: Boolean get() = code == 401 || code == 403
}

sealed interface SocketEvent {
    data object Open : SocketEvent
    data class Message(val text: String) : SocketEvent
    /**
     * Socket ended. [httpCode] is set when the upgrade itself was rejected (e.g. 401, 409);
     * [closeCode] is the WebSocket close code (4001 = device revoked).
     */
    data class Closed(val httpCode: Int?, val closeCode: Int?, val reason: String?) : SocketEvent
}

class ApiClient(
    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build(),
) {
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    /** Returns parsed body plus the server's Date header (epoch ms) when present. */
    private suspend fun <T> call(request: Request, serializer: KSerializer<T>): Pair<T, Long?> =
        withContext(Dispatchers.IO) {
            http.newCall(request).execute().use { res -> parse(res, serializer) }
        }

    private fun <T> parse(res: Response, serializer: KSerializer<T>): Pair<T, Long?> {
        val body = res.body?.string().orEmpty()
        if (!res.isSuccessful) {
            val err = runCatching { ApiJson.decodeFromString(ApiError.serializer(), body).error }.getOrNull()
            throw HttpError(res.code, err)
        }
        val date = res.headers.getDate("Date")?.time
        return ApiJson.decodeFromString(serializer, body) to date
    }

    suspend fun pairStart(base: String): Pair<PairStartRes, Long?> = call(
        Request.Builder().url("$base/api/pair/start").post("{}".toRequestBody(jsonType)).build(),
        PairStartRes.serializer(),
    )

    suspend fun pairPoll(base: String, pairingId: String): PairPollRes = call(
        Request.Builder().url("$base/api/pair/$pairingId").get().build(),
        PairPollRes.serializer(),
    ).first

    suspend fun state(base: String, token: String): AppState = call(
        Request.Builder().url("$base/api/state").header("Authorization", "Bearer $token").get().build(),
        AppState.serializer(),
    ).first

    /** POST /api/redeem as this TV. Throws [HttpError] (e.g. "insufficient_points") on a non-2xx answer. */
    suspend fun redeem(base: String, token: String, kidId: String, rewardId: String) {
        val json = ApiJson.encodeToString(RedeemReq.serializer(), RedeemReq(kidId, rewardId))
        val req = Request.Builder()
            .url("$base/api/redeem")
            .header("Authorization", "Bearer $token")
            .post(json.toRequestBody(jsonType))
            .build()
        withContext(Dispatchers.IO) {
            http.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    val text = res.body?.string().orEmpty()
                    val err = runCatching { ApiJson.decodeFromString(ApiError.serializer(), text).error }.getOrNull()
                    throw HttpError(res.code, err)
                }
            }
        }
    }

    /**
     * Opens /api/live with the device token in the Authorization header (never in the URL).
     * The flow ends after a [SocketEvent.Closed]. [onSocket] hands out the socket for pings.
     */
    fun live(base: String, token: String, onSocket: (WebSocket) -> Unit): Flow<SocketEvent> = callbackFlow {
        val req = Request.Builder()
            .url("$base/api/live")
            .header("Authorization", "Bearer $token")
            .build()
        val ws = http.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                trySend(SocketEvent.Open)
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                trySend(SocketEvent.Message(text))
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                trySend(SocketEvent.Closed(null, code, reason))
                close()
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                trySend(SocketEvent.Closed(null, code, reason))
                close()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                trySend(SocketEvent.Closed(response?.code, null, t.message))
                close()
            }
        })
        onSocket(ws)
        awaitClose { ws.cancel() }
    }
}
