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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.zIndex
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
import com.chorechamps.tv.ui.components.DesignCanvas
import com.chorechamps.tv.ui.components.FocusCard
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun RewardsScreen(app: AppState, onBack: () -> Unit, onRedeem: suspend (kidId: String, rewardId: String) -> String?) {
    val kids = orderedKids(app)
    val rewards = activeRewards(app)
    // The reward whose "Who's redeeming?" dialog is open (looked up fresh so balances stay live).
    var pickingId by remember { mutableStateOf<String?>(null) }
    val picking = rewards.firstOrNull { it.id == pickingId }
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
                val others = rewards.dropLast(1)
                if (others.size > 4) {
                    // Every reward stays reachable: the row scrolls with the D-pad, and the next card peeks in.
                    LazyRow(
                        Modifier.fillMaxWidth().weight(1f).padding(bottom = 10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(32.dp),
                    ) {
                        items(others, key = { it.id }) { r ->
                            RewardCard(r, kids, Modifier.width(380.dp).fillMaxHeight(), onClick = { pickingId = r.id })
                        }
                    }
                } else if (others.isNotEmpty()) {
                    Row(Modifier.fillMaxWidth().weight(1f).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                        others.forEach { r -> RewardCard(r, kids, Modifier.weight(1f).fillMaxHeight(), onClick = { pickingId = r.id }) }
                        repeat(4 - others.size) { Spacer(Modifier.weight(1f)) }
                    }
                } else {
                    Spacer(Modifier.weight(1f))
                }
                BigGoal(big, kids, Modifier.fillMaxWidth().height(340.dp), onClick = { pickingId = big.id })
            }
        }
    }
    if (picking != null && kids.isNotEmpty()) {
        RedeemDialog(picking, kids, onRedeem, onClose = { pickingId = null })
    }
}

/**
 * Two steps, all on the remote: pick a kid who has enough points, then "Are you sure?".
 * Focus starts on "Not yet" in the second step so a double press of OK never spends points.
 */
@Composable
private fun RedeemDialog(
    reward: Reward,
    kids: List<Kid>,
    onRedeem: suspend (kidId: String, rewardId: String) -> String?,
    onClose: () -> Unit,
) {
    var chosenId by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val pickFocus = remember { FocusRequester() }
    val confirmFocus = remember { FocusRequester() }
    val chosen = kids.firstOrNull { it.id == chosenId }
    val shown = kids.take(6)
    val firstAble = shown.indexOfFirst { it.balance >= reward.cost }

    LaunchedEffect(chosenId) {
        delay(120) // let the dialog window attach before moving focus
        runCatching { if (chosenId == null) pickFocus.requestFocus() else confirmFocus.requestFocus() }
    }

    Dialog(
        onDismissRequest = {
            if (!busy) {
                if (chosenId != null) { chosenId = null; error = null } else onClose()
            }
        },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        DesignCanvas(background = CC.Dark.copy(alpha = 0.78f)) {
            Column(
                Modifier.align(Alignment.Center).width(1280.dp).sticker(56.dp).clip(RoundedCornerShape(56.dp))
                    .background(CC.Raised).padding(horizontal = 64.dp, vertical = 56.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(28.dp),
            ) {
                Box(Modifier.size(128.dp).clip(RoundedCornerShape(36.dp)).background(CC.Ground), contentAlignment = Alignment.Center) {
                    Icon(reward.icon, CC.Ink, Modifier.size(80.dp), 2f)
                }
                if (chosen == null) {
                    Txt(reward.title, display(64, lineHeight = 70.sp), maxLines = 2, align = TextAlign.Center, minSize = 40)
                    Txt("${formatPoints(reward.cost)} points · Who's redeeming?", body(38, CC.Muted))
                    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                        shown.forEachIndexed { i, k ->
                            val can = k.balance >= reward.cost
                            KidChoice(
                                kid = k,
                                can = can,
                                cost = reward.cost,
                                modifier = if (i == firstAble) Modifier.focusRequester(pickFocus) else Modifier,
                                onClick = { if (can) { chosenId = k.id; error = null } },
                            )
                        }
                    }
                    DialogButton(
                        "Cancel",
                        primary = false,
                        modifier = if (firstAble < 0) Modifier.focusRequester(pickFocus) else Modifier,
                        onClick = onClose,
                    )
                } else {
                    Txt("Are you sure?", display(72, lineHeight = 78.sp))
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                        Box(
                            Modifier.size(96.dp).border(4.dp, chosen.colorValue, CircleShape).clip(CircleShape).background(Color.White),
                            contentAlignment = Alignment.Center,
                        ) { Avatar(chosen.avatar, chosen.colorValue, Modifier.size(84.dp)) }
                        Txt(
                            "${chosen.name} gets ${reward.title} for ${formatPoints(reward.cost)} points",
                            body(40, weight = FontWeight.ExtraBold),
                            Modifier.width(900.dp),
                            maxLines = 2,
                            minSize = 28,
                        )
                    }
                    Txt("${formatPoints(chosen.balance - reward.cost)} points left after", body(34, CC.Muted))
                    error?.let { Txt(it, body(36, CC.Sunflower, FontWeight.ExtraBold)) }
                    Row(horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                        DialogButton(
                            if (busy) "Redeeming…" else "Yes, redeem!",
                            primary = true,
                            onClick = {
                                if (!busy) {
                                    busy = true
                                    error = null
                                    scope.launch {
                                        val err = onRedeem(chosen.id, reward.id)
                                        busy = false
                                        if (err == null) onClose() else error = err
                                    }
                                }
                            },
                        )
                        DialogButton(
                            "Not yet",
                            primary = false,
                            modifier = Modifier.focusRequester(confirmFocus),
                            onClick = { if (!busy) { chosenId = null; error = null } },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun KidChoice(kid: Kid, can: Boolean, cost: Int, modifier: Modifier, onClick: () -> Unit) {
    FocusCard(
        onClick = onClick,
        modifier = modifier.width(176.dp),
        radius = 36.dp,
        color = if (can) CC.Ground else CC.Ground.copy(alpha = 0.45f),
        focusedScale = 1.06f,
        shadowOffset = 8.dp,
    ) {
        Column(
            Modifier.fillMaxWidth().padding(vertical = 20.dp, horizontal = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                Modifier.size(104.dp).border(4.dp, kid.colorValue, CircleShape).clip(CircleShape).background(Color.White),
                contentAlignment = Alignment.Center,
            ) { Avatar(kid.avatar, kid.colorValue, Modifier.size(92.dp)) }
            Txt(kid.name, display(36, lineHeight = 40.sp), minSize = 24)
            Txt(
                if (can) "${formatPoints(kid.balance)} pts" else "${formatPoints(cost - kid.balance)} to go",
                body(26, if (can) CC.Ink else CC.Muted),
                minSize = 18,
            )
        }
    }
}

@Composable
private fun DialogButton(label: String, primary: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    FocusCard(
        onClick = onClick,
        modifier = modifier,
        radius = 999.dp,
        color = if (primary) CC.Sunflower else CC.Ground,
        focusedScale = 1.08f,
        shadowOffset = 8.dp,
    ) {
        Txt(
            label,
            display(40, if (primary) CC.Dark else CC.Ink, lineHeight = 44.sp),
            Modifier.padding(horizontal = 48.dp, vertical = 16.dp),
        )
    }
}

@Composable
private fun BigGoal(reward: Reward, kids: List<Kid>, modifier: Modifier, onClick: () -> Unit) {
    FocusCard(onClick = onClick, modifier = modifier, radius = 48.dp, focusedScale = 1.015f) {
    Row(
        Modifier.fillMaxSize().padding(horizontal = 40.dp),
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
private fun RewardCard(reward: Reward, kids: List<Kid>, modifier: Modifier, onClick: () -> Unit) {
    val can = kids.filter { it.balance >= reward.cost }
    Box(modifier) {
        FocusCard(onClick = onClick, modifier = Modifier.fillMaxSize(), radius = 44.dp) {
        Column(
            Modifier.fillMaxSize().padding(start = 28.dp, end = 28.dp, top = 40.dp, bottom = 28.dp),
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
        }
        if (can.isNotEmpty()) {
            Row(
                Modifier.zIndex(2f).offset(x = 80.dp, y = (-30).dp).rotate(3f).sticker(999.dp, 6.dp).clip(CircleShape).background(Color.White)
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
