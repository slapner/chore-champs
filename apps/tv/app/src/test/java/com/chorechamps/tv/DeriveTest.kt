package com.chorechamps.tv

import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.LedgerEntry
import com.chorechamps.tv.data.Reward
import com.chorechamps.tv.domain.backoffMillis
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.goalText
import com.chorechamps.tv.domain.groupReasons
import com.chorechamps.tv.domain.leaderId
import com.chorechamps.tv.domain.nextGoal
import com.chorechamps.tv.domain.ranks
import com.chorechamps.tv.domain.splitCode
import com.chorechamps.tv.domain.visibleRecent
import org.junit.Assert.assertEquals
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
    fun ranksByBalanceWithTies() {
        assertEquals(mapOf("june" to 1, "milo" to 2, "theo" to 3), ranks(kids))
        val tied = kids.map { it.copy(balance = 10) }
        assertEquals(setOf(1), ranks(tied).values.toSet())
        assertEquals("june", leaderId(kids))
        assertNull(leaderId(tied))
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
}
