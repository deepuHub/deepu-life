package app.teamjourney.sync

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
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
    val EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    val DISTANCE = HealthPermission.getReadPermission(DistanceRecord::class)
    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    val ASK = setOf(STEPS, EXERCISE, DISTANCE, BACKGROUND)

    private val RIDES = setOf(ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY)
    private val SWIMS = setOf(ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL)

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

    /** Km ridden and swum on a day: distance recorded during cycling and swimming workouts. Walks and runs already count as steps. */
    private suspend fun ridesAndSwims(client: HealthConnectClient, day: LocalDate): Pair<Double, Double> {
        val zone = ZoneId.systemDefault()
        val start = day.atStartOfDay(zone).toInstant()
        val end = minOf(day.plusDays(1).atStartOfDay(zone).toInstant(), Instant.now())
        if (!end.isAfter(start)) return 0.0 to 0.0
        val sessions = client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.between(start, end))).records
        var ride = 0.0
        var swim = 0.0
        for (s in sessions) {
            if (s.exerciseType !in RIDES && s.exerciseType !in SWIMS) continue
            val r = client.aggregate(AggregateRequest(setOf(DistanceRecord.DISTANCE_TOTAL), TimeRangeFilter.between(s.startTime, s.endTime)))
            val km = r[DistanceRecord.DISTANCE_TOTAL]?.inKilometers ?: 0.0
            if (s.exerciseType in RIDES) ride += km else swim += km
        }
        return ride to swim
    }

    /** Sends yesterday's and today's step totals, plus rides and swims when allowed. Health Connect counts each step once across apps. */
    suspend fun run(ctx: Context): String = withContext(Dispatchers.IO) {
        val link = link(ctx) ?: throw LinkRefused("Paste your Team Journey link first.")
        val client = HealthConnectClient.getOrCreate(ctx)
        val today = LocalDate.now()
        val granted = client.permissionController.getGrantedPermissions()
        val workouts = EXERCISE in granted && DISTANCE in granted
        var reply = ""
        for (d in listOf(today.minusDays(1), today)) {
            val n = stepsOn(client, d)
            val (ride, swim) = if (workouts) (try { ridesAndSwims(client, d) } catch (e: Exception) { 0.0 to 0.0 }) else (0.0 to 0.0)
            val extra = (if (ride > 0) ",\"ride\":${"%.2f".format(java.util.Locale.US, ride)}" else "") +
                (if (swim > 0) ",\"swim\":${"%.2f".format(java.util.Locale.US, swim)}" else "")
            reply = post(link, """{"steps":$n,"date":"$d","source":"Health Connect"$extra}""")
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
