package de.stundenzettel.pdf;

import java.util.List;

/** Ein fertig berechneter Stundenzettel, so wie er gedruckt wird. */
record Sheet(String employeeId, String name, String number, String place, String weeklyHours, List<Row> rows, String work, String credit) {

	record Row(String weekday, String day, String start, String end, String pause, String work, String credit, String place, String remark, boolean grey) {
	}

	/** logo ist eine PNG-Daten-URL oder leer. */
	record Company(String name, String address, String logo, boolean signature) {
	}

	record Order(String month, Company company, List<Sheet> sheets) {
	}
}
