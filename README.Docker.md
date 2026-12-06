Production image (Kotlin/JS app from `kmp/`, served by nginx on port 8080):

    docker compose build web
    docker run -d -p 4200:8080 shell
