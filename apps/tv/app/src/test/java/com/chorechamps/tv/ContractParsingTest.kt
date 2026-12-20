package com.chorechamps.tv

import com.chorechamps.tv.data.ApiJson
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.PairPollRes
import com.chorechamps.tv.data.PairStartRes
import com.chorechamps.tv.data.parseLiveMessage
import com.chorechamps.tv.domain.isEmojiIcon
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
        assertNull(s.teamGoal) // older servers leave it out
        assertNull(s.recent[0].goalId)
    }

    @Test
    fun parsesTeamGoalAndGoalLedgerEntries() {
        val json = """
            {
              "family": {"name": "Sample family", "soundsOn": false, "timeZone": "UTC"},
              "kids": [{"id": "k1", "name": "Milo", "balance": 1190}, {"id": "k2", "name": "June", "balance": 1335}],
              "chores": [], "rewards": [],
              "teamGoal": {"id": "g1", "title": "Trip to the zoo", "icon": "star", "target": 1000, "saved": 640,
                "byKid": [{"kidId": "k2", "points": 400}, {"kidId": "k1", "points": 240}],
                "createdAt": 1766000000000, "completedAt": null, "newThing": true},
              "recent": [
                {"id": "l1", "kidId": "k1", "delta": -50, "reason": "Trip to the zoo", "kind": "goal",
                 "choreId": null, "rewardId": null, "goalId": "g1", "createdAt": 1766180000000, "undone": false},
                {"id": "l2", "kidId": "k2", "delta": 20, "reason": "Make bed", "kind": "chore",
                 "choreId": "c1", "rewardId": null, "goalId": null, "createdAt": 1766170000000, "undone": false}
              ],
              "serverTime": 1766180001000
            }
        """.trimIndent()
        val s = ApiJson.decodeFromString(AppState.serializer(), json)
        val g = s.teamGoal!!
        assertEquals("Trip to the zoo", g.title)
        assertEquals(1000, g.target)
        assertEquals(640, g.saved)
        assertEquals(listOf("k2" to 400, "k1" to 240), g.byKid.map { it.kidId to it.points })
        assertNull(g.completedAt)
        assertEquals("goal", s.recent[0].kind)
        assertEquals("g1", s.recent[0].goalId)
        assertNull(s.recent[1].goalId)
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
        // Old payload without "kids": defaults to just kidId.
        assertEquals(listOf("k2" to 1420), e.kids.map { it.kidId to it.newBalance })
        assertEquals(1, e.crew.size)
        assertNull(e.goal)
    }

    @Test
    fun parsesMultiKidCelebrate() {
        val e = parseLiveMessage(
            """{"type":"celebrate","event":{"kidId":"k1","kind":"earn","delta":20,"reasons":["Clean room"],
               "newBalance":1260,"kids":[{"kidId":"k1","newBalance":1260},{"kidId":"k2","newBalance":1405}],
               "at":1766180000000}}"""
        )!!.event!!
        assertEquals(listOf("k1", "k2"), e.crew.map { it.kidId })
        assertEquals(1405, e.crew[1].newBalance)
        assertNull(e.goal)
    }

    @Test
    fun parsesGoalCelebrate() {
        val e = parseLiveMessage(
            """{"type":"celebrate","event":{"kidId":"k1","kind":"goal","delta":-50,"reasons":["Trip to the zoo"],
               "newBalance":1190,"kids":[{"kidId":"k1","newBalance":1190},{"kidId":"k2","newBalance":1335}],
               "goal":{"id":"g1","title":"Trip to the zoo","icon":"star","saved":1000,"target":1000,"reached":true},
               "at":1766180000000}}"""
        )!!.event!!
        assertEquals("goal", e.kind)
        assertEquals(2, e.crew.size)
        val g = e.goal!!
        assertEquals("Trip to the zoo", g.title)
        assertEquals(1000, g.saved)
        assertTrue(g.reached)
    }

    @Test
    fun emptyKidsListFallsBackToKidId() {
        val e = parseLiveMessage(
            """{"type":"celebrate","event":{"kidId":"k1","kind":"earn","delta":5,"newBalance":10,"kids":[],"at":1}}"""
        )!!.event!!
        assertEquals(listOf("k1" to 10), e.crew.map { it.kidId to it.newBalance })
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

    @Test
    fun parsesEmojiIconsAlongsideIconKeys() {
        val json = """
            {
              "kids": [{"id": "k1", "name": "Milo"}],
              "chores": [
                {"id": "c1", "title": "Brush teeth", "points": 5, "icon": "\uD83E\uDDB7"},
                {"id": "c2", "title": "Swim practice", "points": 15, "icon": "🏊‍♀️"},
                {"id": "c3", "title": "Make bed", "points": 10, "icon": "bed"}
              ],
              "rewards": [{"id": "r1", "title": "Flag day", "cost": 50, "icon": "🇺🇸"}],
              "teamGoal": {"id": "g1", "title": "Beach trip", "icon": "🏖️", "target": 500, "saved": 0}
            }
        """.trimIndent()
        val s = ApiJson.decodeFromString(AppState.serializer(), json)
        assertEquals("\uD83E\uDDB7", s.chores[0].icon) // 🦷 via JSON escapes
        assertEquals("🏊‍♀️", s.chores[1].icon) // ZWJ sequence kept whole
        assertEquals("bed", s.chores[2].icon)
        assertEquals("🇺🇸", s.rewards[0].icon)
        assertEquals("🏖️", s.teamGoal!!.icon)
        assertTrue(isEmojiIcon(s.chores[0].icon))
        assertTrue(isEmojiIcon(s.chores[1].icon))
        assertTrue(isEmojiIcon(s.rewards[0].icon))
        assertTrue(isEmojiIcon(s.teamGoal!!.icon))
        assertFalse(isEmojiIcon(s.chores[2].icon)) // drawn key
        assertFalse(isEmojiIcon("rocket")) // unknown ASCII key: drawn fallback, not text
        assertFalse(isEmojiIcon(""))
        assertFalse(isEmojiIcon(null))
    }

    @Test
    fun oldKidPayloadStillParsesWithoutNewFields() {
        val s = ApiJson.decodeFromString(AppState.serializer(), """{"kids":[{"id":"k1","name":"Milo","avatar":"fox"}]}""")
        assertEquals("fox", s.kids[0].avatar)
        assertEquals(0, s.kids[0].balance)
    }
}
