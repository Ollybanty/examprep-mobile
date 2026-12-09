package com.examprep.ng.focus

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray

class FocusDndModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "FocusDnd"

  private fun manager(): NotificationManager =
    reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  @ReactMethod
  fun isPolicyAccessGranted(promise: Promise) {
    try {
      promise.resolve(manager().isNotificationPolicyAccessGranted)
    } catch (e: Exception) {
      promise.reject("E_DND", e.message, e)
    }
  }

  @ReactMethod
  fun openPolicyAccessSettings() {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
    } catch (e: Exception) {
      try {
        val fallback = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(fallback)
      } catch (_: Exception) {
      }
    }
  }

  @ReactMethod
  fun setPriorityMode(enabled: Boolean, allowedApps: ReadableArray?, promise: Promise) {
    try {
      val nm = manager()
      if (!nm.isNotificationPolicyAccessGranted) {
        promise.reject("E_DND_NOT_GRANTED", "Notification policy access is not granted")
        return
      }
      if (enabled) {
        val apps = allowedApps?.let { arr -> (0 until arr.size()).mapNotNull { arr.getString(it) } } ?: emptyList()
        // No priority apps/contacts allowed through = total silence; otherwise priority mode
        // (system still applies the user's own priority exceptions for calls/messages).
        if (apps.isEmpty()) {
          nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_NONE)
        } else {
          nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
        }
      } else {
        nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DND", e.message, e)
    }
  }
}
