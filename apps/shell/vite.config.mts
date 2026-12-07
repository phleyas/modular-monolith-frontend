import { appConfig } from '../../vite.config.shared.mts';

export default appConfig(import.meta.dirname, { API_BASE_URL: "https://api.ignaciokoestner.de", API_BASE_URL_LOCAL: "http://localhost:5000" });
