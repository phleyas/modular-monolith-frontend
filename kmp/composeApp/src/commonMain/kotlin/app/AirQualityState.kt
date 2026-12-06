package app

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

class AirQualityState(baseUrl: String, private val scope: CoroutineScope) {
    private val api = AirQualityApi(baseUrl)
    var city by mutableStateOf("Cologne")
    var country by mutableStateOf("Germany")
    var locations by mutableStateOf(emptyList<Location>())
    var selected by mutableStateOf<Location?>(null)
    var sensors by mutableStateOf(emptyList<Sensor>())
    suspend fun measurements(sensorId: Int, hours: Int, to: String?) = api.measurements(sensorId, hours, to)

    var loading by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)

    private fun load(block: suspend () -> Unit) {
        scope.launch {
            loading = true
            error = null
            try { block() } catch (e: Exception) { error = e.message } finally { loading = false }
        }
    }

    fun select(l: Location) = load {
        selected = l
        sensors = api.sensors(l.id)
    }

    fun reload() = load {
        try {
            locations = api.locations(city, country)
        } catch (e: Exception) {
            locations = emptyList(); sensors = emptyList(); throw e
        }
        val first = locations.firstOrNull()
        selected = first
        sensors = first?.let { api.sensors(it.id) } ?: emptyList()
    }

    fun updateCity(value: String) {
        city = value; selected = null; locations = emptyList(); sensors = emptyList()
    }

    fun updateCountry(value: String) {
        updateCity(""); country = value
    }
}
