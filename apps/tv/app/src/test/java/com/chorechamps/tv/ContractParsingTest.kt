package com.chorechamps.tv

import com.chorechamps.tv.data.ApiJson
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.PairPollRes
import com.chorechamps.tv.data.PairStartRes
import com.chorechamps.tv.data.parseLiveMessage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ContractParsingTest {

    private val stateJson = """
        {
          "family": {"name": "Sample family", "soundsOn": true, "timeZone": "America/Chicago", "extra": 1},
          "kids": [
            {"id": "k1", "name": "Milo", "avatar": "fox", "color": "#FF6B5B", "sortOrder": 0,
             "balance": 1240, "weekEarned": 180, "weekByDay": [20,25,40,15,35,20,25]},
            {"id": "k2", "name": "June", "avatar": "dragon", "color": "#FFC23C", "sortOrder": 1,
             "balance": 1385, "weekEarned": 215, "weekByDay": [0,0,0,0,0,0,0], "futureField": {"a": [1]}}
          ],
          "chores": [{"id": "c1", "title": "Make bed", "points": 10, "kind": "earn", "icon": "bed", "active": true, "sortOrder": 0}],
          "rewards": [{"id": "r1", "title": "New Lego set", "cost": 2000, "icon": "lego", "active": true, "sortOrder": 4}],
          "recent": [
            {"id": "l1", "kidId": "k2", "delta": 20, "reason": "Empty dishwasher", "kind": "chore",
             "choreId": "c3", "rewardId": null, "createdAt": 1766180000000, "undone": false},
            {"id": "l2", "kidId": "k1", "delta": -300, "reason": "Redeemed Movie night", "kind": "redeem",
             "choreId": null, "rewardId": "r0", "createdAt": 1766100000000, "undone": true}
          ],
          "serverTime": 1766180001000
        }
    """.trimIndent()

    @Test
    fun parsesAppStateAndIgnoresUnknownKeys() {
        val s = ApiJson.decodeFromString(AppState.serializer(), stateJson)
        assertEquals("America/Chicago", s.family.timeZone)
        assertTrue(s.family.soundsOn)
        assertEquals(2, s.kids.size)
        assertEquals(1240, s.kids[0].balance)
        assertEquals(7, s.kids[0].weekByDay.size)
        assertEquals("dragon", s.kids[1].avatar) // unknown avatar kept as-is, UI falls back to star
        assertEquals(-300, s.recent[1].delta)
        assertNull(s.recent[1].choreId)
        assertTrue(s.recent[1].undone)
        assertEquals(1766180001000, s.serverTime)
    }

    @Test
    fun parsesLiveStateMessage() {
        val msg = parseLiveMessage("""{"type":"state","state":$stateJson}""")
        assertNotNull(msg)
        assertEquals("state", msg!!.type)
        assertEquals("June", msg.state!!.kids[1].name)
    }

    @Test
    fun parsesLiveCelebrateMessage() {
        val msg = parseLiveMessage(
            """{"type":"celebrate","event":{"kidId":"k2","kind":"earn","delta":35,
               "reasons":["Empty dishwasher","Feed the dog"],"newBalance":1420,"at":1766180000000}}"""
        )
        assertNotNull(msg)
        val e = msg!!.event!!
        assertEquals("k2", e.kidId)
        assertEquals(35, e.delta)
        assertEquals(listOf("Empty dishwasher", "Feed the dog"), e.reasons)
        assertEquals(1420, e.newBalance)
    }

    @Test
    fun parsesRevokedAndSkipsPongAndJunk() {
        assertEquals("revoked", parseLiveMessage("""{"type":"revoked"}""")?.type)
        assertNull(parseLiveMessage("pong"))
        assertNull(parseLiveMessage(""))
        assertNull(parseLiveMessage("{not json"))
        assertNull(parseLiveMessage("""{"type":"something-new","x":1}"""))
        assertNull(parseLiveMessage("""{"type":"state"}""")) // state missing
    }

    @Test
    fun parsesPairingResponses() {
        val start = ApiJson.decodeFromString(
            PairStartRes.serializer(), """{"pairingId":"p_abc","code":"K7Q2MX","expiresAt":1766180600000}"""
        )
        assertEquals("K7Q2MX", start.code)
        val pending = ApiJson.decodeFromString(PairPollRes.serializer(), """{"status":"pending"}""")
        assertEquals("pending", pending.status)
        assertNull(pending.deviceToken)
        val paired = ApiJson.decodeFromString(
            PairPollRes.serializer(), """{"status":"paired","deviceToken":"tok","deviceId":"d1"}"""
        )
        assertEquals("tok", paired.deviceToken)
        assertFalse(paired.deviceId.isNullOrEmpty())
    }
}
