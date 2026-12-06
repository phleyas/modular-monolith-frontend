// SPA deep links (/air-quality/sensors) must fall back to index.html
config.devServer = config.devServer || {};
config.devServer.historyApiFallback = true;
