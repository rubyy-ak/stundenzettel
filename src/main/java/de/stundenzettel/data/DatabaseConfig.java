package de.stundenzettel.data;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;

/** Legt die Datenbank dort ab, wo Programme auf dem jeweiligen Betriebssystem ihre Daten speichern. */
@Configuration
class DatabaseConfig {

	@Bean
	DataSource dataSource(@Value("${stundenzettel.database:}") String url) throws IOException {
		HikariDataSource source = new HikariDataSource();
		source.setJdbcUrl(url.isEmpty() ? "jdbc:h2:file:" + dataDirectory().resolve("daten") + ";TRACE_LEVEL_FILE=0" : url);
		source.setUsername("sa");
		source.setPassword("");
		return source;
	}

	private static Path dataDirectory() throws IOException {
		String home = System.getProperty("user.home");
		String system = System.getProperty("os.name").toLowerCase();
		Path directory;
		if (system.contains("mac")) {
			directory = Path.of(home, "Library", "Application Support", "Stundenzettel");
		} else if (system.contains("win")) {
			directory = Path.of(System.getenv("APPDATA"), "Stundenzettel");
		} else {
			directory = Path.of(home, ".local", "share", "stundenzettel");
		}
		Files.createDirectories(directory);
		if (FileSystems.getDefault().supportedFileAttributeViews().contains("posix")) {
			// Andere Benutzer dieses Computers sollen nicht hineinsehen können.
			Files.setPosixFilePermissions(directory, PosixFilePermissions.fromString("rwx------"));
		}
		return directory;
	}
}
