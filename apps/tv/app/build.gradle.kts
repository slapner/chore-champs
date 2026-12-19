plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val apiUrl: String = providers.gradleProperty("choreChampsApiUrl")
    .getOrElse("https://chore-champs.workers.dev")
    .trimEnd('/')

android {
    namespace = "com.chorechamps.tv"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.chorechamps.tv"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "API_BASE_URL", "\"$apiUrl\"")
    }

    // Stable signing key so APK updates install over the old app (no uninstall / re-pair).
    // CI decodes the TV_KEYSTORE_B64 secret to a file and sets these env vars; without them
    // (local builds) the default per-machine debug key is used.
    val keystoreFile = System.getenv("CC_KEYSTORE_FILE")?.takeIf { it.isNotBlank() }?.let { file(it) }
    val keystorePassword = System.getenv("CC_KEYSTORE_PASSWORD")
    val stableSigning = if (keystoreFile != null && keystoreFile.exists() && !keystorePassword.isNullOrBlank()) {
        signingConfigs.create("stable") {
            storeFile = keystoreFile
            storeType = "pkcs12"
            storePassword = keystorePassword
            keyAlias = "chorechamps"
            keyPassword = keystorePassword
        }
    } else null

    buildTypes {
        debug {
            if (stableSigning != null) signingConfig = stableSigning
        }
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
        optIn.addAll(
            "androidx.tv.material3.ExperimentalTvMaterial3Api",
            "kotlinx.serialization.ExperimentalSerializationApi",
            "androidx.compose.foundation.ExperimentalFoundationApi",
        )
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.10.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-text-google-fonts")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.animation:animation")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")

    implementation("androidx.tv:tv-material:1.0.1")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.4")
    implementation("androidx.datastore:datastore-preferences:1.1.7")

    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")

    testImplementation("junit:junit:4.13.2")
}
