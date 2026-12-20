package com.chorechamps.tv.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.chorechamps.tv.ui.components.DesignCanvas
import com.chorechamps.tv.ui.components.KeepScreenOn
import com.chorechamps.tv.ui.screens.CelebrationOverlay
import com.chorechamps.tv.ui.screens.KidDetailScreen
import com.chorechamps.tv.ui.screens.NeedsSetupScreen
import com.chorechamps.tv.ui.screens.PairingScreen
import com.chorechamps.tv.ui.screens.RewardsScreen
import com.chorechamps.tv.ui.screens.ScoreboardScreen
import com.chorechamps.tv.ui.screens.SettingsScreen

@Composable
fun ChoreChampsApp(vm: MainViewModel) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val screen = ui.screen
    val celebrating = ui.paired && ui.celebrations.isNotEmpty()

    BackHandler(enabled = celebrating || screen is Screen.KidDetail || screen == Screen.Rewards || screen == Screen.Settings) {
        vm.back()
    }

    DesignCanvas {
        if (ui.paired) KeepScreenOn()
        when (screen) {
            Screen.Loading -> Unit
            Screen.Pairing -> PairingScreen(ui.pairing, ui.apiBaseUrl, onOpenSettings = vm::openSettings)
            Screen.Settings -> SettingsScreen(ui.apiBaseUrl, ui.apiUrlOverridden, onSave = vm::saveApiUrl, onCancel = vm::closeSettings)
            Screen.Scoreboard -> if (ui.needsSetup && ui.app == null) {
                NeedsSetupScreen()
            } else {
                ScoreboardScreen(ui.app, ui.connection, ui.lastUpdated, onKid = vm::openKid, onRewards = vm::openRewards)
            }
            is Screen.KidDetail -> ui.app?.let { KidDetailScreen(it, screen.kidId, onBack = vm::openScoreboard, onKid = vm::openKid) }
            Screen.Rewards -> ui.app?.let { RewardsScreen(it, onBack = vm::openScoreboard, onRedeem = vm::redeem) }
        }

        val current = ui.celebrations.firstOrNull()
        AnimatedVisibility(
            visible = celebrating,
            enter = fadeIn() + scaleIn(initialScale = 0.92f),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize(),
        ) {
            if (current != null) {
                // key() restarts timers/animations for each queued celebration.
                key(current.at, current.kidId, current.newBalance) {
                    Box(Modifier.fillMaxSize()) {
                        CelebrationOverlay(current, ui.app, onDone = vm::dismissCelebration)
                    }
                }
            }
        }
    }
}
