package app.teamjourney.sync

import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var status: TextView
    private lateinit var linkBox: EditText
    private lateinit var allowBtn: Button
    private lateinit var installBtn: Button
    private lateinit var syncBtn: Button

    private val askPermission = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        if (Sync.STEPS in granted) { Sync.schedule(this); syncNow() } else refresh()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun text(s: String, size: Float = 15f, bold: Boolean = false, color: Int = Color.rgb(40, 44, 52)) =
        TextView(this).apply {
            this.text = s; textSize = size; setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(6), 0, dp(6))
        }
    private fun button(s: String, onClick: () -> Unit) = Button(this).apply { text = s; isAllCaps = false; setOnClickListener { onClick() } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(28), dp(22), dp(28)) }
        col.addView(text("Team Journey Sync", 24f, true))
        col.addView(text("Sends your daily step total to your Team Journey, so your km show up for the team without typing."))
        installBtn = button("Get Health Connect") {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata")))
        }
        col.addView(installBtn)
        col.addView(text("1. Your link", 16f, true))
        col.addView(text("In Telegram, open Team Journey, tap My link, then Copy my link. Paste it here.", 14f))
        linkBox = EditText(this).apply {
            hint = "https://…/team-api/sync?t=…"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            setText(Sync.link(this@MainActivity) ?: "")
        }
        col.addView(linkBox)
        col.addView(button("Paste and save") {
            val clip = (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).primaryClip?.getItemAt(0)?.coerceToText(this)?.toString() ?: ""
            if (Sync.cleanLink(clip) != null) linkBox.setText(clip.trim())
            saveLink()
        })
        col.addView(text("2. Allow steps, rides and swims", 16f, true))
        col.addView(text("Health Connect asks if Team Journey Sync may read your steps, exercise and distance. Exercise and distance let cycling and swimming workouts count too. Allow reading in the background so it syncs by itself.", 14f))
        allowBtn = button("Allow") { askPermission.launch(Sync.ASK) }
        col.addView(allowBtn)
        syncBtn = button("Sync now") { syncNow() }
        col.addView(syncBtn)
        status = text("", 14f, color = Color.rgb(36, 129, 204))
        col.addView(status)
        col.addView(text("Privacy: this app reads your daily step totals and the distance of your cycling and swimming workouts from Health Connect, and sends only those totals to your own Team Journey link. Nothing else leaves your phone, and there are no ads or tracking.", 12f, color = Color.GRAY))
        setContentView(ScrollView(this).apply { addView(col) })
        col.gravity = Gravity.START
    }

    override fun onResume() { super.onResume(); refresh() }

    private fun saveLink() {
        val l = Sync.cleanLink(linkBox.text.toString())
        if (l == null) { status.text = "That doesn't look like a Team Journey link. Copy it again from My link."; return }
        Sync.saveLink(this, l); linkBox.setText(l)
        status.text = "Link saved."
        refresh()
    }

    private fun refresh() {
        val sdk = HealthConnectClient.getSdkStatus(this)
        val ready = sdk == HealthConnectClient.SDK_AVAILABLE
        installBtn.visibility = if (ready) View.GONE else View.VISIBLE
        if (!ready) { status.text = "Health Connect is needed first. Tap Get Health Connect, then come back."; allowBtn.isEnabled = false; syncBtn.isEnabled = false; return }
        allowBtn.isEnabled = true
        lifecycleScope.launch {
            val granted = try { HealthConnectClient.getOrCreate(this@MainActivity).permissionController.getGrantedPermissions() } catch (e: Exception) { emptySet() }
            val hasSteps = Sync.STEPS in granted
            val hasWorkouts = Sync.EXERCISE in granted && Sync.DISTANCE in granted
            allowBtn.text = if (!hasSteps) "Allow" else if (hasWorkouts) "Steps, rides and swims allowed ✓" else "Allow rides and swims too"
            syncBtn.isEnabled = hasSteps && Sync.link(this@MainActivity) != null
            if (hasSteps && Sync.link(this@MainActivity) != null) {
                Sync.schedule(this@MainActivity)
                if (status.text.isNullOrBlank()) syncNow()
            } else if (status.text.isNullOrBlank()) {
                status.text = Sync.last(this@MainActivity) ?: ""
            }
        }
    }

    private fun syncNow() {
        status.text = "Syncing…"
        lifecycleScope.launch {
            status.text = try { Sync.run(this@MainActivity) } catch (e: Exception) { "Couldn't sync: ${e.message ?: "try again"}" }
        }
    }
}
