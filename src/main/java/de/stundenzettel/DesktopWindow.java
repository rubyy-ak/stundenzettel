package de.stundenzettel;

import javafx.application.Application;
import javafx.application.Platform;
import javafx.scene.Scene;
import javafx.scene.control.Alert;
import javafx.scene.web.WebView;
import javafx.stage.Stage;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

/** Zeigt die Oberfläche in einem Fenster. Der Server läuft nur auf diesem Computer. */
public class DesktopWindow extends Application {

	private ConfigurableApplicationContext server;

	@Override
	public void init() {
		// Port 0 heißt: irgendein freier Port. 127.0.0.1 ist von außen nicht erreichbar.
		// Nur der automatische Test gibt einen festen Port vor.
		int port = Integer.getInteger("stundenzettel.port", 0);
		try {
			server = new SpringApplicationBuilder(StundenzettelApplication.class)
					.run("--server.port=" + port, "--server.address=127.0.0.1");
		} catch (RuntimeException e) {
			// Meist läuft das Programm schon und hält die Datenbank offen. Die Meldung zeigt start().
			e.printStackTrace();
		}
	}

	@Override
	public void start(Stage stage) {
		if (server == null) {
			new Alert(Alert.AlertType.ERROR, "Der Stundenzettel konnte nicht gestartet werden. Vielleicht ist er schon geöffnet?").showAndWait();
			Platform.exit();
			return;
		}
		WebView view = new WebView();
		view.setContextMenuEnabled(false);
		view.getEngine().load("http://127.0.0.1:" + server.getEnvironment().getProperty("local.server.port"));

		stage.setTitle("Stundenzettel");
		stage.setScene(new Scene(view, 1360, 860));
		stage.setMinWidth(420);
		stage.setMinHeight(560);
		stage.show();
	}

	@Override
	public void stop() {
		if (server != null) {
			server.close();
		}
	}
}
