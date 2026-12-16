plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.teamjourney.sync"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.teamjourney.sync"
        minSdk = 26
        targetSdk = 35
        // CI passes the run number so each build installs over the last one
        versionCode = (System.getenv("TJ_VERSION_CODE") ?: "1").toInt()
        versionName = "1." + (System.getenv("TJ_VERSION_CODE") ?: "0")
    }
    // One fixed key for every build. CI unlocks it into signing/tj.p12 from the
    // encrypted copy in the repo; the password lives only in a GitHub secret.
    val ks = rootProject.file("signing/tj.p12")
    val pass = System.getenv("TJ_SIGNING_PASS")
    signingConfigs {
        if (ks.exists() && pass != null) {
            create("stable") {
                storeFile = ks
                storePassword = pass
                keyAlias = "tj"
                keyPassword = pass
                storeType = "PKCS12"
            }
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("stable") ?: signingConfigs.getByName("debug")
        }
    }
    lint { checkReleaseBuilds = false }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
