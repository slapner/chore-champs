package com.chorechamps.tv.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.chorechamps.tv.BuildConfig
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "chore_champs_tv")

data class StoredSettings(
    val deviceToken: String?,
    val deviceId: String?,
    /** User override; null means use BuildConfig.API_BASE_URL. */
    val apiUrlOverride: String?,
) {
    val apiBaseUrl: String get() = (apiUrlOverride ?: BuildConfig.API_BASE_URL).trimEnd('/')
}

class SettingsStore(private val context: Context) {
    private val tokenKey = stringPreferencesKey("device_token")
    private val deviceIdKey = stringPreferencesKey("device_id")
    private val apiUrlKey = stringPreferencesKey("api_url")

    val settings: Flow<StoredSettings> = context.dataStore.data.map { p ->
        StoredSettings(
            deviceToken = p[tokenKey]?.takeIf { it.isNotBlank() },
            deviceId = p[deviceIdKey],
            apiUrlOverride = p[apiUrlKey]?.takeIf { it.isNotBlank() },
        )
    }

    suspend fun saveDevice(token: String, deviceId: String?) {
        context.dataStore.edit {
            it[tokenKey] = token
            if (deviceId != null) it[deviceIdKey] = deviceId else it.remove(deviceIdKey)
        }
    }

    suspend fun clearDevice() {
        context.dataStore.edit {
            it.remove(tokenKey)
            it.remove(deviceIdKey)
        }
    }

    suspend fun setApiUrl(url: String?) {
        context.dataStore.edit {
            val clean = url?.trim()?.trimEnd('/')
            if (clean.isNullOrEmpty()) it.remove(apiUrlKey) else it[apiUrlKey] = clean
        }
    }
}
