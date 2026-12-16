# Team Journey Sync (Android)

Reads daily steps, plus the distance of cycling and swimming workouts, from Health Connect and sends them to a member's Team Journey link every 2 hours.
Rides count at one third and swims four times on the route (worked out by team-api).
Built by .github/workflows/team-journey-android.yml and published to the `team-journey-sync` release.
Every build is signed with one permanent key: `signing/tj.p12.enc`, unlocked by the `TJ_SIGNING_PASS` repository secret.
