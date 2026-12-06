FROM docker.io/library/gradle:8.14-jdk21 AS builder
WORKDIR /app
COPY kmp ./
RUN --mount=type=cache,target=/home/gradle/.gradle gradle --no-daemon :composeApp:jsBrowserDistribution

FROM docker.io/nginxinc/nginx-unprivileged:alpine3.21
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /app/composeApp/build/dist/js/productionExecutable /usr/share/nginx/html
EXPOSE 8080
ENTRYPOINT ["nginx", "-c", "/etc/nginx/nginx.conf"]
CMD ["-g", "daemon off;"]
