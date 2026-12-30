package de.stundenzettel.data;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Öffnet Dateien im Standardprogramm und legt Sicherungen im Downloads-Ordner ab. */
@Component
public class FileOpener {

	private final boolean enabled;
	private Path directory;

	FileOpener(@Value("${stundenzettel.open-files}") boolean enabled) {
		this.enabled = enabled;
	}

	/** Zeigt eine Kopie an. Das Original bleibt in der Datenbank, die Kopie verschwindet beim Beenden. */
	public synchronized void show(String name, byte[] content) throws IOException {
		if (!enabled) {
			return;
		}
		if (directory == null) {
			directory = Files.createTempDirectory("stundenzettel");
			directory.toFile().deleteOnExit();
		}
		Path file = directory.resolve(safeName(name));
		Files.write(file, content);
		file.toFile().deleteOnExit();
		String system = System.getProperty("os.name").toLowerCase();
		String[] command = system.contains("mac") ? new String[] {"open", file.toString()}
				: system.contains("win") ? new String[] {"explorer.exe", file.toString()}
				: new String[] {"xdg-open", file.toString()};
		new ProcessBuilder(command).start();
	}

	public Path saveToDownloads(String name, byte[] content) throws IOException {
		Path downloads = Path.of(System.getProperty("user.home"), "Downloads");
		if (!enabled) {
			return downloads.resolve(name);
		}
		Files.createDirectories(downloads);
		return Files.write(downloads.resolve(name), content);
	}

	static String safeName(String name) {
		return name.replaceAll("[^\\p{L}\\p{N} ._-]", "_");
	}
}
