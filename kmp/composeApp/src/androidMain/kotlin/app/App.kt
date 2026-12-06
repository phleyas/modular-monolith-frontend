package app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun App(baseUrl: String) {
    val scope = rememberCoroutineScope()
    val state = remember { AirQualityState(baseUrl, scope) }
    LaunchedEffect(Unit) { state.reload() }

    MaterialTheme {
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Air quality", style = MaterialTheme.typography.headlineMedium)
            OutlinedTextField(state.country, state::updateCountry, label = { Text("Country") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(state.city, state::updateCity, label = { Text("City") }, modifier = Modifier.fillMaxWidth())
            Button(onClick = { state.reload() }, enabled = !state.loading) { Text("Load locations") }
            if (state.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            state.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }

            LazyColumn(Modifier.weight(1f)) {
                items(state.locations) { l ->
                    ListItem(
                        headlineContent = { Text(l.name ?: "n/a") },
                        supportingContent = { l.locality?.let { Text(it) } },
                        tonalElevation = if (l.id == state.selected?.id) 4.dp else 0.dp,
                        modifier = Modifier.clickable { state.select(l) },
                    )
                }
            }
            HorizontalDivider()
            LazyColumn(Modifier.weight(1f)) {
                items(state.sensors) { s ->
                    ListItem(
                        headlineContent = { Text(s.parameter?.name ?: s.name ?: "n/a") },
                        trailingContent = { Text("${s.latest?.value ?: "-"} ${s.parameter?.units.orEmpty()}") },
                    )
                }
            }
        }
    }
}
