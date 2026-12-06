package app

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable data class Country(val name: String? = null)
@Serializable data class Coordinates(val latitude: Double? = null, val longitude: Double? = null)
@Serializable data class DateDto(val local: String? = null, val utc: String? = null)
@Serializable data class Location(
    val id: Int = 0,
    val name: String? = null,
    val locality: String? = null,
    val country: Country? = null,
    val coordinates: Coordinates? = null,
    val datetimeLast: DateDto? = null,
    val sensors: List<Sensor>? = null,
)
@Serializable data class Parameter(
    val name: String? = null,
    val units: String? = null,
    val displayName: String? = null,
    val description: String? = null,
)
@Serializable data class Latest(val value: Double? = null)
@Serializable data class Sensor(
    val id: Int? = null,
    val name: String? = null,
    val parameter: Parameter? = null,
    val datetimeFirst: DateDto? = null,
    val datetimeLast: DateDto? = null,
    val latest: Latest? = null,
)
@Serializable data class Period(val datetimeTo: DateDto? = null)
@Serializable data class Measurement(val value: Double? = null, val period: Period? = null)
@Serializable private data class MeasurementsResponse(val measurements: List<Measurement> = emptyList())
@Serializable private data class LocationsResponse(val locations: List<Location> = emptyList())
@Serializable private data class SensorsResponse(val sensors: List<Sensor> = emptyList())

class AirQualityApi(private val baseUrl: String) {
    private val client = HttpClient {
        install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true; coerceInputValues = true }) }
    }

    suspend fun locations(city: String, country: String): List<Location> =
        client.get("$baseUrl/locations") {
            parameter("city", city)
            parameter("country", country)
        }.body<LocationsResponse>().locations

    suspend fun sensors(locationId: Int): List<Sensor> =
        client.get("$baseUrl/sensors") { parameter("locationId", locationId) }.body<SensorsResponse>().sensors

    suspend fun measurements(sensorId: Int, hours: Int, to: String?): List<Measurement> =
        client.get("$baseUrl/measurements") {
            parameter("sensorId", sensorId)
            parameter("hours", hours)
            to?.let { parameter("to", it) }
        }.body<MeasurementsResponse>().measurements
}
