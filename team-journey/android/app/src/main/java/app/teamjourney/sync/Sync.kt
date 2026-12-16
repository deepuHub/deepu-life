package app.teamjourney.sync

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.text.DateFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date
import java.util.concurrent.TimeUnit

/** Thrown when the server refuses the link itself, so retrying won't help. */
class LinkRefused(msg: String) : IOException(msg)

object Sync {
    private const val PREFS = "team_journey"
    private const val KEY_LINK = "link"
    private const val KEY_LAST = "last"

    val STEPS = HealthPermission.getReadPermission(StepsRecord::class)
    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    val ASK = setOf(STEPS, BACKGROUND)

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun link(ctx: Context): String? = prefs(ctx).getString(KEY_LINK, null)
    fun last(ctx: Context): String? = prefs(ctx).getString(KEY_LAST, null)

    /** Accepts only a Team Journey sync link, never anything else. */
    fun cleanLink(s: String): String? {
        val t = s.trim().split(Regex("\\s+")).firstOrNull { it.startsWith("https://") } ?: return null
        return if (t.contains("/functions/v1/team-api/sync?t=") && t.length < 300) t else null
    }

    fun saveLink(ctx: Context, link: String) = prefs(ctx).edit().putString(KEY_LINK, link).apply()

    private suspend fun stepsOn(client: HealthConnectClient, day: LocalDate): Long {
        val zone = ZoneId.systemDefault()
        val start = day.atStartOfDay(zone).toInstant()
        val end = minOf(day.plusDays(1).atStartOfDay(zone).toInstant(), Instant.now())
        if (!end.isAfter(start)) return 0
        val r = client.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, end)))
        return r[StepsRecord.COUNT_TOTAL] ?: 0L
    }

    /** Sends yesterday's and today's step totals. Health Connect counts each step once across apps. */
    suspend fun run(ctx: Context): String = withContext(Dispatchers.IO) {
        val link = link(ctx) ?: throw LinkRefused("Paste your Team Journey link first.")
        val client = HealthConnectClient.getOrCreate(ctx)
        val today = LocalDate.now()
        var reply = ""
        for (d in listOf(today.minusDays(1), today)) {
            val n = stepsOn(client, d)
            reply = post(link, """{"steps":$n,"date":"$d","source":"Health Connect"}""")
        }
        val stamp = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date())
        val msg = "Last sync $stamp. $reply"
        prefs(ctx).edit().putString(KEY_LAST, msg).apply()
        msg
    }

    private fun post(link: String, body: String): String {
        val c = URL(link).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = 15000
            c.readTimeout = 20000
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
            val code = c.responseCode
            val txt = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            if (code in 400..499) throw LinkRefused(txt.ifBlank { "The link was refused ($code)." })
            if (code !in 200..299) throw IOException(txt.ifBlank { "Server error ($code)." })
            return txt.take(300)
        } finally {
            c.disconnect()
        }
    }

    fun schedule(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<SyncWorker>(2, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("team-journey-sync", ExistingPeriodicWorkPolicy.UPDATE, req)
    }
}
