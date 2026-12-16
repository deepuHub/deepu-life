package app.teamjourney.sync

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = try {
        Sync.run(applicationContext)
        Result.success()
    } catch (e: LinkRefused) {
        Result.success() // bad or replaced link: wait for the person to paste a new one
    } catch (e: SecurityException) {
        Result.success() // no background permission: the app syncs when opened instead
    } catch (e: Exception) {
        if (runAttemptCount < 3) Result.retry() else Result.success()
    }
}
