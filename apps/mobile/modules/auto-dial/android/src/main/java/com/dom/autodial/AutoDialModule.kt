package com.dom.autodial

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AutoDialModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AutoDial")

    Function("isAvailable") {
      true
    }

    AsyncFunction("placeCall") { number: String ->
      val context = appContext.reactContext ?: return@AsyncFunction "error"
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.CALL_PHONE
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) {
        return@AsyncFunction "no_permission"
      }

      try {
        val intent = Intent(Intent.ACTION_CALL).apply {
          data = Uri.parse("tel:$number")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)

        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        audio?.let {
          it.mode = AudioManager.MODE_IN_CALL
          it.isSpeakerphoneOn = true
        }
        return@AsyncFunction "placed"
      } catch (_: Exception) {
        return@AsyncFunction "error"
      }
    }
  }
}

