package com.chorechamps.tv

import com.chorechamps.tv.data.CelebrateEvent
import com.chorechamps.tv.data.CelebrateGoal
import com.chorechamps.tv.data.CelebrateKid
import com.chorechamps.tv.data.GoalShare
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.LedgerEntry
import com.chorechamps.tv.data.Reward
import com.chorechamps.tv.data.TeamGoal
import com.chorechamps.tv.domain.backoffMillis
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.goalPointsEach
import com.chorechamps.tv.domain.goalPointsTotal
import com.chorechamps.tv.domain.goalPrevSaved
import com.chorechamps.tv.domain.goalText
import com.chorechamps.tv.domain.groupReasons
import com.chorechamps.tv.domain.joinNames
import com.chorechamps.tv.domain.nextGoal
import com.chorechamps.tv.domain.orderedKids
import com.chorechamps.tv.domain.splitCode
import com.chorechamps.tv.domain.teamGoalFraction
import com.chorechamps.tv.domain.teamGoalReached
import com.chorechamps.tv.domain.teamGoalText
import com.chorechamps.tv.domain.visibleRecent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DeriveTest {
    private val kids = listOf(
        Kid("milo", "Milo", "fox", "#FF6B5B", 0, 1240),
        Kid("june", "June", "owl", "#FFC23C", 1, 1385),
        Kid("theo", "Theo", "whale", "#3BB4EE", 2, 960),
    )
    private val rewards = listOf(
        Reward("r1", "Pick movie night film", 300),
        Reward("r2", "Extra 30 min screen time", 400),
        Reward("r3", "Ice cream trip", 600),
        Reward("r4", "Stay up late", 750),
        Reward("r5", "New Lego set", 2000),
        Reward("r6", "Retired", 1000, active = false),
    )

    @Test
    fun kidsStayInFamilyOrderNotByPoints() {
        // No leaderboard: June has the most points but keeps her sortOrder slot.
        val shuffled = AppState(kids = listOf(kids[2], kids[1], kids[0]))
        assertEquals(listOf("milo", "june", "theo"), orderedKids(shuffled).map { it.id })
    }

    @Test
    fun nextGoalSkipsAffordableAndInactive() {
        val g = nextGoal(1240, rewards)!!
        assertEquals("New Lego set", g.reward.title)
        assertEquals(760, g.remaining)
        assertEquals("760 to New Lego set", goalText(g))
        val all = nextGoal(5000, rewards)!!
        assertTrue(all.unlockedAll)
        assertEquals(1f, all.fraction, 0.0001f)
        assertNull(nextGoal(10, emptyList()))
    }

    @Test
    fun formatsNumbers() {
        assertEquals("1,240", formatPoints(1240))
        assertEquals("+20", formatDelta(20))
        assertEquals("\u221210", formatDelta(-10))
        assertEquals("K7Q" to "2MX", splitCode("k7q-2mx"))
        assertEquals(1000L, backoffMillis(0))
        assertEquals(30_000L, backoffMillis(10))
        assertEquals(listOf("Feed the dog \u00d72", "Make bed"), groupReasons(listOf("Feed the dog", "Make bed", "Feed the dog")))
        assertEquals("\u2212300", formatDelta(-300))
        assertEquals("-40", formatPoints(-40))
    }

    @Test
    fun recentDropsUndone() {
        val recent = listOf(
            LedgerEntry("a", "milo", 15, "Feed the dog", createdAt = 3),
            LedgerEntry("b", "theo", -10, "Not listening", createdAt = 2, undone = true),
            LedgerEntry("c", "june", 20, "Empty dishwasher", createdAt = 4),
        )
        assertEquals(listOf("c", "a"), visibleRecent(recent).map { it.id })
        assertEquals(listOf("a"), visibleRecent(recent, kidId = "milo").map { it.id })
    }

    @Test
    fun teamGoalLabels() {
        val g = TeamGoal("g1", "Trip to the zoo", "star", target = 1000, saved = 640,
            byKid = listOf(GoalShare("june", 400), GoalShare("milo", 240)))
        assertFalse(teamGoalReached(g))
        assertEquals("360 to go!", teamGoalText(g))
        assertEquals(0.64f, teamGoalFraction(g.saved, g.target), 0.0001f)
        val done = g.copy(saved = 1200)
        assertTrue(teamGoalReached(done))
        assertEquals("Goal reached!", teamGoalText(done))
        assertEquals(1f, teamGoalFraction(done.saved, done.target), 0.0001f)
        assertEquals(1f, teamGoalFraction(5, 0), 0.0001f)
    }

    @Test
    fun goalCelebrationMath() {
        val e = CelebrateEvent(
            kidId = "milo", kind = "goal", delta = -50, newBalance = 1190,
            kids = listOf(CelebrateKid("milo", 1190), CelebrateKid("june", 1335)),
            goal = CelebrateGoal("g1", "Trip to the zoo", "star", saved = 740, target = 1000),
        )
        assertEquals(50, goalPointsEach(e))
        assertEquals(100, goalPointsTotal(e))
        assertEquals(640, goalPrevSaved(e))
        val solo = CelebrateEvent(kidId = "milo", kind = "goal", delta = -30, newBalance = 10,
            goal = CelebrateGoal(saved = 20, target = 100))
        assertEquals(1, solo.crew.size)
        assertEquals(0, goalPrevSaved(solo)) // never below zero
    }

    @Test
    fun joinsNames() {
        assertEquals("", joinNames(emptyList()))
        assertEquals("Milo", joinNames(listOf("Milo")))
        assertEquals("Milo & June", joinNames(listOf("Milo", "June")))
        assertEquals("Milo, June & Theo", joinNames(listOf("Milo", "June", "Theo")))
    }
}
