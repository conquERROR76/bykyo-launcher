package dev.bykyo.launcher

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

class MainActivity : TauriActivity() {
  private var attachedWebView: WebView? = null

  // Handle Android system back button/gesture ourselves so SPA screens navigate back instead of exiting immediately
  override val handleBackNavigation: Boolean = false

  override fun onCreate(savedInstanceState: Bundle?) {
    val bgDark = Color.parseColor("#0D0D0F")
    val navDark = Color.parseColor("#18181D")
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(bgDark),
      navigationBarStyle = SystemBarStyle.dark(navDark)
    )
    super.onCreate(savedInstanceState)

    window.decorView.setBackgroundColor(bgDark)
    val insetsController = WindowCompat.getInsetsController(window, window.decorView)
    insetsController.isAppearanceLightStatusBars = false
    insetsController.isAppearanceLightNavigationBars = false

    val contentView = findViewById<View>(android.R.id.content)
    contentView.setBackgroundColor(bgDark)
    ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
      val sysBars = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
      view.updatePadding(
        left = sysBars.left,
        top = sysBars.top,
        right = sysBars.right,
        bottom = maxOf(sysBars.bottom, ime.bottom)
      )
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(contentView)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val webView = attachedWebView
        if (webView == null) {
          moveTaskToBack(true)
          return
        }
        webView.evaluateJavascript(
          "(function(){ try { return Boolean(window.__bykyoHandleBack && window.__bykyoHandleBack()); } catch (e) { return false; } })()"
        ) { result ->
          if (result != "true") {
            if (webView.canGoBack()) {
              webView.goBack()
            } else {
              moveTaskToBack(true)
            }
          }
        }
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    attachedWebView = webView
    webView.setBackgroundColor(Color.parseColor("#0D0D0F"))
    webView.addJavascriptInterface(BykyoAndroidBridge(), "BykyoAndroid")
  }

  private fun dispatchCallback(requestId: String, payload: JSONObject) {
    val webView = attachedWebView ?: return
    val escapedPayload = JSONObject.quote(payload.toString())
    val escapedId = JSONObject.quote(requestId)
    runOnUiThread {
      webView.evaluateJavascript(
        "window.__bykyoAndroidCallback && window.__bykyoAndroidCallback($escapedId, $escapedPayload);",
        null
      )
    }
  }

  private fun dispatchProgress(
    appId: String,
    stage: String,
    downloadedBytes: Long,
    totalBytes: Long
  ) {
    val webView = attachedWebView ?: return
    val payload = JSONObject().apply {
      put("appId", appId)
      put("stage", stage)
      put("downloadedBytes", downloadedBytes)
      put("totalBytes", totalBytes)
      val pct = if (totalBytes > 0L) {
        ((downloadedBytes * 100.0) / totalBytes.toDouble()).toInt().coerceIn(0, 100)
      } else {
        -1
      }
      put("percent", pct)
    }
    val escapedPayload = JSONObject.quote(payload.toString())
    runOnUiThread {
      webView.evaluateJavascript(
        "window.__bykyoDownloadProgress && window.__bykyoDownloadProgress($escapedPayload);",
        null
      )
    }
  }

  inner class BykyoAndroidBridge {
    @JavascriptInterface
    fun getInstalledApps(rulesJson: String): String {
      val results = JSONArray()
      val pm = packageManager
      val rules = try {
        JSONArray(rulesJson)
      } catch (_: Exception) {
        return results.toString()
      }

      for (i in 0 until rules.length()) {
        val rule = rules.optJSONObject(i) ?: continue
        val appId = rule.optString("appId", "")
        val pkgName = rule.optString("packageName", "")
        if (appId.isEmpty() || pkgName.isEmpty()) continue

        try {
          val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageInfo(pkgName, PackageManager.PackageInfoFlags.of(0))
          } else {
            @Suppress("DEPRECATION")
            pm.getPackageInfo(pkgName, 0)
          }

          val obj = JSONObject()
          obj.put("appId", appId)
          obj.put("platform", "android")
          obj.put("installedVersion", info.versionName ?: JSONObject.NULL)
          obj.put("executablePath", pkgName)
          obj.put("installSource", "android_pm")
          results.put(obj)
        } catch (_: PackageManager.NameNotFoundException) {
          // Not installed on this device
        } catch (_: Exception) {
          // Ignore inaccessible package
        }
      }

      return results.toString()
    }

    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
      return try {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName) ?: return false
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(launchIntent)
        true
      } catch (_: Exception) {
        false
      }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String): Boolean {
      if (!url.startsWith("https://") && !url.startsWith("http://")) return false
      return try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    @JavascriptInterface
    fun downloadAndInstallApk(
      requestId: String,
      appId: String,
      fileName: String,
      url: String,
      expectedSha256: String
    ) {
      thread(start = true) {
        val out = JSONObject()
        out.put("appId", appId)

        if (!url.startsWith("https://")) {
          out.put("ok", false)
          out.put("error", "Only official HTTPS download sources are permitted.")
          dispatchCallback(requestId, out)
          return@thread
        }

        val normalizedExpected = expectedSha256.trim().lowercase()
        if (normalizedExpected.length != 64) {
          out.put("ok", false)
          out.put("error", "Missing or invalid SHA-256 digest; refusing unverified APK install.")
          dispatchCallback(requestId, out)
          return@thread
        }

        val safeName = File(fileName).name.ifEmpty { "$appId.apk" }
        val apkDir = File(cacheDir, "apks").apply { mkdirs() }
        val targetFile = File(apkDir, safeName)

        try {
          dispatchProgress(appId, "downloading", 0L, -1L)

          var currentUrl = url
          var conn: HttpURLConnection
          var redirects = 0

          while (true) {
            conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
              instanceFollowRedirects = false
              connectTimeout = 20000
              readTimeout = 60000
              setRequestProperty("User-Agent", "bykyo-launcher/0.2.1")
            }
            val code = conn.responseCode
            if (code in 300..399 && redirects < 6) {
              val location = conn.getHeaderField("Location")
              conn.disconnect()
              if (location.isNullOrEmpty()) {
                throw IllegalStateException("Redirect missing Location header")
              }
              currentUrl = location
              redirects++
              continue
            }
            if (code !in 200..299) {
              conn.disconnect()
              throw IllegalStateException("Download server returned HTTP $code")
            }
            break
          }

          val totalBytes = conn.contentLengthLong.let { if (it > 0L) it else -1L }
          var downloadedBytes = 0L
          var lastEmitAt = 0L
          dispatchProgress(appId, "downloading", 0L, totalBytes)

          val digest = MessageDigest.getInstance("SHA-256")
          val buffer = ByteArray(64 * 1024)
          conn.inputStream.use { input ->
            FileOutputStream(targetFile).use { output ->
              while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
                output.write(buffer, 0, read)
                downloadedBytes += read
                val now = SystemClock.elapsedRealtime()
                if (now - lastEmitAt >= 100L || (totalBytes > 0L && downloadedBytes >= totalBytes)) {
                  lastEmitAt = now
                  dispatchProgress(appId, "downloading", downloadedBytes, totalBytes)
                }
              }
              output.flush()
            }
          }
          conn.disconnect()

          dispatchProgress(appId, "verifying", downloadedBytes, if (totalBytes > 0L) totalBytes else downloadedBytes)

          val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
          if (actualSha != normalizedExpected) {
            targetFile.delete()
            out.put("ok", false)
            out.put(
              "error",
              "Integrity check failed: expected $normalizedExpected, got $actualSha. Update halted."
            )
            dispatchCallback(requestId, out)
            return@thread
          }

          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            val permIntent = Intent(
              Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
              Uri.parse("package:$packageName")
            ).apply {
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(permIntent)
            out.put("ok", true)
            out.put("verifiedSha256", actualSha)
            out.put("installedPath", "Bilinmeyen kaynak izni verildiğinde tekrar dokunun (${targetFile.name})")
            dispatchCallback(requestId, out)
            return@thread
          }

          dispatchProgress(appId, "installing", downloadedBytes, if (totalBytes > 0L) totalBytes else downloadedBytes)

          val apkUri = FileProvider.getUriForFile(
            this@MainActivity,
            "${this@MainActivity.packageName}.fileprovider",
            targetFile
          )
          val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(installIntent)

          out.put("ok", true)
          out.put("verifiedSha256", actualSha)
          out.put("installedPath", targetFile.name)
          dispatchCallback(requestId, out)
        } catch (e: Exception) {
          targetFile.delete()
          out.put("ok", false)
          out.put("error", e.message ?: "APK download/install failed")
          dispatchCallback(requestId, out)
        }
      }
    }
  }
}
