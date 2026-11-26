# Stage 1: Build the application with standard Maven and JDK 17
FROM maven:3.9.6-eclipse-temurin-17 AS build
WORKDIR /app

# Configure Maven to use Google's Maven Central mirror (bypasses 429 rate limit)
RUN mkdir -p /root/.m2 && \
    echo '<settings xmlns="http://maven.apache.org/SETTINGS/1.0.0"><mirrors><mirror><id>google-maven-central</id><name>Google Maven Central</name><url>https://maven-central.storage-download.googleapis.com/maven2/</url><mirrorOf>central</mirrorOf></mirror></mirrors></settings>' > /root/.m2/settings.xml

# Copy Maven files and source code
COPY pom.xml .
COPY src ./src

# Package the jar (skip tests for faster deployment)
RUN mvn clean package -DskipTests

# Stage 2: Run with lightweight JRE 17 (Ubuntu Jammy)
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app

# Copy compiled jar from Stage 1
COPY --from=build /app/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]