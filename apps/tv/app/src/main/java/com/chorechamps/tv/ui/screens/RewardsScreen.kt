package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.Reward
import com.chorechamps.tv.domain.activeRewards
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.orderedKids
import com.chorechamps.tv.ui.avatars.Avatar
import com.chorechamps.tv.ui.components.BackPill
import com.chorechamps.tv.ui.components.FloatingDecor
import com.chorechamps.tv.ui.components.HeaderRow
import com.chorechamps.tv.ui.components.Icon
import com.chorechamps.tv.ui.components.OutlinePill
import com.chorechamps.tv.ui.components.Pill
import com.chorechamps.tv.ui.components.RewardsDecor
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.sticker
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display

@Composable
fun RewardsScreen(app: AppState, onBack: () -> Unit) {
    val kids = orderedKids(app)
    val rewards = activeRewards(app)
    val backFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { backFocus.requestFocus() } }
    Box(Modifier.fillMaxSize()) {
        FloatingDecor(RewardsDecor)
        Column(Modifier.fillMaxSize().padding(SafePadding), verticalArrangement = Arrangement.spacedBy(32.dp)) {
            HeaderRow(start = {
                BackPill("Scoreboard", onBack, Modifier.focusRequester(backFocus))
                Txt("Rewards", display(72, lineHeight = 80.sp))
            }, end = {
                if (app.family.name.isNotBlank() && kids.size <= 3) OutlinePill(app.family.name)
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    kids.take(6).forEach { k ->
                        Row(
                            Modifier.sticker(999.dp, 6.dp).clip(CircleShape).background(CC.Raised)
                                .padding(start = 14.dp, end = 24.dp, top = 12.dp, bottom = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(Modifier.size(30.dp).clip(CircleShape).background(k.colorValue))
                            Txt("${k.name} ${formatPoints(k.balance)}", display(if (kids.size > 3) 30 else 36, lineHeight = 40.sp))
                        }
                    }
                }
            })
            if (rewards.isEmpty()) {
                Column(Modifier.fillMaxWidth().weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Icon("gift", CC.Sunflower, Modifier.size(160.dp), 1.6f)
                    Spacer(Modifier.height(20.dp))
                    Txt("No rewards yet", display(72))
                    Txt("Add some in the Chore Champs app on your phone.", body(36, CC.Muted))
                }
            } else {
                // Lowest to highest points, read top to bottom: the cheapest rewards first (left to
                // right), then the most expensive one as the big goal at the bottom.
                val big = rewards.last()
                val others = rewards.dropLast(1).take(4)
                if (others.isNotEmpty()) {
                    Row(Modifier.fillMaxWidth().weight(1f).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                        others.forEach { RewardCard(it, kids, Modifier.weight(1f).fillMaxHeight()) }
                        repeat(4 - others.size) { Spacer(Modifier.weight(1f)) }
                    }
                } else {
                    Spacer(Modifier.weight(1f))
                }
                BigGoal(big, kids, Modifier.fillMaxWidth().height(340.dp))
            }
        }
    }
}

@Composable
private fun BigGoal(reward: Reward, kids: List<Kid>, modifier: Modifier) {
    Row(
        modifier.sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(CC.Raised).padding(horizontal = 40.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(40.dp),
    ) {
        Column(Modifier.width(420.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                Box(Modifier.size(96.dp).clip(RoundedCornerShape(28.dp)).background(CC.Ground), contentAlignment = Alignment.Center) {
                    Icon(reward.icon, CC.Ink, Modifier.size(60.dp), 2f)
                }
                Pill("Big goal", Color.White, body(30, CC.Dark, FontWeight.ExtraBold), padding = PaddingValues(horizontal = 20.dp, vertical = 4.dp))
            }
            Txt(reward.title, display(60, lineHeight = 66.sp), maxLines = 2, minSize = 40)
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Txt(formatPoints(reward.cost), display(52, lineHeight = 56.sp))
                Txt("points", body(32, CC.Muted), Modifier.padding(bottom = 6.dp))
            }
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxHeight()) {
            val flag = 72.dp
            val trackW = maxWidth - flag - 24.dp
            val trackTop = maxHeight / 2 - 22.dp
            Box(Modifier.offset(y = trackTop).width(trackW).height(44.dp).clip(CircleShape).background(CC.Ground))
            val lineH = 8.dp
            kids.forEachIndexed { i, k ->
                val f = (k.balance.toFloat() / reward.cost).coerceIn(0f, 1f)
                val y = trackTop + 22.dp - (lineH + 3.dp) * kids.size / 2 + (lineH + 3.dp) * i
                if (f > 0f) Box(Modifier.offset(y = y).width(trackW * f.coerceAtLeast(0.02f)).height(lineH).clip(CircleShape).background(k.colorValue))
            }
            Box(
                Modifier.offset(x = maxWidth - flag, y = maxHeight / 2 - flag / 2).size(flag).sticker(36.dp, 6.dp).clip(CircleShape).background(Color.White),
                contentAlignment = Alignment.Center,
            ) { Icon("flag", CC.Dark, Modifier.size(44.dp), 2.6f) }
            // Markers alternate above/below the track in the order they sit along it (so neighbours
            // don't overlap); this is layout only — nothing is labelled or ranked by points.
            kids.sortedBy { (it.balance.toFloat() / reward.cost).coerceIn(0f, 1f) }.forEachIndexed { i, k ->
                val f = (k.balance.toFloat() / reward.cost).coerceIn(0f, 1f)
                val above = i % 2 == 0
                // Keep the 220-wide marker over the track even at 0% / 100%.
                val x = (trackW * f).coerceIn(80.dp, trackW - 40.dp) - 110.dp
                Column(
                    Modifier.offset(x = x, y = if (above) trackTop - 150.dp else trackTop + 54.dp).width(220.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (above) {
                        MarkerLabel(k)
                        Spacer(Modifier.height(6.dp))
                        MarkerAvatar(k)
                        Pointer(down = true)
                    } else {
                        Pointer(down = false)
                        MarkerAvatar(k)
                        Spacer(Modifier.height(6.dp))
                        MarkerLabel(k)
                    }
                }
            }
        }
    }
}

@Composable
private fun MarkerLabel(k: Kid) =
    Pill("${k.name} ${formatPoints(k.balance)}", k.colorValue, display(30, CC.Dark, lineHeight = 36.sp), padding = PaddingValues(horizontal = 14.dp, vertical = 0.dp))

@Composable
private fun MarkerAvatar(k: Kid) {
    Box(Modifier.size(72.dp).sticker(36.dp, 5.dp).clip(CircleShape).background(Color.White), contentAlignment = Alignment.Center) {
        Avatar(k.avatar, k.colorValue, Modifier.size(62.dp))
    }
}

@Composable
private fun Pointer(down: Boolean) {
    Canvas(Modifier.size(22.dp, 12.dp)) {
        val p = Path().apply {
            if (down) {
                moveTo(0f, 0f); lineTo(size.width, 0f); lineTo(size.width / 2, size.height)
            } else {
                moveTo(0f, size.height); lineTo(size.width, size.height); lineTo(size.width / 2, 0f)
            }
            close()
        }
        drawPath(p, Color.White)
    }
}

@Composable
private fun RewardCard(reward: Reward, kids: List<Kid>, modifier: Modifier) {
    val can = kids.filter { it.balance >= reward.cost }
    Box(modifier) {
        Column(
            Modifier.fillMaxSize().sticker(44.dp).clip(RoundedCornerShape(44.dp)).background(CC.Raised).padding(start = 28.dp, end = 28.dp, top = 40.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                Box(Modifier.size(88.dp).clip(RoundedCornerShape(26.dp)).background(CC.Ground), contentAlignment = Alignment.Center) {
                    Icon(reward.icon, CC.Ink, Modifier.size(54.dp), 2f)
                }
                Column {
                    Txt(formatPoints(reward.cost), display(52, lineHeight = 56.sp))
                    Txt("points", body(30, CC.Muted))
                }
            }
            Txt(reward.title, display(40, lineHeight = 44.sp), maxLines = 2, minSize = 30)
            Spacer(Modifier.weight(1f))
            Row(Modifier.fillMaxWidth().height(64.dp), verticalAlignment = Alignment.CenterVertically) {
                // One thin line per kid (family order, own color): everyone's own progress, no "best".
                val shownKids = kids.take(6)
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(CC.Ground).padding(4.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    shownKids.forEach { k ->
                        val f = (k.balance.toFloat() / reward.cost).coerceIn(0f, 1f)
                        Box(Modifier.fillMaxWidth().height(if (shownKids.size > 3) 5.dp else 7.dp)) {
                            if (f > 0f) {
                                Box(Modifier.fillMaxHeight().fillMaxWidth(f.coerceAtLeast(0.03f)).clip(CircleShape).background(k.colorValue))
                            }
                        }
                    }
                }
                val faces = can.take(4)
                if (faces.isNotEmpty()) Spacer(Modifier.width(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy((-16).dp)) {
                    faces.forEach { k ->
                        Box(
                            Modifier.size(60.dp).border(3.dp, CC.Raised, CircleShape).clip(CircleShape).background(Color.White),
                            contentAlignment = Alignment.Center,
                        ) { Avatar(k.avatar, k.colorValue, Modifier.size(52.dp)) }
                    }
                }
            }
            val who = when {
                kids.isEmpty() -> ""
                can.size == kids.size && kids.size > 1 -> "Everyone can redeem"
                can.isNotEmpty() -> can.joinToString(" & ") { it.name } + " can redeem"
                kids.size == 1 -> "Keep earning, ${kids[0].name}!"
                else -> "Keep earning, champs!"
            }
            Txt(who, body(30, CC.Muted), minSize = 22)
        }
        if (can.isNotEmpty()) {
            Row(
                Modifier.offset(x = 80.dp, y = (-30).dp).rotate(3f).sticker(999.dp, 6.dp).clip(CircleShape).background(Color.White)
                    .padding(start = 18.dp, end = 22.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon("check", CC.Dark, Modifier.size(30.dp), 3f)
                Txt("Ready to redeem!", display(32, CC.Dark, lineHeight = 38.sp))
            }
        }
    }
}
