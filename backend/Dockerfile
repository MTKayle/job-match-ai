# Stage 1: Build application
FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /app

# Cache dependencies
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Build application
COPY src ./src
RUN mvn clean package -DskipTests -B

# Stage 2: Production runtime
FROM eclipse-temurin:21-jre
WORKDIR /app

# Create non-root user
RUN addgroup --system jobmatch && adduser --system --ingroup jobmatch jobmatch
USER jobmatch:jobmatch

COPY --from=builder /app/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-Djava.security.egd=file:/dev/./urandom", "-jar", "app.jar"]
