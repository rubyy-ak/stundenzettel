package de.stundenzettel;

import javafx.application.Application;

/** Startet das Programm mit eigenem Fenster. JavaFX verlangt dafür eine Klasse, die nicht selbst das Fenster ist. */
public class DesktopLauncher {

	public static void main(String[] args) {
		Application.launch(DesktopWindow.class, args);
	}
}
