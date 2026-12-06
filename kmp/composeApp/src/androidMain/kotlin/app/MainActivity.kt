package app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 10.0.2.2 is the emulator's alias for the host machine
        setContent { App("http://10.0.2.2:5000") }
    }
}
