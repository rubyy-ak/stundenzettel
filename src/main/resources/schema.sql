create table if not exists account (
	id identity primary key,
	email varchar(254) not null unique,
	password_hash varchar(100) not null,
	recovery_hash varchar(100) not null,
	-- Mitarbeiter, Zeiten und Einstellungen des Kontos als JSON
	data character large object not null
);

create table if not exists timesheet_pdf (
	id identity primary key,
	account_id bigint not null references account(id) on delete cascade,
	employee_id varchar(60) not null,
	employee_name varchar(100) not null,
	pdf_month char(7) not null,
	created_at timestamp not null,
	content binary large object not null,
	unique (account_id, employee_id, pdf_month)
);
